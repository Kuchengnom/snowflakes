import { FFT3D } from '../../prototype/src/sim/fft/fft3d.js';

// Direct definition, independent of the radix-2 implementation.
function dft(input, [nx, ny, nz], inverse = false) {
  const count = nx * ny * nz;
  const out = new Float64Array(2 * count);
  for (let kz = 0; kz < nz; kz++) for (let ky = 0; ky < ny; ky++) for (let kx = 0; kx < nx; kx++) {
    let re = 0, im = 0;
    for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
      const i = 2 * (x + nx * (y + ny * z));
      const a = (inverse ? 1 : -1) * 2 * Math.PI * (kx*x/nx + ky*y/ny + kz*z/nz);
      re += input[i]*Math.cos(a) - input[i+1]*Math.sin(a);
      im += input[i]*Math.sin(a) + input[i+1]*Math.cos(a);
    }
    const j = 2 * (kx + nx * (ky + ny * kz));
    const s = inverse ? 1 / count : 1;
    out[j] = re * s;
    out[j+1] = im * s;
  }
  return out;
}

function checkClose(actual, expected, tolerance, label) {
  if (actual.length !== expected.length) throw Error(label + ': length mismatch');
  let error = 0;
  for (let i = 0; i < actual.length; i++) {
    if (!Number.isFinite(actual[i])) throw Error(label + ': nonfinite value at ' + i);
    error = Math.max(error, Math.abs(actual[i] - expected[i]));
  }
  if (error > tolerance) throw Error(label + ': max error ' + error + ' > ' + tolerance);
  return error;
}

function mustThrow(fn, label) {
  try { fn(); } catch { return; }
  throw Error(label + ': expected exception');
}

async function run() {
  const report = [];
  if (!navigator.gpu) throw Error('WebGPU unavailable');
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw Error('WebGPU adapter unavailable');
  const device = await adapter.requestDevice();
  const errors = [];
  device.addEventListener('uncapturederror', e => errors.push(e.error.message));
  try {
    for (const dims of [[1,1,1], [4,8,2], [8,2,4], [1,16,2], [256,2,1], [512,2,1]]) {
      const count = dims.reduce((a,b) => a*b,1);
      const input = Float32Array.from({ length: 2*count }, (_,i) =>
        Math.sin(i*1.2345) * 0.6 + Math.cos(i*0.3456) * 0.3);
      const fft = new FFT3D(device,dims);
      const data = device.createBuffer({size: input.byteLength,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST});
      const staging = device.createBuffer({size: input.byteLength,
        usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST});
      async function transform(inverse) {
        const enc = device.createCommandEncoder();
        fft.encode(enc,data,{inverse});
        enc.copyBufferToBuffer(data,0,staging,0,input.byteLength);
        device.queue.submit([enc.finish()]);
        await staging.mapAsync(GPUMapMode.READ);
        const result = new Float32Array(staging.getMappedRange().slice(0));
        staging.unmap();
        return result;
      }
      try {
        device.queue.writeBuffer(data,0,input);
        const forward = await transform(false);
        const ef = checkClose(forward,dft(input,dims),0.002,'forward '+dims);
        const backward = await transform(true);
        const eb = checkClose(backward,input,0.00002,'round trip '+dims);
        // Test inverse independently on arbitrary complex coefficients.
        device.queue.writeBuffer(data,0,input);
        const inverse = await transform(true);
        const ei = checkClose(inverse,dft(input,dims,true),0.00002,'inverse '+dims);
        // Several encodes in one command buffer must retain their own
        // direction and axis parameters until GPU execution.
        device.queue.writeBuffer(data,0,input);
        const repeated = device.createCommandEncoder();
        for (let i=0;i<3;i++) {
          fft.encode(repeated,data);
          fft.encode(repeated,data,{inverse:true});
        }
        repeated.copyBufferToBuffer(data,0,staging,0,input.byteLength);
        device.queue.submit([repeated.finish()]);
        await staging.mapAsync(GPUMapMode.READ);
        const repeatedResult = new Float32Array(staging.getMappedRange().slice(0));
        staging.unmap();
        checkClose(repeatedResult,input,0.00005,'repeated round trip '+dims);
        report.push('PASS '+dims.join('×')+' forward='+ef.toExponential(2)+
          ' inverse='+ei.toExponential(2)+' roundtrip='+eb.toExponential(2));
        mustThrow(() => fft.encode(null,data,{inverse:'yes'}),'invalid direction');
        mustThrow(() => fft.encode(null,{size:1,usage:GPUBufferUsage.STORAGE}),'short buffer');
      } finally {
        fft.dispose();
        mustThrow(() => fft.encode(null,data),'disposed plan');
        data.destroy();
        staging.destroy();
      }
    }
    // The z axis has 65,536 lines, exceeding the guaranteed 1D dispatch
    // limit on some devices. Check the 2D dispatch layout with an impulse.
    {
      const dims = [256,256,2], count = 256*256*2;
      const fft = new FFT3D(device,dims);
      const data = device.createBuffer({size:count*8,
        usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC|GPUBufferUsage.COPY_DST});
      const staging = device.createBuffer({size:count*8,
        usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST});
      try {
        const input = new Float32Array(count*2);
        input[2*(3+256*(5+256))] = 1;
        device.queue.writeBuffer(data,0,input);
        const enc = device.createCommandEncoder();
        fft.encode(enc,data);
        enc.copyBufferToBuffer(data,0,staging,0,count*8);
        device.queue.submit([enc.finish()]);
        await staging.mapAsync(GPUMapMode.READ);
        const actual = new Float32Array(staging.getMappedRange().slice(0));
        staging.unmap();
        const expected = new Float64Array(count*2);
        for (let z=0;z<2;z++) for (let y=0;y<256;y++) for (let x=0;x<256;x++) {
          const i=2*(x+256*(y+256*z));
          const angle=-2*Math.PI*(3*x/256+5*y/256+z/2);
          expected[i]=Math.cos(angle);
          expected[i+1]=Math.sin(angle);
        }
        const err=checkClose(actual,expected,0.00002,'2D dispatch impulse');
        report.push('PASS 256×256×2 impulse, 2D dispatch max error='+err.toExponential(2));
      } finally { fft.dispose(); data.destroy(); staging.destroy(); }
    }
    for (const dims of [[3,4,4],[0,2,2],[1024,1,1],[2,2],[2,2,1.5],null])
      mustThrow(() => new FFT3D(device,dims),'invalid dimensions '+dims);
    report.push('PASS invalid dimensions, buffer, direction and disposed plan');
    await device.queue.onSubmittedWorkDone();
    if (errors.length) throw Error(errors.join('\n'));
    return report;
  } finally { device.destroy(); }
}

const output = document.querySelector('#result');
run().then(report => {
  output.textContent = report.join('\n');
  output.dataset.state = 'pass';
}).catch(error => {
  output.textContent = 'FAIL ' + error.stack;
  output.dataset.state = 'fail';
});
