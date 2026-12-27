// WebGPU-Solver für das 3D-Phasenfeldmodell nach
// Demange, Zapolsky, Patte, Brunel (2017):
// "A phase field model for snow crystal growth in three dimensions",
// npj Computational Materials 3, 15. https://doi.org/10.1038/s41524-017-0015-1
//
// Abweichung vom Paper: explizites Finite-Differenzen-Verfahren statt
// semi-implizitem Fourier-Spektralverfahren. Der Dampfrand ist wahlweise
// geschlossen (Neumann) oder mit einem äußeren Dampfreservoir verbunden.

const WGSL = /* wgsl */ `
struct Params {
  nx : u32, ny : u32, nz : u32, _pad0 : u32,
  dx : f32, dt : f32, lambda : f32, D : f32,
  gamma : f32, u0 : f32, lsat : f32, exy : f32,
  ez : f32, reservoir : u32, polarRegularization : u32, _pad3 : f32,
  thetaTable : array<vec4<f32>, 65>,
};

@group(0) @binding(0) var<uniform> P : Params;
@group(0) @binding(1) var<storage, read> phiIn : array<f32>;
@group(0) @binding(2) var<storage, read> uIn : array<f32>;
@group(0) @binding(3) var<storage, read_write> phiOut : array<f32>;
@group(0) @binding(4) var<storage, read_write> uOut : array<f32>;

fn id(p : vec3<i32>) -> u32 {
  let size = vec3<i32>(i32(P.nx), i32(P.ny), i32(P.nz));
  var c = clamp(p, vec3<i32>(0), size - vec3<i32>(1));
  if (P.reservoir == 2u) {
    // Stencils request at most two cells beyond a face. Avoid integer modulo
    // in the common case while retaining wrapping for very small grids.
    if (all(size > vec3<i32>(2))) {
      let wrapped = select(p, p + size, p < vec3<i32>(0));
      c = select(wrapped, wrapped - size, wrapped >= size);
    } else {
      c = ((p % size) + size) % size;
    }
  }
  return u32(c.x) + P.nx * (u32(c.y) + P.ny * u32(c.z));
}
fn phi(p : vec3<i32>) -> f32 { return phiIn[id(p)]; }
fn uu(p : vec3<i32>) -> f32 {
  // Dirichlet reservoir: vapour at the outer boundary follows the timeline's
  // ambient reduced supersaturation. The phase field keeps no-flux boundaries.
  let outside = any(p < vec3<i32>(0)) || any(p >= vec3<i32>(i32(P.nx), i32(P.ny), i32(P.nz)));
  if (P.reservoir == 1u && outside) { return P.u0; }
  return uIn[id(p)];
}

fn axisVec(a : u32) -> vec3<i32> {
  if (a == 0u) { return vec3<i32>(1, 0, 0); }
  if (a == 1u) { return vec3<i32>(0, 1, 0); }
  return vec3<i32>(0, 0, 1);
}

// Appendix C, horizontal missing orientations. The CPU tabulates theta_m
// versus cos(2 psi). Linear interpolation uses 257 samples over [-1, 1].
fn thetaBoundary(c2 : f32) -> f32 {
  let index = clamp((c2 + 1.0) * 128.0, 0.0, 256.0);
  let lo = u32(floor(index));
  let hi = min(lo + 1u, 256u);
  let a = P.thetaTable[lo / 4u][lo % 4u];
  let b = P.thetaTable[hi / 4u][hi % 4u];
  return mix(a, b, fract(index));
}

// Oberflächenspannungs-Anisotropie A(n) = 1 + exy cos(6 theta) + ez cos(2 psi),
// direkt aus dem (nicht normierten) Gradienten p berechnet.
fn anisRaw(p : vec3<f32>) -> f32 {
  let r2 = p.x * p.x + p.y * p.y;
  let p2 = r2 + p.z * p.z;
  if (p2 < 1e-12) { return 1.0; }
  var c6 = 0.0;
  if (r2 > 1e-12) {
    let x2 = p.x * p.x;
    let y2 = p.y * p.y;
    c6 = (x2 * x2 * x2 - 15.0 * x2 * x2 * y2 + 15.0 * x2 * y2 * y2 - y2 * y2 * y2) / (r2 * r2 * r2);
  }
  let c2 = (p.z * p.z - r2) / p2;
  let raw = 1.0 + P.exy * c6 + P.ez * c2;
  if (r2 <= 1e-12 || P.exy <= 0.0) { return raw; }
  let tm = thetaBoundary(c2);
  if (tm <= 0.0) { return raw; }
  let theta = atan2(p.y, p.x);
  let folded = theta - round(theta / 1.047197551196598) * 1.047197551196598;
  if (abs(folded) >= tm) { return raw; }
  // C3/C4: match the value and angular derivative at theta_m.
  let b = 6.0 * P.exy * sin(6.0 * tm) / sin(tm);
  let a1 = 1.0 + P.exy * cos(6.0 * tm) + P.ez * c2 - b * cos(tm);
  return a1 + b * cos(folded);
}

// Experimental polar regularization, disabled by default. Multiply the
// horizontal contribution of the regularized A by sin²(psi) = (px²+py²)/|p|².
// The vertical contribution is unchanged. At the equator this equals anisRaw;
// at the poles the azimuth-dependent contribution vanishes. This modifies
// Demange et al.'s A away from the equator and is not their published model.
fn anis(p : vec3<f32>) -> f32 {
  if (P.polarRegularization == 0u) { return anisRaw(p); }
  let r2 = p.x*p.x + p.y*p.y;
  let p2 = r2 + p.z*p.z;
  if (p2 < 1e-12) { return 1.0; }
  let base = 1.0 + P.ez * (p.z*p.z-r2)/p2;
  return base + (r2/p2) * (anisRaw(p)-base);
}

// Chain rule for the experimental sin² taper. In a missing-orientation
// sector, the C2 stationarity condition gives dAraw/dc2 =
// ez*cos(theta)/cos(theta_m). This treats theta_m as the exact root of C2.
// The interpolated theta table introduces a small derivative approximation.
fn anisDerivative(p : vec3<f32>, axis : u32) -> f32 {
  let r2 = p.x*p.x + p.y*p.y;
  let p2 = r2 + p.z*p.z;
  if (p2 < 1e-12 || r2 < 1e-12) { return 0.0; }
  let c2 = (p.z*p.z-r2)/p2;
  let theta = atan2(p.y,p.x);
  let folded = theta - round(theta / 1.047197551196598) * 1.047197551196598;
  let tm = thetaBoundary(c2);
  var rawC = P.ez;
  var rawTheta = -6.0*P.exy*sin(6.0*theta);
  if (tm > 0.0 && abs(folded) < tm) {
    let b = 6.0*P.exy*sin(6.0*tm)/sin(tm);
    rawC = P.ez*cos(folded)/cos(tm);
    rawTheta = -b*sin(folded);
  }
  let raw = anisRaw(p);
  let base = 1.0+P.ez*c2;
  let w = r2/p2;
  let dC = P.ez + w*(rawC-P.ez) - 0.5*(raw-base);
  let dTheta = w*rawTheta;
  var dc = -4.0*p.z*p.z*p[axis]/(p2*p2);
  var dtheta = 0.0;
  if (axis == 0u) { dtheta = -p.y/r2; }
  if (axis == 1u) { dtheta = p.x/r2; }
  if (axis == 2u) { dc = 4.0*p.z*r2/(p2*p2); }
  return dC*dc+dTheta*dtheta;
}

// Gradient von phi auf der Fläche zwischen Zelle c und c + e_axis.
fn faceGrad(c : vec3<i32>, axis : u32) -> vec3<f32> {
  let o = axisVec(axis);
  let b = c + o;
  var g = vec3<f32>(0.0);
  for (var k = 0u; k < 3u; k++) {
    if (k == axis) {
      g[k] = (phi(b) - phi(c)) / P.dx;
    } else {
      let e = axisVec(k);
      g[k] = (phi(c + e) - phi(c - e) + phi(b + e) - phi(b - e)) / (4.0 * P.dx);
    }
  }
  return g;
}

// Komponente 'axis' des Flusses A^2 grad_Gamma(phi) + |grad phi|^2 A dA/d(grad phi)
fn faceFlux(c : vec3<i32>, axis : u32) -> f32 {
  let p = faceGrad(c, axis);
  let p2 = dot(p, p);
  if (p2 < 1e-10) { return 0.0; }
  let a = anis(p);
  var dA = 0.0;
  if (P.polarRegularization == 1u) {
    dA = anisDerivative(p, axis);
  } else {
    let h = 1e-3 * sqrt(p2);
    var e = vec3<f32>(0.0);
    e[axis] = h;
    dA = (anis(p + e) - anis(p - e)) / (2.0 * h);
  }
  var gi = p[axis];
  if (axis == 2u) { gi = gi * P.gamma; }
  return 0.5 * a * a * gi + p2 * a * dA;
}

@compute @workgroup_size(4, 4, 4)
fn step(@builtin(global_invocation_id) gid : vec3<u32>) {
  if (gid.x >= P.nx || gid.y >= P.ny || gid.z >= P.nz) { return; }
  let c = vec3<i32>(gid);
  let i = id(c);

  let f = phiIn[i];
  let u = uIn[i];

  // Zellzentrierte Größen
  let pc = vec3<f32>(
    (phi(c + vec3<i32>(1, 0, 0)) - phi(c - vec3<i32>(1, 0, 0))) / (2.0 * P.dx),
    (phi(c + vec3<i32>(0, 1, 0)) - phi(c - vec3<i32>(0, 1, 0))) / (2.0 * P.dx),
    (phi(c + vec3<i32>(0, 0, 1)) - phi(c - vec3<i32>(0, 0, 1))) / (2.0 * P.dx));
  let pl = length(pc);
  var A = 1.0;
  var B = 1.0;
  if (pl > 1e-5) {
    let n = pc / pl;
    A = anis(pc);
    // Kinetische Anisotropie B(n) = sqrt(nx^2 + ny^2 + Gamma^2 nz^2)
    B = sqrt(n.x * n.x + n.y * n.y + P.gamma * P.gamma * n.z * n.z);
  }

  // Divergenz des anisotropen Flusses, z-Richtung mit Gamma skaliert
  var div = 0.0;
  for (var a = 0u; a < 3u; a++) {
    let o = axisVec(a);
    var s = (faceFlux(c, a) - faceFlux(c - o, a)) / P.dx;
    if (a == 2u) { s = s * P.gamma; }
    div += s;
  }

  let g1 = 1.0 - f * f;
  let rhs = div + f - f * f * f + P.lambda * B * g1 * g1 * u;
  let fn1 = clamp(f + P.dt * rhs / max(A * A, 0.05), -1.0, 1.0);

  // Diffusion der Übersättigung, q(phi) = 1 - phi unterdrückt Diffusion im Eis
  var divu = 0.0;
  for (var a = 0u; a < 3u; a++) {
    let o = axisVec(a);
    let qp = 1.0 - 0.5 * (f + phi(c + o));
    let qm = 1.0 - 0.5 * (f + phi(c - o));
    var s = (qp * (uu(c + o) - u) - qm * (u - uu(c - o))) / (P.dx * P.dx);
    if (a == 2u) { s = s * P.gamma * P.gamma; }
    divu += s;
  }
  let dphidt = (fn1 - f) / P.dt;
  phiOut[i] = fn1;
  uOut[i] = u + P.dt * (P.D * divu - 0.5 * P.lsat * B * dphidt);
}
`;

