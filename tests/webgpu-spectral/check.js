import { SpectralSolver } from '../../prototype/src/sim/spectral-gpu.js';

function errors(actual, expected) {
  let max=0, sum=0;
  if(actual.length!==expected.length) throw Error('Length mismatch');
  for(let i=0;i<actual.length;i++) {
    if(!Number.isFinite(actual[i])) throw Error('Nonfinite at '+i);
    const d=Math.abs(actual[i]-expected[i]); max=Math.max(max,d); sum+=d*d;
  }
  return {max,rms:Math.sqrt(sum/actual.length)};
}
function check(actual,expected,limit,label) {
  const err=errors(actual,expected);
  if(err.max>limit) throw Error(label+' '+JSON.stringify(err)+' exceeds '+limit);
  return label+' max='+err.max.toExponential(3)+' rms='+err.rms.toExponential(3);
}
async function run() {
  const device=await (await navigator.gpu?.requestAdapter())?.requestDevice();
  if(!device) throw Error('WebGPU unavailable');
  const gpuErrors=[];
  device.addEventListener('uncapturederror',e=>gpuErrors.push(e.error.message));
  const report=[];
  const mustThrow=(fn,label)=>{try {fn();} catch {return;} throw Error('Expected exception: '+label);};
  try {
    const fixtures=await (await fetch('./fixture.json', {cache:'no-store'})).json();
    for(const c of fixtures) {
      const solver=new SpectralSolver(device,{dimensions:c.dimensions,dx:.8,dt:.0005,
        gamma:.5,lsat:1.6,spectralFilter:c.spectralFilter,polarRegularization:c.polarRegularization});
      try {
        solver.setState(...c.initial);
        let done=0;
        for(const target of [1,100]) {
          while(done<target) {
            const count=Math.min(5,target-done);
            const enc=device.createCommandEncoder();
            solver.encode(enc,count); device.queue.submit([enc.finish()]);
            await device.queue.onSubmittedWorkDone();
            done+=count;
          }
          const {f,u}=await solver.readState();
          const expected=c.checkpoints[String(target)];
          const tol=target===1 ? 0.00002 : 0.0001;
          const label=c.dimensions.join('×')+' filter='+c.spectralFilter+' polar='+c.polarRegularization+' step='+target;
          if(c.polarRegularization==='none' && target===100) {
            // The unregularized azimuth is singular. Report the long-run
            // discrepancy without treating this exploratory mode as validated.
            for(const [name,actual,want] of [['phi',f,expected[0]],['u',u,expected[1]]]) {
              const e=errors(actual,want);
              report.push('DIAGNOSTIC '+label+' '+name+' max='+e.max.toExponential(3)+' rms='+e.rms.toExponential(3)+' (not a passing tolerance check)');
            }
          } else {
            report.push('PASS '+check(f,expected[0],tol,label+' phi'));
            report.push('PASS '+check(u,expected[1],tol,label+' u'));
          }
        }
      } finally { solver.dispose(); }
    }
    for(const filter of [false,true]) {
      const dims=[8,8,4], count=256, dx=.8, dt=.0005, steps=100, gamma=.5;
      const f=new Float32Array(count).fill(-1);
      const u=Float32Array.from({length:count},(_,i)=>
        .8+.1*Math.cos(2*Math.PI*(i%8)/8)+.05*((i%2)?-1:1));
      const solver=new SpectralSolver(device,{dimensions:dims,dx,dt,gamma,lsat:1.6,spectralFilter:filter});
      try {
        solver.setState(f,u);
        const enc=device.createCommandEncoder();
        solver.encode(enc,steps); device.queue.submit([enc.finish()]);
        const result=await solver.readState();
        const k=2*Math.PI/(8*dx), kn=Math.PI/dx, d=3.7602;
        const expected=Float32Array.from({length:count},(_,i)=>
          .8+.1*Math.cos(2*Math.PI*(i%8)/8)/(1+dt*d*k*k)**steps+
          (filter?0:.05*((i%2)?-1:1)/(1+dt*d*kn*kn)**steps));
        report.push('PASS '+check(result.f,f,0.00005,'linear filter='+filter+' phi'));
        report.push('PASS '+check(result.u,expected,0.00005,'linear filter='+filter+' u incl Nyquist'));
      } finally { solver.dispose(); }
    }
    const valid={dimensions:[8,8,4],dx:.8,dt:.0005,gamma:.5,lsat:1.6};
    mustThrow(()=>new SpectralSolver(device,{...valid,dimensions:[8,7,4]}),'non radix-2');
    mustThrow(()=>new SpectralSolver(device,{...valid,dt:0}),'zero dt');
    mustThrow(()=>new SpectralSolver(device,{...valid,gamma:NaN}),'NaN gamma');
    mustThrow(()=>new SpectralSolver(device,{...valid,polarRegularization:'unknown'}),'unknown polar treatment');
    mustThrow(()=>new SpectralSolver(device,{...valid,polarRegularization:'cap',polarCap:0}),'zero polar cap');
    const invalid=new SpectralSolver(device,valid);
    invalid.dispose();
    mustThrow(()=>invalid.encode(null),'disposed solver');
    report.push('PASS invalid parameters and disposed solver rejected');
    if(gpuErrors.length) throw Error(gpuErrors.join('\n'));
    return report;
  } finally { device.destroy(); }
}
const out=document.querySelector('#result');
run().then(report=>{out.textContent=report.join('\n');out.dataset.state='pass';})
.catch(e=>{out.textContent='FAIL '+e.stack;out.dataset.state='fail';});
