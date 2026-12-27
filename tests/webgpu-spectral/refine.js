import {SpectralSolver} from '../../prototype/src/sim/spectral-gpu.js';
import {initialState} from '../../prototype/src/sim/experimental-solver.js';
import {measure, range} from '../phase-reference/metrics.js';

const $=id=>document.getElementById(id);
$('run').onclick=async()=>{
  const steps=$('steps').value.split(',').map(Number);
  const times=$('times').value.split(',').map(Number);
  const polarCap=Number($('cap').value);
  if(steps.length!==2 || steps.some(v=>!Number.isFinite(v)||v<=0) ||
    !times.length || times.some((t,i)=>!Number.isFinite(t)||t<=0 || (i>0&&t<=times[i-1]) ||
      steps.some(dt=>Math.abs(Math.round(t/dt)*dt-t)>1e-8)) ||
    !Number.isFinite(polarCap) || polarCap<=0 || polarCap>1) {
    $('status').textContent='Enter two positive timesteps and increasing checkpoint multiples.'; return;
  }
  $('run').disabled=true; $('result').textContent='';
  let device;
  try {
    const adapter=await navigator.gpu?.requestAdapter();
    if(!adapter) throw new Error('WebGPU unavailable');
    device=await adapter.requestDevice();
    const p={nx:64,ny:64,nz:32,dx:.8,gamma:.5,lsat:1.6,u0:.8,exy:.2,ez:.05,
      seedRadius:8,seedHalfHeight:1,spectralFilter:true,polarRegularization:$('polar').value,polarCap};
    const records=[], snapshots={};
    for(const [run,dt] of steps.entries()) {
      const solver=new SpectralSolver(device,{...p,dimensions:[p.nx,p.ny,p.nz],dt});
      try {
        const seed=initialState(p); solver.setState(seed.phi,seed.u); let done=0;
        for(const t of times) {
          const target=Math.round(t/dt);
          while(done<target) {
            const n=Math.min(20,target-done), enc=device.createCommandEncoder();
            solver.encode(enc,n); device.queue.submit([enc.finish()]);
            await device.queue.onSubmittedWorkDone(); done+=n;
            $('status').textContent=`Run ${run+1}/2: t = ${(done*dt).toFixed(4)} / ${t}`;
          }
          const {f,u}=await solver.readState();
          let comparison=null;
          if(run===0) snapshots[t]={f,u};
          else {
            const old=snapshots[t]; let fs=0,us=0,phiMax=0,uMax=0;
            for(let i=0;i<f.length;i++) {
              const df=f[i]-old.f[i],du=u[i]-old.u[i]; fs+=df*df; us+=du*du;
              phiMax=Math.max(phiMax,Math.abs(df)); uMax=Math.max(uMax,Math.abs(du));
            }
            comparison={phiRms:Math.sqrt(fs/f.length),uRms:Math.sqrt(us/u.length),phiMax,uMax};
          }
          records.push({dt,t,metrics:measure(f,p).metrics,vapour:range(u),comparison});
          $('result').textContent=JSON.stringify({p,records},null,2);
        }
      } finally { solver.dispose(); }
    }
    $('status').textContent='Completed; copy the JSON below to save the results.';
  } catch(error) { $('status').textContent='Error: '+error.message; }
  finally { device?.destroy(); $('run').disabled=false; }
};
