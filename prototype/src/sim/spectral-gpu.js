// Experimental periodic pseudo-spectral split corresponding to
// tests/phase-spectral/reference.py. This is not the published solver.
import { FFT3D } from './fft/fft3d.js';
import { horizontalBoundaries } from './experimental-solver.js';

const THREADS = 128;
const COMMON = /* wgsl */ `
struct Params {
  nx:u32, ny:u32, nz:u32, axis:u32,
  dx:f32, dt:f32, gamma:f32, lsat:f32,
  exy:f32, ez:f32, groupsX:u32, polarMode:u32,
  _pad2:vec4<f32>, table:array<vec4<f32>,65>,
};
@group(0) @binding(0) var<uniform> p:Params;
fn coords(i:u32) -> vec3<u32> {
  return vec3<u32>(i % p.nx, (i / p.nx) % p.ny, i / (p.nx*p.ny));
}
fn sizes() -> vec3<u32> { return vec3<u32>(p.nx,p.ny,p.nz); }
fn signedMode(i:u32, n:u32) -> i32 {
  if (i < (n+1u)/2u) { return i32(i); }
  return i32(i)-i32(n);
}
fn wave(i:u32, zeroNyquist:bool) -> vec3<f32> {
  let c=coords(i);
  let n=sizes();
  var k=vec3<f32>(0.0);
  for (var a=0u;a<3u;a++) {
    if (n[a]>1u && !(zeroNyquist && c[a]==n[a]/2u)) {
      k[a]=6.283185307179586*f32(signedMode(c[a],n[a]))/(f32(n[a])*p.dx);
    }
  }
  return k;
}
fn k2(i:u32) -> f32 {
  let k=wave(i,false);
  return k.x*k.x+k.y*k.y+p.gamma*p.gamma*k.z*k.z;
}
fn mask(i:u32) -> bool {
  let c=coords(i); let n=sizes();
  for (var a=0u;a<3u;a++) {
    if (3u*u32(abs(signedMode(c[a],n[a])))>=n[a]) { return false; }
  }
  return true;
}
fn ik(v:vec2<f32>, k:f32) -> vec2<f32> { return vec2<f32>(-v.y*k,v.x*k); }
fn factor() -> f32 { return select(1.0,p.gamma,p.axis==2u); }
fn boundary(c:f32) -> f32 {
  let t=clamp((c+1.0)*128.0,0.0,256.0);
  let lo=u32(floor(t)); let hi=min(lo+1u,256u);
  return mix(p.table[lo/4u][lo%4u],p.table[hi/4u][hi%4u],fract(t));
}
struct Geometry { a:f32, b:f32, d:vec3<f32>, };
fn geometry(v:vec3<f32>) -> Geometry {
  let r2=dot(v.xy,v.xy); let p2=dot(v,v);
  if (p2<1e-12) { return Geometry(1.0,1.0,vec3<f32>(0.0)); }
  let b=select(1.0,sqrt((r2+p.gamma*p.gamma*v.z*v.z)/p2),p2>1e-10);
  let c=(v.z*v.z-r2)/p2;
  let base=1.0+p.ez*c;
  if (r2<=1e-12) { return Geometry(base,b,vec3<f32>(0.0)); }
  let theta=atan2(v.y,v.x);
  let folded=theta-round(theta/1.047197551196598)*1.047197551196598;
  let tm=boundary(c);
  var raw=base+p.exy*cos(6.0*theta);
  var rawC=p.ez;
  var rawT=-6.0*p.exy*sin(6.0*theta);
  if (tm>0.0 && abs(folded)<tm) {
    let h=6.0*p.exy*sin(6.0*tm)/max(sin(tm),1e-30);
    raw=base+p.exy*cos(6.0*tm)-h*cos(tm)+h*cos(folded);
    rawC=p.ez*cos(folded)/cos(tm);
    rawT=-h*sin(folded);
  }
  // Untapered azimuth is undefined at the poles. The branch above assigns
  // the axial value and zero derivative there as a numerical convention.
  if (p.polarMode==1u) {
    let dc=vec3<f32>(-4.0*v.z*v.z*v.x,-4.0*v.z*v.z*v.y,4.0*v.z*r2)/(p2*p2);
    let angular=vec3<f32>(-v.y,v.x,0.0)*rawT/r2;
    return Geometry(raw,b,rawC*dc+angular);
  }
  if (p.polarMode==2u) {
    let t=clamp((r2/p2)/p._pad2.x,0.0,1.0);
    let w=t*t*(3.0-2.0*t);
    let dw=-3.0*t*(1.0-t)/p._pad2.x;
    let dc=vec3<f32>(-4.0*v.z*v.z*v.x,-4.0*v.z*v.z*v.y,4.0*v.z*r2)/(p2*p2);
    let angular=vec3<f32>(-v.y,v.x,0.0)*(w*rawT/r2);
    return Geometry(base+w*(raw-base),b,(p.ez+w*(rawC-p.ez)+dw*(raw-base))*dc+angular);
  }
  let w=r2/p2;
  let a=base+w*(raw-base);
  let dC=p.ez+w*(rawC-p.ez)-0.5*(raw-base);
  let dc=vec3<f32>(-4.0*v.z*v.z*v.x,-4.0*v.z*v.z*v.y,4.0*v.z*r2)/(p2*p2);
  let angular=vec3<f32>(-v.y,v.x,0.0)*rawT/p2;
  return Geometry(a,b,dC*dc+angular);
}
`;

