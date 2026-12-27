import {PhaseFieldSolver} from '../../prototype/src/sim/experimental-solver.js';

const output = document.querySelector('#result');
const report = [];
const nx=32, ny=32, nz=16, n=nx*ny*nz;
function assert(ok, message) { if (!ok) throw Error(message); }
async function readU(solver) {
  const d=solver.device;
  const staging=d.createBuffer({size:n*4,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST});
  const encoder=d.createCommandEncoder();
  encoder.copyBufferToBuffer(solver.buffers[solver.current===0?1:3],0,staging,0,n*4);
  d.queue.submit([encoder.finish()]);
  await staging.mapAsync(GPUMapMode.READ);
  const u=new Float32Array(staging.getMappedRange().slice(0));
  staging.unmap(); staging.destroy();
  return u;
}
function difference(a,b) {
  let sum=0, max=0;
  for(let i=0;i<a.length;i++) {
    assert(Number.isFinite(a[i]) && Number.isFinite(b[i]), 'Nonfinite field');
    const d=a[i]-b[i]; sum+=d*d; max=Math.max(max,Math.abs(d));
  }
  return {rms:Math.sqrt(sum/a.length),max};
}
async function run() {
  const s=await PhaseFieldSolver.create();
  const params={nx,ny,nz,dx:.8,gamma:.5,u0:.7,lsat:1,exy:.2,ez:.05,
    seedRadius:8,seedHalfHeight:2,fixedDt:true};
  try {
    // A z-independent field has exclusively equatorial gradients. The
    // regularization must leave its one-step evolution unchanged.
    const phi=Float32Array.from({length:n},(_,i)=>{
      const x=i%nx, y=Math.floor(i/nx)%ny;
      return .4*Math.cos(x*.4)*Math.sin(y*.3);
    });
    const u=new Float32Array(n).fill(.7);
    const equator=[];
    for(const polarRegularization of ['none','sin2']) {
      s.reset({...params,dt:.0005,polarRegularization});
      s.device.queue.writeBuffer(s.buffers[0],0,phi);
      s.device.queue.writeBuffer(s.buffers[1],0,u);
      await s.run(1);
      equator.push(await s.readPhi());
    }
    const eq=difference(...equator);
    assert(eq.max<2e-6,'Equatorial evolution changed: '+JSON.stringify(eq));
    report.push('PASS equatorial equality '+JSON.stringify(eq));

    const runs=[];
    for(const dt of [.001,.0005,.00025]) {
      s.reset({...params,dt,polarRegularization:'sin2'});
      const snapshots=[];
      for(const t of [.2,1]) {
        const target=Math.round(t/dt);
        while(s.steps<target) await s.run(Math.min(100,target-s.steps));
        snapshots.push({phi:await s.readPhi(),u:await readU(s)});
      }
      runs.push(snapshots);
    }
    for(let i=0;i<2;i++) {
      const first={},second={};
      for(const field of ['phi','u']) {
        first[field]=difference(runs[0][i][field],runs[1][i][field]);
        second[field]=difference(runs[1][i][field],runs[2][i][field]);
        assert(second[field].rms < first[field].rms*.8 + 1e-7,
          field+' failed timestep refinement at '+[.2,1][i]+': '+JSON.stringify({first,second}));
      }
      report.push('PASS timestep refinement at '+[.2,1][i]+' '+JSON.stringify({first,second}));
    }
  } finally {s.device.destroy();}
}
run().then(()=>{
  output.textContent=report.join('\n'); output.dataset.state='pass';
}).catch(error=>{
  output.textContent=report.join('\n')+'\nFAIL '+error.stack; output.dataset.state='fail';
});
