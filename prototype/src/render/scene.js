import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/RoomEnvironment.js';

export function createScene(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1020);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const camera = new THREE.PerspectiveCamera(40, container.clientWidth / container.clientHeight, 0.1, 2000);
  camera.position.set(0, 110, 90);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;

  const key = new THREE.DirectionalLight(0xffffff, 1.2);
  key.position.set(40, 80, 30);
  scene.add(key);

  const material = new THREE.MeshPhysicalMaterial({
    color: 0xd6ecff, roughness: 0.12, metalness: 0.0,
    transmission: 0.35, thickness: 2.0, ior: 1.31, clearcoat: 1.0, clearcoatRoughness: 0.08,
    side: THREE.DoubleSide,
  });
  const geometry = new THREE.BufferGeometry();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'snowflake';
  scene.add(mesh);

  // Container statt Fenster beobachten: Auf Mobilgeräten ändert das Parameterblatt die Höhe
  new ResizeObserver(() => {
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }).observe(container);

  return {
    renderer, scene, camera, controls, mesh,
    setSurface({ positions, indices }) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      g.setIndex(new THREE.BufferAttribute(indices, 1));
      g.computeVertexNormals();
      mesh.geometry.dispose();
      mesh.geometry = g;
    },
    setGeometry(g) {
      if (!g.attributes.normal) g.computeVertexNormals();
      mesh.geometry.dispose();
      mesh.geometry = g;
    },
    render() {
      controls.update();
      renderer.render(scene, camera);
    },
  };
}
