import {SpectralSolver} from '../../prototype/src/sim/spectral-gpu.js';
import {initialState} from '../../prototype/src/sim/experimental-solver.js';
import {surfaceNets} from '../../prototype/src/render/surfacenets.js';
import {createScene} from '../../prototype/src/render/scene.js';
import {measure, range} from '../phase-reference/metrics.js';

const $=id=>document.getElementById(id);
const names=['nx','ny','nz','dx','dt','gamma','u0','lsat','exy','ez','seedRadius','seedHalfHeight'];
const stage=$('stage'), status=$('status');
let stop=false, running=false, records=[], device, view;
$('stop').onclick=()=>{stop=true;};
$('run').onclick=async()=>{
  if(running) return;
  const p=Object.fromEntries(names.map(name=>[name,Number($(name).value)]));
  const times=$('times').value.split(',').map(value=>Number(value.trim()));
  if(names.some(name=>!Number.isFinite(p[name])) || p.dx<=0 || p.dt<=0 || p.gamma<=0 || p.u0<0 || p.lsat<0 || p.exy<0 ||
    !Number.isInteger(p.seedRadius) || !Number.isInteger(p.seedHalfHeight) || p.seedRadius<1 || p.seedHalfHeight<1 ||
    !times.length || times.some((t,i)=>!Number.isFinite(t)||t<=0 || (i && t<=times[i-1]) || Math.abs(Math.round(t/p.dt)*p.dt-t)>1e-8)) {
    status.textContent='Invalid settings or checkpoints.'; return;
  }
  p.spectralFilter=$('filter').checked;
  p.polarRegularization=$('polarRegularization').value;
  p.polarCap=Number($('polarCap').value);
  if(p.polarRegularization==='cap' && (!Number.isFinite(p.polarCap)||p.polarCap<=0||p.polarCap>1)) {status.textContent='Polar cap must be in (0, 1].';return;}
  const dims=[p.nx,p.ny,p.nz];
  if(dims.some(n=>!Number.isInteger(n)||n<4||n>512||(n&(n-1))!==0)) {status.textContent='Grid dimensions must be powers of two from 4 to 512.';return;}
  running=true;stop=false;records=[];$('report').textContent='';$('run').disabled=true;$('stop').disabled=false;$('save').disabled=true;
  let solver;
  try {
    const adapter=await navigator.gpu?.requestAdapter();
    if(!adapter) throw new Error('WebGPU unavailable');
    device=await adapter.requestDevice({requiredLimits:{maxStorageBufferBindingSize:adapter.limits.maxStorageBufferBindingSize,maxBufferSize:adapter.limits.maxBufferSize}});
    solver=new SpectralSolver(device,{dimensions:dims,dx:p.dx,dt:p.dt,gamma:p.gamma,lsat:p.lsat,exy:p.exy,ez:p.ez,spectralFilter:p.spectralFilter,polarRegularization:p.polarRegularization,polarCap:p.polarCap});
    const seed=initialState(p);solver.setState(seed.phi,seed.u);
    if(!view){view=createScene(stage);view.camera.position.set(1,3,1.3);view.controls.enableDamping=false;view.controls.addEventListener('change',()=>view.renderer.render(view.scene,view.camera));
      new ResizeObserver(()=>{if(!stage.clientWidth||!stage.clientHeight)return;view.camera.aspect=stage.clientWidth/stage.clientHeight;view.camera.updateProjectionMatrix();view.renderer.setSize(stage.clientWidth,stage.clientHeight);view.render();}).observe(stage);}
    let completed=0; const start=performance.now();
    for(const time of times) {
      const target=Math.round(time/p.dt);
      while(completed<target&&!stop){const count=Math.min(5,target-completed),enc=device.createCommandEncoder();solver.encode(enc,count);device.queue.submit([enc.finish()]);await device.queue.onSubmittedWorkDone();completed+=count;status.textContent='Computing t = '+(completed*p.dt).toFixed(2)+' / '+time;await new Promise(resolve=>requestAnimationFrame(resolve));}
      if(stop) break;
      const {f,u}=await solver.readState();const {metrics}=measure(f,p);const vapour=range(u);
      records.push({step:completed,time:completed*p.dt,seconds:(performance.now()-start)/1000,...metrics,vapour});
      $('report').textContent=JSON.stringify({params:p,records},null,2);
      const surface=surfaceNets(f,p.nx,p.ny,p.nz,p.dx);view.setSurface(surface);
      if(surface.positions.length){view.mesh.geometry.computeBoundingSphere();const radius=view.mesh.geometry.boundingSphere.radius;view.camera.position.setLength(Math.max(12,radius*3.9/Math.min(1,view.camera.aspect)));}
      view.render();stage.dataset.time=String(completed*p.dt);stage.dataset.triangles=String(surface.indices.length/3);
      if(!metrics.finite||!vapour.finite) throw new Error('Non-finite field');
      if(Object.values(metrics.contacts).some(Boolean)){status.textContent='Stopped: ice reached the periodic grid boundary at t = '+time;break;}
      status.textContent='Completed checkpoint t = '+time;
    }
    if(stop) status.textContent='Stopped at t = '+(completed*p.dt).toFixed(2);
  }catch(error){status.textContent='Error: '+error.message;}
  finally{solver?.dispose();device?.destroy();device=null;running=false;$('run').disabled=false;$('stop').disabled=true;$('save').disabled=!records.length;}
};
$('save').onclick=()=>{const url=URL.createObjectURL(new Blob([$('report').textContent],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='spectral-growth.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);};