// Each kernel declares only the storage buffers it uses. This stays below the
// portable WebGPU storage-binding limit and makes aliasing explicit.
const KERNELS = {
  mask: [[['fh','rw',2],['uh','rw',2]], `
    if (!mask(i)) { fh[i]=vec2<f32>(0.0); uh[i]=vec2<f32>(0.0); }`],
  maskOne: [[['v','rw',2]], `if (!mask(i)) { v[i]=vec2<f32>(0.0); }`],
  real: [[['v','rw',2]], `v[i]=vec2<f32>(v[i].x,0.0);`],
  wave: [[['src','r',2],['dst','rw',2]], `dst[i]=ik(src[i],wave(i,true)[p.axis]);`],
  pack: [[['src','r',2],['grad','rw',4]], `grad[i][p.axis]=src[i].x;`],
  init: [[['fh','r',2],['uh','r',2],['af','rw',2],['au','rw',2]], `
    af[i]=-0.5*k2(i)*fh[i]; au[i]=-2.0*k2(i)*uh[i];`],
  flux: [[['f','r',2],['gp','r',4],['gu','r',4],['tf','rw',2],['tu','rw',2]], `
    let v=gp[i].xyz; let g=geometry(v); let v2=dot(v,v);
    let ff=0.5*(g.a*g.a-1.0)*v[p.axis]*factor()+v2*g.a*g.d[p.axis];
    let fu=(-1.0-f[i].x)*gu[i][p.axis]*factor();
    tf[i]=vec2<f32>(ff,0.0); tu[i]=vec2<f32>(fu,0.0);`],
  accum: [[['tf','r',2],['tu','r',2],['af','rw',2],['au','rw',2]], `
    let k=wave(i,true)[p.axis]*factor();
    af[i]+=ik(tf[i],k); au[i]+=ik(tu[i],k);`],
  rhsF: [[['f','r',2],['u','r',2],['gp','r',4],['af','r',2],['tf','rw',2]], `
    let f0=f[i].x; let u0=u[i].x; let g=geometry(gp[i].xyz);
    let rhs=(af[i].x+f0-f0*f0*f0+3.0*g.b*(1.0-f0*f0)*(1.0-f0*f0)*u0)/max(g.a*g.a,0.05);
    tf[i]=vec2<f32>(rhs,0.0);`],
  combineF: [[['fh','r',2],['tf','rw',2]], `
    let q=0.5*k2(i); let old=fh[i];
    tf[i]=(old+p.dt*(tf[i]+q*old))/(1.0+p.dt*q);`],
  rhsU: [[['f','r',2],['nf','r',2],['gp','r',4],['au','r',2],['tu','rw',2]], `
    let b=geometry(gp[i].xyz).b;
    tu[i]=vec2<f32>(1.8801*au[i].x-0.5*p.lsat*b*(nf[i].x-f[i].x)/p.dt,0.0);`],
  combineU: [[['uh','r',2],['tu','rw',2]], `
    let q=3.7602*k2(i); let old=uh[i];
    tu[i]=(old+p.dt*(tu[i]+q*old))/(1.0+p.dt*q);`],
};

