// Modular Wave 1-8 read-only WebHID battery readers for v1.0.2. GPL-3.0-or-later.
// Every reader requires a verified VID/PID, collection usage page/usage, report layout, and reply validation.
import {level,report,size,matches55} from './protocols.js';

const off={off:true};
const sum=a=>a.reduce((x,y)=>(x+y)&255,0);
const le=(r,i)=>r[i]+256*r[i+1];
const be=(r,i)=>256*r[i]+r[i+1];
const starts=(r,a)=>a.every((n,i)=>r[i]===n);
const len=(c,k,id)=>{const r=report(c,k,id);return r?size(r):0;};
const has=(cs,page,u,fn)=>cs.find(c=>c.usagePage===page&&(u==null||c.usage===u)&&fn(c));
const neutral=(name,fallback)=>{
  const s=(name||'').trim();
  return !s||/^(?:usb )?(?:2\.4g )?(?:wireless )?(?:receiver|dongle|device|gaming mouse|gaming keyboard|gaming ms|2\.4g wireless device)$/i.test(s)?fallback:s;
};
function interp(mv,volts,pct){
  if(mv>=volts[0])return 100;
  for(let i=1;i<volts.length;i++)if(mv>=volts[i])return Math.round(pct[i]+(mv-volts[i])*(pct[i-1]-pct[i])/(volts[i-1]-volts[i]));
  return 0;
}
function crc16ccitt(a){
  let c=0xffff;
  for(const b of a){c^=b<<8;for(let i=0;i<8;i++)c=c&0x8000?((c<<1)^0x1021)&0xffff:(c<<1)&0xffff;}
  return c;
}
function crc16ibm(a){
  let c=0xffff;
  for(const b of a){c^=b;for(let i=0;i<8;i++)c=c&1?((c>>1)^0x8005)&0xffff:(c>>1)&0xffff;}
  return c;
}
function teaBlock(buf,off,dec){
  const K=[0xcaa5baca,0xbc2a8a6d,0xca5a9eba,0x9bb88bca],D=0x9e3779b9;
  const dv=new DataView(buf.buffer,buf.byteOffset+off,8);
  let a=dv.getUint32(0,true),b=dv.getUint32(4,true);
  if(!dec){
    let s=0;
    for(let i=0;i<32;i++){
      s=(s+D)>>>0;
      a=(a+((((b<<4)+K[0])>>>0)^((b+s)>>>0)^(((b>>>5)+K[1])>>>0)))>>>0;
      b=(b+((((a<<4)+K[2])>>>0)^((a+s)>>>0)^(((a>>>5)+K[3])>>>0)))>>>0;
    }
  }else{
    let s=(D*32)>>>0;
    for(let i=0;i<32;i++){
      b=(b-((((a<<4)+K[2])>>>0)^((a+s)>>>0)^(((a>>>5)+K[3])>>>0)))>>>0;
      a=(a-((((b<<4)+K[0])>>>0)^((b+s)>>>0)^(((b>>>5)+K[1])>>>0)))>>>0;
      s=(s-D)>>>0;
    }
  }
  dv.setUint32(0,a,true);dv.setUint32(4,b,true);
}

// Exported tables for engineering inventory & tests (never rendered as UI catalog).
export const rawmRx=[0x2346,0x232a,0x232b,0x2335,0x2336,0x233b,0x233c,0x2347,0x234b];
export const rawmCable=[
  0x2328,0x2329,0x232c,0x232d,0x232e,0x232f,0x2330,0x2331,0x2332,0x2333,0x2334,0x2337,0x2338,
  0x2339,0x233a,0x233e,0x233f,0x2340,0x2341,0x2343,0x2344,0x2348,0x2349,0x234a,0x2352
];
export const em901xTable=[
  [0x3299,0x006c,'ENDORFY LIX Plus Onyx Wireless',false,true],[0x292b,0xf112,'Studio Pro WHG03P',false,true],
  [0x14a5,0xc009,'iRocks M31R',false,false],[0x260d,0x1090,'DAREU EM901X',true,true],
  [0x260d,0x1074,'DAREU EM901X',false,true],[0x25a7,0xfa7b,'Fantech Helios Go XD5',true,false],
  [0x25a7,0xfa7c,'Fantech Helios Go XD5',false,false],[0x260d,0x1125,'Sharkoon Skiller SGM50W',false,true],
  [0x047d,0x80d6,'Kensington SlimBlade Pro',false,true],[0x3299,0x006a,'ENDORFY LIX Plus',false,true],
  [0x3299,0x006e,'ENDORFY mouse',false,true],[0x3299,0x0074,'ENDORFY mouse',false,true],
  [0x3299,0x5406,'SPC Gear LIX Plus Wireless',false,true],[0x260d,0x1062,'DAREU mouse',false,true],
  [0x260d,0x1079,'DAREU mouse',false,true],[0x260d,0x1026,'DAREU mouse',false,true],
  [0x33e4,0x00aa,'G-Wolves Hati S',false,true],[0x33e4,0x001a,'G-Wolves HSK Plus ACE',false,true],
  [0x3554,0xfd01,'Lenovo Legion R360',false,true],[0x3554,0xfd13,'Carbon Wireless',false,true],
  [0x260d,0x2013,'DAREU EH755',false,true]
];
export const sxsMice=[
  [0x36a4,0x4000,'GAMEBOOSTER GB-WM18W',true,0],[0x36a4,0x4001,'GAMEBOOSTER GB-WM18W',false,0],
  [0xb6a4,0x4000,'OMW950',true,0],[0xb6a4,0x4001,'OMW950',false,0],
  [0xb6a4,0x40c1,'AULA SC580 EVO',false,0],[0xb6a4,0x40a1,'Fantech KANATA WG9RD',false,0],
  [0xb6a4,0x4091,'EWEADN G2 SE',false,0],[0xb6a4,0x4100,'W908 wireless mouse',true,0],
  [0x36a4,0x4080,'EGA M15',true,0],[0x36a4,0x4081,'GPW-II wireless mouse',false,0],
  [0xb832,0x0010,'FURYCUBE G11',true,0x10],[0xb832,0x0011,'FURYCUBE G11',false,0x10]
];
export const pressplayTable=[
  [0x6434,'Press Play ICARUS V2'],[0x642e,'AJAZZ AJ179 NearLink'],
  [0x6425,'AJAZZ NearLink mouse'],[0x6426,'AJAZZ NearLink mouse'],
  [0x642d,'AJAZZ AJ179 NearLink'],[0x6d25,'AJAZZ AJ159 NearLink'],
  [0x6d26,'AJAZZ AJ159 NearLink'],[0x6438,'AJAZZ NearLink mouse']
];
export const blkHeadsets=[
  [0x0d8c,0x0343,'MCHOSE V9 Pro'],[0x0d8c,0x05c7,'MCHOSE G9 Pro'],
  [0x0d8c,0x0331,'XIBERIA S21GS Pro'],[0x0d8c,0x0347,'XIBERIA K03S Wireless 7.1'],
  [0x0d8c,0x0379,'Graphite 2 Pro'],[0x2b0d,0x0168,'Lomz Clear W'],
  [0x3299,0x2725,'Crave Pro Wireless'],[0x1b1c,0x2a13,'Corsair HS35 v3 Wireless'],
  [0x10d6,0x0019,'VXE V1'],[0x38a6,0x0020,'AULA A8']
];

function decodeRawmStream(buf){
  const text=new TextDecoder('utf-8',{fatal:false}).decode(buf);
  const bm=text.match(/"battery":(\d+)[^0-9]/);
  if(bm){
    const n=Number(bm[1]);
    if(n>=0&&n<=100){
      const cm=text.match(/"chr":(\d+)[^0-9]/);
      const dm=text.match(/"dn":"([^"]{1,48})"/);
      const rawName=dm?.[1];
      const name=rawName?(/RAWM|SADES/i.test(rawName)?rawName:'RAWM '+rawName):undefined;
      return {...level(n,cm?Number(cm[1])!==0:null),...(name?{name}:{})};
    }
  }
  for(let i=buf.length-9;i>=0;i--){
    if(buf[i]===255&&buf[i+1]===255&&buf[i+2]===255&&buf[i+3]===255&&buf[i+4]===0x0b&&buf[i+5]===0x05&&buf[i+6]===0x17&&buf[i+7]<=100)
      return level(buf[i+7],buf[i+8]===1);
  }
}

