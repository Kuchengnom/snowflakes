import { SpectralSolver } from '../../prototype/src/sim/spectral-gpu.js';

async function run() {
  const params=new URLSearchParams(location.search);
  const steps=Number(params.get('steps')??10);
  if(!Number.isInteger(steps)||steps<1||steps>100) throw Error('steps must be 1–100');
  const adapter=await navigator.gpu?.requestAdapter();
  if(!adapter) throw Error('WebGPU adapter unavailable');
  const device=await adapter.requestDevice();
  const errors=[];
  device.addEventListener('uncapturederror',e=>errors.push(e.error.message));
  let solver;
  try {
    const dimensions=[128,128,32], count=dimensions.reduce((a,b)=>a*b,1);
    const f=new Float32Array(count),u=new Float32Array(count).fill(.8);
    for(let z=0;z<32;z++) for(let y=0;y<128;y++) for(let x=0;x<128;x++) {
      const d=Math.max(Math.hypot(x-63.5,y-63.5)*.8-3*.8,
        Math.abs(z-15.5)*.8-.8);
      f[x+128*(y+128*z)]=-Math.tanh(d/Math.SQRT2);
    }
    const startSetup=performance.now();
    solver=new SpectralSolver(device,{dimensions,dx:.8,dt:.0005,gamma:.5,lsat:1.6});
    solver.setState(f,u);
    let enc=device.createCommandEncoder();
    solver.encode(enc); device.queue.submit([enc.finish()]);
    await device.queue.onSubmittedWorkDone();
    const setupAndWarmupMs=performance.now()-startSetup;
    solver.setState(f,u);
    await device.queue.onSubmittedWorkDone();
    const start=performance.now();
    enc=device.createCommandEncoder();
    solver.encode(enc,steps);
    device.queue.submit([enc.finish()]);
    await device.queue.onSubmittedWorkDone();
    const elapsedMs=performance.now()-start;
    const state=await solver.readState();
    let finite=true, ice=0, phiMin=Infinity, phiMax=-Infinity;
    for(let i=0;i<count;i++) {
      finite &&= Number.isFinite(state.f[i])&&Number.isFinite(state.u[i]);
      ice+=Number(state.f[i]>0);
      phiMin=Math.min(phiMin,state.f[i]); phiMax=Math.max(phiMax,state.f[i]);
    }
    const ownedBuffers=Object.keys(solver.buffers).length+solver.uniforms.length+solver.fft.uniforms.length;
    solver.dispose();
    const disposed=solver.disposed&&solver.fft.disposed&&solver.bindCache.size===0;
    await device.queue.onSubmittedWorkDone();
    if(errors.length) throw Error(errors.join('\n'));
    return {dimensions,steps,spectralFilter:false,dt:.0005,setupAndWarmupMs,
      elapsedMs,msPerStep:elapsedMs/steps,finite,ice,phiRange:[phiMin,phiMax],
      ownedBuffersDestroyed:ownedBuffers,disposed,
      note:'Wall time includes command encoding, submission and GPU completion; excludes readback.'};
  } finally { solver?.dispose(); device.destroy(); }
}
const out=document.querySelector('#result');
run().then(result=>{out.textContent=JSON.stringify(result,null,2);out.dataset.state='pass';})
.catch(e=>{out.textContent='FAIL '+e.stack;out.dataset.state='fail';});