function kernelCode(bindings, body) {
  const declarations=bindings.map(([name,access,components],j) =>
    `@group(0) @binding(${j+1}) var<storage,${access==='r'?'read':'read_write'}> ${name}:array<vec${components}<f32>>;`).join('\n');
  return COMMON + declarations + `
@compute @workgroup_size(${THREADS})
fn main(@builtin(global_invocation_id) gid:vec3<u32>) {
  let i=gid.x+gid.y*p.groupsX*${THREADS}u;
  if (i>=p.nx*p.ny*p.nz) { return; }
  ${body}
}`;
}

export class SpectralSolver {
  constructor(device, options) {
    const { dimensions, dx, dt, gamma, lsat, exy=.2, ez=.05, spectralFilter=false, polarRegularization='sin2', polarCap=.0625 }=options ?? {};
    if (!Array.isArray(dimensions) || dimensions.length!==3 ||
        dimensions.some(n=>!Number.isInteger(n)||n<4||n>512||(n&(n-1))!==0))
      throw new RangeError('Dimensions must be powers of two from 4 to 512 in x,y,z order.');
    if (![dx,dt,gamma].every(v=>Number.isFinite(v)&&v>0) ||
        !Number.isFinite(lsat)||lsat<0||!Number.isFinite(exy)||exy<0||
        !Number.isFinite(ez)||typeof spectralFilter!=='boolean'||
        !['sin2','none','cap'].includes(polarRegularization) || !Number.isFinite(polarCap) || polarCap<=0 || polarCap>1)
      throw new RangeError('Invalid spectral solver parameters.');
    this.device=device;
    this.dimensions=[...dimensions];
    this.n=dimensions.reduce((a,b)=>a*b,1);
    this.bytes=this.n*8;
    this.disposed=false;
    const limits=device.limits;
    if (this.n*16>limits.maxStorageBufferBindingSize || this.n*16>limits.maxBufferSize ||
        limits.maxStorageBuffersPerShaderStage<5 ||
        limits.maxComputeInvocationsPerWorkgroup<THREADS ||
        limits.maxComputeWorkgroupSizeX<THREADS)
      throw new RangeError('Spectral solver exceeds GPU limits.');
    const groups=Math.ceil(this.n/THREADS), limit=limits.maxComputeWorkgroupsPerDimension;
    this.groupsX=Math.ceil(groups/Math.ceil(groups/limit));
    this.groupsY=Math.ceil(groups/this.groupsX);
    if (this.groupsY>limit) throw new RangeError('Spectral dispatch exceeds GPU limits.');
    this.fft=new FFT3D(device,dimensions);
    const usage=GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC|GPUBufferUsage.COPY_DST;
    this.buffers={};
    for (const name of ['f','u','fh','uh','af','au','tf','tu','gp','gu'])
      this.buffers[name]=device.createBuffer({size:this.n*(['gp','gu'].includes(name)?16:8),usage});
    this.uniforms=[];
    const table=horizontalBoundaries(exy,ez);
    for(let axis=0;axis<3;axis++) {
      const buf=new ArrayBuffer(64+65*16), ui=new Uint32Array(buf), fl=new Float32Array(buf);
      ui.set([...dimensions,axis]); fl.set([dx,dt,gamma,lsat,exy,ez],4);
      ui[10]=this.groupsX; ui[11]=polarRegularization==='none'?1:polarRegularization==='cap'?2:0; fl[12]=polarCap; fl.set(table,16);
      const u=device.createBuffer({size:buf.byteLength,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
      device.queue.writeBuffer(u,0,buf); this.uniforms.push(u);
    }
    this.options={dimensions:[...dimensions],dx,dt,gamma,lsat,exy,ez,spectralFilter,polarRegularization,polarCap};
    this.kernels={};
    for (const [name,[bindings,body]] of Object.entries(KERNELS)) {
      const module=device.createShaderModule({code:kernelCode(bindings,body)});
      const pipeline=device.createComputePipeline({layout:'auto',compute:{module,entryPoint:'main'}});
      this.kernels[name]={pipeline,bindings};
    }
    this.bindCache=new Map();
  }

  _run(encoder,name,axis,overrides={}) {
    const {pipeline,bindings}=this.kernels[name];
    const resources=bindings.map(([key])=>this.buffers[overrides[key]??key]);
    const key=[name,axis,...bindings.map(([k])=>overrides[k]??k)].join(':');
    let bind=this.bindCache.get(key);
    if (!bind) {
      bind=this.device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[
        {binding:0,resource:{buffer:this.uniforms[axis]}},
        ...resources.map((buffer,j)=>({binding:j+1,resource:{buffer}})),
      ]});
      this.bindCache.set(key,bind);
    }
    const pass=encoder.beginComputePass();
    pass.setPipeline(pipeline); pass.setBindGroup(0,bind);
    pass.dispatchWorkgroups(this.groupsX,this.groupsY); pass.end();
  }

