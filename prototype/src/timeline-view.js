import { PhaseFieldSolver } from './sim/solver.js';
import { TimelineGrowth, TIMELINE_CONFIG } from './sim/timeline.js';
import { surfaceNets } from './render/surfacenets.js';
import { createScene } from './render/scene.js';

const editor = window.snowflakeTimeline;
const container = document.getElementById('gpu-stage');
const status = document.getElementById('growth-status');
let solver, growth, view;
let active = false;
let generation = 0;
let revision = -1;
let desired;
let keyTimes;
let failed = false;
let cameraAdjustedByUser = false;

const download = document.getElementById('download-model');
const bundle = document.getElementById('download-bundle');
const modelInfo = document.getElementById('model-info');
function modelState(message, ready = false) {
  download.disabled = bundle.disabled = !ready;
  modelInfo.textContent = message;
}

function downloadBlob(blob, filename) {
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function snapshotMesh() {
  const snapshot = view.mesh.clone();
  snapshot.geometry = view.mesh.geometry.clone();
  return snapshot;
}

async function exportGLB(snapshot) {
  const {GLTFExporter} = await import('three/addons/GLTFExporter.js');
  const buffer = await new GLTFExporter().parseAsync(snapshot, {binary:true});
  return new Blob([buffer], {type:'model/gltf-binary'});
}

download.onclick = async () => {
  const token = generation;
  const snapshot = snapshotMesh();
  const filename = 'snowflake-' + desired.presetId + '-' + growth.time + 'pct.glb';
  modelState('GLB wird erstellt …');
  try {
    downloadBlob(await exportGLB(snapshot), filename);
    if (token === generation) modelState('Download gestartet.', true);
  } catch (error) {
    if (token === generation) modelState('Export fehlgeschlagen. ' + error.message, true);
  } finally {
    snapshot.geometry.dispose();
  }
};

bundle.onclick = async () => {
  const token = generation;
  const snapshot = snapshotMesh();
  const recipe = {...editor.recipe(), time:growth.time};
  const viewInfo = {
    cameraPosition:view.camera.position.toArray(),
    cameraTarget:view.controls.target.toArray(),
    verticalFov:view.camera.fov,
    width:view.renderer.domElement.width, height:view.renderer.domElement.height
  };
  const name = document.getElementById('recipe-name').value.trim() || 'Schneeflocke';
  const filename = 'snowflake-' + recipe.presetId + '-' + growth.time + 'pct.zip';
  modelState('ZIP wird erstellt …');
  try {
    // Capture the same camera and mesh before any asynchronous work.
    view.render();
    const png = await new Promise((resolve, reject) => {
      view.renderer.domElement.toBlob(blob => blob ? resolve(blob) : reject(new Error('Bild konnte nicht erstellt werden.')), 'image/png');
    });
    const model = await exportGLB(snapshot);
    const {makeArchive, sha256} = await import('../timeline-archive.js');
    const json = value => new Blob([JSON.stringify(value, null, 2) + '\n'], {type:'application/json'});
    const metadata = {
      name, symbol:'SNOW', description:'Snowflakes · Wachstumstimeline',
      image:'image.png', animation_url:'model.glb',
      properties: {files:[{uri:'image.png',type:'image/png'}, {uri:'model.glb',type:'model/gltf-binary'}]}
    };
    const files = [
      ['image.png', png], ['model.glb', model], ['timeline.json', json(recipe)],
      ['metadata.json', json(metadata)]
    ];
    const hashes = {};
    for (const [path, blob] of files) hashes[path] = await sha256(blob);
    files.push(['manifest.json', json({
      format:'snowflakes-preview-v1', sha256:hashes,
      view:viewInfo
    })]);
    files.push(['PUBLISH.txt', new Blob([
      'Preview bundle. Upload image.png and model.glb to durable storage. Replace the relative URIs in metadata.json with the published URIs, upload that JSON and use its URI when minting. The manifest covers the original local files; editing metadata changes its hash. No mint was performed.\n'
    ], {type:'text/plain'})]);
    downloadBlob(await makeArchive(files), filename);
    if (token === generation) modelState('ZIP-Download gestartet.', true);
  } catch (error) {
    if (token === generation) modelState('Export fehlgeschlagen. ' + error.message, true);
  } finally {
    snapshot.geometry.dispose();
  }
};

async function initialize() {
  solver = await PhaseFieldSolver.create();
  growth = new TimelineGrowth(solver);
  view = createScene(container);
  view.camera.position.set(17, 9, 24);
  view.controls.enableDamping = false;
  view.controls.addEventListener('start', () => { cameraAdjustedByUser = true; });
  view.controls.addEventListener('change', () => view.renderer.render(view.scene, view.camera));
  new ResizeObserver(() => {
    if (!container.clientWidth || !container.clientHeight) return;
    view.camera.aspect = container.clientWidth / container.clientHeight;
    view.camera.updateProjectionMatrix();
    view.renderer.setSize(container.clientWidth, container.clientHeight);
    view.render();
  }).observe(container);
  solver.device.lost.then(info => fail(new Error(info.message || 'GPU-Verbindung verloren.')));
}

function fail(error) {
  failed = true;
  modelState('Kein Modell verfügbar. ' + error.message);
  editor.stop();
  status.textContent = 'Simulation angehalten. ' + error.message + ' · Schema unter Ansicht verfügbar.';
}

async function displaySurface(token) {
  const phi = await solver.readPhi();
  if (generation !== token || !phi) return false;
  if (!phi.every(Number.isFinite)) throw new Error('Das Phasenfeld enthält ungültige Werte.');
  const {nx, ny, nz, dx} = growth.params;
  // Surface Nets closes the mesh outside the grid. Flag ice on a box face so
  // that this artificial closure cannot be mistaken for a crystal surface.
  let boundaryContact = false;
  for (let z = 0; z < nz && !boundaryContact; z++) {
    for (let y = 0; y < ny && !boundaryContact; y++) {
      for (let x = 0; x < nx; x++) {
        if ((x === 0 || x === nx - 1 || y === 0 || y === ny - 1 || z === 0 || z === nz - 1)
            && phi[x + nx * (y + ny * z)] > 0) {
          boundaryContact = true;
          break;
        }
      }
    }
  }
  container.dataset.boundaryContact = String(boundaryContact);
  const surface = surfaceNets(phi, nx, ny, nz, dx);
  view.setSurface(surface);
  // Keep the entire specimen in view as its simulated extent grows.
  if (surface.positions.length && !cameraAdjustedByUser) {
    view.mesh.geometry.computeBoundingSphere();
    const radius = view.mesh.geometry.boundingSphere.radius;
    const distance = Math.max(12, radius * 3.9 / Math.min(1, view.camera.aspect));
    view.camera.position.setLength(distance);
  }
  view.render();
  container.dataset.time = String(growth.time);
  container.dataset.triangles = String(surface.indices.length / 3);
  return true;
}

async function pump() {
  if (active || failed) return;
  active = true;
  try {
    if (!growth) await initialize();
    while (desired.mode === 'gpu' && !failed) {
      const token = generation;
      const {playing, time, presetId, revision: requestedRevision} = desired;
      const stepsPerPercent = TIMELINE_CONFIG.steps / 100;
      const goal = playing ? 100 : Math.floor(time * stepsPerPercent + 1e-8) / stepsPerPercent;
      if (revision !== desired.revision || growth.time > goal || (desired.restart && growth.time > 0)) {
        await growth.reset(presetId, editor.sample, document.getElementById('vapour-boundary').value);
        keyTimes = [...new Set(Object.values(editor.tracks).flat().map(k => k.time))].sort((a,b) => a-b);
        revision = requestedRevision;
        if (token !== generation) continue;
        desired.restart = false;
        if (!await displaySurface(token)) continue;
      }
      if (growth.time < goal) {
        const before = growth.time;
        await growth.advance(goal, editor.sample, keyTimes);
        if (token !== generation) continue;
        if (growth.time <= before) break;
      }
      if (!await displaySurface(token)) continue;
      const actual = growth.time;
      if (playing) editor.frameDone(actual);
      if (container.dataset.boundaryContact === 'true') {
        editor.stop();
        editor.frameDone(actual);
        status.textContent = 'Gitterrand erreicht bei ' + actual.toFixed(1) + ' % · Oberfläche dort künstlich geschlossen. Früheren Zeitpunkt wählen.';
        modelState('Gitterrand erreicht: Das Modell ist am Rand abgeschnitten.', true);
        break;
      }
      status.textContent = 'WebGPU · Wachstum ' + actual.toFixed(1) + ' %' +
        (!playing && actual < goal ? ' von ' + goal.toFixed(1) + ' %' : '') +
        ' · Ziehen zum Drehen';
      if (actual >= goal) {
        if (view.mesh.geometry.index.count) modelState('', true);
        else modelState('Zu diesem Zeitpunkt ist kein Kristall vorhanden.');
        break;
      }
      await new Promise(resolve => requestAnimationFrame(resolve));
    }
  } catch (error) {
    fail(error);
  } finally {
    active = false;
  }
}

function request(state) {
  desired = {...state, restart: state.reason === 'playback' && state.playing && state.time === 0};
  generation++;
  modelState(failed ? 'WebGPU nicht verfügbar.' : 'Das Modell wird berechnet …');
  container.hidden = state.mode !== 'gpu';
  if (state.mode === 'weather') return;
  if (state.mode !== 'gpu') {
    status.textContent = 'Schematische Wachstumsvorschau';
    return;
  }
  if (failed) {
    status.textContent = 'WebGPU nicht verfügbar. Zum erneuten Verbinden Seite neu laden.';
    editor.stop();
    return;
  }
  status.textContent = 'WebGPU · Berechnung …';
  void pump();
}
window.addEventListener('growth-request', e => request(e.detail));
request(editor.state);
