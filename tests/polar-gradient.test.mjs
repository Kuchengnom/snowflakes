import {horizontalBoundaries} from '../prototype/src/sim/experimental-solver.js';
import test from 'node:test';
import assert from 'node:assert/strict';
const exy=.2,ez=.05,table=horizontalBoundaries(exy,ez);
function boundary(c) {
  const x=Math.max(0,Math.min(256,(c+1)*128)),lo=Math.floor(x),hi=Math.min(lo+1,256);
  return table[lo]+(table[hi]-table[lo])*(x-lo);
}
function details(p) {
 const [x,y,z]=p,r=x*x+y*y,d=r+z*z,c=(z*z-r)/d,w=r/d;
 const t=Math.atan2(y,x),f=t-Math.round(t/(Math.PI/3))*Math.PI/3,tm=boundary(c);
 let raw=1+exy*Math.cos(6*t)+ez*c,rc=ez,rt=-6*exy*Math.sin(6*t);
 if(tm>0&&Math.abs(f)<tm){
   const b=6*exy*Math.sin(6*tm)/Math.sin(tm);
   raw=1+exy*Math.cos(6*tm)+ez*c-b*Math.cos(tm)+b*Math.cos(f);
   rc=ez*Math.cos(f)/Math.cos(tm);rt=-b*Math.sin(f);
 }
 const base=1+ez*c, dc=ez+w*(rc-ez)-.5*(raw-base),dtheta=w*rt;
 return {a:base+w*(raw-base),gradient:[
   dc*(-4*z*z*x/(d*d))+dtheta*(-y/r),
   dc*(-4*z*z*y/(d*d))+dtheta*(x/r),
   dc*(4*z*r/(d*d))
 ]};
}
test('sin² angular gradient agrees with central differences away from poles', () => {
  let max=0, sum=0, n=0;
  for(let i=1;i<2000;i++){
    const p=[Math.sin(i*12.31),Math.cos(i*4.97),Math.sin(i*2.35)*2];
    const a=details(p);
    for(let k=0;k<3;k++){
      const h=1e-5,pp=p.slice(),pm=p.slice();
      pp[k]+=h;pm[k]-=h;
      const fd=(details(pp).a-details(pm).a)/(2*h),e=Math.abs(fd-a.gradient[k]);
      max=Math.max(max,e);sum+=e*e;n++;
    }
  }
  // The analytical derivative assumes the exact C2 root. The interpolated
  // angular table introduces a small discrepancy against finite differences.
  assert.ok(max<5e-5, 'maximum gradient error '+max);
  assert.ok(Math.sqrt(sum/n)<2e-6, 'RMS gradient error '+Math.sqrt(sum/n));
});
