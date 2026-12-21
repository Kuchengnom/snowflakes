import { GLTFExporter } from 'three/addons/GLTFExporter.js';
import { PhaseFieldSolver } from './sim/solver.js';
import { surfaceNets } from './render/surfacenets.js';
import { createScene } from './render/scene.js';
import { PRESETS, buildControls, paramsFromHash, paramsToHash } from './ui/controls.js';

const $ = (id) => document.getElementById(id);
const MESH_EVERY_FRAMES = 8;

function showError(msg) {
  const el = $('error');
  el.hidden = false;
  el.textContent = msg;
}

async function main() {
  let solver;
  try {
    solver = await PhaseFieldSolver.create();
  } catch (e) {
    showError(`${e.message} Benötigt wird ein Browser mit WebGPU, z. B. aktuelles Chrome, Edge oder Safari.`);
    return;
  }

  const view = createScene($('viewport'));
  let params = { ...PRESETS.plate.values, ...(paramsFromHash(location.hash) ?? {}) };
  let running = true;
  let frame = 0;
  let lastMeshStep = -1;

  const restart = () => {
    solver.reset(params);
    history.replaceState(null, '', paramsToHash(params));
    const ext = Math.max(params.nx, params.ny, params.nz) * params.dx;
    view.controls.target.set(0, 0, 0);
    view.camera.position.set(0, ext * 0.9, ext * 0.75);
    lastMeshStep = -1;
  };

  const ui = buildControls($('controls'), $('presets'), params, {
    onLive(key, value) {
      params[key] = value;
      if (key !== 'stepsPerFrame') {
        solver.update({ [key]: value });
        history.replaceState(null, '', paramsToHash(params));
      }
    },
    onRestart(key, value) {
      params[key] = value;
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
  $('btn-link').onclick = () => navigator.clipboard?.writeText(location.href);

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
      `Schritt ${steps}, Zeit t = ${(steps * solver.dt).toFixed(1)}\n` +
      `Eisanteil ${((100 * ice) / phi.length).toFixed(2)} %\n` +
      `Mesh ${surf.indices.length / 3} Dreiecke (${tMesh.toFixed(0)} ms)`;
  };

  const loop = () => {
    if (running && !solver.busy) solver.run(params.stepsPerFrame);
    if (frame++ % MESH_EVERY_FRAMES === 0 && solver.steps !== lastMeshStep) updateMesh();
    view.render();
    requestAnimationFrame(loop);
  };
  loop();

  // Für automatisierte Tests
  window.__snowflake = { solver, view, get params() { return params; }, updateMesh };
}

main();
