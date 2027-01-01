// Input packets are never stored. Only the reported battery field is interpreted.
// GPL-3.0-or-later.
import {report,size,level} from './protocols.js';

const pad={kind:'gamepad',via:'hid'};
const passive={...pad,throttle:900};
const gaugeAt=offset=>(id,b)=>b.byteLength>offset?b.getUint8(offset):undefined;
const charging={level:null,charging:true};
const off={off:true};
const at=(c,type,id)=>{const r=report(c,type,id);return r?size(r):0;};
const ioPair=(c,i,o,n)=>at(c,'input',i)>0&&at(c,'output',o)===n;
const radio={...pad,via:'radio'};

function playstation(p,r) {
  const ps5=p===0xce6||p===0xdf2;
  const bt=r[0]!==1;
  const v=r[ps5?(bt?54:53):(bt?32:30)];
  if(v===undefined) return;
  const step=v&15,state=v>>4;
  if (ps5) {
    if(step>10||state>2) return;
    return level(state===2?100:Math.min(100,step*10+5),state===1,state!==2);
  }
  if(p===0xba0&&v===0) return off;
  const cable=!!(v&16);
  // A DS4 emulation can return nothing but a zero byte on USB. That's not 5%.
  if(!bt&&p!==0xba0&&!cable||step>11||!cable&&step>10) return;
  return level(Math.min(100,step*10+(cable?0:5)),cable&&step<11,true);
}