// Solve C2 for the horizontal missing orientation. The first positive
// root lies between 0 and pi/6 for positive epsilon_xy. The stiffness
// threshold is 35 epsilon_xy > 1 + epsilon_z cos(2 psi).
export function horizontalBoundaries(exy, ez) {
  const table = new Float32Array(257);
  if (!(exy > 0)) return table;
  for (let i = 0; i < table.length; i++) {
    const c2 = i / 128 - 1;
    const base = 1 + ez * c2;
    if (35 * exy <= base) continue;
    let lo = 1e-8, hi = Math.PI / 6;
    for (let j = 0; j < 40; j++) {
      const t = (lo + hi) / 2;
      const residual = 6 * exy * Math.sin(6 * t) * Math.cos(t) / Math.sin(t)
        - (base + exy * Math.cos(6 * t));
      if (residual > 0) lo = t;
      else hi = t;
    }
    table[i] = (lo + hi) / 2;
  }
  return table;
}

export const LAMBDA = 3.0;
export const D_TILDE = 0.6267 * LAMBDA;

// Diffusionsbasierte Zeitschrittabschätzung; starke Anisotropie kann kleinere Schritte benötigen.
export function stableDt(dx, gamma, safety = 0.8) {
  const qmax = 2.0;
  return (safety * dx * dx) / (2.0 * qmax * D_TILDE * (2.0 + gamma * gamma));
}

