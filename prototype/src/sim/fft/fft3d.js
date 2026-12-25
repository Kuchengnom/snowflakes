// In-place complex radix-2 FFT on periodic grids. Complex values are interleaved
// f32 pairs, with x the fastest axis. Each workgroup owns one complete line.
const MAX_LENGTH = 512;
const THREADS = 128;

const CODE = /* wgsl */ `
struct Params {
  nx: u32, ny: u32, nz: u32, axis: u32,
  length: u32, bits: u32, inverse: u32, groupsX: u32,
  lines: u32, _pad0: u32, _pad1: u32, _pad2: u32,
};
@group(0) @binding(0) var<uniform> p: Params;
@group(0) @binding(1) var<storage, read_write> data: array<vec2<f32>>;
var<workgroup> line: array<vec2<f32>, 512>;

fn multiply(a: vec2<f32>, b: vec2<f32>) -> vec2<f32> {
  return vec2<f32>(a.x*b.x-a.y*b.y, a.x*b.y+a.y*b.x);
}

@compute @workgroup_size(128)
fn transform(@builtin(workgroup_id) group: vec3<u32>,
             @builtin(local_invocation_index) tid: u32) {
  let index = group.x + p.groupsX * group.y;
  // This branch is uniform for every invocation in the workgroup.
  if (index >= p.lines) { return; }
  var base = 0u;
  var stride = 1u;
  if (p.axis == 0u) {
    base = index * p.nx;
  } else if (p.axis == 1u) {
    base = index % p.nx + (index / p.nx) * p.nx * p.ny;
    stride = p.nx;
  } else {
    base = index;
    stride = p.nx * p.ny;
  }
  for (var i = tid; i < p.length; i += 128u) {
    let reversed = reverseBits(i) >> (32u - p.bits);
    line[i] = data[base + reversed * stride];
  }
  workgroupBarrier();

  var width = 2u;
  loop {
    if (width > p.length) { break; }
    let half = width / 2u;
    for (var pair = tid; pair < p.length / 2u; pair += 128u) {
      let block = pair / half;
      let j = pair % half;
      let lo = block * width + j;
      let hi = lo + half;
      let angle = select(-1.0, 1.0, p.inverse == 1u) * 6.283185307179586 * f32(j) / f32(width);
      let t = multiply(vec2<f32>(cos(angle), sin(angle)), line[hi]);
      let v = line[lo];
      line[lo] = v + t;
      line[hi] = v - t;
    }
    workgroupBarrier();
    width *= 2u;
  }
  let scale = select(1.0, 1.0 / f32(p.length), p.inverse == 1u);
  for (var i = tid; i < p.length; i += 128u) {
    data[base + i * stride] = line[i] * scale;
  }
}
`;

function validateDimensions(dimensions) {
  if (!Array.isArray(dimensions) || dimensions.length !== 3 ||
      dimensions.some(n => !Number.isInteger(n) || n < 1 || n > MAX_LENGTH || (n & (n - 1)) !== 0)) {
    throw new RangeError('FFT dimensions must be three powers of two between 1 and 512.');
  }
}

// Encode into a caller-owned command encoder. The buffer must have STORAGE
// usage and contain at least nx*ny*nz interleaved complex f32 values.
// Inverse transforms are normalized by nx*ny*nz.
export class FFT3D {
  constructor(device, dimensions) {
    validateDimensions(dimensions);
    if (!device || !device.limits) throw new TypeError('A GPUDevice is required.');
    this.device = device;
    this.dimensions = [...dimensions];
    const [nx, ny, nz] = dimensions;
    this.bytes = nx * ny * nz * 8;
    const limits = device.limits;
    if (this.bytes > limits.maxStorageBufferBindingSize || this.bytes > limits.maxBufferSize ||
        limits.maxComputeWorkgroupStorageSize < MAX_LENGTH * 8 ||
        limits.maxComputeInvocationsPerWorkgroup < THREADS ||
        limits.maxComputeWorkgroupSizeX < THREADS) {
      throw new RangeError('FFT exceeds GPU device limits.');
    }
    const groupLimit = limits.maxComputeWorkgroupsPerDimension;
    const axes = dimensions.map((length, axis) => {
      const lines = nx * ny * nz / length;
      const groupsX = Math.ceil(lines / Math.ceil(lines / groupLimit));
      const groupsY = Math.ceil(lines / groupsX);
      if (groupsY > groupLimit) throw new RangeError('FFT dispatch exceeds GPU device limits.');
      return { length, axis, lines, groupsX, groupsY };
    });
    this.pipeline = device.createComputePipeline({
      layout: 'auto',
      compute: { module: device.createShaderModule({ code: CODE }), entryPoint: 'transform' },
    });
    this.axes = [];
    this.uniforms = [];
    for (const axis of axes) {
      if (axis.length === 1) continue;
      const uniforms = [false, true].map(inverse => {
        const buffer = device.createBuffer({ size: 48, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
        const values = new Uint32Array([nx, ny, nz, axis.axis, axis.length,
          Math.log2(axis.length), Number(inverse), axis.groupsX, axis.lines, 0, 0, 0]);
        device.queue.writeBuffer(buffer, 0, values);
        this.uniforms.push(buffer);
        return buffer;
      });
      this.axes.push({ ...axis, uniforms });
    }
    this.disposed = false;
  }

  encode(encoder, buffer, { inverse = false } = {}) {
    if (this.disposed) throw new Error('FFT plan has been disposed.');
    if (typeof inverse !== 'boolean') throw new TypeError('inverse must be a boolean.');
    if (!buffer || buffer.size < this.bytes || !(buffer.usage & GPUBufferUsage.STORAGE)) {
      throw new RangeError('FFT requires a sufficiently large STORAGE buffer.');
    }
    for (const axis of this.axes) {
      const bind = this.device.createBindGroup({
        layout: this.pipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: axis.uniforms[Number(inverse)] } },
          { binding: 1, resource: { buffer, size: this.bytes } },
        ],
      });
      const pass = encoder.beginComputePass();
      pass.setPipeline(this.pipeline);
      pass.setBindGroup(0, bind);
      pass.dispatchWorkgroups(axis.groupsX, axis.groupsY);
      pass.end();
    }
  }

  dispose() {
    if (this.disposed) return;
    for (const uniform of this.uniforms) uniform.destroy();
    this.disposed = true;
  }
}
