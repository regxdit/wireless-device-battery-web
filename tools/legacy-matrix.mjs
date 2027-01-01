// Replay the existing interface checks through an optional render callback.
import assert from 'node:assert/strict';
import {profile,level} from '../dist/protocols.js';
import {families} from '../dist/adapters.js';
import {serialProfile,serialFilters,SerialLink} from '../dist/serial.js';
import {verifyHeadsets} from './checked-headsets.mjs';
import {key,arr} from './fixtures-core.mjs';
const mock=(id,n)=>({reportId:id,items:[{reportCount:n,reportSize:8}]});
const frames=(a,...pairs)=>{const b=new Uint8Array(64);b.set(a);for(const [i,n] of pairs)b[i]=n;return b;};
async function adapters(emit,select){
for(const [driver,v,ids,page,u,i,o,n] of families){
for(const p of ids){
    const collection={usagePage:page,usage:u??1,inputReports:[mock(i,n)],outputReports:o==null?[]:[mock(o,n)]};
    const d={vendorId:v,productId:p,productName:'HID',collections:[collection]};
    const reader=select(d);
    assert.equal(reader?.driver,driver);
    d.collections=[{...collection,usagePage:0xfffe}];assert.notEqual(profile(d)?.driver,driver);
    d.collections=[{...collection,inputReports:[mock(i,n-1)]}];assert.notEqual(profile(d)?.driver,driver);
    d.collections=[collection];
    let seen=0;
    const io={ask:async(cmd,parse)=>{
      seen++;
      assert.equal(cmd[0],o);
      let b;
      switch(driver){
        case 'mchose_g3':assert.deepEqual(cmd,[0,85,48,165,11,46,1,1,1]);b=frames([170,48],[8,63],[9,1]);break;
        case 'atk_n9v2':assert.deepEqual(cmd,[85,101,1]);assert.deepEqual(parse(frames([85,10])),{off:true});b=frames([85,101,63,3]);break;
        case 'aw610m':b=frames([192,10,4],[6,1],[10,63]);break;
        case 'cherry_m50':b=frames([161,2],[20,2],[21,37],[22,63]);break;
        case 'akko':b=frames([4,0,0,26],[8,63],[9,1]);break;
        case 'dart':case 'hyperx_haste':b=frames([81,0,0,3,63,1]);break;
        case 'aula_x5':b=frames([10,cmd[1],0,0,1],[17,1],[18,63]);break;
        case 'keychron_nape':b=frames(cmd[1]===178?[178,0,0,0,64,4,1]:[167,49,63,1]).slice(0,32);break;
        case 'jabra':b=frames([5,0,4,cmd[3],200,18,2,1,63]);b[3]++;assert.equal(parse(b),undefined);b[3]--;break;
        case 'astro_a50_gen4':b=cmd[1]===114?frames([2,2,16],[15,2],[16,4],[17,191]):frames([2,2,1,cmd[1]===84?2:191]);break;
      }
      for(let end=0;end<b.length;end++)assert.equal(parse(b.subarray(0,end)),undefined);
      assert.equal(parse(new Uint8Array(b.length).fill(255)),undefined);
      return parse(b);
    }};
    if(reader.input){
      const b=driver==='rapoo_v700'?frames([189,1,0,110,100,100,0,2,63]).slice(0,24):frames([9,4,0,0,0,0,63,1]).slice(0,17);
      assert.equal(reader.input(b.slice(0,9)),undefined);
      const sample=reader.input(b);
      assert.deepEqual(sample,level(63,true));
      await emit(driver,d,reader,sample,0);
    }else{
      const sample=await reader.read(io);
      assert.deepEqual(sample,level(63,driver==='cherry_m50'?null:true));
      await emit(driver,d,reader,sample,seen);
      assert.ok(seen===1||seen===2);
    }
  }
}
}
export async function legacy(render,select=profile,serial={SerialLink,serialProfile}){
 const records=[];
 const emit=async (driver,d,p,x,writes)=>{
   const display=x.bars!=null?x.bars+'/'+(x.scale||4):(x.estimate?'≈':'')+x.level+'%';
   if(render)await render(d,p,x,display);
   records.push({driver,device:d,id:key(d),name:p.name,kind:p.kind,via:p.via,display,writes,charging:x.charging});
 };
 await adapters(emit,select);
 const tasks=[];
 verifyHeadsets(()=>{},(d,p,x)=>tasks.push([d,p,x]),select);
 for(const [d,p,x] of tasks)await emit(({0x1038:'Arctis',0x1b1c:'Corsair HID',0x3837:'MCHOSE V9/R9'})[d.vendorId],d,p,x,1);
 function unit(vendorId,productId,usagePage,id,n){
   const collection={usagePage,usage:1,inputReports:[mock(id,n)],outputReports:[mock(id,n)]};
   return {vendorId,productId,productName:'HID',collections:[collection]};
 }
 for(const page of [0xff90,0xff22]){
   const d=unit(0x291d,0x385d,page,85,63),p=select(d);
   const x=await p.read({ask:(cmd,parse)=>{assert.deepEqual(cmd,[85,101,1]);return parse(arr(64,85,101,59,2))}});
   assert.deepEqual(x,level(59,false));await emit('MCHOSE V9 Pro',d,p,x,1);
 }
 for(const pid of [0x577,0x57a,0xa55,0xa58,0x576,0x579,0xa4e,0xa51]){
   const d=unit(0x1532,pid,0xff14,2,63),p=select(d);
   let writes=0;
   await p.init({send:r=>{assert.equal(r[62],199);writes++}});
   const r=arr(64,2,2,96);r.set([33,1,1,37],10);const x=p.input(r);
   assert.deepEqual(x,level(37));assert.equal(writes,1);assert.equal(p.read,undefined);
   await emit('BlackShark',d,p,x,writes);
 }
 for(const info of serialFilters.filter(f=>f.usbVendorId===0x373b)){
   let stream,closed=0;const commands=[];
   const port={getInfo:()=>info,collections:[],vendorId:info.usbVendorId,productId:info.usbProductId,
     readable:new ReadableStream({start(c){stream=c}}),
     writable:new WritableStream({write(q){
       commands.push(q[2]);const b=arr(64,3,0,q[2],0,q[2]===4?1:201);
       stream.enqueue(b.slice(0,1));stream.enqueue(b.slice(1));
     }}),close:async()=>{closed++}};
   const link=new serial.SerialLink(port),p=serial.serialProfile(port),x=await p.read(link);
   assert.deepEqual(x,level(73,true));assert.deepEqual(commands,[4,3]);link.stop();
   await emit('N9',port,p,x,2);await new Promise(resolve=>setImmediate(resolve));assert.equal(closed,1);
 }
 return records;
}
