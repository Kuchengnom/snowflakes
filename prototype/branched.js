import * as THREE from 'three';
import {OrbitControls} from 'three/addons/OrbitControls.js';

const stage = document.getElementById('stage');
const status = document.getElementById('status');
const defaults = {alpha:1, beta:0.5, gamma:0.0001, steps:1100};
const inputs = Object.fromEntries(Object.keys(defaults).map(key => [key, document.getElementById(key)]));
const renderer = new THREE.WebGLRenderer({antialias:true, alpha:true});
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
stage.append(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 3000);
camera.position.set(45, -65, 175);
camera.up.set(0, 0, 1);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = false;
controls.addEventListener('change', render);
scene.add(new THREE.AmbientLight(0xc0ddff, 1.8));
const light = new THREE.DirectionalLight(0xffffff, 2.4);
light.position.set(35, -45, 80);
scene.add(light);
const rim = new THREE.DirectionalLight(0x75baff, 1.2);
rim.position.set(-30, 20, -40);
scene.add(rim);
const material = new THREE.MeshStandardMaterial({color:0xbde9ff, roughness:0.32, metalness:0.12, side:THREE.DoubleSide});
const crystal = new THREE.Mesh(new THREE.BufferGeometry(), material);
scene.add(crystal);
function render() { renderer.render(scene, camera); }
function resize() {
  const {clientWidth:w, clientHeight:h} = stage;
  if (!w || !h) return;
  camera.aspect = w/h;
  camera.updateProjectionMatrix();
  renderer.setSize(w,h);
  render();
}
new ResizeObserver(resize).observe(stage);
resize();

let worker, timer, cameraMoved = false;
controls.addEventListener('start', () => { cameraMoved = true; });
function values() {
  const params = {};
  for (const [key, input] of Object.entries(inputs)) {
    params[key] = Number(input.value);
    document.getElementById(key+'-value').textContent = input.value;
  }
  return params;
}
function compute() {
  clearTimeout(timer);
  worker?.terminate();
  const params = values();
  status.textContent = 'Zellmodell wird berechnet …';
  worker = new Worker(new URL('./branched-worker.js', import.meta.url), {type:'module'});
  worker.onmessage = ({data}) => {
    worker.terminate();
    if (data.error) { status.textContent = 'Fehler: '+data.error; return; }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(data.vertices, 3));
    geometry.setIndex(new THREE.BufferAttribute(data.triangles, 1));
    geometry.computeVertexNormals();
    crystal.geometry.dispose();
    crystal.geometry = geometry;
    if (!cameraMoved) {
      geometry.computeBoundingSphere();
      const radius = geometry.boundingSphere.radius;
      camera.position.set(0.25, -0.36, 1).normalize().multiplyScalar(
        radius * 3.2 / Math.min(1, camera.aspect)
      );
      controls.target.set(0, 0, 0);
      controls.update();
    }
    render();
    status.textContent = data.steps+' Schritte · '+data.count+' Eiszellen · '+(data.contact ? 'Rechenrand erreicht' : 'Rechenrand frei');
  };
  worker.onerror = event => { status.textContent = 'Berechnung fehlgeschlagen: '+event.message; worker.terminate(); };
  worker.postMessage(params);
}
for (const input of Object.values(inputs)) input.addEventListener('input', () => {
  values();
  clearTimeout(timer);
  timer = setTimeout(compute, 250);
});
document.getElementById('reset').addEventListener('click', () => {
  for (const [key,input] of Object.entries(inputs)) input.value = defaults[key];
  compute();
});
compute();
