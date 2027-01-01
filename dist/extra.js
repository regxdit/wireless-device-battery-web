// Additional read-only WebHID battery readers for v1.0.1. GPL-3.0-or-later.
// Every reader requires a verified VID/PID, collection usage page/usage, and report layout.
import {level,report,size,matches55} from './protocols.js';

const off={off:true};
const sum=a=>a.reduce((x,y)=>(x+y)&255,0);
const xor=a=>a.reduce((x,y)=>x^y,0);
const le=(r,i)=>r[i]+256*r[i+1];
const be=(r,i)=>256*r[i]+r[i+1];
const starts=(r,a)=>a.every((n,i)=>r[i]===n);
const len=(c,k,id)=>{const r=report(c,k,id);return r?size(r):0;};
const has=(cs,page,u,fn)=>cs.find(c=>c.usagePage===page&&(u==null||c.usage===u)&&fn(c));
const neutral=(name,fallback)=>{
  const s=(name||'').trim();
  return !s||/^(?:usb )?(?:2\.4g )?(?:wireless )?(?:receiver|dongle|device|gaming mouse|gaming keyboard)$/i.test(s)?fallback:s;
};
function interp(mv,volts,pct){
  if(mv>=volts[0])return 100;
  for(let i=1;i<volts.length;i++)if(mv>=volts[i])return Math.round(pct[i]+(mv-volts[i])*(pct[i-1]-pct[i])/(volts[i-1]-volts[i]));
  return 0;
}

// Rongyuan two-slot receivers (FFFF:0002, feature report 0, 64B).
export const rongyuanIDs=[
  0x046a012f,0x0db0197e,0x0db08e9a,0x145f0376,0x145f038d,0x14a5c045,0x25aa2008,0x25aa4008,0x25aa4018,
  0x31514011,0x31514014,0x31514017,0x31514021,0x31514027,0x3151402d,0x31514038,0x31515006,0x31515008,
  0x31515020,0x31515026,0x3151502b,0x31515031,0x31515037,0x31515038,0x3151503d,0x3151503f,0x31515040,
  0x31515042,0x31515045,0x3151504b,0x3151504e,0x31515050,0x31515052,0x31515055,0x3151505a,
  0x342de3e0,0x342de3e1,0x342de3e2,0x342de3e6,0x342de3e7,0x342de3e8,0x342de3f5,0x342de3f6,0x342de3f7,
  0x342de3fb,0x342de3fc,0x342de3fd,0x347aa302,0x347aa305,0x374aa205,0x374aa217,0x374aa220,0x374aa223,
  0x374aa226,0x374aa229,0x374aa234,0x374aa237,0x374aa251,0x374aa263,0x374aa268,0x374aa272,0x374aa311,
  0x374aa314,0x374aa319,0x374aa322,0x374aa329,0x374aa355,0x379a1803,0x379a1804,0x379a1807,0x38a90002,
  0x38ee0000,0x38ee0002,0x38ee0004,0x38ee0039,0x391d1a04,0x391d1a08,0x391d1a0e,0x391d1a13,0x391d1a25,
  0x391d1a2b,0x391d1a34,0x391d2017,0x391d2a05,0x391d2a07,0x39ab7000,0x39ab7003,0x39ab7006,0x39ab7007,
  0x39ab7008,0x39ab7009
];
const rongyuanSet=new Set(rongyuanIDs);

// Evision report 0x04 / command 0x1A family (FF1C:0092).
export const evisionTable=[
  [0x320f,0x226f,'Wireless mouse','mouse',0x02,false],
  [0x320f,0x50c3,'AJAZZ AK992','keyboard',0x00,false],
  [0x373b,0x1012,'ATK Z87','keyboard',0x06,false],
  [0x373b,0x1013,'ATK Z87','keyboard',0x06,true],
  [0x373b,0x1186,'ATK V87 PRO','keyboard',0x06,false],
  [0x373b,0x305f,'ATK V100','keyboard',0x06,false],
  [0x3738,0x00bb,'ENDORFY Celeris 1800','keyboard',0x00,false],
  [0x3738,0x00c5,'ENDORFY Thock V2 75% Wireless','keyboard',0x00,false]
];
const evisionNamed=[
  ['ajazz ak966','AJAZZ AK966',0],['atk v75x','ATK V75X',0],['vxe v75x','VXE V75X',0],
  ['vgn s99','VGN S99',6],['vgn v98pro v2','VGN V98pro V2',6],['vgn v98 pro','VGN V98 PRO',6],
  ['vgn v98pro','VGN V98pro',6],['vgn n75 pro','VGN N75 PRO',6],['vgn vxe75 v2','VGN VXE75 V2',6],
  ['vgn vxe75','VGN VXE75',6],['vxe v87','VXE V87',6],['vxe v87 rgb','VXE V87 RGB',6]
];

// SteelSeries Aerox / Prime wireless mice.
export const steelMice=[
  [0x1838,'SteelSeries Aerox 3 Wireless',false,false],[0x183a,'SteelSeries Aerox 3 Wireless',true,false],
  [0x1878,'SteelSeries Aerox 3 Wireless CS2',false,false],[0x187a,'SteelSeries Aerox 3 Wireless CS2',true,false],
  [0x1890,'SteelSeries Aerox 3 Wireless Gen 2',false,true],[0x1892,'SteelSeries Aerox 3 Wireless Gen 2',true,true],
  [0x1852,'SteelSeries Aerox 5 Wireless',false,false],[0x1854,'SteelSeries Aerox 5 Wireless',true,false],
  [0x185c,'SteelSeries Aerox 5 Wireless',false,false],[0x185e,'SteelSeries Aerox 5 Wireless',true,false],
  [0x1860,'SteelSeries Aerox 5 Wireless',false,false],[0x1858,'SteelSeries Aerox 9 Wireless',false,false],
  [0x185a,'SteelSeries Aerox 9 Wireless',true,false],[0x1840,'SteelSeries Prime Wireless',false,false],
  [0x1842,'SteelSeries Prime Wireless',true,false],[0x1848,'SteelSeries Prime Mini Wireless',false,false],
  [0x184a,'SteelSeries Prime Mini Wireless',true,false]
];

// EWEADN / Machenike L9 X1 / RK M3 (VID 372E, FF00:0001, feature 03, 63B).
export const eweadnTable=[
  [0x101f,'Machenike L9 X1 8K',false,2],[0x1020,'Machenike L9 X1 8K',true,2],[0x104f,'Machenike L9 X1 8K',true,2],
  [0x1019,'Royal Kludge M3',false,2],[0x102a,'Royal Kludge M3',true,2],
  [0x1026,'EWEADN wireless mouse',false,0],[0x1033,'EWEADN wireless mouse',false,0],
  [0x103d,'EWEADN wireless mouse',false,0],[0x1055,'EWEADN wireless mouse',false,0],
  [0x1027,'EWEADN S9 Ultra',true,0],[0x1029,'EWEADN S9 Pro',true,0],
  [0x105e,'EWEADN S9 Max',true,0],[0x108d,'EWEADN S9 Ultra+',true,0]
];

// WLMOUSE (36A7, FFFF feature 0, 64B).
export const wlmouseTable=[
  [0xa887,'WLmouse Beast X 4K'],[0xa885,'WLmouse Beast X Mini'],[0xa868,'WLmouse Beast X Mini Pro'],
  [0xa880,'WLmouse Beast X Max'],[0xa856,'WLmouse Beast X V2'],[0xa860,'WLmouse Beast G'],
  [0xa870,'WLmouse Beast X Pro'],[0xa878,'WLmouse Sword X 8K'],[0xa883,'WLmouse Beast X 8K']
];

// CHERRY keyboards (046A, FF1C:0092, report 04, 63B).
export const cherryKbd=[
  [0x00e3,'CHERRY MX 3.0S Wireless',true],[0x00ea,'CHERRY MX 3.0S Wireless',false],
  [0x01da,'CHERRY MX 8.3',true],[0x01db,'CHERRY MX 8.3',false],
  [0x01cf,'CHERRY MX 3.0S Wireless',false],[0x01c3,'CHERRY MX 8.2 Xaga',false],
  [0x0305,'CHERRY MX 3.0S Pro',false],[0x01ac,'CHERRY MX 2.0S Wireless',false]
];

