import { GLTFExporter } from 'three/addons/GLTFExporter.js';
import { BOUNDARY, PhaseFieldSolver } from './sim/solver.js';
import { showFallback } from './fallback.js';
import { surfaceNets } from './render/surfacenets.js';
import { createScene } from './render/scene.js';
import { DEFAULT_PRESET, PRESETS, buildControls, paramsFromHash, paramsToHash } from './ui/controls.js';

const $ = (id) => document.getElementById(id);
// Mesh-Aktualisierung: alle 8 Frames, bei großen Gittern seltener (Auslesen + Surface Nets auf der CPU)
const meshEvery = (p) => Math.max(8, Math.round((p.nx * p.ny * p.nz) / 250000));

// Links von vor der Regularisierung (ohne 'boundary' im Hash) rechnen wie damals:
// geschlossener Rand, keine Regularisierung.
const LEGACY = { boundary: BOUNDARY.closed, kA2: 1, reg: 0 };

// Touch-Geräte (Phones, Tablets): kleineres Standardgitter und weniger Schritte
// pro GPU-Auftrag. iOS beendet das GPU-Gerät, wenn ein Auftrag zu lange läuft
// oder der Speicher knapp wird; die Seite bliebe dann stehen.
const TOUCH = matchMedia('(pointer: coarse)').matches;
const SOFT_CELLS = TOUCH ? 128 * 128 * 48 : Infinity;
const SOFT_STEPS = TOUCH ? 20 : Infinity;
// Ziel für einen GPU-Auftrag; darüber werden die Schritte pro Frame halbiert
const MAX_BATCH_MS = 150;

function paramsFromLocation() {
  const h = paramsFromHash(location.hash);
  if (!h) return { params: { ...PRESETS[DEFAULT_PRESET].values }, explicit: false };
  const legacy = h.boundary === undefined ? LEGACY : {};
  return { params: { ...PRESETS[DEFAULT_PRESET].values, ...legacy, ...h }, explicit: true };
}

// Verkleinert das Gitter, bis es in maxCells passt.
// Gibt die Originalgröße zurück, falls verkleinert wurde, sonst null.
function fitGrid(p, maxCells) {
  const orig = { nx: p.nx, ny: p.ny, nz: p.nz };
  if (p.nx * p.ny * p.nz <= maxCells) return null;
  // Erst die Fläche x-y verkleinern, die Höhe z bestimmt die Form (Plättchen, Säule)
  p.nx = p.ny = Math.max(32, Math.floor(Math.sqrt(maxCells / p.nz) / 16) * 16);
  while (p.nx * p.ny * p.nz > maxCells && p.nx > 32) p.nx = p.ny = p.nx - 16;
  while (p.nx * p.ny * p.nz > maxCells && p.nz > 16) p.nz -= 16;
  return orig;
}

function showError(msg, actions = []) {
  const el = $('error');
  el.hidden = false;
  el.replaceChildren(document.createTextNode(msg));
  if (actions.length) {
    const row = document.createElement('div');
    row.className = 'buttons';
    for (const [label, fn] of actions) {
      const b = document.createElement('button');
      b.textContent = label;
      b.onclick = fn;
      row.appendChild(b);
    }
    el.appendChild(row);
  }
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
  let view;
  let running = true;
  const fallback = (reason) => {
    running = false;
    $('error').hidden = true;
    return showFallback(reason, view);
  };
  try {
    solver = await PhaseFieldSolver.create({
      onLost(info) {
        running = false;
        showError(
          `Die GPU hat die Simulation beendet (${info.message || info.reason || 'Gerät verloren'}). ` +
          'Häufige Ursache auf iPhone und iPad: zu großes Gitter oder zu viele Schritte pro Frame.',
          [
            ['Kleineres Gitter', () => {
              const p = { ...params };
              fitGrid(p, Math.floor((p.nx * p.ny * p.nz) / 4));
              history.replaceState(null, '', paramsToHash(p));
              location.reload();
            }],
            ['Einfache Ansicht', () => fallback('Die GPU hat die Simulation beendet.')],
          ],
        );
      },
      onError(err) {
        console.error(err);
        if (err?.constructor?.name === 'GPUOutOfMemoryError') {
          running = false;
          showError('Nicht genug GPU-Speicher für dieses Gitter.', [
            ['Einfache Ansicht', () => fallback('Nicht genug GPU-Speicher.')],
          ]);
        }
      },
    });
  } catch (e) {
    console.error(e);
    fallback(e.message);
    return;
  }

  view = createScene($('viewport'));
  const loc = paramsFromLocation();
  let params = loc.params;
  let gridNote = '';
  // Gittergröße der gewählten Form vor dem Verkleinern, für die Preset-Markierung
  let requestedGrid = null;
  // Explizite Links behalten ihr Gitter, solange es technisch in den Puffer passt
  let softLimit = !loc.explicit;
  let stepsPerBatch = params.stepsPerFrame;
  let frame = 0;
  let lastMeshStep = -1;

  const applyLimits = () => {
    const soft = softLimit ? SOFT_CELLS : Infinity;
    const orig = fitGrid(params, Math.min(solver.maxCells, soft));
    requestedGrid = orig;
    gridNote = orig
      ? `Gitter für dieses Gerät verkleinert (gewählt ${orig.nx}×${orig.ny}×${orig.nz})\n`
      : '';
    // Nur Geschwindigkeit: auf Touch-Geräten immer begrenzen, der Slider kann danach erhöhen
    params.stepsPerFrame = Math.min(params.stepsPerFrame, SOFT_STEPS);
    stepsPerBatch = params.stepsPerFrame;
    ui?.set(params);
  };
  const markPreset = () => ui?.markPreset(requestedGrid ? { ...params, ...requestedGrid } : params);

  const restart = () => {
    applyLimits();
    markPreset();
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
      if (key === 'stepsPerFrame') stepsPerBatch = value;
      markPreset();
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
      // Vom Nutzer gewähltes Gitter nur an die technische Grenze anpassen
      if (key === 'nx' || key === 'nz') softLimit = false;
      restart();
    },
    onPreset(id) {
      params = { ...PRESETS[id].values };
      softLimit = true;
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
      gridNote +
      `Gitter ${params.nx}×${params.ny}×${params.nz}, dx ${params.dx}, dt ${solver.dt.toFixed(4)}\n` +
      `Schritt ${steps}, Zeit t = ${solver.time.toFixed(1)} τ₀\n` +
      `Eisanteil ${((100 * ice) / phi.length).toFixed(2)} %\n` +
      `Mesh ${surf.indices.length / 3} Dreiecke (${tMesh.toFixed(0)} ms)`;
  };

  const loop = () => {
    if (solver.lost || document.body.classList.contains('fallback')) return;
    if (running && !solver.busy) {
      const t0 = performance.now();
      solver.run(stepsPerBatch).then(() => {
        // Lange GPU-Aufträge vermeiden (Watchdog auf Mobilgeräten)
        if (performance.now() - t0 > MAX_BATCH_MS && stepsPerBatch > 1) stepsPerBatch = Math.ceil(stepsPerBatch / 2);
      });
    }
    if (frame++ % meshEvery(params) === 0 && solver.steps !== lastMeshStep) updateMesh();
    view.render();
    requestAnimationFrame(loop);
  };
  loop();

  // Für automatisierte Tests
  window.__snowflake = { solver, view, get params() { return params; }, updateMesh };
}

main();