export class PhaseFieldSolver {
  static async create() {
    if (!navigator.gpu) throw new Error('WebGPU wird von diesem Browser nicht unterstützt.');
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) throw new Error('Kein WebGPU-Adapter gefunden.');
    const device = await adapter.requestDevice({
      requiredLimits: {
        maxStorageBufferBindingSize: adapter.limits.maxStorageBufferBindingSize,
        maxBufferSize: adapter.limits.maxBufferSize,
      },
    });
    return new PhaseFieldSolver(device);
  }

  constructor(device) {
    this.device = device;
    const module = device.createShaderModule({ code: WGSL });
    this.pipeline = device.createComputePipeline({
      layout: 'auto',
      compute: { module, entryPoint: 'step' },
    });
    this.uniform = device.createBuffer({ size: 64 + 65 * 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    this.steps = 0;
    this.readPending = false;
    this.busy = false;
  }

  // params: { nx, ny, nz, dx, gamma, u0, lsat, exy, ez, seedRadius, seedHalfHeight }
  reset(params) {
    const d = this.device;
    this.params = { ...params };
    const { nx, ny, nz } = params;
    this.n = nx * ny * nz;
    this.fixedDt = Boolean(params.fixedDt);
    this.dt = Number.isFinite(params.dt)
      ? params.dt
      : stableDt(params.dx, this.fixedDt ? (params.maxGamma ?? 5) : params.gamma);
    const bytes = this.n * 4;
    for (const b of this.buffers ?? []) b.destroy();
    this.staging?.destroy();
    this.ambientBuffer?.destroy();
    const usage = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC;
    this.buffers = [0, 1, 2, 3].map(() => d.createBuffer({ size: bytes, usage }));
    this.staging = d.createBuffer({ size: bytes, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });

    const { phi, u } = initialState(params);
    d.queue.writeBuffer(this.buffers[0], 0, phi);
    d.queue.writeBuffer(this.buffers[1], 0, u);

    const [phiA, uA, phiB, uB] = this.buffers;
    const layout = this.pipeline.getBindGroupLayout(0);
    const mk = (pi, ui, po, uo) =>
      d.createBindGroup({
        layout,
        entries: [
          { binding: 0, resource: { buffer: this.uniform } },
          { binding: 1, resource: { buffer: pi } },
          { binding: 2, resource: { buffer: ui } },
          { binding: 3, resource: { buffer: po } },
          { binding: 4, resource: { buffer: uo } },
        ],
      });
    this.bindGroups = [mk(phiA, uA, phiB, uB), mk(phiB, uB, phiA, uA)];
    this.current = 0; // 0: Zustand liegt in A
    this.steps = 0;
    this.writeUniform();
  }

  // Ändert Parameter ohne Neustart (z. B. u0, L_sat während des Wachstums)
  update(partial) {
    Object.assign(this.params, partial);
    if (!this.fixedDt) this.dt = stableDt(this.params.dx, this.params.gamma);
    this.writeUniform();
  }

  writeUniform() {
    const p = this.params;
    const buf = new ArrayBuffer(64 + 65 * 16);
    const u32 = new Uint32Array(buf);
    const f32 = new Float32Array(buf);
    u32[0] = p.nx; u32[1] = p.ny; u32[2] = p.nz;
    f32[4] = p.dx; f32[5] = this.dt; f32[6] = LAMBDA; f32[7] = D_TILDE;
    f32[8] = p.gamma; f32[9] = p.u0; f32[10] = p.lsat; f32[11] = p.exy;
    f32[12] = p.ez;
    u32[13] = p.boundaryMode === 'reservoir' ? 1 : p.boundaryMode === 'periodic' ? 2 : 0;
    if (p.polarRegularization != null && !['none', 'sin2'].includes(p.polarRegularization)) {
      throw new Error('Unbekannte polare Regularisierung.');
    }
    u32[14] = p.polarRegularization === 'sin2' ? 1 : 0;
    if (!this.boundaries || this.boundaryExy !== p.exy || this.boundaryEz !== p.ez) {
      this.boundaries = horizontalBoundaries(p.exy, p.ez);
      this.boundaryExy = p.exy;
      this.boundaryEz = p.ez;
    }
    f32.set(this.boundaries, 16);
    this.device.queue.writeBuffer(this.uniform, 0, buf);
  }

  run(count, partial = null) {
    if (this.busy) return this.pending ?? Promise.resolve(false);
    if (partial) this.update(partial);
    const { nx, ny, nz } = this.params;
    const enc = this.device.createCommandEncoder();
    for (let s = 0; s < count; s++) {
      const pass = enc.beginComputePass();
      pass.setPipeline(this.pipeline);
      pass.setBindGroup(0, this.bindGroups[this.current]);
      pass.dispatchWorkgroups(Math.ceil(nx / 4), Math.ceil(ny / 4), Math.ceil(nz / 4));
      pass.end();
      this.current ^= 1;
    }
    this.device.queue.submit([enc.finish()]);
    this.steps += count;
    // Begrenzt die GPU-Warteschlange auf einen Block, sonst staut sich Arbeit an
    this.busy = true;
    this.pending = this.device.queue.onSubmittedWorkDone().then(() => {
      this.busy = false;
      this.pending = null;
      return true;
    });
    return this.pending;
  }

  async waitForIdle() {
    if (this.pending) await this.pending;
    if (this.readPromise) await this.readPromise;
  }

  // Liefert eine Kopie des Phasenfelds oder null, falls bereits eine Abfrage läuft.
  async readPhi() {
    if (this.readPending) return null;
    if (this.busy) await this.pending;
    this.readPending = true;
    const src = this.buffers[this.current === 0 ? 0 : 2];
    const staging = this.staging;
    const enc = this.device.createCommandEncoder();
    enc.copyBufferToBuffer(src, 0, staging, 0, this.n * 4);
    this.device.queue.submit([enc.finish()]);
    this.readPromise = (async () => {
      try {
        await staging.mapAsync(GPUMapMode.READ);
        const out = new Float32Array(staging.getMappedRange().slice(0));
        staging.unmap();
        return out;
      } finally {
        this.readPending = false;
        this.readPromise = null;
      }
    })();
    return this.readPromise;
  }
}

// Keim: flache Scheibe mit Radius R und halber Höhe H (in Gittereinheiten),
// glattes Interface phi = -tanh(d / sqrt(2)), umgeben von Dampf mit u = u0.
export function initialState({ nx, ny, nz, dx, u0, seedRadius = 8, seedHalfHeight = 3 }) {
  const n = nx * ny * nz;
  const phi = new Float32Array(n);
  const u = new Float32Array(n).fill(u0);
  const cx = (nx - 1) / 2, cy = (ny - 1) / 2, cz = (nz - 1) / 2;
  const R = seedRadius * dx, H = seedHalfHeight * dx;
  let i = 0;
  for (let z = 0; z < nz; z++)
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++, i++) {
        const r = Math.hypot(x - cx, y - cy) * dx;
        const dz = Math.abs(z - cz) * dx;
        const d = Math.max(r - R, dz - H);
        phi[i] = -Math.tanh(d / Math.SQRT2);
      }
  return { phi, u };
}
