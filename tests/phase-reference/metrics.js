export function measure(phi, {nx, ny, nz, dx = 1}, bins = 360) {
  const projection = new Uint8Array(nx * ny);
  const contacts = {xMin:0,xMax:0,yMin:0,yMax:0,zMin:0,zMax:0};
  let finite = true, ice = 0, min = Infinity, max = -Infinity;
  const lower=[nx,ny,nz], upper=[-1,-1,-1];
  for (let z=0;z<nz;z++) for (let y=0;y<ny;y++) for (let x=0;x<nx;x++) {
    const v = phi[x+nx*(y+ny*z)];
    if (!Number.isFinite(v)) { finite=false; continue; }
    min=Math.min(min,v); max=Math.max(max,v);
    if (v<=0) continue;
    ice++; projection[x+nx*y]=1;
    const pos=[x,y,z];
    for(let a=0;a<3;a++) {lower[a]=Math.min(lower[a],pos[a]);upper[a]=Math.max(upper[a],pos[a]);}
    if(x===0) contacts.xMin++;
    if(x===nx-1) contacts.xMax++;
    if(y===0) contacts.yMin++;
    if(y===ny-1) contacts.yMax++;
    if(z===0) contacts.zMin++;
    if(z===nz-1) contacts.zMax++;
  }
  const radii = [];
  for(let a=0;a<bins;a++) {
    const angle=2*Math.PI*a/bins, c=Math.cos(angle), s=Math.sin(angle);
    let r=0;
    for(let d=0;d<Math.hypot(nx,ny)/2;d+=.25) {
      const x=Math.round((nx-1)/2+d*c), y=Math.round((ny-1)/2+d*s);
      if(x>=0&&x<nx&&y>=0&&y<ny&&projection[x+nx*y]) r=d;
    }
    radii.push(r);
  }
  const mean=radii.reduce((a,b)=>a+b,0)/bins;
  let c6=0,s6=0;
  radii.forEach((r,a)=>{c6+=r*Math.cos(12*Math.PI*a/bins);s6+=r*Math.sin(12*Math.PI*a/bins);});
  return {projection, metrics:{finite, min,max,ice,contacts,meanRadiusCells:mean,
    minRadiusCells:Math.min(...radii),maxRadiusCells:Math.max(...radii),
    sixfoldAmplitudeCells:2*Math.hypot(c6,s6)/bins,
    iceBounds:ice?{lower,upper,extent:[0,1,2].map(a=>(upper[a]-lower[a]+1)*dx),
      centerSpan:[0,1,2].map(a=>(upper[a]-lower[a])*dx)}:null,radii}};
}

export function range(values) {
  let finite=true, min=Infinity, max=-Infinity;
  for(const v of values) {
    if(!Number.isFinite(v)) {finite=false;continue;}
    min=Math.min(min,v);max=Math.max(max,v);
  }
  return {finite,min:Number.isFinite(min)?min:null,max:Number.isFinite(max)?max:null};
}
