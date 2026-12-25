import {PhaseFieldSolver} from '../../prototype/src/sim/experimental-solver.js';
const output=document.getElementById('result');
function errors(a,b) {
  let sum=0,max=0;
  for(let i=0;i<a.length;i++){const d=Math.abs(a[i]-b[i]);sum+=d*d;max=Math.max(max,d);}
  return {rms:Math.sqrt(sum/a.length),max};
}
async function run() {
  const fixture=await fetch('./fixture.json', {cache:'no-store'}).then(r=>r.json());
  const solver=await PhaseFieldSolver.create();
  const reports=[];
  try {
    solver.reset({nx:fixture.size,ny:fixture.size,nz:fixture.size,dx:.8,dt:fixture.dt,
      gamma:.5,u0:.8,lsat:1.6,exy:.2,ez:.05,seedRadius:3,seedHalfHeight:1,
      fixedDt:true,boundaryMode:'periodic',polarRegularization:'sin2'});
    for(const snap of fixture.snapshots) {
      if(snap.steps>solver.steps) await solver.run(snap.steps-solver.steps);
      const phi=await solver.readPhi();
      const enc=solver.device.createCommandEncoder();
      enc.copyBufferToBuffer(solver.buffers[solver.current===0?1:3],0,solver.staging,0,solver.n*4);
      solver.device.queue.submit([enc.finish()]);
      await solver.staging.mapAsync(GPUMapMode.READ);
      const u=new Float32Array(solver.staging.getMappedRange().slice(0));
      solver.staging.unmap();
      reports.push({steps:snap.steps,phi:errors(phi,snap.phi),u:errors(u,snap.u)});
    }
    output.textContent=JSON.stringify(reports,null,2);
    output.dataset.state=reports.every(r=>Object.values(r).slice(1).every(v=>Number.isFinite(v.rms) && v.max < 5e-6))?'pass':'fail';
  } finally {solver.device.destroy();}
}
run().catch(e=>{output.textContent=e.stack;output.dataset.state='fail';});