// Darmoshark M3 Pro / Orbital Pathfinder / WAIZOWL OGM / Keychron M3 4K (FF0A:0001, 64B unnumbered, 0xA1 checksum).
export const m3proTable=[
  [0x1915,0x0723,'Darmoshark M3 PRO',false,'dm'],[0x1915,0x0725,'Darmoshark M3 PRO',false,'dm'],
  [0x1915,0x0734,'Darmoshark M3 PRO',false,'dm'],[0x1915,0x072d,'Darmoshark M3 PRO',true,'dm'],
  [0x1915,0x0746,'Orbital Pathfinder',false,'orb'],[0x1915,0x0747,'Orbital Pathfinder',true,'orb'],
  [0x1915,0x0727,'WAIZOWL OGM Wireless',false,'dm'],[0x1915,0x0728,'WAIZOWL OGM',false,'dm'],
  [0x1915,0x07a0,'WAIZOWL OGM',true,'dm'],[0x3434,0xd038,'Keychron M3 4K',false,'dm']
];

const nibl=[0,10,6,15,1,12,2,9,14,3,7,13,4,11,5,8];
const bEnc=x=>(nibl[x>>4]<<4)|((x&15)^8);
const bDec=x=>(nibl.indexOf(x>>4)<<4)|((x&15)^8);

function hyperxExtra(d,cs,v,p){
  // Cloud Flight 2 (03F0:0AC1): pure passive FF90 64B reports. Ignore 0x45 heartbeats.
  if(v===0x03f0&&p===0x0ac1&&has(cs,0xff90,null,c=>c.inputReports?.some(r=>size(r)>=63))){
    const c=has(cs,0xff90,null,c=>c.inputReports?.some(r=>size(r)>=63));
    const ids=c.inputReports.map(r=>r.reportId);
    return {driver:'hyperx_flight2',name:'HyperX Cloud Flight 2',kind:'headset',via:'radio',ids,
      batteryKey:(id,dv)=>id===0x45||(!id&&dv.byteLength&&dv.getUint8(0)===0x45)?0:undefined,
      input:r=>{
        if(r.length<3||r[0]===0x45)return;
        if(r[0]===0xfb&&r[1]===0x13&&r.length>=4&&r[3]<=100)return level(r[3]);
        if(r[0]===0x51&&r[1]===0x02&&r[2]<=100)return level(r[2]);
        if(r[0]===0xfb&&r[1]===0x09&&r[2]<=1)return {power:r[2]===1};
        if(r[0]===0xfb&&r[1]===0x0a&&r[2]<=1)return r[2]===0?off:undefined;
      }};
  }
  // Cloud II Core (0995/0795/069F) & Cloud III Wireless (05B7/0C9D/0FCC): FF13:0001 report 0x66 (61B data).
  if(v===0x03f0&&[0x0995,0x0795,0x05b7,0x0c9d,0x0fcc,0x069f].includes(p)){
    const c=has(cs,0xff13,1,c=>len(c,'input',0x66)>=61&&(len(c,'output',0x66)>=61||len(c,'feature',0x66)>=61));
    if(!c)return;
    const useFeat=!len(c,'output',0x66);
    const name=[0x0995,0x0795,0x069f].includes(p)?'HyperX Cloud II Core Wireless':'HyperX Cloud III Wireless';
    const send=(io,cmd,parse)=>useFeat?io.askFeature([0x66,cmd],parse):io.ask([0x66,cmd],parse,1200);
    return {driver:'hyperx_core',name,kind:'headset',via:'radio',replyIds:[0x66],read:async io=>{
      const n=await send(io,0x89,r=>r.length>=5&&r[0]===0x66&&(r[1]===0x89||r[1]===0x0d)&&(r[2]||r[3])&&r[4]<=100?r[4]:undefined);
      if(n==null)return;
      const st=await send(io,0x8a,r=>r.length>=3&&r[0]===0x66&&(r[1]===0x8a||r[1]===0x0c)&&r[2]<=2?r[2]:undefined);
      return {...level(n,st===1?true:st!=null?false:null),full:st===2&&n===100};
    }};
  }
  // Instant Pair 3-in-1 shared receivers (03F0:01BF, 01C5): same-device FF90 out + FFA0/FF90 in.
  if(v===0x03f0&&[0x01bf,0x01c5].includes(p)){
    const outC=has(cs,0xff90,null,c=>len(c,'output',0x70)>=1&&len(c,'output',0x50)>=1);
    const inC=has(cs,0xffa0,null,c=>len(c,'input',0x71)>=26&&len(c,'input',0x51)>=3)||has(cs,0xff90,null,c=>len(c,'input',0x71)>=26&&len(c,'input',0x51)>=3);
    if(!outC||!inC)return;
    const names={0x05be:'HyperX Cloud III S Wireless',0x0bc1:'HyperX Cloud Flight 2'};
    let seen=0;
    return {driver:'hyperx_tio',name:'HyperX Instant Pair',kind:'headset',via:'radio',multi:true,replyIds:[0x71,0x51],read:async io=>{
      const found=await io.ask([0x70,0x02],r=>{
        if(r.length<27||r[0]!==0x71||r[1]!==0x02)return;
        const list=[];
        for(let i=0;i<3;i++){
          const o=3+8*i,vid=le(r,o+2),pid=le(r,o+4);
          if(r[o+1]===1&&vid===0x03f0&&names[pid])list.push([i+1,pid]);
        }
        return list;
      },800);
      if(!found)return;
      const samples=[],mask=found.reduce((m,[slot])=>m|(1<<slot),0);
      for(let slot=1;slot<=3;slot++)if((seen&(1<<slot))&&!(mask&(1<<slot)))samples.push({slot,off:true});
      for(const [slot,pid] of found){
        const tag=0x02|(slot<<6);
        const x=await io.ask([0x50,tag],r=>r.length>=4&&r[0]===0x51&&r[1]===tag&&r[2]<=100?level(r[2],r[3]===1):undefined,800);
        if(x)samples.push({...x,slot,name:names[pid],kind:'headset'});
      }
      seen=mask;
      return samples.length?{samples}:undefined;
    }};
  }
  // Cloud Alpha Wireless (03F0:098D): FF43:0202 report 0x21 (30B data).
  if(v===0x03f0&&p===0x098d&&has(cs,0xff43,0x202,c=>len(c,'input',0x21)>=30&&len(c,'output',0x21)>=30)){
    return {driver:'hyperx_alpha',name:'HyperX Cloud Alpha Wireless',kind:'headset',via:'radio',replyIds:[0x21],read:async io=>{
      const ask=cmd=>io.ask([0x21,0xbb,cmd],r=>r.length>=4&&r[0]===0x21&&r[2]===cmd?r[3]:undefined,1000);
      const link=await ask(0x03);
      if(link===1)return off;
      const n=await ask(0x0b);
      if(n==null||n>100)return;
      const ch=await ask(0x0c);
      return level(n,ch==null?null:ch===1);
    }};
  }
  // Cloud II Wireless HP (0696/018B), Cloud Flight PS (0C8C), Cloud Stinger 2 (0D93): FF90:0303 report 0x06 (19B data).
  if(v===0x03f0&&[0x0696,0x018b,0x0c8c,0x0d93].includes(p)&&has(cs,0xff90,0x303,c=>len(c,'input',6)>=19&&len(c,'output',6)>=19)){
    const name=p===0x0c8c?'HyperX Cloud Flight (PS)':p===0x0d93?'HyperX Cloud Stinger 2 Wireless':'HyperX Cloud II Wireless';
    return {driver:'hyperx_cloud2_hp',name,kind:'headset',via:'radio',interval:p===0x0d93?300000:60000,replyIds:[6],read:async io=>{
      const ask=cmd=>io.ask([6,255,0xbb,cmd],r=>r.length>=8&&r[0]===6&&r[1]===255&&r[2]===0xbb&&r[3]===cmd?r:undefined,1000);
      const b=await ask(2);
      if(!b||b[7]>100)return;
      const ch=await ask(3);
      return level(b[7],ch?ch[4]===1:null);
    }};
  }
  // Cloud Stinger Core / Core DTS (0951:170B/1713/173F, 03F0:0A8E/0A93/0B93): FF00:0001 feature 0xFF (63B).
  if((v===0x0951&&[0x170b,0x1713,0x173f].includes(p)||v===0x03f0&&[0x0a8e,0x0a93,0x0b93].includes(p))&&has(cs,0xff00,1,c=>len(c,'feature',255)>=63)){
    const name=p===0x173f?'HyperX Cloud Core Wireless':'HyperX Cloud Stinger Core Wireless';
    return {driver:'hyperx_stinger',name,kind:'headset',via:'radio',interval:60000,read:async io=>{
      await io.set(255,[0x12,0x01]);await io.pause(25);
      const link=await io.get(255);
      if(link.length<12||link[10]!==1)return link[10]===0?off:undefined;
      await io.set(255,[0x12,0x05]);
      for(let i=0;i<5;i++){
        await io.pause(25);
        const b=await io.get(255);
        if(b.length<13||b[0]!==0x12||b[1]!==0x05)continue;
        const st=b[8],mv=le(b,10);
        if(![3,5,6].includes(st)||mv<3000||mv>4500)continue;
        const pct=st===6?100:interp(mv,[4150,3950,3820,3740,3660,3400],[100,80,55,30,10,0]);
        return {...level(pct,st===5,st!==6),full:st===6};
      }
    }};
  }
}

