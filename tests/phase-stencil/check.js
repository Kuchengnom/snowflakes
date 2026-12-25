import {checkPeriodic} from './periodic.js';
import {PhaseFieldSolver, LAMBDA, D_TILDE} from '../../prototype/src/sim/experimental-solver.js';

const output = document.querySelector('#result');
const report = [];
const nx = 9, ny = 9, nz = 9, dx = 0.8, dt = 0.002;
const n = nx*ny*nz;
const index = (x,y,z) => x + nx*(y+ny*z);
const coord = i => [i % nx, Math.floor(i/nx)%ny, Math.floor(i/(nx*ny))];
const inside = (x,y,z) => x>0 && x<nx-1 && y>0 && y<ny-1 && z>0 && z<nz-1;
function close(actual, expected, tolerance, label) {
  if (!Number.isFinite(actual) || Math.abs(actual-expected)>tolerance)
    throw Error(label + ' actual=' + actual + ' expected=' + expected);
}
async function readU(solver) {
  const device = solver.device;
  const staging = device.createBuffer({size:n*4, usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST});
  const encoder = device.createCommandEncoder();
  encoder.copyBufferToBuffer(solver.buffers[solver.current===0 ? 1 : 3], 0, staging, 0, n*4);
  device.queue.submit([encoder.finish()]);
  await staging.mapAsync(GPUMapMode.READ);
  const result = new Float32Array(staging.getMappedRange().slice(0));
  staging.unmap();
  staging.destroy();
  return result;
}
async function run() {
  const solver = await PhaseFieldSolver.create();
  try {
    async function step(phi, u) {
      solver.reset({nx,ny,nz,dx,dt,fixedDt:true,gamma:1,u0:0,lsat:1,exy:0,ez:0,boundaryMode:'closed'});
      solver.device.queue.writeBuffer(solver.buffers[0],0,phi);
      solver.device.queue.writeBuffer(solver.buffers[1],0,u);
      await solver.run(1);
      return [await solver.readPhi(), await readU(solver)];
    }
    const uniformPhi = new Float32Array(n).fill(-1);
    const uniformU = new Float32Array(n).fill(0.35);
    const [p0,u0] = await step(uniformPhi,uniformU);
    for(let i=0;i<n;i++) {
      close(p0[i],-1,2e-6,'uniform phi');
      close(u0[i],uniformU[i],2e-6,'uniform u');
    }
    report.push('PASS uniform vapour equilibrium including boundaries');

    // With phi=-1, q=2 and the phase is stationary. A quadratic u
    // has a constant Laplacian, independent of the GPU implementation.
    const quadraticU = Float32Array.from({length:n}, (_,i) => {
      const [x,y,z] = coord(i);
      return 0.1 + 0.001*(x*x + 2*y*y + 3*z*z);
    });
    const [p1,u1] = await step(uniformPhi,quadraticU);
    for(let i=0;i<n;i++) {
      close(p1[i],-1,2e-6,'stationary phi');
      if(inside(...coord(i))) close(u1[i],quadraticU[i]+dt*D_TILDE*2*0.001*2*(1+2+3)/(dx*dx),2e-6,'quadratic diffusion');
    }
    report.push('PASS isotropic diffusion against quadratic analytical Laplacian');

    // Small quadratic phi and zero u isolate the phase flux and reaction.
    // Isotropic A=B=1 gives (1/2) Laplacian(phi)+phi-phi^3.
    const quadraticPhi = Float32Array.from({length:n}, (_,i) => {
      const [x,y,z] = coord(i);
      return -0.25 + 0.002*(x*x + 2*y*y + 3*z*z);
    });
    const zero = new Float32Array(n);
    const [p2] = await step(quadraticPhi,zero);
    for(let i=0;i<n;i++) if(inside(...coord(i))) {
      const f=quadraticPhi[i];
      const lap=2*0.002*(1+2+3)/(dx*dx);
      close(p2[i],f+dt*(0.5*lap+f-f*f*f),3e-7,'phase flux');
    }
    report.push('PASS phase flux 1/2 coefficient against analytical Laplacian');
    report.push(await checkPeriodic());
    return {passed:true, report};
  } finally { solver.device.destroy(); }
}
run().then(result => {
  output.textContent = result.report.join('\n');
  output.dataset.state = 'pass';
}).catch(error => {
  output.textContent = report.join('\n') + '\nFAIL ' + error.stack;
  output.dataset.state = 'fail';
});
