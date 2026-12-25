import {PhaseFieldSolver,D_TILDE} from '../../prototype/src/sim/experimental-solver.js';

// Fourier modes are eigenvectors of the periodic centered Laplacian.
// The exact discrete eigenvalue checks all six boundary faces as well.
export async function checkPeriodic() {
  const nx=9,ny=10,nz=11,dx=.8,dt=.002,gamma=.7,n=nx*ny*nz;
  const solver=await PhaseFieldSolver.create();
  const idx=(x,y,z)=>x+nx*(y+ny*z);
  const close=(a,b,label)=>{
    if(!Number.isFinite(a)||Math.abs(a-b)>2e-6)
      throw Error(label+' actual='+a+' expected='+b);
  };
  try {
    solver.reset({nx,ny,nz,dx,dt,fixedDt:true,gamma,u0:0,lsat:1,exy:0,ez:0,boundaryMode:'periodic'});
    const phi=new Float32Array(n).fill(-1), u=new Float32Array(n), mode=new Float32Array(n);
    const k=[1,2,3], dims=[nx,ny,nz];
    for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
      const i=idx(x,y,z);
      mode[i]=Math.cos(2*Math.PI*(x/nx+2*y/ny+3*z/nz));
      u[i]=.4+.1*mode[i];
    }
    const eigen=-4/dx**2*dims.reduce((s,d,a)=>s+(a===2?gamma**2:1)*Math.sin(Math.PI*k[a]/d)**2,0);
    solver.device.queue.writeBuffer(solver.buffers[0],0,phi);
    solver.device.queue.writeBuffer(solver.buffers[1],0,u);
    await solver.run(1);
    const p=await solver.readPhi();
    const staging=solver.staging, enc=solver.device.createCommandEncoder();
    enc.copyBufferToBuffer(solver.buffers[solver.current===0?1:3],0,staging,0,n*4);
    solver.device.queue.submit([enc.finish()]);
    await staging.mapAsync(GPUMapMode.READ);
    const actual=new Float32Array(staging.getMappedRange().slice(0));
    staging.unmap();
    for(let i=0;i<n;i++){
      close(p[i],-1,'stationary phase');
      close(actual[i],u[i]+dt*D_TILDE*2*.1*eigen*mode[i],'periodic vapour');
    }

    // Isotropic phase flux with nonzero Fourier mode on every axis.
    solver.reset({nx,ny,nz,dx,dt,fixedDt:true,gamma:1,u0:0,lsat:1,exy:0,ez:0,boundaryMode:'periodic'});
    const f=Float32Array.from(mode,v=>.25*v), zero=new Float32Array(n);
    solver.device.queue.writeBuffer(solver.buffers[0],0,f);
    solver.device.queue.writeBuffer(solver.buffers[1],0,zero);
    await solver.run(1);
    const next=await solver.readPhi();
    const phaseEigen=-4/dx**2*dims.reduce((s,d,a)=>s+Math.sin(Math.PI*k[a]/d)**2,0);
    for(let i=0;i<n;i++) close(next[i],f[i]+dt*(.5*phaseEigen*f[i]+f[i]-f[i]**3),'periodic phase');
    return 'PASS periodic vapour and phase Fourier modes on all grid cells';
  } finally {solver.device.destroy();}
}
