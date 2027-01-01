// Logitech HID++ and Razer battery transactions. GPL-3.0-or-later.
// Never probe unknown products with speculative transaction IDs or generic voltage curves.
import {report,size,level} from './protocols.js';

function interpolate(mv,volts,pct) {
  if(mv>=volts[0]) return 100;
  for(let i=1;i<volts.length;i++) if (mv>=volts[i]) {
    return Math.round(pct[i]+(mv-volts[i])*(pct[i-1]-pct[i])/(volts[i-1]-volts[i]));
  }
  return 0;
}
const adcCurves={
  0x0a66:[[4200,3850,3790,3750,3680,3330],[100,50,30,20,5,0]],
  0x0a5b:[[4180,3900,3800,3730,3650,3300],[100,70,50,25,5,0]],
  0x0a87:[[4180,3900,3800,3730,3650,3300],[100,70,50,25,5,0]],
  0x0aba:[[4150,3830,3780,3740,3670,3320],[100,50,30,20,5,0]],
  0x0ab5:[[4150,3830,3780,3740,3670,3320],[100,50,30,20,5,0]],
  0x0ac4:[[4175,3817,3766,3730,3664,3310],[100,50,30,20,5,0]],
  0x0aa7:[[4150,3830,3780,3740,3670,3320],[100,50,30,20,5,0]],
  0x0afb:[[4150,3830,3780,3740,3670,3320],[100,50,30,20,5,0]],
  0x0afe:[[4100,3950,3870,3840,3828,3820,3813,3790,3760,3730,3700,3670,3600],[100,97,93,89,86,83,78,66,48,30,14,5,0]]
};
function decode(f,p,pid) {
  if(!p||p.length<3) return;
  if(f===0x1004||f===0x1000) {
    if(p[2]>4||p[0]>100) return;
    if(!p[0]&&f===0x1004) {
      const detail=({1:'critical',2:'low',4:'good',8:'full'})[p[1]];
      if(detail) return {level:null,bars:({1:1,2:1,4:3,8:4})[p[1]],detail,charging:[1,2,4].includes(p[2])};
      if(p[2]===3) return level(100,false);
      return;
    }
    return level(!p[0]&&p[2]===3?100:p[0],[1,2,4].includes(p[2]));
  }
  const mv=p[0]*256+p[1],adc=f===0x1f20;
  if(mv<2800||mv>4500||adc&&!(p[2]&1)) return;
  if(adc) {
    const curve=adcCurves[pid];
    if(!curve) return;
    return level(interpolate(mv,...curve),!!(p[2]&2),true);
  }
  const normal=[[4186,4067,3989,3922,3859,3811,3778,3751,3717,3671,3646,3579,3500],[100,90,80,70,60,50,40,30,20,10,5,2,0]];
  return level(interpolate(mv,...normal),(p[2]&131)===128,true);
}
export function logitech(d,cs) {
  const pid=d.productId;
  // G435 special session can interrupt audio; never probe.
  if(pid===0x0adf||pid===0x0acb) return;
  // G533 uses a fixed HID++ 2.0 feature index (0x07) on FF43:0202 without root lookup.
  if(pid===0x0a66&&cs.some(c=>c.usagePage===0xff43&&c.usage===0x202&&sizeOrZero(c,'input',17)===19&&sizeOrZero(c,'output',17)===19)) {
    return {driver:'g533',name:'Logitech G533',kind:'headset',via:'radio',replyIds:[17],read:io=>io.ask([17,255,7,1],r=>{
      if(r.length<7||r[0]!==17||r[1]!==255) return;
      if(r[2]===255&&r[3]===7) return {off:true};
      if(r[2]!==7||r[3]!==1) return;
      const mv=r[4]*256+r[5];
      if(mv<3330||mv>4500) return {off:true};
      return level(interpolate(mv,...adcCurves[0x0a66]),r[6]===3,true);
    },1000)};
  }
  // ASTRO A50 Gen 5 (0B1C) and A50 X (0B0B) base stations on FF32:0074 report 02.
  if((pid===0x0b1c||pid===0x0b0b)&&cs.some(c=>c.usagePage===0xff32&&c.usage===0x74&&[63,64].includes(sizeOrZero(c,'input',2))&&[63,64].includes(sizeOrZero(c,'output',2)))) {
    return {driver:'astro5',name:pid===0x0b1c?'Logitech Astro A50 Gen 5':'Logitech Astro A50 X',kind:'headset',via:'radio',replyIds:[2],
      read:io=>io.ask([2,12,3,0,6,12],r=>{
        if(r.length<9||r[0]!==2||r[1]!==12||r[2]<6||r[2]+3>r.length||r[3]||r[4]!==6||![0,12].includes(r[5])||r[6]>100) return;
        return level(r[6],r[8]!==0);
      },1000)};
  }
  const usable=cs.filter(c=>c.usagePage===0xff00&&[1,2].includes(c.usage)||c.usagePage===0xff43&&(c.usage===0x202||pid===0xc54f&&[0x301,0x302].includes(c.usage)));
  const id=[17,16].find(i=>usable.some(c=>sizeOrZero(c,'input',i)===(i===17?19:6)&&sizeOrZero(c,'output',i)===(i===17?19:6)));
  if(!id) return;
  let seq=0, slots, lastScan=0;
  const live=new Map();
  const allowLegacy=[0xc52b,0xc532].includes(pid)&&usable.some(c=>sizeOrZero(c,'input',16)===6&&sizeOrZero(c,'output',16)===6);
  const legacy=new Set();
  async function registerBattery(io,slot){
    for(const register of [13,7]){
      const result=await io.ask([16,slot,129,register],r=>{
        if(r.length!==7||r[0]!==16||r[1]!==slot)return;
        if(r[2]===143&&r[3]===129&&r[4]===register)return false;
        if(r[2]!==129||r[3]!==register)return;
        if(register===13){
          const state=r[6]&240;
          if([48,80,144].includes(state))return level(r[4],state===80);
        }else{
          const n=({1:1,3:2,5:3,7:4})[r[4]];
          const charging=(r[5]&33)===33;
          if(!n&&charging&&!r[4])return {level:null,charging:true};
          if(n)return {level:null,bars:n,scale:4,detail:['','critical','low','good','full'][n],charging:r[5]&&!charging?null:charging};
        }
      },450);
      if(result)return result;
    }
  }
  async function call(io,slot,feature,fn,...args) {
    const cmd=(fn<<4)|[13,14,12,9][seq++%4];
    const result=await io.ask([id,slot,feature,cmd,...args],r=>{
      if(r.length<7||![16,17].includes(r[0])||r[1]!==slot) return;
      if(r[2]===feature&&r[3]===cmd) return r.subarray(4);
      if(allowLegacy&&slot<=6&&feature===0&&fn===1&&r[2]===143&&r[3]===0&&r[4]===cmd&&r[5]===1)legacy.add(slot);
      if([143,255].includes(r[2])&&r[3]===feature&&r[4]===cmd) return false;
    },500);
    return result||undefined;
  }
  async function describe(io,slot) {
    const info={name:slot===255?d.productName:'Logitech · '+slot,kind:'device',via:slot===255?'hid':'radio'};
    const index=(await call(io,slot,0,0,0,5))?.[0];
    if(!index) return info;
    const type=(await call(io,slot,index,2))?.[0];
    info.kind=({0:'keyboard',2:'keyboard',3:'mouse',4:'mouse',5:'mouse',8:'headset',11:'gamepad',12:'gamepad'})[type]||'device';
    const len=(await call(io,slot,index,0))?.[0];
    if(len&&len<=64) {
      const bytes=[];
      while(bytes.length<len) {
        const chunk=await call(io,slot,index,1,bytes.length);
        if(!chunk?.length) return info;
        bytes.push(...chunk);
      }
      info.name=new TextDecoder().decode(Uint8Array.from(bytes.slice(0,len))).replaceAll('\0','').trim()||info.name;
    }
    return info;
  }
  return {driver:'hidpp',manualOnly:pid===0xc53f,ids:[16,17],quiet:true,multi:true,input:r=>{
    const slot=r[1],meta=live.get(slot);
    if(r[0]===16&&r[2]===65&&r[3]&&slot>0&&slot<=6) {
      live.delete(slot);legacy.delete(slot);lastScan=0;
      return r[4]&64?{slot,off:true}:{wake:true};
    }
    if(meta&&r[2]===meta.index&&r[3]===0&&[0x1000,0x1004].includes(meta.feature)) {
      const x=decode(meta.feature,r.subarray(4),pid);
      if(x) return {...x,slot,...meta.info};
    }
  },read:async (io,emit)=>{
    if(!slots) {
      const rx=/receiver|bolt|unifying/i.test(d.productName);
      const ping=!rx&&pid!==0xc54f&&await call(io,255,0,1,0,0,90);
      slots=pid===0xc54f?[1]:ping?.[0]>=2?[255]:[1,2,3,4,5,6];
    }
    const scan=!lastScan||Date.now()<lastScan||Date.now()-lastScan>180000;
    if(scan) lastScan=Date.now();
    for(const slot of slots) {
      const known=live.get(slot);
      if(!known&&!legacy.has(slot)&&slots.length>1&&!scan)continue;
      if(!known&&!legacy.has(slot)&&slot!==255){
        const version=(await call(io,slot,0,1,0,0,90))?.[0];
        if(allowLegacy&&version===1)legacy.add(slot);
        if(!legacy.has(slot)&&!(version>=2))continue;
      }
      if(legacy.has(slot)){
        const x=await registerBattery(io,slot);
        if(x)emit({...x,slot,name:'Logitech · '+slot,kind:'device',via:'radio'});
        else legacy.delete(slot);
        continue;
      }
      let found=false;
      for(const feature of known?[known.feature]:[0x1004,0x1000,0x1001,0x1f20]) {
        const index=known?.index??(await call(io,slot,0,0,feature>>8,feature&255))?.[0];
        if(!index) continue;
        const sample=decode(feature,await call(io,slot,index,feature===0x1004?1:0),pid);
        if(!sample) continue;
        const info=known?.info||await describe(io,slot);
        live.set(slot,{index,feature,info});
        emit({...sample,...info,slot}); found=true; break;
      }
      if(!found&&known) {live.delete(slot);lastScan=0;}
    }
  }};
}
function sizeOrZero(c,t,id) {
  const item=report(c,t,id);
  return item?size(item):0;
}
const xor=b=>b.reduce((x,y)=>x^y,0);
// Documented Razer 90-byte feature battery PIDs and their single transaction ID.
// Unknown 0x1532 products are never probed with trial transaction IDs.
const razerMouse1F=new Set([
  0x0062,0x006f,0x0070,0x0077,0x0080,0x0086,0x0088,0x008f,0x0090,0x0094,0x0095,0x009a,0x009c,
  0x009e,0x009f,0x00a5,0x00a6,0x00a7,0x00a8,0x00aa,0x00ab,0x00af,0x00b0,0x00b3,0x00b4,0x00b6,
  0x00b7,0x00b8,0x00b9,0x00be,0x00bf,0x00c0,0x00c1,0x00c2,0x00c3,0x00c4,0x00c5,0x00c7,0x00c8,
  0x00cb,0x00cc,0x00cd,0x00d0,0x00d1,0x00d3,0x00d4,0x00d6,0x00d7,0x00da,0x00db,0x00de,0x00df,
  0x00e0,0x00e5,0x00e6
]);
const razerMouse3F=new Set([0x0059,0x005a,0x0072,0x0073,0x007c,0x007d]);
const razerMouseFF=new Set([0x001f,0x0024,0x0025,0x0032,0x003e,0x003f,0x0044,0x0045,0x007a,0x007b,0x0083]);
const razerKbd9F=new Set([0x025c,0x0271,0x0290,0x0296,0x02ba,0x02c9,0x02d2,0x02d5]);
const razerKbd1F=new Set([0x0258,0x0292,0x0298,0x02b9,0x02cd,0x02d4,0x02d7]);
const razerCables=new Set([
  0x0024,0x0044,0x0059,0x0070,0x0073,0x007a,0x007c,0x0080,0x0086,0x008f,0x009e,0x00a5,0x00a7,
  0x00aa,0x00af,0x00b6,0x00be,0x00c0,0x00c2,0x00c4,0x00c7,0x00cc,0x00d0,0x00d3,0x00d6,0x00da,
  0x00de,0x00e5
]);
export function razer90Spec(p){
  if(razerKbd9F.has(p)) return {tid:0x9f,kind:'keyboard'};
  if(razerKbd1F.has(p)) return {tid:0x1f,kind:'keyboard'};
  if(p===0x025a) return {tid:0x3f,kind:'keyboard'};
  if(razerMouse1F.has(p)) return {tid:0x1f,kind:'mouse',via:razerCables.has(p)?'cable':'radio'};
  if(razerMouse3F.has(p)) return {tid:0x3f,kind:'mouse',via:razerCables.has(p)?'cable':'radio'};
  if(razerMouseFF.has(p)) return {tid:0xff,kind:'mouse',via:razerCables.has(p)?'cable':'radio'};
}
export function razer(d,cs) {
  const p=d.productId;
  // Exclude audio-interrupting remote-mode headsets (BlackShark V2 Pro PS 1014, 2023 0555/0A49, Barracuda Pro/X).
  if([0x1014,0x0555,0x0a49,0x053a,0x053c,0x054e,0x0550,0x0552].includes(p)) return;
  const xbox=[0xa5b,0xa54].includes(p);
  let tx=64;
  if((xbox||p===0x57d||p===0x57c)&&cs.some(c=>[63,64].includes(sizeOrZero(c,'feature',7))&&(!xbox||c.usagePage===0xff82&&c.usage===1))) {
    async function query(io,cmd) {
      const t=xbox?1+tx++%31:tx++&255;
      const b=new Uint8Array(63);
      b.set([0,t,0,0,0,xbox?1:2,7,cmd,xbox?2:0]);
      b[61]=xor(b.subarray(2,61));
      await io.set(7,b);
      for(let i=0;i<5;i++) {
        await io.pause(35);
        const r=await io.get(7);
        if(r[0]===2&&r[1]===t&&r[5]>=2&&r[6]===7&&r[7]===cmd) return r[9];
      }
    }
    return {driver:'razer63',kind:'headset',via:p===0x57c||p===0xa54?'cable':'radio',interval:300000,read:async io=>{
      const n=await query(io,128);
      if(n<=100) return level(n,xbox?null:charging(await query(io,132)));
    }};
  }
  // Barracuda X Chroma (0574), BlackShark V2 HyperSpeed (0565), Kraken V4 (056B/056C): pure read-only FF14 report 02.
  if([0x0574,0x0565,0x056b,0x056c].includes(p)&&cs.some(c=>(c.usagePage===0xff14||p===0x0565&&c.usagePage===0xff00)&&c.usage===1&&[63,64].includes(sizeOrZero(c,'input',2))&&[63,64].includes(sizeOrZero(c,'output',2)))) {
    const cable=p===0x056b,domain=cable?0:0x80;
    const names={0x0574:'Razer Barracuda X Chroma',0x0565:'Razer BlackShark V2 HyperSpeed',0x056b:'Razer Kraken V4',0x056c:'Razer Kraken V4'};
    let seq=0;
    async function prop(io,cmd){
      const s=p===0x0574?0x60:0x60|(seq++&31);
      const q=new Uint8Array(64);
      q[0]=2;q[2]=s;q[6]=4;q[9]=domain;q[10]=cmd;
      q[62]=xor(q.subarray(0,62));
      return io.ask(q,r=>{
        if(r.length<64||r[0]!==2||r[10]!==cmd||r[12]<1||r[12]>48) return;
        const sum=xor(r.subarray(1,62));
        if(r[62]!==sum&&r[62]!==(sum^2)) return;
        if(p===0x0574&&r[1]===2&&r[2]===0x60&&r[6]===5&&r[8]===0x80&&r[9]===0x80&&r[11]===1&&r[12]===1) return r[13];
        if(p===0x0565&&r[2]===s) return r[13];
        if((p===0x056b||p===0x056c)&&(r[2]&31)===(s&31)&&r[8]===0x80&&(r[9]===domain||cable&&r[9]===0x80)&&r[11]===1) return r[13];
      },650);
    }
    return {driver:'razer_ff14',name:names[p],kind:'headset',via:cable?'cable':'radio',interval:60000,read:async io=>{
      const n=await prop(io,0x21);
      if(n==null||n>100) return;
      if(p===0x056b||p===0x056c) await io.pause(20);
      const c=await prop(io,0x2a);
      return level(n,c==null?null:c>0);
    }};
  }
  const spec=razer90Spec(p);
  if(!spec||!cs.some(c=>sizeOrZero(c,'feature',0)===90)) return;
  async function query(io,t,cmd) {
    const b=new Uint8Array(90);
    b.set([0,t,0,0,0,2,7,cmd]);
    b[88]=xor(b.subarray(2,88));
    await io.set(0,b);
    for(let i=0;i<3;i++) {
      await io.pause(i?40:20);
      const a=await io.get(0);
      if(a.length!==90||a[1]!==t||a[2]||a[3]||a[4]||a[5]!==2||a[6]!==7||a[7]!==cmd||xor(a.subarray(2,88))!==a[88]) continue;
      if(a[0]===2) return a[9];
      if(a[0]!==1) break;
    }
  }
  return {driver:'razer90',kind:spec.kind,via:spec.via||'hid',read:async io=>{
    const n=await query(io,spec.tid,128);
    if(n!==undefined) return level(Math.round(n*100/255),charging(await query(io,spec.tid,132)));
  }};
}
function charging(v){return v===0?false:v===1?true:null;}