  // Set real-valued fields. Call only when no commands using old state remain
  // unsubmitted. Queue ordering handles already submitted work.
  setState(f,u) {
    if (this.disposed) throw new Error('Solver disposed.');
    if (f.length!==this.n||u.length!==this.n) throw new RangeError('Incorrect field length.');
    for (const [name,field] of [['f',f],['u',u]]) {
      const complex=new Float32Array(this.n*2);
      for(let i=0;i<this.n;i++) complex[2*i]=field[i];
      this.device.queue.writeBuffer(this.buffers[name],0,complex);
    }
  }

  encode(encoder,steps=1) {
    if (this.disposed) throw new Error('Solver disposed.');
    if (!Number.isInteger(steps)||steps<0) throw new RangeError('Steps must be a nonnegative integer.');
    const b=this.buffers;
    const copy=(a,c)=>encoder.copyBufferToBuffer(b[a],0,b[c],0,this.bytes);
    const fft=(name,inverse=false)=>this.fft.encode(encoder,b[name],{inverse});
    const run=(name,axis=0,overrides={})=>this._run(encoder,name,axis,overrides);
    for(let step=0;step<steps;step++) {
      copy('f','fh'); copy('u','uh'); fft('fh'); fft('uh');
      if(this.options.spectralFilter) {
        run('mask'); copy('fh','f'); copy('uh','u');
        fft('f',true); fft('u',true); run('real',0,{v:'f'}); run('real',0,{v:'u'});
      }
      for(let axis=0;axis<3;axis++) {
        for(const [src,grad] of [['fh','gp'],['uh','gu']]) {
          run('wave',axis,{src,dst:'tf'}); fft('tf',true);
          run('pack',axis,{src:'tf',grad});
        }
      }
      run('init');
      for(let axis=0;axis<3;axis++) {
        run('flux',axis); fft('tf'); fft('tu'); run('accum',axis);
      }
      fft('af',true); fft('au',true);
      run('rhsF'); fft('tf'); run('combineF'); if(this.options.spectralFilter) run('maskOne',0,{v:'tf'}); fft('tf',true);
      run('rhsU',0,{nf:'tf'}); fft('tu'); run('combineU'); if(this.options.spectralFilter) run('maskOne',0,{v:'tu'}); fft('tu',true);
      copy('tf','f'); copy('tu','u');
      run('real',0,{v:'f'}); run('real',0,{v:'u'});
    }
  }

  async readState() {
    if (this.disposed) throw new Error('Solver disposed.');
    const staging=this.device.createBuffer({size:this.bytes*2,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST});
    const enc=this.device.createCommandEncoder();
    enc.copyBufferToBuffer(this.buffers.f,0,staging,0,this.bytes);
    enc.copyBufferToBuffer(this.buffers.u,0,staging,this.bytes,this.bytes);
    this.device.queue.submit([enc.finish()]);
    try {
      await staging.mapAsync(GPUMapMode.READ);
      const values=new Float32Array(staging.getMappedRange());
      const f=new Float32Array(this.n), u=new Float32Array(this.n);
      for(let i=0;i<this.n;i++) { f[i]=values[2*i]; u[i]=values[2*this.n+2*i]; }
      staging.unmap();
      return {f,u};
    } finally { staging.destroy(); }
  }

  dispose() {
    if(this.disposed) return;
    this.fft.dispose();
    for(const b of [...Object.values(this.buffers),...this.uniforms]) b.destroy();
    this.bindCache.clear(); this.disposed=true;
  }
}
