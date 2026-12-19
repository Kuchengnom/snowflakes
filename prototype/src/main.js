import { GLTFExporter } from 'three/addons/GLTFExporter.js';
import { BOUNDARY, PhaseFieldSolver } from './sim/solver.js';
import { surfaceNets } from './render/surfacenets.js';
import { createScene } from './render/scene.js';
import { DEFAULT_PRESET, PRESETS, buildControls, paramsFromHash, paramsToHash } from './ui/controls.js';

const $ = (id) => document.getElementById(id);
// Mesh-Aktualisierung: alle 8 Frames, bei großen Gittern seltener (Auslesen + Surface Nets auf der CPU)
const meshEvery = (p) => Math.max(8, Math.round((p.nx * p.ny * p.nz) / 250000));

// Links von vor der Regularisierung (ohne 'boundary' im Hash) rechnen wie damals:
// geschlossener Rand, keine Regularisierung.
const LEGACY = { boundary: BOUNDARY.closed, kA2: 1, reg: 0 };

function paramsFromLocation() {
  const h = paramsFromHash(location.hash);
  if (!h) return { ...PRESETS[DEFAULT_PRESET].values };
  const legacy = h.boundary === undefined ? LEGACY : {};
  return { ...PRESETS[DEFAULT_PRESET].values, ...legacy, ...h };
}

function showError(msg) {
  const el = $('error');
  el.hidden = false;
  el.textContent = msg;
}

// Mobil: Parameter klappen als Blatt unter dem Kristall auf
function setupPanelToggle() {
  const panel = $('panel');
  const toggle = $('btn-panel');
  toggle.addEventListener('click', () => {
    const open = panel.classList.toggle('open');
    toggle.setAttribute('aria-expanded', String(open));
  });
}

async function main() {
  setupPanelToggle();
  let solver;
  try {
    solver = await PhaseFieldSolver.create();
  } catch (e) {
    showError(`${e.message} Benötigt wird ein Browser mit WebGPU, z. B. aktuelles Chrome, Edge oder Safari.`);
    return;
  }

  const view = createScene($('viewport'));
  let params = paramsFromLocation();
  let running = true;
  let frame = 0;
  let lastMeshStep = -1;

  const restart = () => {
    ui?.markPreset(params);
    solver.reset(params);
    history.replaceState(null, '', paramsToHash(params));
    const ext = Math.max(params.nx, params.ny, params.nz) * params.dx;
    view.controls.target.set(0, 0, 0);
    view.camera.position.set(0, ext * 0.9, ext * 0.75);
    lastMeshStep = -1;
  };

  let ui;
  ui = buildControls($('controls'), $('presets'), params, {
    onLive(key, value) {
      params[key] = value;
      ui.markPreset(params);
      // u0 ist bei begrenzter Dampfmenge nur Anfangswert: Neustart
      if (key === 'u0' && params.boundary !== BOUNDARY.reservoir) {
        restart();
        return;
      }
      if (key !== 'stepsPerFrame') {
        solver.update({ [key]: value });
        history.replaceState(null, '', paramsToHash(params));
      }
    },
    onRestart(key, value) {
      params[key] = value;
      if (key === 'nx') params.ny = value;
      restart();
    },
    onPreset(id) {
      params = { ...PRESETS[id].values };
      ui.set(params);
      restart();
    },
  });

  $('btn-run').onclick = () => {
    running = !running;
    $('btn-run').textContent = running ? 'Pause' : 'Weiter';
  };
  $('btn-reset').onclick = restart;
  $('btn-png').onclick = () => {
    view.render();
    const a = document.createElement('a');
    a.href = view.renderer.domElement.toDataURL('image/png');
    a.download = `snowflake-${solver.steps}.png`;
    a.click();
  };
  $('btn-glb').onclick = () => {
    new GLTFExporter().parse(
      view.mesh,
      (glb) => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([glb], { type: 'model/gltf-binary' }));
        a.download = `snowflake-${solver.steps}.glb`;
        a.click();
      },
      (err) => showError(String(err)),
      { binary: true },
    );
  };
  $('btn-link').onclick = async () => {
    const btn = $('btn-link');
    try {
      await navigator.clipboard.writeText(location.href);
      btn.textContent = 'Kopiert';
    } catch {
      btn.textContent = 'Nicht kopiert';
    }
    setTimeout(() => { btn.textContent = 'Link kopieren'; }, 1600);
  };

  restart();

  const updateMesh = async () => {
    const steps = solver.steps;
    const phi = await solver.readPhi();
    if (!phi) return;
    let ice = 0, bad = false;
    for (let i = 0; i < phi.length; i++) {
      if (phi[i] > 0) ice++;
      else if (Number.isNaN(phi[i])) bad = true;
    }
    if (bad) {
      running = false;
      showError('Simulation numerisch instabil (NaN). Parameter ändern und neu starten.');
      return;
    }
    const t0 = performance.now();
    const surf = surfaceNets(phi, params.nx, params.ny, params.nz, params.dx);
    const tMesh = performance.now() - t0;
    view.setSurface(surf);
    lastMeshStep = steps;
    $('stats').textContent =
      `Gitter ${params.nx}×${params.ny}×${params.nz}, dx ${params.dx}, dt ${solver.dt.toFixed(4)}\n` +
      `Schritt ${steps}, Zeit t = ${solver.time.toFixed(1)} τ₀\n` +
      `Eisanteil ${((100 * ice) / phi.length).toFixed(2)} %\n` +
      `Mesh ${surf.indices.length / 3} Dreiecke (${tMesh.toFixed(0)} ms)`;
  };

  const loop = () => {
    if (running && !solver.busy) solver.run(params.stepsPerFrame);
    if (frame++ % meshEvery(params) === 0 && solver.steps !== lastMeshStep) updateMesh();
    view.render();
    requestAnimationFrame(loop);
  };
  loop();

  // Für automatisierte Tests
  window.__snowflake = { solver, view, get params() { return params; }, updateMesh };
}

main();