export function waves(d,cs){
  const {vendorId:v,productId:p}=d;

  // 1. Shared 258A:0150 (RK S98 / LEOBOG K98 Pro / Redragon K761 PRO): FF02:0002 report 0x13.
  if(v===0x258a&&p===0x0150&&has(cs,0xff02,2,c=>len(c,'output',0x13)>=19&&len(c,'input',0x13)>=6)){
    const req=new Uint8Array(20);req[0]=0x13;req[1]=0x4a;req[2]=1;req[19]=(0x13+0x4a+1)&255;
    return {driver:'vgn_beiying',name:neutral(d.productName,'Wireless keyboard'),kind:'keyboard',via:'radio',replyIds:[0x13],read:io=>
      io.ask(req,r=>{
        if(r.length<7||r[0]!==0x13||r[1]!==0x4a||r[5]>100)return;
        if(r[2]===1&&r[5]===0&&r[6]===0)return;
        if(r[5]===0)return off;
        return level(r[5],(r[6]&0xf0)!==0);
      },1000)};
  }

  // 2. Philips Evnia SPK9418 (25AA:2012): FF01:0010 unnumbered 55 30 -> AA 30.
  if(v===0x25aa&&p===0x2012&&has(cs,0xff01,0x10,c=>len(c,'output',0)>=8&&len(c,'input',0)>=10)){
    return {driver:'vgn_hub',name:'Philips Evnia SPK9418',kind:'mouse',via:'radio',replyIds:[0],read:io=>
      io.ask([0,0x55,0x30,0xa5,0x0b,0x2e,1,1,1],r=>r.length>=10&&starts(r,[0xaa,0x30])&&r[8]<=100?level(r[8],r[9]===1):undefined,1000)};
  }

  // 3. ASUS ROG Delta II KJP (0B05:1D41) & ROG Cetra Open Wireless (0B05:1CAC).
  if(v===0x0b05&&p===0x1d41&&has(cs,0xff00,1,c=>len(c,'input',0xcc)>=8&&len(c,'output',0xcc)>=8)){
    const ask=(io,cmd)=>io.ask([0xcc,0x12,cmd],r=>{
      if(r.length<8||r[0]!==0xcc)return;
      if(r[1]===0xff&&r[2]===0xaa||r[1]===0x12&&r[5]===0xff&&r[6]===0xaa)return off;
      if(r[1]===0x12&&r[2]===cmd&&r[3]===0&&r[4]===0)return r.subarray(5);
    },1200);
    return {driver:'rog_pelta',name:'ROG Delta II KJP',kind:'headset',via:'radio',replyIds:[0xcc],read:async io=>{
      const d0=await ask(io,7);
      if(!d0)return;
      if(d0.off)return off;
      const n=d0[1]<=100?d0[1]:null;
      const ch=await ask(io,8);
      const charging=ch&&!ch.off?ch[0]===1:null;
      if(n==null&&charging!==true)return;
      return n==null?{level:null,charging:true}:level(n,charging);
    }};
  }
  if(v===0x0b05&&p===0x1cac&&has(cs,0xff00,1,c=>len(c,'input',0xcc)>=8&&len(c,'output',0xcc)>=8)){
    return {driver:'rog_cetra',name:'ROG Cetra Open Wireless',kind:'buds',via:'radio',replyIds:[0xcc],read:io=>
      io.ask([0xcc,0x12,0x12],r=>{
        if(r.length<8||r[0]!==0xcc)return;
        if(r[1]===0xff&&r[2]===0xaa||r[1]===0x12&&r[5]===0xff&&r[6]===0xaa)return off;
        if(r[1]!==0x12||r[2]!==0x12||r[3]||r[4])return;
        const at=i=>r[5+i]>=1&&r[5+i]<=100?r[5+i]:null;
        const l=at(0),ri=at(1),ca=at(2);
        const vals=[l,ri].filter(x=>x!=null);
        if(!vals.length)return off;
        return {...level(Math.min(...vals)),parts:[l,ri,ca,null]};
      },1200)};
  }

  // 9. Finalmouse UltralightX (361D:0100) & Starlight X (0300/0301).
  if(v===0x361d&&[0x0100,0x0300,0x0301].includes(p)){
    const star=p!==0x0100,outId=star?1:4,inId=star?2:5,first=star?57:21;
    if(has(cs,0xff00,star?null:1,c=>len(c,'input',inId)>=3&&len(c,'output',outId)>=3)){
      return {driver:'finalmouse',name:star?'Finalmouse Starlight X':'Finalmouse UltralightX',kind:'mouse',via:'radio',replyIds:[inId],read:async io=>{
        let pct=null,mv=0,ch=null,linked=null;
        const parse=r=>{
          if(r.length<4||r[0]!==inId)return;
          const inner=Math.min(r[1],r.length-2);if(inner<2)return;
          const n=Math.min(r[3],inner-2,r.length-4),pl=r.subarray(4,4+n);
          if(r[2]===5&&pl.length>=2){const x=le(pl,0);if(x>0&&x<5000)mv=x;}
          else if(r[2]===38&&pl.length>=3&&pl[0]<=100){pct=pl[0];const x=le(pl,1);if(x>0&&x<5000)mv=x;}
          else if(r[2]===37&&pl.length>=1)ch=pl[0]===1;
          else if(r[2]===36&&pl.length>=1)linked=pl[0]!==0;
          if((pct!=null||(!star&&mv>0))&&ch!=null)return true;
        };
        await io.send([outId,2,0x80|first,0]);
        await io.ask([outId,2,0x80|96,0],parse,900);
        if(linked===false&&pct==null&&!mv)return off;
        if(pct!=null)return level(pct,ch);
        if(mv>0)return level(interp(mv,[4380,4170,3880,3740,3660,3620,3000],[100,75,50,25,10,5,0]),ch,true);
      }};
    }
  }

  // 10. Hitscan Hyperlight X/N cable (3770:0136/0194; DFU 1136/1300 strictly refused).
  if(v===0x3770&&[0x1136,0x1300].includes(p))return;
  if(v===0x3770&&[0x0136,0x0194].includes(p)&&has(cs,0xffff,null,c=>len(c,'feature',0)===64)){
    return {driver:'hitscan_cable',name:p===0x0136?'Hitscan Hyperlight X':'Hitscan Hyperlight N',kind:'mouse',via:'cable',read:async io=>{
      await io.set(0,[0,0,2,2,0,0x83]);await io.pause(200);
      const r=await io.get(0);
      if(r.length<8||r[5]!==0x83||(r[0]&0xf0)!==0xa0)return;
      if((r[0]===0xa1||r[0]===0xa2)&&r[7]<=100)return level(Math.max(1,r[7]),r[6]===1);
      return off;
    }};
  }

  // 11. SCYROX V12M Ultra (395A:000A) & V12M (395A:0006).
  if(v===0x395a&&p===0x000a&&has(cs,0xff00,2,c=>[63,64].includes(len(c,'input',8))&&[63,64].includes(len(c,'output',8)))){
    const req=new Uint8Array(64);req[0]=8;req[1]=0x2e;req[63]=0x36;
    return {driver:'scyrox',name:'SCYROX V12M Ultra',kind:'mouse',via:'radio',replyIds:[8],read:io=>
      io.ask(req,r=>r.length>=7&&r[0]===8&&((r[1]===0x0e)||(r[1]===0x2e&&r[6]===1))&&r[4]<=100?level(r[4],r[5]===1):undefined,600)};
  }
  if(v===0x395a&&p===0x0006&&has(cs,0xff00,2,c=>[63,64].includes(len(c,'input',8))&&[63,64].includes(len(c,'output',8)))){
    const req=new Uint8Array(64);req[0]=8;req[1]=1;req[63]=9;
    return {driver:'scyrox_v12m',name:'Scyrox V12M',kind:'mouse',via:'radio',replyIds:[8],read:io=>
      io.ask(req,r=>[64,65].includes(r.length)&&r[0]===8&&r[1]===1&&r[3]!==0&&r[62]!==1&&r[4]<=3&&r[4]===r[5]&&r[7]>=1&&r[7]<=5&&r[20]<=100?level(r[20]):undefined,1200)};
  }

  // 12. RAWM mice (1915: 9 receivers + 25 cables = 34 PIDs): FF00:0001 unnumbered 64B JSON/event stream.
  if(v===0x1915&&(rawmRx.includes(p)||rawmCable.includes(p))&&has(cs,0xff00,1,c=>len(c,'input',0)===64&&len(c,'output',0)===64)){
    const cable=rawmCable.includes(p);
    return {driver:'rawm',name:'RAWM mouse',kind:'mouse',via:cable?'cable':'radio',replyIds:[0],read:async io=>{
      const unix=Math.floor(Date.now()/1000)>>>0;
      const chunks=[];let total=0;
      const feed=r=>{
        let pl;
        if(cable){if((r[0]&0xc0)!==0x80)return;pl=r.subarray(1,1+(r[0]&0x3f));}
        else{if(r.length<2||r[0]!==0xc0||(r[1]&0x80)===0)return;pl=r.subarray(2,2+(r[1]&0x7f));}
        if(!pl.length||total+pl.length>2048)return;
        chunks.push(pl.slice());total+=pl.length;
        const merged=new Uint8Array(total);let pos=0;for(const c of chunks){merged.set(c,pos);pos+=c.length;}
        return decodeRawmStream(merged);
      };
      const req=new Uint8Array(65);
      if(cable){
        req.set([0,0x8d,1,0x0d,3,0,0,unix&255,(unix>>8)&255,(unix>>16)&255,(unix>>24)&255]);
        await io.send(req);
        const ping=new Uint8Array(65);ping.set([0,0x84,0x0e,4,0,0]);
        for(let i=0;i<6;i++){const x=await io.ask(ping,feed,220);if(x)return x;}
      }else{
        req.set([0,0xc0,0x8d,1,0x0d,3,0,0,unix&255,(unix>>8)&255,(unix>>16)&255,(unix>>24)&255]);
        await io.send(req);
        const st=new Uint8Array(65);st.set([0,0x87,6,7,0x42,0,0,0,0]);
        return io.ask(st,feed,1400);
      }
    }};
  }

  // 13. DAREU Togran (260D:0042/0046 EK75 Pro, 1131/1148 A980 Pro, 0037 unnumbered): 000C:0001 feature 0A/00 (64B).
  if(v===0x260d&&[0x0042,0x0046,0x1131,0x1148,0x0037].includes(p)){
    const unnum=p===0x0037;
    if(has(cs,0x000c,1,c=>len(c,'feature',unnum?0:0x0a)===64)){
      const cable=p===0x0046||p===0x1148,kind=p===0x1131||p===0x1148?'mouse':'keyboard';
      const name=unnum?'DAREU keyboard':kind==='mouse'?'DAREU A980 Pro':'DAREU EK75 Pro';
      if(unnum){
        return {driver:'dareu_togran',name,kind,via:'radio',read:async io=>{
          const req=new Uint8Array(64);req.set([0x10,3,7,0x80]);
          await io.set(0,req);
          for(let i=0;i<3;i++){
            await io.pause(20);const r=await io.get(0);
            if(r.length>=10&&(r[0]&15)===2&&r[8]>0&&r[7]<=r[8])return level(Math.round(r[7]*100/r[8]));
          }
        }};
      }
      const ask=async(io,slot,cmd)=>{
        const req=new Uint8Array(64);req.set([slot<<4,cmd[0],cmd[1],cmd[2]]);
        await io.set(0x0a,req);
        for(let i=0;i<8;i++){
          await io.pause(30);const r=await io.get(0x0a);
          if(r.length>=10&&(r[0]&15)===2&&r[2]===cmd[1]&&r[3]===cmd[2])return r;
        }
      };
      return {driver:'dareu_togran',name,kind,via:cable?'cable':'radio',read:async io=>{
        let slots=cable?[0]:[];
        if(!cable){
          const pr=await ask(io,0,[6,0,0xa0]);if(!pr)return;
          const cnt=Math.min(pr[6],5);
          for(let i=0;i<cnt;i++)if(pr[7+3*i])slots.push(i+1);
        }
        for(const s of slots){
          const b=await ask(io,s,[4,7,0x80]);if(!b)continue;
          const max=b[8]||100,lvl=b[7];
          if(lvl<=max)return level(Math.round(lvl*100/max),b[6]===1);
        }
      }};
    }
  }

  // 14. DAREU EM901X / Fantech XD5 / Kensington SlimBlade Pro / ENDORFY / G-Wolves / Lenovo R360 (21 PIDs):
  //     Same-device FF02:0002 feature 08 (16B) + FF01:0000 input 09/08 (16B).
  const em=em901xTable.find(([vid,pid])=>vid===v&&pid===p);
  if(em&&has(cs,0xff02,2,c=>len(c,'feature',8)===16)&&has(cs,0xff01,0,c=>len(c,'input',9)===16||len(c,'input',8)===16)){
    const req=new Uint8Array(16);req[0]=4;req[15]=(0x55-8-4)&255;
    const isEm=em[4],cable=em[3];
    return {driver:'dareu_em901x',name:em[2],kind:v===0x047d?'trackball':'mouse',via:cable?'cable':'radio',replyIds:[9,8],read:io=>
      io.askFeature([8,...req],r=>{
        if(r.length!==17||r[1]!==4||r[6]>100)return;
        if(isEm?r[0]===9&&r[2]===0:(r[0]===8||r[0]===9)&&r[6]>=1&&r[7]<=1)return level(r[6],r[7]!==0);
      },1000)};
  }

  // 15. Passive receiver: EWEADN G2 (1D57:A001).
  if(v===0x1d57&&p===0xa001&&has(cs,0xff01,1,c=>len(c,'input',0x11)===4)){
    return {driver:'eweadn_g2',name:'EWEADN G2',kind:'mouse',via:'radio',ids:[0x11],
      input:r=>r.length===5&&r[0]===0x11&&r[3]===1&&r[4]>=1&&r[4]<=100?level(r[4]):undefined};
  }

  // 16. NuPhy WH80 / Kick75 IO / Node100 & EVO75s (19F5): 0001:0000 unnumbered 64B.
  if(v===0x19f5&&[0xa011,0x8f01,0x2620,0x1036].includes(p)&&has(cs,1,0,c=>len(c,'input',0)===64&&len(c,'output',0)===64)){
    const cable=p===0xa011||p===0x1036,name=p===0x2620?'NuPhy Kick75 IO':p===0x1036?'NuPhy Node100':'NuPhy WH80';
    return {driver:'nuphy',name,kind:'keyboard',via:cable?'cable':'radio',replyIds:[0],read:io=>
      io.ask([0,0x55,5,0,0x21,1,0x20,0,0],r=>{
        if(r.length!==64||!starts(r,[0xaa,5,0])||!starts(r.subarray(4),[1,0x20,0,0]))return;
        if(sum(r.subarray(4))!==r[3])return;
        const n=r[8]&127;
        return n<=100?level(n,!!(r[8]&128),true):undefined;
      },500)};
  }
  if(v===0x19f5&&p===0x8f17&&has(cs,1,0,c=>len(c,'input',0)===64&&len(c,'output',0)===64)){
    const keyed=(r,cmd)=>r.length===64&&r[0]===0xaa&&r[1]===cmd&&sum(r.subarray(4))===r[3]?r[8]^r[2]:undefined;
    return {driver:'evo75s',name:'EVO75s',kind:'keyboard',via:'radio',replyIds:[0],read:async io=>{
      const prof=await io.ask([0,0x55,4,0,0x10,0x10],r=>keyed(r,4),450);
      if(prof==null||prof>=8)return;
      const addr=prof*64+0x20,lo=addr&255,hi=addr>>8;
      const val=await io.ask([0,0x55,5,0,(1+lo+hi)&255,1,lo,hi],r=>keyed(r,5),450);
      if(val==null)return;
      const n=val&127;
      return n>=1&&n<=100?level(n,!!(val&128)):undefined;
    }};
  }

  // 17. QwertyKey QKM1 (248A:FF41): exact product name "QKM1" + VID/PID 248A:FF20 check.
  if(v===0x248a&&p===0xff41&&(d.productName||'').trim().toUpperCase()==='QKM1'&&has(cs,0x008c,1,c=>len(c,'feature',0x51)>=20)){
    return {driver:'qwertykey',name:'QwertyKey QKM1',kind:'mouse',via:'radio',read:async io=>{
      const req=new Uint8Array(20);req[0]=6;
      await io.set(0x51,req);
      for(let i=0;i<5;i++){
        await io.pause(40);const r=await io.get(0x51);
        if(r.length<20||r[0]!==6||r[1]!==1||le(r,3)!==0x248a||le(r,5)!==0xff20||![1,3].includes(r[9]&7))continue;
        if((r[9]&8)===0)return off;
        if(r[10]<=100&&r[11]<=1)return level(r[10],r[11]===1);
      }
    }};
  }

  // 18. Poly / Plantronics BT600 (047F:02EE/02F7): FFA2:0003 report 07.
  if(v===0x047f&&(p===0x02ee||p===0x02f7)&&has(cs,0xffa2,3,c=>len(c,'input',7)>=14&&len(c,'output',7)>=11)){
    const frame=(op,g,it,addr)=>[7,1,1,0x10,op===2?6:7,addr,0,0,op,g,it];
    const match=(r,op,g,it,addr)=>r.length>10&&starts(r,[7,1,1,0x10])&&r[5]===addr&&r[8]===op&&r[9]===g&&r[10]===it;
    return {driver:'poly',name:'Poly headset',kind:'headset',via:'radio',replyIds:[7],read:async io=>{
      await io.ask(frame(1,1,2,0x00),r=>match(r,8,1,2,0x00)?true:undefined,400);
      const ok=await io.ask(frame(1,1,2,0x20),r=>match(r,8,1,2,0x02)?true:undefined,800);
      if(!ok)return off;
      return io.ask(frame(2,0x0a,0x1a,0x20),r=>{
        if(r.length<14||!match(r,3,0x0a,0x1a,0x02))return;
        const lvl=r[11],cnt=r[12];
        if(cnt>=2&&lvl<cnt)return level(Math.round(lvl*100/(cnt-1)),r[13]!==0,true);
      },1000);
    }};
  }

  // 19. HAVIT Houyi M4 Pro X (32C2:0027): FF0F:0001 report 0E.
  if(v===0x32c2&&p===0x0027&&has(cs,0xff0f,1,c=>len(c,'input',0x0e)>=19&&len(c,'output',0x0e)>=15)){
    return {driver:'havit_houyi',name:'Havit Houyi mouse',kind:'mouse',via:'radio',replyIds:[0x0e],read:io=>
      io.ask([0x0e,0x20],r=>{
        if(r.length<20||r[0]!==0x0e||r[1]!==0x20)return;
        if((r[9]&0x80)===0)return off;
        const n=r[8]&127;
        return n<=100?level(n,!!(r[8]&128)):undefined;
      },1500)};
  }

  // 20. Niceboy MW400 (248A:FA02) & Genesis Zircon 660/Pro/500 G2 (331A:502D/502E/503C) & Zircon 880 Pro (331A:5032/503F).
  if((v===0x248a&&p===0xfa02||v===0x331a&&[0x502d,0x502e,0x503c].includes(p))&&has(cs,1,0,c=>len(c,'input',5)===32&&len(c,'output',5)===32)){
    const names={0xfa02:'Wireless mouse',0x502d:'Genesis Zircon 660',0x502e:'Genesis Zircon 660 Pro',0x503c:'Genesis Zircon 500 G2'};
    const mvTbl=[4200,4100,4000,3900,3800,3700,3500,3400,3200],pctTbl=[100,90,80,70,60,50,40,30,20];
    return {driver:'niceboy_zircon',name:names[p],kind:'mouse',via:'radio',replyIds:[5],read:io=>
      io.ask([5,0x24,0xfa,0x48],r=>{
        if(r.length<7||r[0]!==5||r[2]!==0xfa||r[3]!==0x48)return;
        if(!(r[4]|r[5]|r[6]))return off;
        const mv=Math.floor(le(r,4)*990/240);
        const idx=mvTbl.findIndex(m=>mv>=m);
        return level(idx>=0?pctTbl[idx]:10,r[6]!==0,true);
      },600)};
  }
  if(v===0x331a&&(p===0x5032||p===0x503f)&&has(cs,0xff00,1,c=>len(c,'feature',3)===63)){
    return {driver:'zircon_880',name:'Genesis Zircon 880 Pro',kind:'mouse',via:p===0x5032?'cable':'radio',read:async io=>{
      const req=new Uint8Array(63);req.set([0x22,0x50,0,2,0x4f,0x81]);
      await io.set(3,req);
      for(let i=0;i<5;i++){
        await io.pause(50);const r=await io.get(3);
        if(r.length>=6&&r[1]===0&&r[3]===2&&(r[5]&127)>=1&&(r[5]&127)<=100)return level(r[5]&127,!!(r[5]&128));
      }
    }};
  }

  // 21. Fantech Raigor III / 32C2:0064/0066 (FFB5:0001 report B5, 0x40 = link flag not 64%!) & HS6209 (32C2:0018).
  if((v===0x1ea7&&(p===0x0066||p===0x0064)||v===0x32c2&&(p===0x0064||p===0x0066))&&has(cs,0xffb5,1,c=>len(c,'input',0xb5)===7&&len(c,'output',0xb5)===7)){
    const parse=r=>{
      if(r.length!==8||r[0]!==0xb5)return;
      const b=r[1]===5&&r[2]===0x94&&r[3]===4&&r[6]<=100?r[6]:r[1]===0x67&&r[7]<=100?r[7]:null;
      if(b==null)return;
      if(b===0)return off;
      if(b===0x40)return; // link-only sentinel on Raigor III, never 64%
      return level(b);
    };
    return {driver:'raigor',name:v===0x1ea7?'Fantech Raigor':'2.4 GHz mouse',kind:'mouse',via:'radio',ids:[0xb5],replyIds:[0xb5],input:parse,
      read:io=>io.ask([0xb5,5,0,0,0,0,0,0],parse,1200)};
  }
  if(v===0x32c2&&p===0x0018&&has(cs,0xffb5,1,c=>len(c,'input',0xb5)===7&&len(c,'output',0xb5)===7)){
    return {driver:'hs6209',name:'HS6209 mouse',kind:'mouse',via:'radio',replyIds:[0xb5],read:io=>
      io.ask([0xb5,1,0,0,0,0,0,0],r=>r.length>=4&&r[0]===0xb5&&r[1]===1&&(r[3]&127)>=1&&(r[3]&127)<=100?level(r[3]&127):undefined,1200)};
  }

  // 22. Thunderobot ML903 NearLink (369B:0024): FFA0:0002 64B/65B report A0/A1.
  if(v===0x369b&&p===0x0024&&has(cs,0xffa0,2,c=>[63,64].includes(len(c,'input',0xa1))&&[63,64].includes(len(c,'output',0xa0)))){
    return {driver:'ml903_nearlink',name:'Thunderobot ML903',kind:'mouse',via:'radio',replyIds:[0xa1],read:io=>
      io.ask([0xa0,2],r=>[64,65].includes(r.length)&&r[0]===0xa1&&r[1]===2&&r[20]===2&&r[21]===0x25&&r[22]<=100?level(r[22]):undefined,1000)};
  }

  // 23. SXS-W910 macro pad (B6A4:4101) & 12 Yixintong mice (Attack Shark X2 Pro, AULA SC580 EVO, Fantech KANATA, EWEADN G2 SE, FURYCUBE G11).
  const sxs=v===0xb6a4&&p===0x4101?[0xb6a4,0x4101,'SXS-W910 macro pad',false,1,'keyboard']:sxsMice.find(([vid,pid])=>vid===v&&pid===p);
  if(sxs&&has(cs,0xff01,1,c=>len(c,'feature',6)===40)){
    let seq=1;
    const cable=sxs[3],sel=sxs[4],kind=sxs[5]||'mouse';
    const name=v===0xb6a4&&p===0x4001&&/x2pro/i.test(d.productName||'')?'Attack Shark X2 Pro':sxs[2];
    return {driver:'sxs_w910',name,kind,via:cable?'cable':'radio',read:async io=>{
      seq=(seq+1)&255||1;
      const req=new Uint8Array(40);req.set([0,sel,0x81,seq,0,0,0,3]);
      await io.set(6,req);
      for(let i=0;i<(sel===0x10?8:4);i++){
        await io.pause(50);const r=await io.get(6);
        if(r.length<11||r[0]!==0||r[1]!==sel||r[2]!==0x81||r[3]!==seq||r[7]!==3)continue;
        if(r[8]!==1&&!cable)continue;
        const n=r[9]&127;
        if(n>=1&&n<=100)return level(n,!!(r[9]&128));
      }
    }};
  }

  // 24. IPI PIAO (372E:1014), VGN F1 V2 SE+/Pro+ (391D:1A2E/1A37) & IPI WU (372E:10F8/10F9).
  if(v===0x372e&&p===0x1014&&has(cs,0xff00,1,c=>len(c,'feature',3)===63)){
    const ask=async(io,cmd,sub)=>{
      const req=new Uint8Array(63);req[1]=0x50;req[4]=cmd;req[5]=sub;req[0]=sum(req.subarray(1));
      await io.set(3,req);
      for(let i=0;i<4;i++){
        await io.pause(120);const r=await io.get(3);
        if(r.length<7||r[0]!==0x50||r[1]!==0||!r[2]||r[3]!==0)continue;
        if(r[4]===cmd)return r[6];
        if(sub&&(r[4]===sub||r[4]===(sub&127)))return r[5];
      }
    };
    return {driver:'piao',name:'IPI PIAO',kind:'mouse',via:'radio',read:async io=>{
      const lk=await ask(io,0x47,0);
      if(lk===0)return off;
      const b=await ask(io,0x4f,0x81);
      if(b!=null&&(b&127)<=100)return level(b&127,!!(b&128));
    }};
  }
  if((v===0x391d&&(p===0x1a2e||p===0x1a37)||v===0x372e&&(p===0x10f8||p===0x10f9))&&has(cs,0xff04,1,c=>len(c,'input',8)>=20&&len(c,'output',8)>=20)){
    const name=p===0x1a2e?'VGN Dragonfly F1 V2 SE+':p===0x1a37?'VGN Dragonfly F1 V2 Pro+':'IPI WU';
    return {driver:'mouse_uni',name,kind:'mouse',via:p===0x10f8?'cable':'radio',replyIds:[8],read:io=>
      io.ask([8,2,0,0,0,0xf5],r=>r.length>=10&&starts(r,[8,2,0])&&(r[3]&0x10)===0&&r[4]===4&&r[6]===1&&sum(r.subarray(0,10))===0xff&&(r[7]&127)>=1&&(r[7]&127)<=100?level(r[7]&127,!!(r[7]&128)):undefined,800)};
  }

  // 25. Ulanzi Vibe Key AU05 wireless microphone (FFF1:00DD): FFFC:0001 report 55 TEA, strict 5-min protected interval.
  if(v===0xfff1&&p===0x00dd&&has(cs,0xfffc,1,c=>[63,64].includes(len(c,'input',0x55))&&[63,64].includes(len(c,'output',0x55)))){
    const req=new Uint8Array(64);req[0]=0x55;req.set([1,1,2,1],1);
    for(let o=1;o<57;o+=8)teaBlock(req,o,false);
    return {driver:'ulanzi',name:'Ulanzi Vibe Key',kind:'microphone',via:'radio',interval:300000,replyIds:[0x55],read:io=>
      io.ask(req,r=>{
        if(r.length<17||r[0]!==0x55)return;
        const pl=r.slice(1,17);teaBlock(pl,0,true);teaBlock(pl,8,true);
        if((pl[0]&0x1f)!==1||(pl[1]&0x0f)!==1||pl[2]!==2||(pl[3]&0x10)===0)return;
        if(pl[11]&4)return off;
        const n=le(pl,6);
        return n<=100?level(n,pl[10]!==0):undefined;
      },800)};
  }

  // 26. CROCIRIS X7 (36F9:AA20), DARKRIM SHADOW (3654:6901), Press Play / AJAZZ NearLink (7768:*).
  if(v===0x36f9&&p===0xaa20&&has(cs,0xff0a,1,c=>len(c,'input',0)>=6&&len(c,'output',0)>=5)){
    return {driver:'crociris',name:neutral(d.productName,'CROCIRIS X7'),kind:'mouse',via:'radio',replyIds:[0],read:io=>
      io.ask([0,0xaa,0x12,0,0],r=>r.length>=6&&r[0]===0x55&&r[1]===0x12&&r[2]>=2&&r.length>=4+r[2]&&r[4]<=1&&r[5]>=1&&r[5]<=100?{...level(r[5],r[4]===1),full:r[2]>2&&r[6]===1&&r[5]===100}:undefined,1000)};
  }
  if(v===0x3654&&p===0x6901&&has(cs,0xff02,2,c=>len(c,'input',0)===64&&len(c,'output',0)===64)){
    let seq=0;
    return {driver:'darkrim',name:'DARKRIM SHADOW',kind:'headset',via:'radio',replyIds:[0],read:io=>{
      seq=(seq%15)+1;
      const body=new Uint8Array([0xfe,seq,0x10,0,1,0,1,2,0,1,0]);
      const crc=crc16ccitt(body);
      return io.ask([0,...body,crc>>8,crc&255],r=>{
        if(r.length<11||!starts(r,[0xfe,seq,0x10,0,2,0])||r[6]>1)return;
        const ln=le(r,7);if(ln>53||ln+11>r.length)return;
        const end=9+ln;if(crc16ccitt(r.subarray(0,end))!==be(r,end))return;
        for(let at=9;at+2<=end;){
          const k=r[at],sz=r[at+1];at+=2;if(at+sz>end)return;
          if(k===1&&sz===1&&(r[at]&127)<=100)return level(r[at]&127,!!(r[at]&128));
          at+=sz;
        }
      },800);
    }};
  }
  const pp=v===0x7768&&pressplayTable.find(([pid])=>pid===p);
  if(pp&&has(cs,0xffb2,1,c=>[63,64].includes(len(c,'input',6))&&[63,64].includes(len(c,'output',6)))){
    const parse=r=>{
      if(r.length>=8&&starts(r,[6,0xfa,3])&&r[5]===3&&r[6]<=100&&r[7]<=1)return level(r[6],r[7]===1);
      if(r.length>13&&r[0]===6&&r[1]===5&&(r[2]===0x24||r[2]===0x26)&&r[13]<=100)return level(r[13]);
    };
    return {driver:'pressplay_ajazz',name:pp[1],kind:'mouse',via:'radio',ids:[6],replyIds:[6],input:parse,
      read:io=>io.ask([6,5],parse,600)};
  }

  // 27. WOBKEY Wave 75 / PMO Aurora 80 / P75 / PMO 80 / Cidoo QK61 V2 / URX Core75 (36B0:3002/3009/3004/302B/3012).
  if(v===0x36b0&&[0x3002,0x3009,0x3004,0x302b,0x3012].includes(p)&&has(cs,0xff60,0x61,c=>{const n=len(c,'output',0);return(n===32||n===64)&&len(c,'input',0)===n;})){
    const c=has(cs,0xff60,0x61,c=>{const n=len(c,'output',0);return(n===32||n===64)&&len(c,'input',0)===n;});
    const out=len(c,'output',0),cable=p!==0x3002,payLen=out-8;
    const pmoNames={0x3009:'WAVE 75',0x3004:'Aurora 80',0x302b:'PMO P75',0x3012:'PMO 80'};
    return {driver:'via_pmo',name:pmoNames[p]||neutral(d.productName,'Wireless keyboard'),kind:'keyboard',via:cable?'cable':'radio',replyIds:[0],read:async io=>{
      if(!cable&&/urx/i.test(d.productName||'')){
        const vn=await io.ask([0,8,0,7],r=>r.length>=4&&starts(r,[8,0,7])&&r[3]>=1&&r[3]<=100?r[3]:undefined,600);
        if(vn!=null)return level(vn);
      }
      const start=await io.ask([0,0xaa,0x10,0,0,payLen],r=>r.length>8&&starts(r,[0xaa,0x10,0,0])&&r[7]===0x55?r:undefined,600);
      if(start){
        const bat=await io.ask([0,0xaa,0x30,0,0,0x18],r=>r.length>8&&starts(r,[0xaa,0x30,0,0])&&r[7]===0x55&&r[8]>=1&&r[8]<=100?r[8]:undefined,600);
        await io.send([0,0xaa,0x11,0,0,payLen]).catch(()=>{});
        if(bat!=null){
          const pid=start.length>12&&le(start,9)===0x36b0?le(start,11):p;
          return {...level(bat),...(pmoNames[pid]?{name:pmoNames[pid]}:{})};
        }
      }else if(!cable){
        const vn=await io.ask([0,8,0,7],r=>r.length>=4&&starts(r,[8,0,7])&&r[3]>=1&&r[3]<=100?r[3]:undefined,600);
        if(vn!=null)return level(vn);
      }
    }};
  }

  // 28. 8BitDo Retro 87 Keyboard (2DC8:2028 cable & 202E receiver ONLY when keyboard collection without gamepad!),
  //     ROCCAT Kone XP Air (1E7D:2CB2/2CB6), I-CHIP (056D:C077).
  if(v===0x2dc8&&(p===0x2028||p===0x202e)&&cs.some(c=>c.usagePage===1&&c.usage===6)&&!cs.some(c=>c.usagePage===1&&(c.usage===4||c.usage===5))&&has(cs,0xffa0,1,c=>len(c,'input',2)>=63&&len(c,'output',0x81)>=63)){
    const cable=p===0x2028;
    const ask=(io,cmd)=>io.ask([0x81,4,cmd],r=>r.length>=11&&r[0]===2&&r[1]===4?(r[2]===0xc0?off:r[2]===3&&r[3]===cmd?r[10]:undefined):undefined,400);
    return {driver:'retro87',name:'8BitDo Retro 87 Keyboard',kind:'keyboard',via:cable?'cable':'radio',replyIds:[2],read:async io=>{
      if(!cable){const lk=await ask(io,0x0b);if(lk?.off||lk===0)return off;}
      const n=await ask(io,0x0a);
      if(n?.off)return off;
      if(n!=null&&n<=100)return {...level(n,cable&&n<100),full:cable&&n===100};
    }};
  }
  if(v===0x1e7d&&(p===0x2cb2||p===0x2cb6)&&has(cs,0xff03,0xff00,c=>len(c,'feature',6)===29)){
    const cable=p===0x2cb2,target=cable?0:1;
    const ask=async(io,t,cmd,op)=>{
      const req=new Uint8Array(29);req.set([t,cmd,op]);
      await io.set(6,req);await io.pause(90);
      const r=await io.get(6);return r.length>=13?r:null;
    };
    return {driver:'roccat_xp_air',name:'ROCCAT Kone XP Air',kind:'mouse',via:cable?'cable':'radio',read:async io=>{
      if(!cable){
        for(const op of [4,5]){
          const r=await ask(io,0,0,op);
          if(!r||r[2]!==8||(op===5&&r[12]!==1))return off;
        }
      }
      const b=await ask(io,target,0x44,7);
      if(b&&b[1]===0x44&&b[2]===8&&b[5]<=1&&b[6]<=100)return level(b[6],b[5]===0);
    }};
  }
  if(v===0x056d&&p===0xc077&&has(cs,0xff00,1,c=>len(c,'input',0x0a)===63&&len(c,'output',0x0a)===63)){
    return {driver:'ichip',name:'I-CHIP wireless keyboard',kind:'keyboard',via:'radio',replyIds:[0x0a],read:io=>
      io.ask([0x0a,5],r=>r.length>15&&r[0]===0x0a&&r[1]===5&&r[14]>=1&&r[14]<=100?level(r[14]):undefined,600)};
  }

  // 29. Additional community-verified Wave 1-8 devices (Lofree, CHERRY, Huawei, Xiaomi, RK, Akko, ATK Battle Axe,
  //     ZD Ultimate, Icefall, DAREU A3 MAX, Yealink, Darmoshark M3 V2/M5 V2/M3 Ultra, Lingbao, Turtle Beach,
  //     MSI VERSA 300, Machenike L8 Pro, ARDOR, VGN Siren V2, iKF, XIBERIA K03S, Chimera V2, Zebronics).
  if(v===0x388d&&p===0x0025&&has(cs,0xff1c,0x92,c=>len(c,'input',8)>=63&&len(c,'output',8)>=63)){
    return {driver:'lofree_hyzen',name:'Lofree HYZEN67',kind:'keyboard',via:'radio',replyIds:[8],read:async io=>{
      await io.send([8,1]).catch(()=>{});
      const res=await io.ask([8,4],r=>r.length>=7&&r[0]===8&&r[1]===4&&r[6]>=1&&r[6]<=100?level(r[6],r[5]===1):undefined,700);
      await io.send([8,2]).catch(()=>{});
      return res;
    }};
  }
  if(v===0x046a&&p===0x01e8&&has(cs,0xff1c,0x92,c=>[63,64].includes(len(c,'input',4))&&[63,64].includes(len(c,'output',4)))){
    return {driver:'cherry_pixiu98',name:'CHERRY PIXIU98',kind:'keyboard',via:'radio',replyIds:[4],read:io=>
      io.ask([4,0x20,0,0x1a,6],r=>r.length>=10&&r[0]===4&&r[3]===0x1a&&r[7]!==0xfe&&r[7]!==0xff&&r[9]<=2&&r[8]>=1&&r[8]<=100?level(r[8],r[9]===1):undefined,1000)};
  }
  if(v===0x12d1&&(p===0x10dd||p===0x10db)&&cs.some(c=>c.usagePage>=0xffb0&&c.usagePage<=0xffb4&&c.usage===1&&[63,64].includes(len(c,'input',5))&&[63,64].includes(len(c,'output',5)))){
    return {driver:'huawei_cd28',name:p===0x10dd?'HUAWEI Mouse CD28':'HUAWEI Mouse CD28S',kind:'mouse',via:'radio',replyIds:[5],read:io=>
      io.ask([5,0x20,0,0x1a,6],r=>r.length>=10&&r[0]===5&&r[3]===0x1a&&r[7]!==0xfe&&r[7]!==0xff&&r[9]<=2&&r[8]>=1&&r[8]<=100?level(r[8],r[9]===1):undefined,600)};
  }
  if(v===0x2717&&p===0x50fc&&has(cs,0xff03,0,c=>len(c,'input',0)===32&&len(c,'output',0)===32)){
    return {driver:'xiaomi_mi4pro',name:'Xiaomi Mi Mouse 4 Pro',kind:'mouse',via:'radio',replyIds:[0],read:io=>
      io.ask([0,0,0x16],r=>r.length>=4&&starts(r,[0x16,2,1])&&r[3]>=1&&r[3]<=100?level(r[3]):undefined,800)};
  }
  if(v===0x258a&&p===0x0138&&has(cs,0xff02,2,c=>len(c,'feature',9)===519)){
    return {driver:'feature09_mouse',name:neutral(d.productName,'Wireless gaming mouse'),kind:'mouse',via:'radio',read:async io=>{
      await io.set(9,[0x0c,9,1,1,0,1,0]);
      for(let i=0;i<5;i++){
        await io.pause(40);const r=await io.get(9);
        if(r.length>=8&&starts(r.subarray(1),[9,1,1,0,1,0])&&r[7]>=1&&r[7]<=100)return level(r[7]);
      }
    }};
  }
  if(v===0x258a&&[0x0193,0x0218,0x010c].includes(p)&&cs.some(c=>c.usagePage>=0xff00&&len(c,'feature',p===0x010c?6:9)===519)){
    const rid=p===0x010c?6:9,name=p===0x0193?'Royal Kludge S85':p===0x0218?'Royal Kludge F99':neutral(d.productName,'Gaming keyboard');
    return {driver:'bytech916',name,kind:'keyboard',via:p===0x010c?'radio':'cable',read:async io=>{
      await io.set(rid,[0x87,0,0,1,0,2]);
      for(let i=0;i<3;i++){
        await io.pause(40);const r=await io.get(rid);
        if(r.length>=9&&starts(r,[0x87,0,0,1,0,2,0])&&r[7]>=1&&r[7]<=100)return level(r[7],(r[8]&0xf0)!==0);
      }
    }};
  }
  if(v===0x25a7&&p===0x2420&&has(cs,1,6,c=>len(c,'feature',0)===64)){
    return {driver:'akko_yzw',name:neutral(d.productName,'Wireless keyboard'),kind:'keyboard',via:'radio',read:async io=>{
      const req=new Uint8Array(64);req[0]=0x83;req[7]=0x7c;
      await io.set(0,req);
      for(let i=0;i<4;i++){
        await io.pause(25);const r=await io.get(0);
        if(r.length===64&&starts(r.subarray(3),[1,0,1])&&r[1]>=1&&r[1]<=100)return level(r[1],r[2]!==0);
      }
      await io.set(0,[0xfd]);await io.pause(25);
      const lk=await io.get(0);
      if(lk.length>=3&&lk[0]===0xaa&&lk[1]===0x55){
        await io.set(0,[0xfb]);await io.pause(25);
        const b=await io.get(0);
        if(b.length===64&&b[0]===1&&b[2]<=1&&b[3]<=1&&b[1]>=1&&b[1]<=100)return level(b[1]);
      }
    }};
  }
  if(v===0x413d&&p===0x2131&&has(cs,0xff10,1,c=>[63,64].includes(len(c,'input',0x81))&&[63,64].includes(len(c,'output',0x80)))){
    const steps={2:1,6:2,0:3,12:4,5:5,7:6,1:7,13:8};
    const parse=r=>{
      if(r.length<20||r[0]!==0x81||r[1]!==0xf9||r[4]!==0x0f)return;
      const st=steps[r[13]>>4];if(!st)return;
      return {level:null,bars:((st-1)%4)+1,scale:4,charging:st<=4};
    };
    return {driver:'atk_battle_axe',name:'ATK Battle Axe',kind:'gamepad',via:'radio',replyIds:[0x81],read:async io=>{
      const q1=[0x80,0xf9,0x41,0,0x0b,0x66,0xbe,0x40,0x70,0x9c,0x35,0x98,0x73,0x2e,0xd8,0x59];
      const q2=[0x80,0xf9,0x41,0,0x0b,0x64,0x3a,0xf2,0xb7,0xa0,0x98,0x6b,0x63,0xbd,0x97,0xfa];
      return (await io.ask(q1,parse,900))||(await io.ask(q2,parse,900));
    }};
  }
  if(v===0x413d&&p===0x2204&&has(cs,0xff7a,1,c=>len(c,'input',0)===64&&len(c,'output',0)===64)){
    return {driver:'zd_legend',name:'ZD Ultimate Legend',kind:'gamepad',via:'radio',replyIds:[0],read:io=>
      io.ask([0,0x5a,0x01,0x03,0x01,0x5f],r=>r.length>=6&&r[0]===0x5a&&r[1]===1&&r[4]<=100?level(r[4],r[5]===1):undefined,800)};
  }
  if(v===0x379a&&p===0x0921&&has(cs,0xff87,0x20,c=>[63,64].includes(len(c,'input',6))&&[63,64].includes(len(c,'output',6)))){
    return {driver:'icefall_g375',name:'Icefall PRO G375',kind:'keyboard',via:'radio',replyIds:[6],read:io=>
      io.ask([6,0x1f,0,0,2,0x21],r=>r.length>9&&r[0]===6&&r[1]===0x1f&&r[7]===0x55&&r[8]>=1&&r[8]<=100?level(r[8],r[9]!==0&&r[8]<100):undefined,800)};
  }
  if(v===0x260d&&p===0x2043&&has(cs,0x008c,1,c=>[63,64].includes(len(c,'input',2))&&[63,64].includes(len(c,'output',2)))){
    const req=new Uint8Array(64);req.set([2,0x12,1,0]);
    const c=crc16ibm(req.subarray(0,62));req[62]=c>>8;req[63]=c&255;
    return {driver:'dareu_a3',name:'DAREU A3 MAX',kind:'headset',via:'radio',replyIds:[2],read:io=>
      io.ask(req,r=>[64,65].includes(r.length)&&starts(r,[2,0x12,1,0])&&be(r,62)===crc16ibm(r.subarray(0,62))&&r[4]>=1&&r[4]<=100?level(r[4]):undefined,1000)};
  }
  if(v===0x6993&&p===0xb204&&has(cs,0xff00,0,c=>[63,64].includes(len(c,'input',0xc8))&&[63,64].includes(len(c,'output',0xc8)))){
    return {driver:'yealink',name:'Yealink headset',kind:'headset',via:'radio',replyIds:[0xc8],read:async io=>{
      const r0=new Uint8Array(64),r1=new Uint8Array(64);
      r0.set([0xc8,1,0x3c,0,0x2e,0x4a,0,0,0,0,0xda,0xda,0xda,0xda,0,0x43,0x21,0x44,0x2c,0xc8,3,6,0,0x10]);
      r1.set([0xc8,2,0x14,4]);r1[23]=r0.subarray(6).reduce((a,b)=>a^b,0);
      await io.send(r0);
      const bh=await io.ask(r1,r=>{
        if(r.length<43||r[0]!==0xc8||r[1]!==0x39||!starts(r.subarray(4),[0x3f,0,0x4a])||!starts(r.subarray(8),[0xda,0xda,0xda,0xda])||r[17]!==0xc8)return;
        const at=r[18]===3&&starts(r.subarray(21),[0x10,0x0e,0])?27:r[18]===0x3b&&starts(r.subarray(21),[8,0,0x0e])?25:-1;
        if(at>0&&!r[at+1]&&!r[at+2]&&!r[at+3]&&r[at]>=1&&r[at]<=100)return level(r[at]);
      },900);
      if(bh)return bh;
      return io.ask([0xc8,0x13,0x10,0,0x31,2,1,0,0,0,0,0,2],r=>r.length>=15&&r[0]===0xc8&&(r[1]>>3)===7&&(r[1]&5)===1&&r[4]===0x0a&&r[5]===0&&r[8]===2&&r[13]>=1&&r[13]<=100?level(r[13],r[14]===1):undefined,1500);
    }};
  }
  if(v===0x0bda&&(p===0xffe0||p===0xffe5)&&has(cs,0xffc1,1,c=>[63,64].includes(len(c,'input',0xb6))||[63,64].includes(len(c,'input',0xb4)))){
    const parse=r=>r.length>20&&(r[0]===0xb4||r[0]===0xb6)&&(r[1]===5||r[1]===6)&&(r[20]&127)>=1&&(r[20]&127)<=100?level(r[20]&127,!!(r[20]&128)):undefined;
    return {driver:'realtek_8k',name:p===0xffe5?'ZONE 51 Sage Pro':'Darmoshark / Motospeed mouse',kind:'mouse',via:'radio',replyIds:[0xb4,0xb6],read:async io=>{
      if(p===0xffe5)return io.ask([0xb5,6],parse,1200);
      for(const req of [[0xb3,5],[0xb3,6],[0xb5,5]]){const x=await io.ask(req,parse,500);if(x)return x;}
    }};
  }
  if(v===0x088d&&p===0x052f&&has(cs,0xff00,1,c=>len(c,'feature',0x0f)===32)){
    return {driver:'lingbao',name:'LINGBAO M1 Pro',kind:'mouse',via:'radio',read:async io=>{
      const r=await io.get(0x0f);
      if(r.length>=19&&starts(r.subarray(6),[0x4d,0x35,0x33,0x36])&&r[12]===0x4c&&r[13]===0x58&&r[18]===0&&r[17]>=1&&r[17]<=100)return level(r[17]);
    }};
  }
  if(v===0x10f5&&p===0x5004&&has(cs,0xff00,1,c=>len(c,'feature',3)===63)){
    const pkt=(cmd,pl=[])=>{const r=new Uint8Array(63);r.set([0,cmd,pl.length,0,1,...pl]);r[0]=sum(r.subarray(1));return r;};
    const exch=async(io,cmd,pl=[])=>{
      await io.set(3,pkt(cmd,pl));await io.pause(50);
      const r=await io.get(3);
      if(r.length<4||r[0]!==cmd||r[1]!==0)return null;
      const body=r.subarray(4,4+r[2]);
      return body.length===2&&body[0]===0xc0&&body[1]===2?null:body;
    };
    return {driver:'tb_burst_air',name:'Turtle Beach Burst II Air',kind:'mouse',via:'radio',read:async io=>{
      if(!await exch(io,0x80))return;
      try{
        const hdr=[0x40,0,0,0,0,0,0,10,0,0];
        const b1=await exch(io,0x82,hdr);
        if(!b1||!starts(b1,hdr.slice(0,9)))return;
        const blk=new Uint8Array(58);blk[0]=0x81;
        const b2=await exch(io,0x82,blk);
        if(b2&&b2.length>=11&&b2[0]===0x81&&b2[6]>=1&&b2[6]<=100)return level(b2[6],b2[8]!==0);
      }finally{await exch(io,0x81).catch(()=>{});}
    }};
  }
  if(v===0x10f5&&(p===0x2280||p===0x225e)&&has(cs,0xff13,1,c=>len(c,'input',7)>=61&&len(c,'output',6)>=61)){
    return {driver:'tb_airoha',name:p===0x2280?'Turtle Beach Stealth 500':'Turtle Beach Atlas Air',kind:'headset',via:'radio',replyIds:[7],read:io=>
      io.ask([6,7,0x80,5,0x5a,3,0,0xd6,0x0c,0],r=>r.length>=12&&r[0]===7&&r[4]===0x5d&&r[7]===0xd6&&r[8]===0x0c&&r[9]===0&&r[11]<=100?level(r[11]):undefined,900)};
  }
  if(v===0x0db0&&p===0xcbe2&&has(cs,0xff02,2,c=>len(c,'input',0)===64&&len(c,'output',0)===64)){
    return {driver:'msi_versa',name:'MSI VERSA 300 Wireless',kind:'mouse',via:'radio',replyIds:[0],read:io=>
      io.ask([0,0x55,0x01],r=>r.length>=4&&r[0]===0xaa&&r[1]===1&&r[3]>=1&&r[3]<=100?level(r[3]):undefined,600)};
  }
  if(v===0x1915&&(p===0x0801||p===0x0805)&&has(cs,0xff0a,1,c=>len(c,'input',0)===64&&len(c,'output',0)===64)){
    const req=new Uint8Array(65);req[1]=1;req[4]=1;req[64]=(0xa1-2)&255;
    return {driver:'darmoshark_v2',name:p===0x0805?'Darmoshark M3 Ultra':'Darmoshark mouse',kind:'mouse',via:'radio',replyIds:[0],read:io=>
      io.ask(req,r=>r.length>=64&&r[0]===1&&r[3]===1&&r[4]===1&&r[6]===0x15&&r[7]===0x19&&sum(r.subarray(0,64))===0xa1&&r[11]>=1&&r[11]<=100?level(r[11],r[10]===1):undefined,600)};
  }
  if(v===0x248a&&(p===0xffe2||p===0xff43)&&(has(cs,0xff01,1,c=>len(c,'feature',0x51)>=20)||has(cs,0x008c,1,c=>len(c,'feature',0x51)>=20))){
    return {driver:'telink_51',name:p===0xffe2?'Machenike L8 Pro':'ARDOR GAMING Fury Plus',kind:'mouse',via:'radio',read:async io=>{
      const req=new Uint8Array(20);req[0]=6;
      await io.set(0x51,req);
      for(let i=0;i<5;i++){
        await io.pause(40);const r=await io.get(0x51);
        if(r.length>=12&&r[0]===6&&r[1]===1&&((r[3]===0x8a&&r[4]===0x24)||(r[3]===0xe1&&r[4]===0xff))&&[0,8,9].includes(r[9]&15)&&r[11]<=1&&r[10]>=1&&r[10]<=100)
          return level(r[10],r[11]===1);
      }
    }};
  }
  if(v===0x391d&&(p===0x0003||p===0x0010)&&has(cs,0x008c,1,c=>len(c,'input',2)>=12&&len(c,'output',2)>=64)){
    return {driver:'vgn_siren',name:'VGN Siren V2',kind:'headset',via:'radio',replyIds:[2],read:io=>
      io.ask([2,0x0b,1],r=>r.length>=5&&starts(r,[2,0x0b,1])?(r[4]===0xff?level(10,null,true):r[4]<=9?level((r[4]+1)*10,null,true):undefined):undefined,1000)};
  }
  if(v===0x38b1&&[0x3411,0x3412,0x3419,0x341a].includes(p)&&has(cs,0xff00,1,c=>[63,64].includes(len(c,'input',3))&&[63,64].includes(len(c,'output',2)))){
    const names={0x3411:'iKF-V11 Pro',0x3412:'iKF-King G',0x3419:'iKF-V11 Pro 2.0',0x341a:'iKF-V11 Turbo'};
    return {driver:'ikf',name:names[p],kind:'headset',via:'radio',replyIds:[3],read:io=>
      io.ask([2,0x55,0x80,0,6,0,0xff,1,2,0xfa,0x0c,0xaa],r=>{
        if(r.length<12||r[0]!==3||r[1]!==0x55||(r[2]&0x80)===0||r[6]!==0xff)return;
        const ln=r[8];if(ln<2||r[9+ln]!==0xaa||r[9]!==0x0c||r[10]<1||r[10]>100)return;
        return level(r[10]);
      },1000)};
  }
  const blk=blkHeadsets.find(([vid,pid])=>vid===v&&pid===p);
  if(blk){
    const anyVendor=v===0x0d8c&&(p===0x0343||p===0x05c7);
    const c90=cs.find(c=>c.usagePage===0xff90&&matches55(c,true));
    const c=c90||(anyVendor?cs.find(c=>c.usagePage===0xff00&&matches55(c,true))||cs.find(c=>c.usagePage>=0xff00&&matches55(c,false)):null);
    if(c){
      const parseBlk=r=>{
        if(r.length<4||r.length>65||r[0]!==0x55)return;
        if(r[1]===10||r[1]===0x65&&r[3]===26)return off;
        if(r[1]!==0x65)return;
        if(r[2]===1&&r.subarray(3).every(b=>!b))return;
        if(!r[2]&&!r[3])return;
        if(r[3]===4&&r[2]<=100)return {...level(100,false),full:true};
        if(r[2]<=100&&(anyVendor?[0,2,3]:[2,3]).includes(r[3])&&(anyVendor||r[2]>=1))
          return level(r[2],r[3]===0||r[3]===3);
      };
      return {driver:'blk_headset',name:blk[2],kind:'headset',via:'radio',collection:c,prefer:c90?2:1,
        ids:[0x55,0],replyIds:[0x55,0],outputSize:63,tryUnnumbered:true,input:parseBlk,
        read:async io=>(await io.ask([0x55,0x65,1],parseBlk,1000))||(anyVendor?await io.ask([0x55,0x65,1],parseBlk,1000):undefined)};
    }
  }
  if(v===0x10d6&&p===0x4801&&(d.productName||'').trim()==='XIBERIA K03S'){
    const c=cs.find(c=>c.usagePage===0xff90&&matches55(c,true));
    if(c)return {driver:'xiberia_k03s',name:'XIBERIA K03S',kind:'headset',via:'radio',collection:c,prefer:2,ids:[0x55,0],replyIds:[0x55,0],outputSize:63,tryUnnumbered:true,read:io=>
      io.ask([0x55,0x65,1],r=>r.length>=4&&r.length<=65&&r[0]===0x55&&r[1]===0x65?(r[3]===4?{...level(100,false),full:true}:r[2]>=1&&r[2]<=100&&(r[3]===2||r[3]===3)?level(r[2],r[3]===3):undefined):undefined,1000)};
  }
  if(v===0x3554&&p===0xf512&&has(cs,0xff02,2,c=>len(c,'input',8)===16&&len(c,'output',8)===16)){
    const req=new Uint8Array(17);req[0]=8;req[1]=4;req[16]=(0x55-8-4)&255;
    return {driver:'chimera_v2',name:'Chimera V2',kind:'mouse',via:'radio',replyIds:[8],read:io=>
      io.ask(req,r=>r.length===17&&r[0]===8&&r[1]===4&&r[6]>=1&&r[6]<=100?level(r[6],r[7]===1):undefined,600)};
  }
  if(v===0x3554&&p===0xfc0a&&has(cs,0xff02,2,c=>len(c,'feature',6)>=7)){
    return {driver:'zebronics',name:'Zebronics wireless mouse',kind:'mouse',via:'radio',read:async io=>{
      const r=await io.get(6);
      if(r.length>=7&&r[0]===0&&r[1]===2&&r[4]<=100)return level(r[4]);
    }};
  }
}
