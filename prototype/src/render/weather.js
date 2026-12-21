import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/RoomEnvironment.js';

const impact = 0.78;
const radius = 0.39;
const clamp = THREE.MathUtils.clamp;

// All motion is a function of model time, including the snow kicked up on contact.
export function createWeather(container) {
  const renderer = new THREE.WebGLRenderer({antialias: true});
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  container.append(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, .05, 100);
  camera.position.set(0, 2.95, 10);
  camera.lookAt(0, 1.94, 0);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  scene.environment = pmrem.fromScene(room, .025).texture;
  room.dispose();
  pmrem.dispose();
  scene.fog = new THREE.FogExp2(0x9dbbd2, .035);

  const uniforms = {
    time: {value: 0},
    moisture: {value: 0},
    aspect: {value: 1},
  };
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms,
    depthWrite: false,
    depthTest: false,
    vertexShader: `
      varying vec2 coord;
      void main() {
        coord = uv;
        gl_Position = vec4(position.xy, 1., 1.);
      }`,
    fragmentShader: `
      varying vec2 coord;
      uniform float moisture, time, aspect;
      float hash(vec2 p) {
        vec3 q = fract(vec3(p.xyx) * vec3(.1031,.1030,.0973));
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                   mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y);
      }
      float cloud(vec2 p) {
        float a = .5, n = 0.;
        for(int i=0;i<5;i++) {
          n += a*noise(p);
          p = mat2(1.7,1.1,-1.1,1.7)*p + 7.;
          a *= .5;
        }
        return n;
      }
      void main() {
        vec2 p = vec2((coord.x-.5)*aspect, coord.y);
        vec3 sky = mix(vec3(.32,.54,.72),vec3(.012,.036,.083),smoothstep(.20,1.,p.y));
        for(int i=0;i<3;i++) {
          float layer = float(i);
          float ridge = .37 + .34*cloud(vec2(p.x*2.7+layer*13., 7.3)) - layer*.065;
          ridge += .145*abs(sin(p.x*3.+layer*.6));
          vec3 rock = mix(vec3(.20,.36,.51),vec3(.035,.106,.176),layer*.42);
          sky = mix(sky,rock,1.-smoothstep(ridge-.006,ridge+.006,p.y));
        }
        // Layered treeline at the far edge of the snowfield.
        for(int i=0;i<2;i++) {
          float layer = float(i);
          float lane = p.x * (32.-layer*11.)+layer*7.;
          float seed = hash(vec2(floor(lane),layer));
          float base = .51 - layer*.054 + .05*sin(3.*p.x+layer);
          float height = .052 + .14*seed;
          float y = (p.y-base)/height;
          float x = abs(fract(lane)-.5);
          float branches = .45*(1.-y)*(.67+.33*fract(y*8.+seed));
          float fir = (1.-smoothstep(branches,branches+.08,x))*step(0.,y)*step(y,1.);
          sky = mix(sky,vec3(.044,.109,.17),fir*(.53+.22*layer));
        }
        float mist = cloud(p*vec2(2.4,6.)+vec2(time*.67,1.5));
        float veil = (.04+moisture*1.07)*smoothstep(.12,.79,mist)*(1.-smoothstep(.43,1.,p.y));
        sky = mix(sky,vec3(.67,.827,.91),veil);
        sky += vec3(.03,.055,.07)*mist;
        gl_FragColor = vec4(sky,1.);
        #include <colorspace_fragment>
      }`,
  }));
  backdrop.frustumCulled = false;
  backdrop.renderOrder = -10;
  scene.add(backdrop);

  // The impact site is flat at y=0. Surrounding drifts rise towards the horizon.
  function snowHeight(x, z) {
    const distance = Math.hypot(x, z);
    const relief = .14*Math.sin(x*1.3+z*.55) + .09*Math.cos(z*1.5-x*.25)
      + .025*Math.sin(x*3.1+z*2.7) + .009*Math.sin(13*x)*Math.cos(11*z);
    return THREE.MathUtils.smoothstep(distance,.55,2.7) * (relief + Math.max(0,-z)*.055);
  }
  const ground = new THREE.PlaneGeometry(42, 29, 300, 240);
  ground.rotateX(-Math.PI/2);
  ground.translate(0,0,-7);
  const vertices = ground.attributes.position;
  for (let i=0; i<vertices.count; i++) {
    vertices.setY(i, snowHeight(vertices.getX(i), vertices.getZ(i)));
  }
  ground.computeVertexNormals();
  const snowMaterial = new THREE.MeshStandardMaterial({color:0xa8cde7, roughness:.92});
  snowMaterial.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00583))));
      diffuseColor.rgb *= .90 + grain*.14 + .5*step(.987,grain);
    `);
  };
  const snow = new THREE.Mesh(ground, snowMaterial);
  scene.add(snow);
  scene.add(new THREE.HemisphereLight(0xc9e6ff,0x45719b,1.1));
  const sun = new THREE.DirectionalLight(0xfff6e1,2.4);
  sun.position.set(-6,3,-3);
  scene.add(sun);

  const water = new THREE.MeshPhysicalMaterial({
    color:0x84cded, roughness:.055, transmission:.74, ior:1.333,
    thickness:.82, clearcoat:1, envMapIntensity:1.6, fog:false,
  });
  const drop = new THREE.Mesh(new THREE.SphereGeometry(radius,64,48),water);
  scene.add(drop);

  const soft = document.createElement('canvas');
  soft.width = soft.height = 96;
  const brush = soft.getContext('2d');
  const fade = brush.createRadialGradient(48,48,0,48,48,48);
  fade.addColorStop(0,'white');
  fade.addColorStop(.38,'rgba(255,255,255,.62)');
  fade.addColorStop(1,'rgba(255,255,255,0)');
  brush.fillStyle = fade;
  brush.fillRect(0,0,96,96);
  const texture = new THREE.CanvasTexture(soft);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1,1),
    new THREE.MeshBasicMaterial({map:texture, color:0x164464, transparent:true, depthWrite:false}));
  shadow.rotation.x = -Math.PI/2;
  shadow.position.y = .008;
  scene.add(shadow);

  // Seed the flakes once. Scrubbing back restores the same snow and impact spray.
  let seed = 824;
  function random() {
    seed = seed * 16807 % 2147483647;
    return seed / 2147483647;
  }
  const flakes = Array.from({length:620}, () => ({
    x:(random()-.5)*32, y:random()*9, z:random()*16-12, speed:2+random()*5,
  }));
  const points = new THREE.BufferGeometry();
  const positions = new THREE.BufferAttribute(new Float32Array(flakes.length*3),3);
  points.setAttribute('position',positions);
  const snowfall = new THREE.Points(points,new THREE.PointsMaterial({
    color:0xe6f8ff,map:texture,transparent:true,opacity:.68,size:.072,depthWrite:false,
  }));
  snowfall.frustumCulled = false;
  scene.add(snowfall);
  const grainMaterial = new THREE.MeshStandardMaterial({color:0xffffff,roughness:.7});
  const grains = Array.from({length:54}, () => {
    const angle = random()*Math.PI*2;
    const grain = new THREE.Mesh(new THREE.IcosahedronGeometry(.018+random()*.036),
      grainMaterial);
    scene.add(grain);
    return {grain, angle, reach:.26+random()*.85, height:.13+random()*.66, duration:.09+random()*.11};
  });

  function draw(percent, u) {
    const t = clamp(percent / 100,0,1);
    const moisture = clamp((u-.1)/.9,0,1);
    uniforms.time.value = t;
    uniforms.moisture.value = moisture;
    scene.fog.density = .009 + moisture*.036;
    const fall = Math.min(1,t/impact);
    const since = Math.max(0,t-impact);
    const compression = 1-Math.exp(-since*55);
    const stretch = .08*fall*fall;
    const vertical = (1+stretch)*(1-.80*compression);
    const spread = 1/Math.sqrt(1+stretch)+.54*compression;
    drop.scale.set(spread,vertical,spread);
    const clearance = 4.12*(1-fall*fall);
    drop.position.y = clearance + radius*vertical - .047*compression;
    shadow.material.opacity = .13 + .47*Math.exp(-clearance*2);
    shadow.scale.setScalar(1.02 + clearance*.34 + .55*compression);
    for(const {grain,angle,reach,height,duration} of grains) {
      const age = since/duration;
      grain.visible = age>0 && age<1;
      if (!grain.visible) continue;
      const r = .23 + reach*age;
      grain.position.set(Math.cos(angle)*r,4*height*age*(1-age),Math.sin(angle)*r);
      grain.scale.setScalar(1-age*age);
    }
    flakes.forEach(({x,y,z,speed},i) => {
      const altitude = (y+9-t*speed)%9;
      positions.setXYZ(i,x+.46*Math.sin(t*5+z),altitude,z);
    });
    positions.needsUpdate = true;
    renderer.render(scene,camera);
  }

  function resize() {
    const {clientWidth:w,clientHeight:h} = container;
    if (!w || !h) return;
    camera.aspect = uniforms.aspect.value = w/h;
    camera.updateProjectionMatrix();
    renderer.setSize(w,h,false);
  }
  resize();
  return {draw,resize};
}
