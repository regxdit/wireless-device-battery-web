import {profile} from '../dist/protocols.js';
import {gameSirPad} from '../dist/controllers.js';
import {report,arr,key} from './fixtures-core.mjs';
import assert from 'node:assert/strict';
export async function gamepads(render,select=profile){
 const checked=[];
 async function run(v,p,family,page,usage,id,n,frame,display,out,outputLength=n){
  const c={usagePage:page,usage,inputReports:[report(id,n)],outputReports:out==null?[]:[report(out,outputLength)]};
  const d={vendorId:v,productId:p,productName:family,collections:[c]};
  const reader=select(d);assert.equal(reader?.kind,'gamepad',key(d));
  let x;
  if(out==null){
    assert.ok(reader.ids.includes(id));x=reader.input(frame);
  }else{
    x=await reader.read({ask:(cmd,decode)=>{
      assert.equal(cmd[0],out);
      return decode(typeof frame==='function'?frame(cmd):frame);
    }});
  }
  assert.ok(x,key(d));
  if(out!=null){
    const invalid={...d,collections:[{...c,outputReports:[]}]};
    assert.ok(!profile(invalid)?.read,key(d)+' incomplete output');
    const wrong={...d,collections:[{...c,usagePage:2}]};
    assert.ok(!profile(wrong)?.read,key(d)+' bad page');
  }
  if(render)await render(d,reader,x,display);
  checked.push({id:key(d),driver:family,via:x.via||reader.via,kind:reader.kind,name:reader.name,device:d,display,charging:(x.samples?.[0]||x).charging,writes:out!=null?1:0});
 }
 for(const p of [0x268,0x42f]){
  const r=arr(49,1);r[30]=4;await run(0x54c,p,'DualShock 3',1,5,1,48,r,'3/4');
 }
 for(const p of [0x5c4,0x9cc,0xba0,0xce6,0xdf2])for(const bt of [false,true]){
  if(bt&&p===0xba0)continue;
  const ps5=p===0xce6||p===0xdf2,id=bt?(ps5?49:17):1;
  const r=arr(bt?78:64,id);r[ps5?(bt?54:53):(bt?32:30)]=!ps5&&!bt?23:7;
  await run(0x54c,p,ps5?'DualSense':'DualShock 4',1,5,id,r.length-1,r,!ps5&&!bt?'≈70%':'≈75%');
 }
 for(const p of [0x2006,0x2007,0x2009,0x200e,0x2017,0x2019,0x201a])await run(0x57e,p,'Nintendo',1,5,48,48,arr(49,48,0,96),'3/4');
 for(const p of [0x2e0,0x2fd,0xb05,0xb13,0xb20,0xb21,0xb22])await run(0x45e,p,'Xbox Bluetooth',1,5,4,1,arr(2,4,6),'3/4');
 for(const p of [0x1304,0x1305])await run(0x28de,p,'Steam Controller',0xff00,1,67,14,arr(15,67,1,73),'73%');
 for(const p of gameSirPad){
   const r=arr(64,18);r[36]=73;await run(0x3537,p,p===0x575?'GameSir Cyclone 2':'GameSir',0xfff0,64,18,63,r,'73%');
 }
 for(const p of [0x1098,0x10bd,0x100f,0x1040,0x1141,0x105a,0x10be]){
   const r=arr(64,1,1,21);r[18]=73;await run(0x3537,p,'GameSir',0xff7a,1,0,64,r,'73%',0);
 }
 for(const p of [0x10ed,0x10ef,0x10e8,0x10e9]){
   const r=arr(64,32,0,35);r[21]=73;await run(0x3537,p,'GameSir',0xff7a,1,0,64,r,'73%',0);
 }
 for(const p of [0x6009,0x6012,0x202f,0x202e,0x301b,0x301a,0x310a]){
   const r=arr(64,1);r[14]=73;await run(0x2dc8,p,'8BitDo',1,5,1,63,r,'73%');
 }
 for(const p of [0x2502,0x2401,0x2501,0x2414,0x2601]){
   const id=p===0x2501?3:0;
   await run(0x37d7,p,'Flydigi',0xffa0,1,id,63,cmd=>cmd[3]===7?arr(63,90,165,7,1,0):arr(63,90,165,1,0,0,149,1,0,0,0,0,7),'≈70%',id);
 }
 for(const p of [0x5130,0x5127,0x5160,0x5191,0x5159,0x5173,0x5174])await run(0x20bc,p,'BEITONG',255,3,2,63,arr(64,2,21,73,0,1),'73%',2);
 for(const p of [0x100e,0x103e,0x1050]){
   const r=arr(64,6,0,10,1);r[13]=73;
   await run(0x3537,p,'GameSir SAP',0xffa0,1,6,63,r,'73%',7,31);
 }
 for(const p of [0x61eb,0x61ec,0x61ed,0x61ee])await run(0x17ef,p,'Legion Go',0xffa0,3,4,8,arr(9,4,60,116,0,0,73,1,83,1),'73%');
 for(const p of [0x310b,0x2069]){
   const r=p===0x310b?arr(64,2,4,4,0,33,1):arr(64,2,4,0,0,192,0,46);
   r[p===0x310b?18:21]=73;
   await run(0x2dc8,p,'8BitDo',p===0x310b?0xff7a:0xffa0,1,2,63,r,'73%',129);
 }
 const r=arr(64,165,6,4,73,0,248);
 await run(0x413d,0x2104,'BIGBIG WON',0xff7a,1,0,64,r,'≈73%',0);
 return checked;
}
