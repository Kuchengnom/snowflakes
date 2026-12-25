// Einfache Kristallansicht ohne WebGPU: vorberechneter Kristall (Study 01)
// in WebGL. Greift, wenn der Browser kein WebGPU hat (z. B. iOS vor 26),
// der Shader abgelehnt wird oder die GPU die Simulation beendet.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createScene } from './render/scene.js';

const MODEL_URL = './edition/model.glb';

export async function showFallback(reason, view) {
  document.body.classList.add('fallback');
  const box = document.getElementById('fallback');
  box.hidden = false;
  document.getElementById('fallback-reason').textContent = reason;

  view ??= createScene(document.getElementById('viewport'));
  try {
    const gltf = await new GLTFLoader().loadAsync(MODEL_URL);
    let src;
    gltf.scene.traverse((o) => { if (!src && o.isMesh) src = o; });
    if (!src) throw new Error('Modell enthält kein Mesh.');
    const g = src.geometry.clone();
    g.applyMatrix4(src.matrixWorld);
    g.computeBoundingBox();
    g.center();
    view.setGeometry(g);
    const size = g.boundingBox.getSize(new THREE.Vector3());
    const ext = Math.max(size.x, size.y, size.z);
    view.controls.target.set(0, 0, 0);
    view.camera.position.set(0, ext * 1.2, ext * 1.4);
    // Keep the entire plate visible on narrow screens until the visitor takes control.
    const distance = view.camera.position.length();
    const fit = () => {
      const canvas = view.renderer.domElement;
      if (canvas.clientWidth) {
        view.camera.position.setLength(distance * Math.max(1, canvas.clientHeight / canvas.clientWidth));
      }
    };
    fit();
    const resize = new ResizeObserver(fit);
    resize.observe(view.renderer.domElement);
    view.controls.addEventListener('start', () => resize.disconnect());
  } catch (e) {
    console.error(e);
    document.getElementById('fallback-reason').textContent =
      `${reason} Auch das vorberechnete Modell ließ sich nicht laden (${e.message}).`;
  }
  const loop = () => {
    view.render();
    requestAnimationFrame(loop);
  };
  loop();
  window.__snowflake = { view, fallback: true };
  return view;
}
