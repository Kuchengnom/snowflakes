import {PhaseFieldSolver, stableDt} from '../../prototype/src/sim/experimental-solver.js';
import {measure, range} from './metrics.js';
const $=id=>document.getElementById(id);
const keys=['nx','ny','nz','dx','dt','end','gamma','u0','lsat','exy','ez','seedRadius','seedHalfHeight'];
let stopped=false, running=false, records=[], solver;
$('safe').onclick=()=>{$('dt').value=stableDt(Number($('dx').value),Number($('gamma').value),.5).toPrecision(8);};
function draw(projection,nx,ny,time) {
  const card=document.createElement('article'), title=document.createElement('div'), canvas=document.createElement('canvas');
  title.textContent='t = '+time.toFixed(3);
  canvas.width=nx;canvas.height=ny;
  canvas.style.width='min(360px, 85vw)';
  const ctx=canvas.getContext('2d'), img=ctx.createImageData(nx,ny);
  for(let y=0;y<ny;y++) for(let x=0;x<nx;x++) {
    const i=4*(x+nx*(ny-1-y)), ice=projection[x+nx*y];
    img.data.set(ice?[180,226,255,255]:[11,16,32,255],i);
  }
  ctx.putImageData(img,0,0);card.append(title,canvas);$('snapshots').append(card);
}
// Read the current vapour buffer using the solver's existing staging buffer.
async function readVapour(solver) {
  const src=solver.buffers[solver.current===0?1:3], staging=solver.staging;
  const encoder=solver.device.createCommandEncoder();
  encoder.copyBufferToBuffer(src,0,staging,0,solver.n*4);
  solver.device.queue.submit([encoder.finish()]);
  await staging.mapAsync(GPUMapMode.READ);
  try {return new Float32Array(staging.getMappedRange().slice(0));}
  finally {staging.unmap();}
}
function report(params) {
  $('report').textContent=JSON.stringify({params,records},null,2);
}
$('stop').onclick=()=>{stopped=true;};
$('run').onclick=async()=>{
  if(running) return;
  const params=Object.fromEntries(keys.map(k=>[k,Number($(k).value)]));
  const times=[...new Set([0,...$('times').value.split(',').map(Number),params.end])].sort((a,b)=>a-b);
  if(keys.some(k=>!Number.isFinite(params[k])) ||
     ['nx','ny','nz','seedRadius','seedHalfHeight'].some(k=>!Number.isInteger(params[k])) ||
     params.nx<16||params.ny<16||params.nz<8||params.dx<=0||params.dt<=0||params.end<=0||
     params.gamma<=0||params.u0<0||params.lsat<0||params.exy<0||
     times.some(t=>!Number.isFinite(t)||t<0||t>params.end)) {
    $('status').textContent='Invalid settings.';return;
  }
  const {end,...field}=params;
  field.boundaryMode=$('boundaryMode').value;
  field.polarRegularization=$('polarRegularization').value;
  field.fixedDt=true;
  const checkpoints=times.map(t=>Math.round(t/field.dt));
  stopped=false;running=true;$('run').disabled=true;$('stop').disabled=false;$('save').disabled=true;
  $('snapshots').replaceChildren();records=[];$('report').textContent='';
  try {
    solver=await PhaseFieldSolver.create();solver.reset(field);
    for(const target of [...new Set(checkpoints)]) {
      while(solver.steps<target&&!stopped) {
        $('status').textContent='Step '+solver.steps+' / '+checkpoints.at(-1);
        await solver.run(Math.min(50,target-solver.steps));
        await new Promise(resolve=>requestAnimationFrame(resolve));
      }
      if(stopped) break;
      const phi=await solver.readPhi();
      if(!phi) throw new Error('Field read failed');
      const {projection,metrics}=measure(phi,field);
      const vapour=range(await readVapour(solver));
      records.push({step:solver.steps,time:solver.steps*solver.dt,...metrics,vapour});
      draw(projection,field.nx,field.ny,solver.steps*solver.dt);
      report(field);
      if(!metrics.finite || !vapour.finite) throw new Error('Non-finite field');
      if(Object.values(metrics.contacts).some(n=>n>0)) {
        $('status').textContent='Stopped at checkpoint '+(solver.steps*solver.dt).toFixed(3)+' because ice touches a grid face.';
        return;
      }
    }
    $('status').textContent=stopped?'Stopped.':'Completed '+solver.steps+' steps.';
  } catch(error) {$('status').textContent='Error: '+error.message;}
  finally {solver?.device.destroy();solver=null;running=false;$('run').disabled=false;$('stop').disabled=true;$('save').disabled=!records.length;}
};
$('save').onclick=()=>{
  const url=URL.createObjectURL(new Blob([$('report').textContent],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download='phase-reference.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
};
