import {spawn} from 'node:child_process';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const profile=await mkdtemp(join(tmpdir(),'snow-polar-'));
const port=Number(process.env.DEBUG_PORT||9364);
const child=spawn(process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless=new','--enable-unsafe-webgpu',`--remote-debugging-port=${port}`,`--user-data-dir=${profile}`,'--no-first-run','about:blank'],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
try{
let version;for(let i=0;i<100;i++){try{version=await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();break}catch{await sleep(250)}}
if(!version)throw Error('chrome unavailable');
const page=await (await fetch(`http://127.0.0.1:${port}/json/new?http://127.0.0.1:${process.env.HTTP_PORT||8749}/tests/webgpu-spectral/grow.html`,{method:'PUT'})).json();
const ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});let id=0;const pending=new Map();ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.method==='Runtime.consoleAPICalled') console.error(m.params.args[0]?.value);if(pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id)}};
const send=(method,params)=>new Promise(r=>{let i=++id;pending.set(i,r);ws.send(JSON.stringify({id:i,method,params}))});
await send('Runtime.enable',{});await sleep(1000);
const expression=`(async()=>{
const {SpectralSolver}=await import('/prototype/src/sim/spectral-gpu.js');
const {initialState}=await import('/prototype/src/sim/experimental-solver.js');
const {measure,range}=await import('/tests/phase-reference/metrics.js');
const ad=await navigator.gpu.requestAdapter(),lim=ad.limits,dev=await ad.requestDevice({requiredLimits:{maxStorageBufferBindingSize:lim.maxStorageBufferBindingSize,maxBufferSize:lim.maxBufferSize}});
const p={nx:64,ny:64,nz:32,dx:.8,gamma:.5,lsat:1.6,u0:.8,exy:.2,ez:.05,seedRadius:8,seedHalfHeight:1};
const records=[], snapshots={};
for(const [mode,cap] of [ [${JSON.stringify(process.env.MODE==='sin2'?'sin2':'cap')},${Number(process.env.CAP||.0625)}] ]){
const snaps={};
for(const dt of [.0005,.00025]){
 const solver=new SpectralSolver(dev,{...p,dimensions:[64,64,32],dt,spectralFilter:true,polarRegularization:mode,polarCap:cap});
 const seed=initialState(p);solver.setState(seed.phi,seed.u);let done=0;
 for(const t of [.1,1,5]){
 const target=Math.round(t/dt);while(done<target){let n=Math.min(20,target-done);const e=dev.createCommandEncoder();solver.encode(e,n);dev.queue.submit([e.finish()]);await dev.queue.onSubmittedWorkDone();done+=n}
 const {f,u}=await solver.readState();const m=measure(f,p).metrics;
 let comparison=null;if(dt===.00025){const old=snaps[t];let fs=0,us=0,fmax=0,umax=0;for(let i=0;i<f.length;i++){let df=f[i]-old.f[i],du=u[i]-old.u[i];fs+=df*df;us+=du*du;fmax=Math.max(fmax,Math.abs(df));umax=Math.max(umax,Math.abs(du))}comparison={phiRms:Math.sqrt(fs/f.length),uRms:Math.sqrt(us/u.length),phiMax:fmax,uMax:umax}}else snaps[t]={f,u};
 records.push({mode,cap,dt,t,metrics:m,vapour:range(u),comparison});console.log(JSON.stringify({mode,cap,dt,t,finite:m.finite,comparison}));
 }
 solver.dispose()
}}dev.destroy();return {p,records}
})()`;
const result=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,timeout:1200000});if(result.exceptionDetails||!result.result?.result?.value) throw Error(JSON.stringify(result));console.log(JSON.stringify(result.result.result.value,null,2));ws.close();
}finally{child.kill();await new Promise(r=>child.once('exit',r));await rm(profile,{recursive:true,force:true})}
