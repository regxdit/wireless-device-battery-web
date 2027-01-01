// Run using node --expose-gc tools/bench.mjs [dist]. Simulated DOM. No device or browser required.
import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {readFileSync} from 'node:fs';
const dir=resolve(process.argv[2]||'dist');
const {parseHTML}=createRequire(import.meta.url)('linkedom');
const {document,window}=parseHTML(readFileSync(join(dir,'index.html'),'utf8'));
const $=s=>document.querySelector(s);
const state=new Map();
Object.defineProperty(window.HTMLSelectElement.prototype,'value',{get(){return [...this.options].find(o=>o.selected)?.value||this.options[0]?.value;},set(n){const o=[...this.options].find(x=>x.value===String(n));if(o)o.selected=true;}});
Object.defineProperty(globalThis,'navigator',{value:{language:'en-US'},configurable:true});
Object.assign(globalThis,{document,window,localStorage:{getItem:k=>state.get(k),setItem:(k,v)=>state.set(k,v)},requestAnimationFrame:f=>setImmediate(f)});
const {Monitor}=await import(pathToFileURL(join(dir,'monitor.js')));
let monitor;
Monitor.prototype.listen=function(){monitor=this};
const makeElement=document.createElement.bind(document);let cards=0;
document.createElement=(name,...rest)=>{if(name==='article')cards++;return makeElement(name,...rest);};
await import(pathToFileURL(join(dir,'app.js')));
for(let i=0;i<3;i++){
  const s=monitor.create({},{name:'Bench '+i,kind:'mouse',via:'radio'},false);
  monitor.emit(s,{level:73,charging:false});
}
await new Promise(resolve=>setImmediate(resolve));
const tick=async()=>{monitor.changed();await new Promise(resolve=>setImmediate(resolve));};
for(let i=0;i<60;i++)await tick();
global.gc();const start=process.memoryUsage().heapUsed;const cpu=process.cpuUsage(),t0=performance.now();cards=0;
for(let i=0;i<1000;i++) await tick();
const elapsed=performance.now()-t0;const use=process.cpuUsage(cpu);global.gc();
console.log(JSON.stringify({cards,elapsedMS:Math.round(elapsed),cpuMS:Math.round((use.user+use.system)/1000),heapBeforeKiB:Math.round(start/1024),heapAfterKiB:Math.round(process.memoryUsage().heapUsed/1024)}));
process.exit(0);
