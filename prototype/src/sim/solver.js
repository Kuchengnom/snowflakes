// WebGPU-Solver für das 3D-Phasenfeldmodell nach
// Demange, Zapolsky, Patte, Brunel (2017):
// "A phase field model for snow crystal growth in three dimensions",
// npj Computational Materials 3, 15. https://doi.org/10.1038/s41524-017-0015-1
//
// Abweichung vom Paper: explizites Finite-Differenzen-Verfahren statt
// semi-implizitem Fourier-Spektralverfahren. Ränder wählbar: periodisch wie im
// Paper, geschlossen (ohne Fluss) oder Reservoir mit fester Übersättigung u0.
// Anisotropie-Regularisierung nach Supplementary Material 2 des Papers
// (siehe anisotropy.js).

import { TABLE_N, thetaMTable, stiffnessFactor } from './anisotropy.js';

export const BOUNDARY = { closed: 0, periodic: 1, reservoir: 2 };

const WGSL = /* wgsl */ `
const PI = 3.14159265358979;
const TABLE_N = ${TABLE_N}u;

struct Params {
  nx : u32, ny : u32, nz : u32, boundary : u32,
  dx : f32, dt : f32, lambda : f32, D : f32,
  gamma : f32, u0 : f32, lsat : f32, exy : f32,
  ez : f32, kA2 : f32, reg : f32, _pad : f32,
};

@group(0) @binding(0) var<uniform> P : Params;
@group(0) @binding(1) var<storage, read> phiIn : array<f32>;
@group(0) @binding(2) var<storage, read> uIn : array<f32>;
@group(0) @binding(3) var<storage, read_write> phiOut : array<f32>;
@group(0) @binding(4) var<storage, read_write> uOut : array<f32>;
// theta_m(phi) auf [0, pi/2], Startwerte für die Newton-Verfeinerung
@group(0) @binding(5) var<storage, read> thetaTab : array<f32>;

fn dims() -> vec3<i32> { return vec3<i32>(i32(P.nx), i32(P.ny), i32(P.nz)); }

// Randbehandlung: 0 geschlossen (Neumann), 1 periodisch, 2 Reservoir (Neumann für phi)
fn id(p : vec3<i32>) -> u32 {
  let n = dims();
  var c : vec3<i32>;
  if (P.boundary == 1u) {
    c = ((p % n) + n) % n;
  } else {
    c = clamp(p, vec3<i32>(0), n - vec3<i32>(1));
  }
  return u32(c.x) + P.nx * (u32(c.y) + P.ny * u32(c.z));
}
fn phi(p : vec3<i32>) -> f32 { return phiIn[id(p)]; }
fn uu(p : vec3<i32>) -> f32 {
  if (P.boundary == 2u && (any(p < vec3<i32>(0)) || any(p >= dims()))) { return P.u0; }
  return uIn[id(p)];
}

fn axisVec(a : u32) -> vec3<i32> {
  if (a == 0u) { return vec3<i32>(1, 0, 0); }
  if (a == 1u) { return vec3<i32>(0, 1, 0); }
  return vec3<i32>(0, 0, 1);
}

// theta_m(phi), Supplement Gl. 2: Tabellenwert plus zwei Newton-Schritte
fn thetaM(fr : f32) -> f32 {
  let c = 1.0 + P.ez * cos(2.0 * fr);
  if (P.exy <= c / 35.0) { return 0.0; }
  let s = fr / (0.5 * PI) * f32(TABLE_N - 1u);
  let i = min(u32(floor(s)), TABLE_N - 2u);
  let w = s - f32(i);
  var t = max(mix(thetaTab[i], thetaTab[i + 1u], w), 1e-3);
  for (var k = 0; k < 2; k++) {
    let s6 = sin(6.0 * t);
    let c6 = cos(6.0 * t);
    let ct = cos(t) / sin(t);
    let f = 6.0 * P.exy * s6 * ct - c - P.exy * c6;
    let df = 6.0 * P.exy * (6.0 * c6 * ct - s6 * ct * ct);
    t = clamp(t - f / df, 1e-4, PI / 6.0);
  }
  return t;
}

// phi_m(theta), Supplement Gl. 2, geschlossene Lösung
fn phiM(at : f32) -> f32 {
  let c = 1.0 + P.exy * cos(6.0 * at);
  if (P.ez <= c / 3.0) { return 0.0; }
  return acos(sqrt((c - P.ez) / (2.0 * P.ez)));
}

// Oberflächenspannungs-Anisotropie A(n) = 1 + exy cos(6 theta) + ez cos(2 phi)
// aus dem (nicht normierten) Gradienten p, mit Regularisierung nach
// Supplementary Material 2 (Gl. 3, 4) für fehlende Orientierungen.
fn anis(p : vec3<f32>) -> f32 {
  let r2 = p.x * p.x + p.y * p.y;
  let p2 = r2 + p.z * p.z;
  if (p2 < 1e-12) { return 1.0; }
  // Reduzierte Winkel: at = |theta| in [0, pi/6], fr = phi in [0, pi/2]
  let th = atan2(p.y, p.x);
  let sec = PI / 3.0;
  let at = abs(th - round(th / sec) * sec);
  let ph = atan2(sqrt(r2), p.z);
  let fr = min(ph, PI - ph);
  let base = 1.0 + P.exy * cos(6.0 * at) + P.ez * cos(2.0 * fr);
  if (P.reg < 0.5) { return base; }
  let tm = thetaM(fr);
  let pm = phiM(at);
  let inT = tm > 1e-4 && at < tm;
  let inP = pm > 1e-4 && fr < pm;
  if (!inT && !inP) { return base; }
  var aT = 0.0;
  var aP = 0.0;
  if (inT) {
    let B1 = 6.0 * P.exy * sin(6.0 * tm) / sin(tm);
    let A1 = 1.0 + P.exy * cos(6.0 * tm) + P.ez * cos(2.0 * fr) - B1 * cos(tm);
    aT = A1 + B1 * cos(at);
  }
  if (inP) {
    let B2 = 2.0 * P.ez * sin(2.0 * pm) / sin(pm);
    let A2 = 1.0 + P.exy * cos(6.0 * at) + P.ez * cos(2.0 * pm) - B2 * cos(pm);
    aP = A2 + B2 * cos(fr);
  }
  if (inT && !inP) { return aT; }
  if (inP && !inT) { return aP; }
  let dt = tm - at;
  let dp = pm - fr;
  let alpha = dt / max(sqrt(dt * dt + dp * dp), 1e-12);
  return alpha * aT + (1.0 - alpha) * aP;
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

// Komponente 'axis' des Flusses in Gl. 1:
//   |grad phi|^2 A dA/d(grad phi) + kA2 A^2 grad_Gamma phi
// kA2 = 1: variationelle Form (Karma-Rappel), aus F = int 1/2 A^2 |grad phi|^2.
// kA2 = 1/2: Gl. 1 wie im Paper gedruckt, 1/2 vor der ganzen Klammer.
// Begründung in docs/model.md.
fn faceFlux(c : vec3<i32>, axis : u32) -> f32 {
  let p = faceGrad(c, axis);
  let p2 = dot(p, p);
  if (p2 < 1e-10) { return 0.0; }
  let a = anis(p);
  let h = 1e-3 * sqrt(p2);
  var e = vec3<f32>(0.0);
  e[axis] = h;
  let dA = (anis(p + e) - anis(p - e)) / (2.0 * h);
  var gi = p[axis];
  if (axis == 2u) { gi = gi * P.gamma; }
  return P.kA2 * a * a * gi + p2 * a * dA;
}

@compute @workgroup_size(4, 4, 4)
fn main(@builtin(global_invocation_id) gid : vec3<u32>) {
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

export const LAMBDA = 3.0;
export const D_TILDE = 0.6267 * LAMBDA;

// Standardwerte für Parameter, die ältere Links nicht enthalten
export const DEFAULTS = { boundary: BOUNDARY.periodic, kA2: 1, reg: 1 };

// Stabiler expliziter Zeitschritt. Zwei Grenzen:
// 1. Diffusion von u: D q(phi) mit q <= 2, z-Richtung mit Gamma^2 gewichtet.
// 2. Phasenfeld: effektiver Diffusionskoeffizient bis Steifigkeit / A
//    (stiffnessFactor), ebenfalls mit Gamma^2 in z. Gemessen an der
//    unregularisierten Anisotropie: Die Regularisierung senkt die Steifigkeit
//    nur in den fehlenden Sektoren; ihre Knicke an Sektorgrenzen und -ecken
//    ergäben sonst unnötig kleine Schritte.
export function stableDt(p) {
  const g2 = 2.0 + p.gamma * p.gamma;
  const qmax = 2.0;
  const dtU = (0.8 * p.dx * p.dx) / (2.0 * qmax * D_TILDE * g2);
  const k = stiffnessFactor(p.exy, p.ez, null, p.kA2);
  const dtPhi = (0.8 * p.dx * p.dx) / (2.0 * k * g2);
  return Math.min(dtU, dtPhi);
}

function withDefaults(params) {
  const p = { ...DEFAULTS, ...params };
  for (const k of Object.keys(DEFAULTS)) if (!Number.isFinite(p[k])) p[k] = DEFAULTS[k];
  return p;
}

// Fehler beim Start mit Kennung, damit die Oberfläche passend reagieren kann:
// 'no-webgpu' (Browser ohne WebGPU, z. B. iOS vor 26), 'no-adapter', 'device',
// 'shader' (WGSL vom Browser abgelehnt).
export class GpuError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

// Speicherbedarf pro Gitterzelle: 4 Zustandspuffer + 1 Staging-Puffer, je f32
export const BYTES_PER_CELL = 5 * 4;

export class PhaseFieldSolver {
  // onLost(info): GPU-Gerät verloren (Speicherdruck, Watchdog, Hintergrund-Tab).
  // onError(error): unerwarteter Validierungs- oder Speicherfehler der GPU.
  static async create({ onLost, onError } = {}) {
    if (!navigator.gpu) throw new GpuError('no-webgpu', 'WebGPU wird von diesem Browser nicht unterstützt.');
    let adapter;
    try {
      adapter = await navigator.gpu.requestAdapter();
    } catch (e) {
      throw new GpuError('no-adapter', `Kein WebGPU-Adapter verfügbar (${e.message}).`);
    }
    if (!adapter) throw new GpuError('no-adapter', 'Kein WebGPU-Adapter gefunden.');
    let device;
    try {
      device = await adapter.requestDevice({
        requiredLimits: {
          maxStorageBufferBindingSize: adapter.limits.maxStorageBufferBindingSize,
          maxBufferSize: adapter.limits.maxBufferSize,
        },
      });
    } catch (e) {
      throw new GpuError('device', `WebGPU-Gerät konnte nicht erstellt werden (${e.message}).`);
    }
    const solver = new PhaseFieldSolver(device);
    device.lost.then((info) => {
      solver.lost = true;
      if (info.reason !== 'destroyed') onLost?.(info);
    });
    device.addEventListener?.('uncapturederror', (ev) => onError?.(ev.error));
    await solver.compile();
    return solver;
  }

  constructor(device) {
    this.device = device;
    this.uniform = device.createBuffer({ size: 64, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    this.table = device.createBuffer({ size: TABLE_N * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    this.steps = 0;
    this.readPending = false;
    this.busy = false;
    this.lost = false;
  }

  // Shader asynchron übersetzen. Safari meldet WGSL-Fehler sonst nur in der
  // Konsole, und die Seite bliebe ohne Hinweis leer.
  async compile() {
    const d = this.device;
    const module = d.createShaderModule({ code: WGSL });
    const info = await module.getCompilationInfo?.();
    const errors = (info?.messages ?? []).filter((m) => m.type === 'error');
    if (errors.length) {
      const m = errors[0];
      throw new GpuError('shader', `Shader abgelehnt (Zeile ${m.lineNum}: ${m.message}).`);
    }
    try {
      this.pipeline = await d.createComputePipelineAsync({
        layout: 'auto',
        compute: { module, entryPoint: 'main' },
      });
    } catch (e) {
      throw new GpuError('shader', `Compute-Pipeline abgelehnt (${e.message}).`);
    }
  }

  // Größte Zellenzahl, die ein einzelner Puffer dieses Geräts fasst
  get maxCells() {
    const l = this.device.limits;
    return Math.floor(Math.min(l.maxStorageBufferBindingSize, l.maxBufferSize) / 4);
  }

  // params: { nx, ny, nz, dx, gamma, u0, lsat, exy, ez, seedRadius, seedHalfHeight,
  //           boundary, kA2, reg }
  reset(params) {
    const d = this.device;
    this.params = withDefaults(params);
    params = this.params;
    const { nx, ny, nz } = params;
    this.n = nx * ny * nz;
    this.updateDerived();
    const bytes = this.n * 4;
    for (const b of this.buffers ?? []) b.destroy();
    this.staging?.destroy();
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
          { binding: 5, resource: { buffer: this.table } },
        ],
      });
    this.bindGroups = [mk(phiA, uA, phiB, uB), mk(phiB, uB, phiA, uA)];
    this.current = 0; // 0: Zustand liegt in A
    this.steps = 0;
    this.time = 0;
    this.writeUniform();
  }

  // Tabelle theta_m(phi) und Zeitschritt aus den aktuellen Parametern
  updateDerived() {
    const p = this.params;
    this.thetaTable = thetaMTable(p.exy, p.ez);
    this.device.queue.writeBuffer(this.table, 0, this.thetaTable);
    this.dt = p.dt > 0 ? p.dt : stableDt(p);
  }

  // Ändert Parameter ohne Neustart (z. B. u0 im Reservoir-Modus, L_sat)
  update(partial) {
    Object.assign(this.params, partial);
    this.updateDerived();
    this.writeUniform();
  }

  writeUniform() {
    const p = this.params;
    const buf = new ArrayBuffer(64);
    const u32 = new Uint32Array(buf);
    const f32 = new Float32Array(buf);
    u32[0] = p.nx; u32[1] = p.ny; u32[2] = p.nz; u32[3] = p.boundary;
    f32[4] = p.dx; f32[5] = this.dt; f32[6] = LAMBDA; f32[7] = D_TILDE;
    f32[8] = p.gamma; f32[9] = p.u0; f32[10] = p.lsat; f32[11] = p.exy;
    f32[12] = p.ez; f32[13] = p.kA2; f32[14] = p.reg ? 1 : 0;
    this.device.queue.writeBuffer(this.uniform, 0, buf);
  }

  run(count) {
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
    this.time += count * this.dt;
    // Begrenzt die GPU-Warteschlange auf einen Block, sonst staut sich Arbeit an
    this.busy = true;
    return this.device.queue.onSubmittedWorkDone().then(() => { this.busy = false; });
  }

  // Liefert eine Kopie des Phasenfelds oder null, falls bereits eine Abfrage läuft.
  async readPhi() { return this.readField(0); }

  // field 0: phi, 1: u
  async readField(field) {
    if (this.readPending) return null;
    this.readPending = true;
    const src = this.buffers[(this.current === 0 ? 0 : 2) + field];
    const staging = this.staging;
    const enc = this.device.createCommandEncoder();
    enc.copyBufferToBuffer(src, 0, staging, 0, this.n * 4);
    this.device.queue.submit([enc.finish()]);
    try {
      await staging.mapAsync(GPUMapMode.READ);
      const out = new Float32Array(staging.getMappedRange().slice(0));
      staging.unmap();
      return out;
    } catch (e) {
      // reset() während einer laufenden Abfrage zerstört den Staging-Puffer
      if (staging !== this.staging) return null;
      throw e;
    } finally {
      this.readPending = false;
    }
  }
}

// Keim: flache Scheibe mit Radius R und halber Höhe H (in Gittereinheiten),
// umgeben von Dampf mit u = u0. Glattes Interface im Gleichgewichtsprofil von
// kA2 phi'' + phi - phi^3 = 0, also phi = -tanh(d / sqrt(2 kA2)).
export function initialState({ nx, ny, nz, dx, u0, seedRadius = 8, seedHalfHeight = 3, kA2 = 1 }) {
  const w = Math.sqrt(2 * kA2);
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
        phi[i] = -Math.tanh(d / w);
      }
  return { phi, u };
}