export const gameSirPad=[
  0x1035,0x10c5,0x10c6,0x100b,0x0575,0x10b7,0x10b9,0x10c7,0x10c8,0x10c9,
  0x10ca,0x10cb,0x10cc,0x10cd,0x10ce,0x10fd,0x10fe,0x100a
];
function gamesir(d,find) {
  const p=d.productId;
  const index=gameSirPad.indexOf(p);
  if(index>=0&&(p!==0x575||/cyclone/i.test(d.productName))) {
    const c=find(0xfff0,64);
    if(![63,64].includes(at(c,'input',18))) return;
    const cable=[1,4,5,7,9,11,13,15].includes(index);
    const name=index<3?'GameSir G7 Pro 8K':index<5?'GameSir Cyclone 2':'GameSir G7 Pro';
    const parse=r=>{
      if([64,65].includes(r.length)&&r[0]===18&&r.subarray(1).some(Boolean)) return level(r[36],!!(r[35]&1));
    };
    const profile={...passive,batteryKey:(_,b)=>b.byteLength>=36?b.getUint8(35)*2+(b.getUint8(34)&1):undefined,name,via:cable?'cable':'radio',ids:[18],input:parse};
    // Prefer a push report. Use the documented information request as a fallback.
    if([63,64].includes(at(c,'output',15))) profile.read=io=>io.ask([15,index<3?242:index<5?3:11],parse,700);
    return profile;
  }
  const c=find(0xff7a,1);
  const high=[0x1141,0x105a,0x10be].includes(p);
  if((high||[0x1098,0x10bd,0x100f,0x1040].includes(p))&&ioPair(c,0,0,64)&&at(c,'input',0)===64)
    return {...pad,read:io=>io.ask([0,1,1],r=>{
      if(r.length<19||r[0]!==1||!r.subarray(2,7).some(Boolean)) return;
      if(!high&&r[18]===255) return charging;
      const n=high?r[18]&127:r[18];
      if(n) return level(n,high&&!!(r[18]&128));
    })};
  if([0x10ed,0x10ef,0x10e8,0x10e9].includes(p)&&at(c,'input',0)>=35&&at(c,'output',0)>=5)
    return {...pad,name:p>=0x10ed?'GameSir Cyclone 3':'GameSir N3S',read:io=>io.ask([0,32,0,4,36],r=>{
      if(r.length>=35&&r[0]===32&&r[1]===0&&r[2]===35) return level(r[21],r[22]===1);
    })};
  const sap=find(0xffa0);
  if([0x100e,0x103e,0x1050].includes(p)&&ioPair(sap,6,7,31)&&[63,64].includes(at(sap,'input',6))&&!sap.featureReports?.length)
    return {...pad,via:p===0x100e?'cable':'radio',read:io=>io.ask([7,3,10,1],r=>{
      if(r.length>=15&&r[0]===6&&r[2]===10&&r[3]===1) return r[13]===255?charging:level(r[13],false);
    })};
}
const flyModels={
  149:'Apex 6',150:'Apex 6 Pro',152:'Apex 6 Pro',84:'Apex 4',130:'Vader 5 Pro',
  132:'Direwolf 4',146:'Direwolf 4',147:'Direwolf 4',148:'Direwolf 4',151:'Direwolf 4',
  128:'Apex 5',129:'Apex 5',133:'Apex 5',134:'Apex 5',135:'Apex 5'
};
function flydigi(p,cs) {
  const id=p===0x2501?3:0;
  if(!cs.some(c=>c.usagePage===0xffa0&&c.usage<=1&&at(c,'output',id)>=5&&c.inputReports?.some(i=>size(i)>=11))) return;
  let arch;
  return {...pad,read:async io=>{
    const query=(cmd,param)=>io.ask([id,90,165,cmd,param,0],frame=>{
      const r=frame[0]===90?frame:frame.subarray(1);
      if(r[0]===90&&r[1]===165&&r[2]===cmd&&r.length>=(cmd===7?5:12)) return r;
    },800);
    if(arch===undefined) {
      const a=await query(7,0);
      if(a) arch=a[3]===1&&a[4]===0;
    }
    const r=await query(1,2);
    if(!r) return;
    const offset=!r[5]&&r[4]?4:5, model=r[offset],power=r[offset+6]>>4,step=r[offset+6]&15;
    const max=[149,150,152].includes(model)?10:5;
    if(!flyModels[model]||power>2||step>max) return;
    return {...level(power===2?100:step*100/max,power===1,true),name:'Flydigi '+flyModels[model],
      via:arch===undefined?'hid':r[offset+1]===(arch?1:2)?'radio':'cable'};
  }};
}
const betop={0x5130:'KP70',0x5127:'KP40',0x5160:'KP70B',0x5191:'KP20',0x5159:'KP20D',0x5173:'KP70C',0x5174:'KP70C'};
export function controller(d,cs) {
  const {vendorId:v,productId:p}=d;
  const find=(page,u)=>cs.find(c=>c.usagePage===page&&(u===undefined||c.usage===u));
  const game=cs.find(c=>c.usagePage===1&&[4,5].includes(c.usage));
  // DualShock 3 / Navigation Controller. 0xEE has no percentage.
  if(v===0x54c&&[0x268,0x42f].includes(p)&&game&&at(game,'input',1)===48) {
    return {...passive,batteryKey:gaugeAt(29),name:p===0x268?'DualShock 3':'PlayStation Navigation',ids:[1],input:r=>{
      if(r.length!==49||r[0]!==1||r[1]===255) return;
      const b=r[30];
      if(b===238) return charging;
      if(b===239) return level(100,false);
      if(b<=5) return {bars:b===1?1:Math.max(0,b-1),level:null,charging:false,detail:['empty','critical','low','medium','high','full'][b]};
    }};
  }
  if(v===0x54c&&game&&[0x5c4,0x9cc,0xba0,0xce6,0xdf2].includes(p)) {
    const ds5=p===0xce6||p===0xdf2,bt=ds5?49:17;
    const long=report(game,'input',bt);
    const ids=long?[bt]:[1];
    if(!long&&!report(game,'input',1)) return;
    return {...passive,batteryKey:gaugeAt(ds5?(long?53:52):(long?31:29)),name:ds5?(p===0xdf2?'DualSense Edge':'DualSense'):'DualShock 4',
      ids,via:long?'bt':p===0xba0?'radio':'cable',input:r=>ids.includes(r[0])?playstation(p,r):undefined};
  }
  if(v===0x57e&&[0x2006,0x2007,0x2009,0x200e,0x2017,0x2019,0x201a].includes(p)&&game&&report(game,'input',48)) {
    const name=({0x2006:'Joy-Con (L)',0x2007:'Joy-Con (R)',0x2009:'Nintendo Switch Pro Controller',0x200e:'Joy-Con Grip',0x2017:'SNES Controller',0x2019:'Nintendo 64 Controller',0x201a:'Genesis Controller'})[p];
    return {...passive,batteryKey:(_,b)=>b.byteLength>=2?b.getUint8(1)>>4:undefined,name:d.productName||name,ids:[48],input:r=>{
      if(r.length<13||r[0]!==48) return;
      const n=r[2]>>5;
      if(n<=4) return {level:null,bars:n,charging:!!(r[2]&16)&&n<4};
    }};
  }
  if(v===0x45e&&[0x2e0,0x2fd,0x0b05,0x0b13,0x0b20,0x0b21,0x0b22].includes(p)&&game&&at(game,'input',4)===1) {
    return {...passive,batteryKey:gaugeAt(0),ids:[4],via:'bt',input:r=>{
      // Xbox Bluetooth flags encode a coarse tier. USB power alone cannot prove charging.
      if(r.length!==2||r[0]!==4||r[1]===255||!(r[1]&12)) return;
      return {level:null,bars:1+(r[1]&3),charging:null};
    }};
  }
  if(v===0x17ef&&[0x61eb,0x61ec,0x61ed,0x61ee].includes(p)&&report(find(0xffa0,3),'input',4))
    return {...passive,batteryKey:(_,b)=>b.byteLength>=8?b.getUint32(4):undefined,via:'cable',ids:[4],input:r=>{
      if(r.length<9||r[2]!==116) return;
      const samples=[];
      for(const i of [5,7]) {
        const slot=i===5?1:2, state=r[i+1],n=r[i];
        if(!state&&!n) samples.push({slot,off:true});
        if(n<=100&&[1,3,4].includes(state)) samples.push({...level(n,state!==1),name:'Legion Go '+(i===5?'(L)':'(R)'),slot});
      }
      if(samples.length) return {samples};
    }};
  if(v===0x28de&&[0x1304,0x1305].includes(p)&&cs.some(c=>(c.usagePage>=0xff00||c===game)&&at(c,'input',67)>=14))
    return {...radio,name:'Steam Controller',ids:[67,121,70],input:r=>{
      if(r[0]!==67) return r[1]===1?off:undefined;
      if(r.length>=15&&[1,2,4].includes(r[1])) return level(r[2],r[1]===2);
    }};
  if(v===0x3537) return gamesir(d,find);
  if(v===0x37d7&&[0x2502,0x2401,0x2501,0x2414,0x2601].includes(p)) return flydigi(p,cs);
  if(v===0x20bc&&betop[p]&&at(find(255,3),'input',2)>0&&[63,64].includes(at(find(255,3),'output',2))) return {...radio,name:'BEITONG '+betop[p],
    read:io=>io.ask([2,21],r=>{
      if(r.length>=5&&r[0]===2&&r[1]===21&&r.subarray(2).some(Boolean)) return level(r[2],(r[4]&15)===1);
    })};
  if(v===0x413d&&p===0x2104&&ioPair(find(0xff7a,1),0,0,64)) return {...pad,name:d.productName||'BIGBIG WON',
    read:io=>io.ask([0,165,4,4,173],r=>{
      const b=r[0]?r:r.subarray(1), len=b[1];
      if(b[0]!==165||len<6||len>b.length||b[2]!==4||b[4]>1) return;
      if(b.subarray(0,len-1).reduce((sum,x)=>(sum+x)&255,0)===b[len-1]) return level(b[3],!!b[4],true);
    })};
}
