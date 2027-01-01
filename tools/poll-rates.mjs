// Deterministic 10-minute scheduling comparison. No physical USB or BLE operation.
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const {Monitor}=await import(pathToFileURL(resolve(process.argv[2]||'dist','monitor.js')));
globalThis.document={hidden:false};
let now=0;
const clock=Date.now;
const oldPerf=globalThis.performance;
Date.now=()=>now;
Object.defineProperty(globalThis,'performance',{value:{now:()=>now},configurable:true});
const out={};
try{
 for(const kind of ['stable','charging','low','quiet','BLE','Serial','passive','sleep','strict','hidden']){
  now=1000000;let count=0,next;
  const finish=now+600000;
  const m=new Monitor({},()=>{},()=>{});
  const d={opened:true};const reader={kind:'mouse',quiet:kind==='quiet',interval:kind==='BLE'?60000:kind==='strict'?300000:0};
  if(kind!=='passive')reader.read=async()=>{count++;return kind==='sleep'?{off:true}:{level:kind==='low'?10:78,charging:kind==='charging'};};
  const s=m.create(d,reader,kind==='BLE');s.serial=kind==='Serial';
  document.hidden=kind==='hidden';
  m.schedule=(_,ms)=>{next=now+ms};
  while(now<finish){
    next=undefined;await m.poll(s);
    if(!next)break;
    assert.ok(next>now);now=next;
  }
  out[kind]=count/10;m.drop(d);
 }
}finally{Date.now=clock;Object.defineProperty(globalThis,'performance',{value:oldPerf,configurable:true});}
console.log(JSON.stringify(out));