export function extra(d,cs){
  const {vendorId:v,productId:p}=d;
  const hx=hyperxExtra(d,cs,v,p);
  if(hx)return hx;

  // Redragon / Areson (25A7): same-device FF02:0002 feature 08 (16B) + FF01:0000 input 09 (16B).
  if(v===0x25a7&&[0xfa07,0xfa08,0xfa4a,0xfa59,0xfa3f,0xfa0c,0xfa0f,0xfa99].includes(p)){
    if(has(cs,0xff02,2,c=>len(c,'feature',8)>=16)&&has(cs,0xff01,0,c=>len(c,'input',9)>=16)){
      const req=new Uint8Array(17);req[0]=8;req[1]=4;req[16]=(0x55-sum(req.subarray(0,16)))&255;
      const xtrfy=p===0xfa99,cable=p===0xfa0c;
      const name=p===0xfa0c||p===0xfa0f?'AQIRYS Polaris Wireless':xtrfy?'Xtrfy M4 Wireless':neutral(d.productName,'Wireless mouse');
      return {driver:'areson',name,kind:'mouse',via:cable?'cable':'radio',replyIds:[9],read:io=>io.askFeature(req,r=>{
        if(r.length>=17&&sum(r.subarray(0,17))===0x55&&r[0]===9&&r[1]===4&&r[2]===0&&r[6]<=10)
          return level(r[6]*10,r[7]!==0,true);
        if(xtrfy&&r.length>=8&&r[1]===4&&r[6]>=1&&r[6]<=100&&r[7]<=1)return level(r[6],r[7]===1);
      })};
    }
  }

  // Redragon / SinoWealth stock receiver (258A:002F): exact feature-only FF00:0001 report 05 (7B data).
  if(v===0x258a&&p===0x002f&&has(cs,0xff00,1,c=>len(c,'feature',5)===7&&!c.inputReports?.length&&!c.outputReports?.length)){
    return {driver:'sinowealth',name:neutral(d.productName,'Wireless mouse'),kind:'mouse',via:'radio',read:async io=>{
      await io.set(5,[0x80]);await io.pause(100);
      const lk=await io.get(5);
      if(lk.length<3||lk[0]!==0x80)return;
      if(lk[1]!==1)return off;
      await io.set(5,[0x90]);await io.pause(100);
      const b=await io.get(5);
      if(b.length>=3&&b[0]===0x90&&b[1]===0x11&&b[2]<=100)return level(b[2]);
    }};
  }

  // Evision report 04 / command 1A (FF1C:0092) — Redragon M999, AJAZZ AK992/AK966, ATK Z87/V87/V100, IQUNIX F97, HECATE G3M Pro, ENDORFY.
  if(has(cs,0xff1c,0x92,c=>len(c,'input',4)>=10&&len(c,'output',4)>=10)){
    if(v===0x320f&&p===0x5048&&has(cs,0xff1c,0x92,c=>[63,64].includes(len(c,'input',4))&&[63,64].includes(len(c,'output',4)))){
      return {driver:'evision-iqunix',name:'IQUNIX F97',kind:'keyboard',via:'radio',replyIds:[4],read:io=>io.ask([4,0,0,0x1a,0],r=>{
        if(r.length>=10&&starts(r,[4,0,0,0x1a,0,0,0,1])&&r[8]<=100)return level(r[8],false);
      },1000)};
    }
    if(v===0x320f&&[0x706b,0x706e].includes(p)&&has(cs,0xff1c,0x92,c=>[63,64].includes(len(c,'input',4))&&[63,64].includes(len(c,'output',4)))){
      const cable=p===0x706b;
      return {driver:'evision-g3m',name:'Edifier HECATE G3M Pro',kind:'mouse',via:cable?'cable':'radio',replyIds:[4],read:io=>io.ask([4,0x20,0,0x1a,6],r=>{
        if(r.length>=10&&starts(r,[4,0x20,0,0x1a])&&!r[5]&&!r[6]&&(r[8]||r[9])&&r[8]<=100&&r[9]<=2)
          return level(r[8],r[9]===2||r[9]===1&&cable&&r[8]<100);
      },1500)};
    }
    const ev=evisionTable.find(x=>x[0]===v&&x[1]===p);
    let named;
    if(!ev&&v===0x320f&&[0x5088,0x5055].includes(p)){
      const low=(d.productName||'').trim().toLowerCase().replace(/\s+2\.4g dongle$/,'');
      named=evisionNamed.find(x=>x[0]===low);
    }
    if(ev||named){
      let seq=1;
      const variant=ev?ev[4]:named[2],cable=ev?ev[5]:p===0x5055;
      return {driver:'evision',name:ev?ev[2]:named[1],kind:ev?ev[3]:'keyboard',via:cable?'cable':'radio',quiet:true,replyIds:[4],read:io=>{
        const s=seq=(seq%0xfffe)+1;
        return io.ask([4,s&255,s>>8,0x1a,variant],r=>{
          if(r.length>=10&&r[0]===4&&r[1]===(s&255)&&r[2]===(s>>8)&&r[3]===0x1a&&!r[5]&&!r[6]&&(r[8]||r[9])&&r[8]<=100&&r[9]<=2)
            return level(r[8],r[9]!==0);
        },1500);
      }};
    }
    // AULA 8K Mice (320F:22A0 / 22BA): START (01) -> BATTERY (1A) -> END (02) in finally.
    if(v===0x320f&&[0x22a0,0x22ba].includes(p)&&has(cs,0xff1c,0x92,c=>[63,64].includes(len(c,'input',4))&&[63,64].includes(len(c,'output',4)))){
      let away=false;
      const req=cmd=>[4,0,0,cmd];
      return {driver:'aula_mouse',name:neutral(d.productName,'AULA mouse'),kind:'mouse',via:'radio',ids:[4],replyIds:[4],
        input:r=>{if(r.length>=9&&r[0]===4&&r[1]===0xaa&&!r[2]&&r[3]===0xaa&&r[8]===0){away=true;return off;}},
        read:async io=>{
          away=false;
          try{
            const ok=await io.ask(req(1),r=>r.length>=8&&starts(r,[4,0,0,1,0,0,0,0])?true:undefined,450);
            if(!ok&&p===0x22a0)return;
            const res=await io.ask(req(0x1a),r=>{
              if(r.length>=10&&starts(r,[4,0,0,0x1a,0,0,0,0])&&r[8]>=1&&r[8]<=100&&r[9]<=2)
                return {...level(r[8],r[9]===1),full:r[9]===2&&r[8]===100};
            },450);
            return away?off:res;
          }finally{await io.send(req(2)).catch(()=>{});}
        }};
    }
    // CHERRY MX 3.0S / 8.3 / 8.2 / 2.0S keyboards (046A, FF1C:0092, report 04, 63B).
    const ch=v===0x046a&&cherryKbd.find(x=>x[0]===p);
    if(ch&&has(cs,0xff1c,0x92,c=>[63,64].includes(len(c,'input',4))&&[63,64].includes(len(c,'output',4)))){
      return {driver:'cherry_kbd',name:ch[1],kind:'keyboard',via:ch[2]?'cable':'radio',replyIds:[4],
        read:io=>io.ask([4,0x72,0,0x1a,3,0,0,0x55],r=>r.length>=10&&r[0]===4&&r[3]===0x1a&&r[8]>=1&&r[8]<=100?level(r[8],r[9]!==0):undefined,800)};
    }
  }

  // Rongyuan two-slot receivers (FFFF:0002, feature 0, 64B) — Attack Shark R3 3151:402D, Akko 38EE, CHERRY 046A:012F, etc.
  if(rongyuanSet.has((v<<16)|p)&&has(cs,0xffff,2,c=>len(c,'feature',0)>=7)){
    let seen=0;
    return {driver:'rongyuan',name:neutral(d.productName,'2.4 GHz receiver'),kind:'device',via:'radio',multi:true,read:async io=>{
      for(let i=0;i<3;i++){
        await io.set(0,[0xf7]);await io.pause(50);
        const r=await io.get(0);
        if(r.length<6||!(r[1]|r[2]|r[3]|r[4]|r[5]))continue;
        const samples=[];
        const kbOk=r[3]===0&&r[1]>=1&&r[1]<=100, msOk=r[4]===0&&r[2]>=1&&r[2]<=100;
        if(kbOk)samples.push({...level(r[1]),slot:1,kind:'keyboard',name:neutral(d.productName,'Wireless keyboard')});
        else if(seen&1)samples.push({slot:1,off:true});
        if(msOk)samples.push({...level(r[2]),slot:2,kind:'mouse',name:neutral(d.productName,'Wireless mouse')});
        else if(seen&2)samples.push({slot:2,off:true});
        seen=(kbOk?1:0)|(msOk?2:0);
        if(samples.length)return {samples};
      }
    }};
  }

  // Semico tri-mode keyboards (1A2C:8FFF, A034 Attack Shark X98, A036 AJAZZ AK820 Max Plus): FF02:0002 64B unnumbered.
  if(v===0x1a2c&&[0x8fff,0xa034,0xa036].includes(p)&&has(cs,0xff02,2,c=>len(c,'input',0)===64&&len(c,'output',0)===64)){
    const name=p===0xa034?'Attack Shark X98':p===0xa036?'AJAZZ AK820 Max Plus':neutral(d.productName,'Wireless keyboard');
    return {driver:'semico',name,kind:'keyboard',via:p===0x8fff?'radio':'cable',read:io=>io.ask([0,0xaa,0x55,0xcc,0x33,0x0e],r=>{
      if(r.length<7||!starts(r,[0xaa,0x55,0xcc,0x33,0x0e]))return;
      if(r[6]===0)return off;
      if(r[6]>=1&&r[6]<=3&&r[5]<=100)return level(r[5]);
    },600)};
  }

  // MCHOSE A5 Gen 1 (2023:F013/F015/F018/F017/F019): FFFF feature 0 (64B).
  if(v===0x2023&&[0xf013,0xf015,0xf018,0xf017,0xf019].includes(p)&&has(cs,0xffff,null,c=>len(c,'feature',0)===64)){
    const cable=[0xf017,0xf019].includes(p);
    const name=p===0xf017?'MCHOSE A5 Pro':p===0xf019||p===0xf018?'MCHOSE A5 Pro Max':'MCHOSE A5 Pro / Pro Max';
    return {driver:'mchose_a5',name,kind:'mouse',via:cable?'cable':'radio',pair:'mchose-a5',read:async io=>{
      await io.set(0,[0,0,2,2,0,0x83]);await io.pause(35);
      for(let i=0;i<5;i++){
        const r=await io.get(0);
        if(r.length>=8&&r[0]===0xa1&&r[4]===0&&r[5]===0x83&&r[7]!==255)return level(Math.min(100,r[7]),r[6]!==0);
        await io.pause(30);
      }
    }};
  }

  // MCHOSE GLW keyboards (3837:3033, 300D — G75 V2, G87 V2, K99 V3, Mix 87-III; never K87S).
  if(v===0x3837&&[0x3033,0x300d].includes(p)&&!/k87s/i.test(d.productName||'')){
    const c=has(cs,0xff31,0x74,c=>len(c,'input',0)===64&&len(c,'output',0)===64)||has(cs,1,0,c=>len(c,'input',0)===64&&len(c,'output',0)===64);
    if(c)return {driver:'mchose_glw',name:p===0x300d?'MCHOSE Mix 87-III':neutral(d.productName,'MCHOSE keyboard'),kind:'keyboard',via:'radio',quiet:true,interval:300000,
      read:io=>io.ask([0,0x55,5,0,56,56,0,0,0],r=>{
        if(r.length<41||r[0]!==0xaa||r[1]!==5||r[5]||r[6]||r[4]<33||8+r[4]>r.length)return;
        const csum=(sum(r.subarray(4,8))+sum(r.subarray(8,8+r[4])))&255;
        if(r[3]!==csum)return;
        const raw=r[40],n=raw&127;
        if(n<=100)return level(n,!!(raw&128));
      },1000)};
  }

  // MCHOSE QHW keyboards (3837:1015 — G87 V3 / G98 V3, exact product string match).
  if(v===0x3837&&p===0x1015&&has(cs,0xff80,1,c=>[63,64].includes(len(c,'input',0x4d))&&[63,64].includes(len(c,'output',0x4d)))){
    const pname=(d.productName||'').trim();
    const name=pname==='MCHOSE G87 V3 2.4G'?'MCHOSE G87 V3':pname==='MCHOSE G98 V3 2.4G'?'MCHOSE G98 V3':null;
    if(name){
      let seq=0;
      return {driver:'mchose_qhw',name,kind:'keyboard',via:'radio',interval:180000,replyIds:[0x4d],read:io=>{
        const s=seq++&255;
        const hdr=[0x4d,1,3,0,4,9,0,s];
        return io.ask([...hdr,xor(hdr.slice(2))],r=>{
          if([64,65].includes(r.length)&&starts(r,[0x4d,1,3,2,4,9,0,s])&&r[8]<=2&&r[9]<=100)
            return {...level(r[9],r[8]===1),full:r[8]===2&&r[9]===100};
        },1000);
      }};
    }
  }

  // ATK Mercury I / M1 (373B:107C): FF22:0001 feature 0xAA (63B data). Strict 3-step guarded read.
  if(v===0x373b&&p===0x107c&&has(cs,0xff22,1,c=>len(c,'feature',0xaa)===63)){
    return {driver:'atk_mercury',name:'ATK Mercury I / M1',kind:'headset',via:'radio',interval:60000,read:async io=>{
      const ask=async payload=>{await io.set(0xaa,payload);await io.pause(300);return io.get(0xaa);};
      const fw=await ask([1]);
      if(fw.length!==63||!starts(fw,[1,0,0,0,7]))return;
      const ptr=await ask([3,0,1,4,1,0,0xfe,0x94]);
      if(ptr.length!==63||!starts(ptr,[3,4,0x5c,0xfe,0,1]))return;
      const cap=await ask([3,0,1,4,1,0,0xfe,0x78]);
      if(cap.length===63&&starts(cap,[3,4])&&cap[2]<=100&&!cap[3]&&!cap[4]&&!cap[5])return level(cap[2]);
    }};
  }

  // AULA HERO 68 Air / HERO 75 HE (372E:106C): FF60:0061 report 0x09 (19B data).
  if(v===0x372e&&p===0x106c&&has(cs,0xff60,0x61,c=>len(c,'input',9)===19&&len(c,'output',9)===19)){
    const frame=(cnt,idx,kind,data)=>{
      const f=new Uint8Array(20);
      f.set([9,0x66,5|(cnt&4?128:0),idx|(cnt&2?128:0),kind|(cnt&1?128:0)]);
      if(data){f.set(data,5);f[19]=sum(f.subarray(1,19));}
      return f;
    };
    const msg=new Uint8Array(56);msg.set([9,0x87,0,0,1]);
    const pkts=[0,1,2,3].map(i=>frame(i+1,i+1,0x0e,msg.subarray(i*14,(i+1)*14)));
    const tr=frame(5,5,0x08);tr[12]=(255-sum(msg))&255;tr[13]=sum(tr.subarray(1,13));pkts.push(tr);
    return {driver:'aula_hero',name:'AULA HERO',kind:'keyboard',via:'radio',quiet:true,ids:[9],replyIds:[9],
      input:r=>{
        if(r.length===20&&r[0]===9&&r[1]===0x66&&(r[4]&127)===0x0e&&r[19]===sum(r.subarray(1,19))&&(r[3]&127)===1&&r[5]===0xfe&&r[6]===5&&r[7]>=1&&r[7]<=100)
          return level(r[7],!!(r[8]&0x10));
      },
      read:async io=>{
        for(let i=0;i<4;i++)await io.send(pkts[i]);
        return io.ask(pkts[4],r=>{
          if(r.length===20&&r[0]===9&&r[1]===0x66&&(r[4]&127)===0x0e&&r[19]===sum(r.subarray(1,19))&&(r[3]&127)===1){
            if(r[5]===0x87&&r[11]>=1&&r[11]<=100)return level(r[11],!!(r[12]&0x10));
            if(r[5]===0xfe&&r[6]===5&&r[7]>=1&&r[7]<=100)return level(r[7],!!(r[8]&0x10));
          }
        },1000);
      }};
  }

  // AULA SC580 (089D:062F receiver / 088D:062E cable): FF02 32B unnumbered.
  if((v===0x089d&&p===0x062f||v===0x088d&&p===0x062e)&&has(cs,0xff02,null,c=>len(c,'input',0)===32&&len(c,'output',0)===32)){
    const cable=v===0x088d;
    return {driver:'aula_sc580',name:'AULA SC580',kind:'mouse',via:cable?'cable':'radio',pair:'aula-sc580',read:io=>io.ask([0,0x30,0,1],r=>{
      if(r.length<32||r[0]!==0x30||r[3]<11||sum(r.subarray(4,31))!==r[31])return;
      if(r[1]===2)return off;
      if(r[1]||r[12]>2||r[13]>100||!r[14])return;
      const tag=String.fromCharCode(...r.subarray(4,8));
      return {...level(r[13],r[12]===1),full:r[12]===2&&r[13]===100,name:tag==='M137'?'AULA SC580':neutral(d.productName,'Wireless mouse')};
    },600)};
  }

  // AULA SC580SE (248D:5B5F receiver / 5B5E cable): FF00:0001 feature 0x0C (32B data), strict "M057" tag + rolling seq 1..255.
  if(v===0x248d&&[0x5b5e,0x5b5f].includes(p)&&has(cs,0xff00,1,c=>len(c,'feature',12)===32)){
    let seq=0;
    return {driver:'aula_sc580se',name:'AULA SC580SE',kind:'mouse',via:p===0x5b5e?'cable':'radio',pair:'aula-sc580se',read:async io=>{
      seq=seq>=255?1:seq+1;
      await io.set(12,[1,0x20,0,seq]);
      for(let i=0;i<3;i++){
        await io.pause(20);
        const r=await io.get(12);
        if(r.length>=21&&r[1]===0x20&&!r[2]&&r[5]&&String.fromCharCode(...r.subarray(7,11))==='M057'&&r[17]<=100&&r[18]<=2&&r[20])
          return {...level(r[17],r[18]===1),full:r[18]===2&&r[17]===100};
      }
    }};
  }

  // Machenike L7 Mix / L7 Arctic (248A:FF4C receiver / FF4E cable): 008C:0001 feature 0x51, identity [8A 24 4E FF].
  if(v===0x248a&&[0xff4c,0xff4e].includes(p)&&/l7\s*(?:mix|arctic)/i.test(d.productName||'')&&has(cs,0x8c,1,c=>len(c,'feature',0x51)>=20)){
    const cable=p===0xff4e;
    return {driver:'machenike_l7',name:'Machenike L7 Mix',kind:'mouse',via:cable?'cable':'radio',pair:'machenike-l7',read:async io=>{
      await io.set(0x51,[6]);
      for(let i=0;i<5;i++){
        await io.pause(40);
        const r=await io.get(0x51);
        if(r.length<12||r[0]!==6||!starts(r.subarray(3),[0x8a,0x24,0x4e,0xff])||(r[9]&7)!==Number(!cable))continue;
        if(!cable&&!(r[9]&8))return off;
        if(r[10]<=100&&r[11]<=1)return level(r[10],r[11]===1);
      }
    }};
  }

  // Machenike L9 X1 8K, EWEADN S7/S9, RK M3 (372E, FF00:0001, feature 03, 63B data).
  const ew=v===0x372e&&eweadnTable.find(x=>x[0]===p);
  if(ew&&has(cs,0xff00,1,c=>len(c,'feature',3)===63)){
    const [,name,cable,seq]=ew;
    const req=(cmd,sub)=>{const b=new Uint8Array(63);b.set([0,0x50,0,seq,cmd,sub]);b[0]=sum(b.subarray(1));return b;};
    const query=async(io,cmd,sub)=>{
      await io.set(3,req(cmd,sub));
      for(let i=0;i<3;i++){
        await io.pause(seq?200:100);
        const r=await io.get(3);
        if(r.length>5&&!r[1]&&r[3]===seq&&r[2]>0&&5+r[2]<=r.length&&(seq===0||r[4]===1))return r[5];
      }
    };
    return {driver:'eweadn_s9',name,kind:'mouse',via:cable?'cable':'radio',read:async io=>{
      if(!cable&&seq===0){
        const lk=await query(io,0x47,0);
        if(lk==null)return;
        if(lk!==1)return off;
      }
      const b=await query(io,0x4f,0x81);
      if(b!=null&&(b&127)>=1&&(b&127)<=100)return level(b&127,!!(b&128));
    }};
  }

  // Darmoshark M3 PRO, Orbital Pathfinder, WAIZOWL OGM, Keychron M3 4K (FF0A:0001, 64B unnumbered, 0xA1 checksum).
  const dm=m3proTable.find(x=>x[0]===v&&x[1]===p);
  if(dm&&has(cs,0xff0a,1,c=>len(c,'input',0)===64&&len(c,'output',0)===64)){
    const [,,name,cable,mode]=dm,op=cable?1:0x41;
    const csum=a=>(0xa1-sum(a))&255;
    const req=new Uint8Array(65);req[1]=op;req[3]=0x81;req[4]=1;req[64]=csum(req.subarray(1,64));
    return {driver:mode==='orb'?'orbital':'darmoshark_m3pro',name,kind:'mouse',via:cable?'cable':'radio',pair:mode+'-'+name,read:io=>io.ask(req,r=>{
      if(r.length<64||r[0]!==op||r[3]!==1)return;
      if(mode==='orb'){
        if(r[2]!==0x8e||r[63]!==csum(r.subarray(0,63))||r[5]>3||r[6]>100)return;
        return {...level(r[6],r[5]===1||r[5]===3),full:r[5]===2&&r[6]===100};
      }
      if(r[2]!==0x8c)return;
      if(!cable&&r[63]!==csum(r.subarray(0,63)))return;
      if(r[6]===0)return off;
      if(r[6]<=100)return level(r[6],r[5]!==0);
    },600)};
  }

  // Stage 2 — SteelSeries mice & additional Arctis headsets (VID 1038).
  if(v===0x1038){
    const sm=steelMice.find(x=>x[0]===p);
    if(sm&&has(cs,0xffc0,1,c=>len(c,'input',0)>=3&&len(c,'output',0)>=2)){
      const [,name,wired,pct]=sm,cmd=wired?0x92:0xd2;
      return {driver:'steel_mouse',name,kind:'mouse',via:wired?'cable':'radio',pair:'ss-'+name,read:io=>io.ask([0,cmd],r=>{
        if(r.length<2||r[0]!==cmd)return;
        if(pct){if(r.length<3||r[1]>2||r[2]>100)return;if(!wired&&!r[1]&&!r[2])return off;return level(r[2],r[1]!==0);}
        const raw=r[1]&127;if(!raw)return off;if(raw<=21)return level((raw-1)*5,!!(r[1]&128),true);
      },800)};
    }
    if([0x1830,0x1872,0x1726,0x172b].includes(p)&&has(cs,0xffc0,1,c=>len(c,'input',0)>=3&&len(c,'output',0)>=2)){
      const name=p===0x1726||p===0x172b?'SteelSeries Rival 650 Wireless':p===0x1872?'SteelSeries Rival 3 Wireless Gen 2':'SteelSeries Rival 3 Wireless';
      return {driver:'steel_rival',name,kind:'mouse',via:p===0x172b?'cable':'radio',read:io=>io.ask([0,0xaa,1],r=>r.length>=3&&r[0]<=100?level(r[0],r[2]===1):undefined,500)};
    }
    if([0x12e0,0x12e5].includes(p)&&has(cs,0xffc0,1,c=>len(c,'input',6)>=16&&len(c,'output',6)>=2)){
      return {driver:'arctis_nova_pro',name:'SteelSeries Arctis Nova Pro Wireless',kind:'headset',via:'radio',replyIds:[6],read:io=>io.ask([6,0xb0],r=>{
        if(r.length<16||r[0]!==6)return;
        if(r[15]===1)return off;
        const dock=r[7]>0&&r[7]<=8?Math.round(r[7]*100/8):null;
        return r[6]<=8?{level:null,bars:r[6],scale:8,charging:r[15]===2,parts:dock!=null?[null,null,null,dock]:null}:undefined;
      },1000)};
    }
    if(p===0x2290&&has(cs,0xffc0,1,c=>len(c,'input',1)>=16&&len(c,'output',1)>=2)){
      return {driver:'arctis_omni',name:'SteelSeries Arctis Nova Pro Omni',kind:'headset',via:'radio',replyIds:[1],read:io=>io.ask([1,0xb0],r=>{
        if(r.length<17||r[0]!==1||r[1]!==0xb0)return;
        if(r[14]!==8||r[15]===1)return off;
        const n=r[6]>=99?100:r[6],dock=r[7]>0&&r[7]<=100?r[7]:null;
        return {...level(n,r[15]===2),parts:dock!=null?[null,null,null,dock]:null};
      },1000)};
    }
    if([0x12b3,0x12b6,0x1260,0x12ad,0x1252,0x12c2].includes(p)&&has(cs,0xff43,0x202,c=>len(c,'input',6)>=4&&len(c,'output',6)>=2)){
      const a1=[0x12b3,0x12b6].includes(p),a9=p===0x12c2;
      const name=a1?'SteelSeries Arctis 1 Wireless':a9?'SteelSeries Arctis 9':p===0x1252?'SteelSeries Arctis Pro':'SteelSeries Arctis 7';
      return {driver:'arctis_classic',name,kind:'headset',via:'radio',replyIds:a9?[0]:[6],read:io=>io.ask(a9?[0,0x20]:[6,a1?0x12:0x18],r=>{
        if(a9)return r.length>=5&&r[3]>=0x64&&r[3]<=0x9a?level(Math.round((r[3]-0x64)*100/54),r[4]===1,true):undefined;
        if(a1)return r.length>=4?(r[2]===1?off:level(Math.min(100,r[3]))):undefined;
        return r.length>=3?level(Math.min(100,r[2])):undefined;
      },1000)};
    }
  }

  // Stage 2 — WLMOUSE (36A7, FFFF feature 0, 64B).
  const wl=v===0x36a7&&wlmouseTable.find(x=>x[0]===p);
  if(wl&&has(cs,0xffff,null,c=>len(c,'feature',0)===64)){
    return {driver:'wlmouse',name:wl[1],kind:'mouse',via:'radio',read:async io=>{
      await io.set(0,[0,0,2,2,0,0x83]);
      for(const ms of [60,140,300]){
        await io.pause(ms);
        const r=await io.get(0);
        for(let i=5;i<r.length-2;i++)if((r[i-5]===0xa1||r[i-5]===0xa2)&&r[i-2]===2&&r[i-1]===0&&r[i]===0x83&&r[i+2]<=100)
          return level(r[i+2],r[i+1]!==0);
      }
    }};
  }

  // Stage 2 — Ninjutso Sora V2 (1915:AE1C / AE11): FFA0:0001 feature 05 (31B data).
  if(v===0x1915&&[0xae1c,0xae11].includes(p)&&has(cs,0xffa0,1,c=>len(c,'feature',5)===31)){
    const cable=p===0xae11;
    return {driver:'ninjutso_v2',name:'Ninjutso Sora V2',kind:'mouse',via:cable?'cable':'radio',pair:'sora-v2',read:async io=>{
      const req=new Uint8Array(31);req[0]=0x15;req[3]=1;
      for(let i=0;i<4;i++){
        if(i)await io.pause(90);
        await io.set(5,req);await io.pause(15);
        const r=await io.get(5);
        if(r.length<12||r[0]!==0x15||r[8]>100)continue;
        if(!cable&&!r[11])return off;
        return {...level(r[8]===0?100:r[8],r[9]!==0),full:r[10]!==0&&r[8]===0};
      }
    }};
  }

  // Stage 2 — Pulsar Sonix (3710:3402/3406/5402/5403): feature 0 (64B, 16-bit sum).
  if(v===0x3710&&[0x3402,0x3406,0x5402,0x5403].includes(p)&&has(cs,0x1,0,c=>len(c,'feature',0)===64)||v===0x3710&&[0x3402,0x3406,0x5402,0x5403].includes(p)&&cs.some(c=>c.usagePage>=0xff00&&len(c,'feature',0)===64)){
    const cable=[0x3402,0x3406].includes(p),name=p===0x3402?'Pulsar X2 V3':p===0x3406?'Pulsar X2 V3 eS':'Pulsar wireless mouse';
    const req=new Uint8Array(64);req.set([0,8,0x81,1]);
    const s16=req.subarray(0,62).reduce((a,b)=>a+b,0);req[62]=s16&255;req[63]=(s16>>8)&255;
    return {driver:'pulsar_sonix',name,kind:'mouse',via:cable?'cable':'radio',read:async io=>{
      for(let i=0;i<3;i++){
        await io.set(0,req);await io.pause(40);
        const r=await io.get(0);
        if(r.length<8||!starts(r.subarray(1),[8,0x81,1]))continue;
        if(r[0]===1&&r[6]<=100)return !cable&&r[6]===0?off:level(r[6]);
        if(r[0]===5)return off;
      }
    }};
  }

  // Stage 2 — VAXEE & Pulsar eS LINK (3057:* & 3710:5602/9604): FF05:0001 feature 0x0E (62B data).
  if((v===0x3057&&[5,0x1001,0x1002,0x2001,0x2002,0x1011].includes(p)||v===0x3710&&[0x5602,0x9604].includes(p))&&has(cs,0xff05,1,c=>len(c,'feature',0x0e)>=62)){
    const cable=p===0x1011||p===0x9604,name=v===0x3710?'Pulsar eS':neutral(d.productName,'VAXEE wireless mouse');
    const ask=async(io,cmd)=>{
      await io.set(0x0e,[0xa5,cmd,1,1]);await io.pause(100);
      const r=await io.get(0x0e);
      if(r.length>=6&&r[0]===0xa5&&r[1]===cmd&&r[2]===3&&r[3]===1)return r[5];
      if(r.length>=5&&r[0]===0xa5&&r[1]===cmd&&r[2]===1&&r[4])return r[4];
    };
    return {driver:'vaxee',name,kind:'mouse',via:cable?'cable':'radio',read:async io=>{
      const n=await ask(io,0x0b);
      if(n==null||n>100)return;
      const ch=await ask(io,0x10);
      return level(n,ch==null?null:ch!==0,true);
    }};
  }

  // Stage 2 — Endgame Gear 4K (3367:1970): FF01:0002 feature 0xA1 (63B data).
  if(v===0x3367&&p===0x1970&&has(cs,0xff01,2,c=>len(c,'feature',0xa1)===63)){
    return {driver:'endgame_4k',name:'Endgame Gear 4K',kind:'mouse',via:'radio',read:async io=>{
      await io.set(0xa1,[0xb4,0]);
      for(let i=0;i<3;i++){
        await io.pause(150);
        const r=await io.get(0xa1);
        if(r.length<19)return;
        if(r[0]===1&&r[15]<=100)return level(r[15]);
        if(r[0]===8||r[0]===0x11)return off;
        if(r[0]!==3)return;
      }
    }};
  }

  // Stage 2 — Cooler Master MM712 / MM731 (2516:0167/0169/01B7): FF0A unnumbered.
  if(v===0x2516&&[0x0167,0x0169,0x01b7].includes(p)&&has(cs,0xff0a,null,c=>len(c,'input',0)>=13&&len(c,'output',0)>=4)){
    return {driver:'coolermaster',name:p===0x0169?'Cooler Master MM712':p===0x0167?'Cooler Master MM731':'Cooler Master wireless mouse',
      kind:'mouse',via:p===0x01b7?'radio':'cable',read:io=>io.ask([0,0x46,0x81,0],r=>{
        if(r.length<13||r[0]!==0x47||r[1]!==0x81)return;
        const name=p===0x01b7?(r[2]===0x50?'Cooler Master MM712':r[2]===0x70?'Cooler Master MM731':undefined):undefined;
        if(r[10]>=1&&r[10]<=100)return {...level(r[10],r[11]!==0),...(name?{name}:{}),via:r[12]===0?'cable':'radio'};
      },500)};
  }

  // Stage 2 — MSI Versa 300 Elite / Clutch GM31 (0DB0:9E22/0D3B/0D3C).
  if(v===0x0db0&&[0x9e22,0x0d3b,0x0d3c].includes(p)){
    const page=p===0x9e22?0xff0d:0xff00,usage=p===0x9e22?0xb0:1;
    if(has(cs,page,usage,c=>len(c,'input',0)===64&&len(c,'output',0)===64)){
      const name=p===0x9e22?'MSI Versa 300 Elite Wireless':'MSI Clutch GM31 Wireless';
      return {driver:'msi_mouse',name,kind:'mouse',via:p===0x0d3b?'cable':'radio',read:io=>io.ask([0,0x0f,0x20],r=>{
        if(r.length<15||r[0]!==0x0f||r[1]!==0x20)return;
        const n=r[14]&127,ch=!!(r[14]&128);
        if(n>100)return;
        return n===0&&!ch?off:level(n,ch);
      },1000)};
    }
  }

  // Stage 2 — NZXT Lift Elite (1E71:2101/2129): FFCA:0001 report 0x4E (63B) or unnumbered (64B).
  if(v===0x1e71&&[0x2101,0x2129].includes(p)&&has(cs,0xffca,1,c=>len(c,'input',0x4e)===63&&len(c,'output',0x4e)===63||len(c,'input',0)===64&&len(c,'output',0)===64)){
    const numbered=!!has(cs,0xffca,1,c=>len(c,'output',0x4e)===63);
    const cmd=numbered?[0x4e,2,0x81,0,0xb0]:[0,0x4e,2,0x81,0,0xb0];
    return {driver:'nzxt',name:'NZXT Lift Elite',kind:'mouse',via:p===0x2129?'cable':'radio',replyIds:numbered?[0x4e]:[0],read:io=>io.ask(cmd,r=>{
      if(r.length<27||!starts(r,[0x4e,2,0x97]))return;
      const n=le(r,17);
      if(n<=100)return level(n,!!(r[22]&1));
    },1200)};
  }

  // Stage 2 — WOBKEY Rainy75 V2 (36B0:3071/3075): passive FF60:0061 256B unnumbered.
  if(v===0x36b0&&[0x3071,0x3075].includes(p)&&has(cs,0xff60,0x61,c=>len(c,'input',0)>=14)){
    return {driver:'rainy75v2',name:'WOBKEY Rainy75 V2',kind:'keyboard',via:p===0x3075?'cable':'radio',ids:[0],input:r=>{
      const l=r[2];
      if(r.length>=l&&r[0]===0xbe&&r[1]===0xbb&&[6,10,14].includes(l)&&r[l-1]===0xed&&r[3]>=1&&r[3]<=100&&r[4]<=2)
        return {...level(r[3],r[4]===2),full:r[4]===1&&r[3]===100};
    }};
  }

  // Stage 2 — WEIKAV NUT108 (342D:E554): FF60:0061 32B unnumbered, command 0x2E.
  if(v===0x342d&&p===0xe554&&has(cs,0xff60,0x61,c=>len(c,'input',0)===32&&len(c,'output',0)===32)){
    return {driver:'weikav',name:'WEIKAV NUT108',kind:'keyboard',via:'radio',read:io=>io.ask([0,0x2e],r=>{
      if(r.length>=7&&r[0]===0x2e&&r[1]===0&&r[2]<=100&&r[3]===6&&r[4]===2&&r[5]===2)return level(r[2],!!(r[6]&1));
    },500)};
  }

  // Stage 2 — Gsky wireless module (342D:E411 Dark Project Onionite): FF60:0061 32B unnumbered.
  if(v===0x342d&&p===0xe411&&has(cs,0xff60,0x61,c=>len(c,'input',0)===32&&len(c,'output',0)===32)){
    return {driver:'gsky',name:neutral(d.productName,'Dark Project ALU87A Onionite'),kind:'keyboard',via:'radio',read:io=>io.ask([0,5,1,1,10,7,0x8b],r=>{
      if(r.length>=9&&starts(r,[5,0xa1,1,10,7,0x8b])&&r[8]>=1&&r[8]<=100)return level(r[8]);
    },800)};
  }

  // Stage 2 — Fractal Design Scape (36BC:0001): FF00:0001 report 02 (63B).
  if(v===0x36bc&&p===0x0001&&has(cs,0xff00,1,c=>len(c,'input',2)>=16&&len(c,'output',2)>=4)){
    return {driver:'fractal',name:'Fractal Scape',kind:'headset',via:'radio',replyIds:[2],read:io=>io.ask([2,0xf1,0x21],r=>{
      if(r.length>=16&&starts(r,[2,0xf1,0x21,0])&&r[15]<=100)return level(r[15]);
    },800)};
  }

  // Stage 2 — JBL Quantum 800 (0ECB:203E): FF00:0001 feature 0x68 link + 0x49 level (63B data).
  if(v===0x0ecb&&p===0x203e&&has(cs,0xff00,1,c=>len(c,'feature',0x68)>=1&&len(c,'feature',0x49)>=1)){
    return {driver:'jbl_q800',name:'JBL Quantum 800',kind:'headset',via:'radio',read:async io=>{
      const lk=await io.get(0x68);
      if(lk[0]===0)return off;
      if(lk[0]===1){const b=await io.get(0x49);if(b[0]<=100)return level(b[0]);}
    }};
  }

  // Stage 2 — PlayStation PULSE Explore (054C:0ECC): FF01:0020 feature 82/A0/B0.
  if(v===0x054c&&p===0x0ecc&&has(cs,0xff01,0x20,c=>len(c,'feature',0x82)>=1&&len(c,'feature',0xa0)>=16&&len(c,'feature',0xb0)>=56)){
    const pct=n=>Math.round(n*100/15);
    return {driver:'pslink',name:'PULSE Explore',kind:'buds',via:'radio',multi:true,read:async io=>{
      const lk=await io.get(0x82);
      if(lk[0]===0)return {samples:[{slot:1,off:true},{slot:2,off:true}]};
      const nm=await io.get(0xa0);
      if(!new TextDecoder().decode(nm.subarray(0,13)).startsWith('PULSE Explore'))return;
      const st=await io.get(0xb0);
      const b=st[54];
      return {samples:[
        {...level(pct(b&15),null,true),slot:1,part:'left'},
        {...level(pct(b>>4),null,true),slot:2,part:'right'}
      ]};
    }};
  }

  // Stage 2 — Incott 8K (093A:522C) & LEOBOG GM5 SE (248A:5B4A): pure passive report 09 on FF05:0001.
  if(v===0x093a&&p===0x522c&&has(cs,0xff05,1,c=>len(c,'input',9)>=2)){
    return {driver:'incott',name:'Incott 8K mouse',kind:'mouse',via:'radio',ids:[9],input:r=>{
      if(r.length<3||r[0]!==9)return;
      if(r[1]>=1&&r[1]<=100)return level(r[1],false);
      if(r[1]>=129&&r[1]<=228)return level(r[1]-128,true);
    }};
  }
  if(v===0x248a&&p===0x5b4a&&has(cs,0xff05,1,c=>len(c,'input',9)===8)){
    return {driver:'leobog',name:'LEOBOG GM5 SE',kind:'mouse',via:'radio',ids:[9],input:r=>r.length===9&&r[0]===9&&r[1]<=100?level(r[1]):undefined};
  }

  // Stage 2 — FNATIC BOLT receiver only (2F0E:0203; wired 0204 is excluded because it reports bogus 100%).
  if(v===0x2f0e&&p===0x0203&&has(cs,0xff,1,c=>len(c,'input',0)===64&&len(c,'output',0)===64)){
    return {driver:'fnatic',name:'FNATIC BOLT',kind:'mouse',via:'radio',read:io=>io.ask([0,0x0c],r=>r.length===64&&r[0]===0x0c&&r[1]<=100?level(r[1]):undefined,1000)};
  }

  // Stage 2 — BEITONG nibble-cipher gamepads (20BC:5128/515C/516A): 00FF:0003 report 02.
  if(v===0x20bc&&[0x5128,0x515c,0x516a].includes(p)&&has(cs,0xff,3,c=>len(c,'input',2)>=4&&len(c,'output',2)>=2)){
    const names={0x5128:'BEITONG KP20',0x515c:'BEITONG KP40D',0x516a:'BEITONG KP40B2'};
    return {driver:'beitong_cipher',name:names[p],kind:'gamepad',via:'radio',replyIds:[2],read:io=>io.ask([2,bEnc(0x15)],r=>{
      if(r.length<5||r[0]!==2||bDec(r[1])!==0x15||(!r[2]&&!r[3]&&!r[4]))return;
      const n=bDec(r[2]),raw=bDec(r[4]);
      const st=p===0x515c?(raw&15):p===0x516a?Number((raw&15)!==0):raw;
      if(n<=100)return level(n,st===1);
    },800)};
  }

  // Stage 2 — MOJHON / BIGBIGWON (E2B7:122C): FFAB 64B unnumbered.
  if(v===0xe2b7&&p===0x122c&&has(cs,0xffab,null,c=>len(c,'input',0)===64&&len(c,'output',0)===64)){
    return {driver:'mojhon',name:'MOJHON gamepad',kind:'gamepad',via:'radio',read:io=>io.ask([0,0xa5,4,4,0xad],r=>{
      const l=r[1];
      if(r[0]!==0xa5||l<5||l>r.length||r[2]!==4||r[3]>100||sum(r.subarray(0,l-1))!==r[l-1])return;
      return level(r[3],l>5&&r[4]===1);
    },800)};
  }

  // Stage 2 — MOONDROP GM01 Pro (35D8:0133): 000C:0001 report 0x4B.
  if(v===0x35d8&&p===0x0133&&has(cs,0x0c,1,c=>len(c,'input',0x4b)>=10&&len(c,'output',0x4b)>=4)){
    return {driver:'moondrop',name:'MOONDROP GM01 Pro',kind:'headset',via:'radio',replyIds:[0x4b],read:async io=>{
      const ask=(cmd,min)=>io.ask([0x4b,0x80,cmd,0],r=>r.length>=4+min&&starts(r,[0x4b,0x80,cmd])&&r[3]>=min&&4+r[3]<=r.length?r.subarray(4,4+r[3]):undefined,500);
      const lk=await ask(0x31,1);
      if(lk&&lk[0]===0)return off;
      const b=await ask(0x27,6);
      if(b&&b[4]&&b[5]<=100)return level(b[5]);
    }};
  }

  // Stage 2 — XIBERIA headsets (36F9:F001/F002/F008/F016): FF90/FF82/FF00 report 0x55 (63/64B).
  if(v===0x36f9&&[0xf001,0xf002,0xf008,0xf016].includes(p)){
    const c90=cs.find(c=>c.usagePage===0xff90&&matches55(c,true));
    const c=c90||cs.find(c=>[0xff82,0xff00].includes(c.usagePage)&&matches55(c,false));
    if(c){
      const names={0xf001:'XIBERIA T10',0xf002:'XIBERIA K06S',0xf008:'XIBERIA T7',0xf016:'XIBERIA K03S'};
      const st=[0xf001,0xf016].includes(p);
      return {driver:'xiberia',name:names[p],kind:'headset',via:'radio',collection:c,prefer:c90?2:1,ids:[0x55,0],replyIds:[0x55,0],outputSize:63,tryUnnumbered:true,
        read:io=>io.ask(st?[0x55,0x10,1]:[0x55,0x65,0],r=>{
        if(r.length<4||r.length>65)return;
        if(st)return r.length>=7&&starts(r,[0x55,0x10,1])&&r[4]===1&&(r[6]&127)<=100?level(r[6]&127):undefined;
        if(p===0xf002)return r.length>=5&&starts(r,[0x55,0x10,9,1])&&r[4]>=1&&r[4]<=100?level(r[4]):undefined;
        return r.length>=4&&starts(r,[0x55,0x65,0])&&r[3]>=1&&r[3]<=100?level(r[3]):undefined;
      },p===0xf002?2000:600)};
    }
  }

  // Stage 2 — Keychron M-series mice on Link receiver (3434:D030/D031): 008C feature 0x51.
  if(v===0x3434&&[0xd030,0xd031].includes(p)&&has(cs,0x8c,null,c=>len(c,'feature',0x51)>=12)){
    return {driver:'keychron_mouse',name:'Keychron wireless mouse',kind:'mouse',via:'radio',read:async io=>{
      await io.set(0x51,[6]);await io.pause(40);
      const r=await io.get(0x51);
      if(r.length>=11&&r[0]===6&&r[1]===1&&le(r,3)===0x3434&&(le(r,5)&0xff00)===0xd000&&r[9]<=100&&r[10]<=1)
        return level(r[9],r[10]===1);
    }};
  }

  // Stage 2 — Edifier HECATE G5 Max / G3 Max (35BB:A00B/A211/A226/A228): FF02:0002 report D0/E0 (63B), pure read-only.
  if(v===0x35bb&&[0xa00b,0xa211,0xa226,0xa228].includes(p)){
    const cable=p===0xa211,rid=cable?0xe0:0xd0;
    if(has(cs,0xff02,2,c=>[63,64].includes(len(c,'input',rid))&&[63,64].includes(len(c,'output',rid)))){
      return {driver:'hecate_headset',name:p===0xa226?'HECATE G3 Max':'HECATE G5 Max',kind:'headset',via:cable?'cable':'radio',replyIds:[rid],
        read:io=>io.ask([rid,0x35,0xbb,1,0],r=>{
          const ok=cable?r[3]===7:[10,3,4].includes(r[3]);
          if(r.length>=8&&starts(r,[rid,0x35,0xbb])&&ok&&!r[4]&&r[5]<=1&&r[6]>=1&&r[6]<=100)return level(r[6],r[7]!==0);
        },800)};
    }
  }

  // Stage 2 — ASUS ROG Strix Go 2.4 (0B05:18D6/194F): FF00:0001 feature 0xFF (63B), voltage-step estimate.
  if(v===0x0b05&&[0x18d6,0x194f].includes(p)&&has(cs,0xff00,1,c=>len(c,'feature',255)===63)){
    return {driver:'rog_strix_go',name:'ASUS ROG Strix Go 2.4',kind:'headset',via:'radio',interval:60000,read:async io=>{
      await io.set(255,[8,0,0xfd,4,0x12,0xf1,3,0x52,1]);await io.pause(50);
      const r=await io.get(255);
      if(r.length<13||r[0]!==0x1b||r[2]!==0xfe)return;
      if(r[7]!==1)return off;
      const ch=r[9]>=1&&r[9]<=4,mv=le(r,10);
      if(!mv||mv<3000||mv>4500)return;
      const lim=ch?[3970,4060,4110]:[3670,3760,3930];
      const pct=mv<=lim[0]?25:mv<=lim[1]?50:mv<=lim[2]?75:100;
      return level(pct,ch,true);
    }};
  }
}
