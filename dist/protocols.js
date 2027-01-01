/*!
BatteryPeek Web 1.0.0 · GPL-3.0-or-later
This software is provided without warranty. See LICENSE.txt.
Copyright belongs to the respective contributors.

Original protocol contributors retain their copyright.
BatteryPeek Web 1.0.0 includes changes to device discovery, battery reporting and UI.
*/
// Battery protocol adapters for WebHID. GPL-3.0-or-later.
// Frames include the report ID for numbered reports only. Never infer power from transport.
import {additional,routes,bragiIDs,slipstreamIDs} from './readers.js';
import {adapter,families} from './adapters.js';
import {extended} from './extended.js';
import {extra,rongyuanIDs,evisionTable,steelMice,eweadnTable,wlmouseTable,cherryKbd,m3proTable} from './extra.js';
import {waves,rawmRx,rawmCable,em901xTable,sxsMice,pressplayTable,blkHeadsets} from './waves.js';
import {known,hasKnownId} from './known.js';
import {controller,gameSirPad} from './controllers.js';
import {nordic} from './rapoo.js';
import {logitech,razer,razer90Spec} from './vendors.js';
import * as db from './identifiers.js';

export function level(n,charging=null,estimate=false) {
  if (Number.isInteger(n) && n>=0 && n<=100) return {level:n,charging,estimate};
}
const off = {off:true};
const xor = a=>a.reduce((x,y)=>x^y,0);
const has = (values,n)=>values.includes(n);
export function size(report) {
  return Math.ceil(report.items.reduce((n,i)=>n+i.reportSize*i.reportCount,0)/8);
}
export function report(c,type,id) {
  return c?.[type+'Reports']?.find(r=>r.reportId===id);
}
export function collections(list) {
  return list.flatMap(c=>[c,...collections(c.children||[])]);
}
// Windows HidP may expose C-Media 0x55 collections with reportId 0, empty caps, or 63-64 B.
export function matches55(c,allowEmpty=false) {
  if(!c)return false;
  const ok=type=>{
    const list=c[type+'Reports']||[];
    const r85=list.find(r=>r.reportId===85);
    if(r85){const n=size(r85);return [63,64].includes(n)||(allowEmpty&&n===0);}
    const r0=list.find(r=>r.reportId===0);
    if(r0){const n=size(r0);return [63,64].includes(n)||(allowEmpty&&n===0);}
    return allowEmpty&&!list.length;
  };
  return ok('input')&&ok('output');
}

export function mchose(r) {
  if (r.length<11||r[0]!==0x55||r[1]!==0xaa||r[2]!==1||r[3]>1||r[5]!==0) return;
  const end=7+r[4];
  if (r[4]<3||end>=r.length||r[end]!== (r[3]?xor(r.subarray(3,end)):0)) return;
  if (!(r[6]===1&&r[7]===11 || r[6]===4&&r[7]===0x22)) return;
  return r[8]===0 ? off : level(r[9]&127,!!(r[9]&128));
}
function rapoo(p,c) {
  const classic={0x185a:'VT9 PRO',0x1200:'VT9 Air',0x1215:'VT3 Pro',0x1233:'VT1 Pro Max',0x1244:'VT3 Pro Max',0x1601:'VT9 Pro 4K',0x1235:'Mouse',0x1205:'VT9 Pro 4K',0x1211:'VT9 Pro',0x1870:'MT760'};
  if (classic[p]) {
    const id=report(c,'input',0xbb)?0xbb:0;
    if(report(c,'input',id)) return {name:'Rapoo '+classic[p],ids:[id],input:r=>{
      if(r.length===7 && r[0]===0xbb && r[1]===0xb0 && r[6]) return level(r[6],!!(r[5]&2));
    }};
  }
  const field=report(c,'input',7);
  if(!field||size(field)<8)return;
  if (p===0x1417) return {name:'Rapoo VT3 Max Gen2',ids:[7],input:r=>{
    if(r.length===19&&r[7]<=2&&r[13]===0x17&&r[14]===0x46) return level(r[8],r[7]===2);
  }};
  if (p===0x1413||p===0x4613) return {name:'Rapoo VT7',ids:[7],via:p===0x4613?'cable':'radio',input:r=>{
    if(r.length>=9&&has([1,2],r[1]>>4)&&r[8]>=2) return level(r[8],!!(r[7]&2));
  }};
  const pair=p&&nordic.find(([rx,usb])=>p===rx||p===usb);
  if(pair) return {driver:'nordic',pair:'rapoo-'+pair[0],name:pair[2],via:p===pair[1]?'cable':'radio',ids:[7],input:r=>{
    if(r.length>=9&&r[0]===7&&(r[1]&15)<=2&&r[7]<=3&&r[8]>0) return level(r[8],r[7]>=2);
  }};
}
function shark(p,name,r) {
  if (r.length<5 || r[0]!==3 || !has([64,65],r[2])) return;
  if (!r[1]&&r[2]===64&&r[3]>=16) return fourBars(({1:1,3:2,7:3,15:4})[r[3]>>4],null);
  if(!has([1,2,3],r[3]) || r[4]>100) return;
  const tens=p===0xfa60&&r[4]<=10&&(r[1]===16 || /ms420ds/i.test(name));
  if (p===0x212c && r[3]===3) return {level:null,charging:true};
  return level(p===0xfa65&&r[3]===2?100:r[4]*(tens?10:1),r[3]===3,tens||r[3]===3);
}
const nova=[0x220e,0x2212,0x2216,0x2236,0x2269,0x226d,0x2232,0x2253,0x2264,0x2298,0x230a,0x2317,0x2202,0x22a1,0x227e,0x2206,0x2258,0x229e,0x22ad,0x223a,0x22a9,0x227a,0x22a4,0x22a5,0x220a,0x22a7,0x22ab];
function fourBars(n,charging){
  if(Number.isInteger(n)&&n>=0&&n<=4)return {level:null,bars:n,scale:4,charging};
}
function arctis(p,r) {
  if(r.length<7||r[0]!==0xb0) return;
  if (has(nova.slice(0,4),p)) return r[1]===1?off:fourBars(r[2],r[3]===1);
  if (has(nova.slice(4,9),p)) return r[1]===2?off:level(r[3],r[4]===1);
  if (p===0x230a||p===0x2317) {
    const left=r[3]===3&&r[5]<=100?r[5]:null;
    const right=r[4]===3&&r[6]<=100?r[6]:null;
    if(left==null&&right==null)return;
    return {...level(Math.min(left??101,right??101)),parts:[left,right,null,null]};
  }
  const bars=has([0x2202,0x2206,0x220a,0x223a,0x227a,0x22a4],p);
  const charging=r[3]===1||r[3]===2;
  return r[3]===0?off:bars?fourBars(r[2],charging):level(r[2],charging);
}
function corsair(r) {
  if(r.length<5||r[0]!==100||r[4]>5) return;
  if(!r[4]||has([49,51,52],r[3])) return off;
  const n=r[2]&127;
  if (n===127) return;
  return level(r[4]>=4?Math.min(n,100):n,r[4]===5||r[4]===4&&n<100);
}
// Only explicitly declared battery fields. Ignore key, button, axis and vendor data.
function standard(cs,vendor) {
  if(cs.some(c=>c.usagePage===0x84&&[4,5].includes(c.usage)))return;
  // Do not poll digitizers. Some tablets change their axis mode on GET_REPORT.
  const types=cs.some(c=>c.usagePage===13)?['input']:['input','feature'];
  const inputs=new Map(),groups=new Map(),features=new Set(),conflict=new Set();
  const supported=[0x060020,0x850064,0x850065,0x850066,0x850067,0x850044,0x850045,0x8500d0,0x8500d1,0x850042];
  for(const c of cs) for(const type of types) for(const r of c[type+'Reports']||[]) {
    let offset=0;
    const fields=[];
    if(!Number.isInteger(r.reportId)||r.reportId<0||r.reportId>255||!r.items?.length)continue;
    for(const it of r.items) {
      const {reportSize:w,reportCount:count,logicalMinimum:min,logicalMaximum:max}=it;
      if(!Number.isInteger(count)||count<=0||count>32768||!Number.isInteger(w)||w<=0||w>32768){offset=Infinity;break;}
      if(!it.isConstant&&!it.isArray&&!it.isRelative&&w>0&&w<=16&&Number.isInteger(min)&&min>=0&&max>min&&max<2**w) {
        for(const u of supported) {
          const idx=it.isRange?(u>=it.usageMinimum&&u<=it.usageMaximum?u-it.usageMinimum:-1):it.usages?.indexOf(u);
          if(idx>=0&&idx<count) {
            fields.push({u,bit:offset+idx*w,w,min,max,unit:it.unit||0});
            if(!it.isRange)for(let j=idx+1;j<Math.min(count,it.usages.length);j++)
              if(it.usages[j]===u)fields.push({u,bit:offset+j*w,w,min,max,unit:it.unit||0});
          }
        }
      }
      offset+=count*w;
    }
    if(offset>32768||!fields.length||fields.length>64)continue;
    const repeated=new Set(fields.map(f=>f.u)).size!==fields.length;
    const extract=(data,f)=>{
      let raw=0;
      for(let i=0;i<f.w;i++) raw|=((data[(f.bit+i)>>3]>>((f.bit+i)&7))&1)<<i;
      return raw;
    };
    const hasFullCap=fields.some(f=>f.u===0x850067);
    const hasDirectRem=fields.some(f=>f.u===0x850066&&((!f.unit&&f.min===0&&f.max===100)||hasFullCap));
    const gauge=fields.some(f=>[0x060020,0x850064,0x850065].includes(f.u))||hasDirectRem;
    const powerField=fields.some(f=>[0x850044,0x850045,0x8500d0].includes(f.u));
    if(!gauge&&!powerField)continue;
    const parse=(data,powerOnly)=>{
      if(!data||data.length!==Math.ceil(offset/8)) return;
      let percent=null,estimate=false,power=null,drain=false,external=null,present=true,lowLimit=false,rem=null,remUnit=0,fullCap=null,fullUnit=0,ordinal;
      const seen=repeated?new Map():null;
      for(const f of fields) {
        const {u,min,max}=f;
        const raw=extract(data,f);
        if(seen){
          if(seen.has(u)&&seen.get(u)!==raw)return;
          seen.set(u,raw);
        }
        if(raw<min||raw>max||u===0x060020&&max===255&&raw===255) continue;
        if(u===0x8500d1) {if(raw===0)present=false;}
        else if(u===0x8500d0) external=raw===1;
        else if(u===0x850042) lowLimit=raw===1;
        else if(u===0x850044) power=raw===1;
        else if(u===0x850045) drain=raw===1;
        else if(u===0x850066) {rem=raw;remUnit=f.unit;}
        else if(u===0x850067) {fullCap=raw;fullUnit=f.unit;}
        else if(percent===null||u===0x850064) {
          // Battery System declares percent even when the field container is 8 bits.
          // Apple HID Battery Strength uses percentage points as well.
          const absolute=u!==0x060020||vendor===0x05ac;
          if(absolute&&raw>100) continue;
          if(!absolute&&max-min<=16){ordinal={bars:raw-min,scale:max-min};continue;}
          percent=absolute?raw:Math.round((raw-min)*100/(max-min));
          estimate=!absolute&&(min!==0||max!==100);
        }
      }
      if(!present) return off;
      if(percent===null&&rem!=null){
        if(fullCap!=null&&fullCap>0&&rem<=fullCap&&remUnit===fullUnit){
          percent=Math.round(rem*100/fullCap);
          estimate=fullCap!==100;
        }else if(!remUnit&&rem<=100&&fields.some(f=>f.u===0x850066&&f.min===0&&f.max===100)){
          percent=rem;
        }
      }
      const charging=drain&&power?null:power;
      if(!gauge){
        if(powerOnly){
          if(charging===true) return {level:null,charging:true,external};
          if(external===true) return {level:null,charging:charging??null,external:true};
          return;
        }
        return charging===null?undefined:{power:charging};
      }
      const out=percent==null&&ordinal?{...ordinal,level:null,charging}:level(percent,charging,estimate);
      if(out&&external!=null) out.external=external;
      if(out&&lowLimit&&!out.charging) out.detail='low';
      return out;
    };
    const id=r.reportId,key=type+id;
    if(type==='input'?inputs.has(id):features.has(id)){conflict.add(key);continue;}
    if(!groups.has(c))groups.set(c,{fields:[],gauges:0,powerOnly:0});
    const group=groups.get(c);
    group.gauges+=Number(gauge);
    if(!gauge&&powerField)group.powerOnly++;
    if(type==='input')inputs.set(id,{group,gauge,parse,key:data=>{
      if(data.byteLength!==Math.ceil(offset/8)||fields.length>3)return;
      let key=0;
      for(const f of fields){
        let n=0;
        for(let j=0;j<f.w;j++)n|=((data.getUint8((f.bit+j)>>3)>>((f.bit+j)&7))&1)<<j;
        key=key*65536+n;
      }
      return key;
    }});
    else{features.add(id);group.fields.push([id,gauge,parse]);}
  }
  const withGauge=[...groups.values()].filter(g=>g.gauges);
  const active=(withGauge.length?withGauge:[...groups.values()].filter(g=>g.powerOnly)).slice(0,32);
  if(!active.length)return;
  const multi=active.length>1;
  for(const [i,g] of active.entries()){
    g.slot=i+1;
    g.fields=g.fields.filter(([id,isGauge])=>!conflict.has('feature'+id)&&(isGauge||!g.gauges)).slice(0,8);
  }
  for(const [id,{group}] of inputs)if(!group.slot||conflict.has('input'+id))inputs.delete(id);
  const readable=active.some(g=>g.fields.length);
  if(!inputs.size&&!readable)return;
  const mark=(x,g)=>x&&multi?{...x,slot:g.slot,name:'HID · '+g.slot}:x;
  return {ids:[...inputs.keys()],throttle:1000,multi,driver:'standard',batteryKey:(id,data)=>inputs.get(id)?.key(data),
    kind:cs.some(c=>c.usagePage===1&&[4,5].includes(c.usage))?'gamepad':'device',
    input:inputs.size?r=>{
      const numbered=!inputs.has(0),entry=inputs.get(numbered?r[0]:0);
      if(entry)return mark(entry.parse(numbered?r.subarray(1):r,!entry.group.gauges),entry.group);
    }:undefined,
    read:readable?async (io,emit)=>{
      let budget=16,received=false,lastError;
      for(const group of active){
        for(const [id,,parse] of group.fields){
          if(!budget--)return;
          try{
            const x=parse(await io.get(id),!group.gauges);
            if(!x)continue;
            if(!multi)return x;
            emit(mark(x,group));received=true;break;
          }catch(e){
            if(e.name==='TimeoutError'||e.name==='AbortError')throw e;
            lastError=e;
          }
        }
      }
      if(!received&&lastError)throw lastError;
    }:undefined};
}

function specific(d,cs) {
  const {vendorId:v,productId:p,productName:name}=d;
  const find=(page,u)=>cs.find(c=>c.usagePage===page&&(u==null||c.usage===u));
  const supports=(c,id,output,n)=>report(c,'input',id)&&report(c,'output',output)&&(!n||size(report(c,'output',output))===n);
  const passive=(page,u,id,props)=>cs.some(c=>c.usagePage===page&&(u==null||u===c.usage)&&report(c,'input',id))&&{ids:[id],...props};
  if(v===0x24ae&&find(0xff00,2)) {
    const profile=cs.filter(c=>c.usagePage===0xff00&&c.usage===2).map(c=>rapoo(p,c)).find(Boolean);
    if(profile) return {kind:'mouse',via:'radio',...profile};
  }
  const v9c=find(0xff07,0x222);
  if(v===0x3837&&has([0x6011,0x6013],p)&&supports(v9c,85,85)&&[63,64].includes(size(report(v9c,'output',85)))&&[63,64].includes(size(report(v9c,'input',85)))) {
    return {name:p===0x6011?'MCHOSE V9 Pro 2':'MCHOSE R9',via:'radio',kind:'headset',collection:v9c,ids:[85],replyIds:[85],
      input:r=>r[6]===4?mchose(r):undefined,
      read:io=>io.ask([85,170,1,0,1,0,1,11,0],r=>r[6]===1?mchose(r):undefined,1100,true)};
  }
  if(v===0x291d&&p===0x385d&&!/\bs9\b/i.test(name||'')) {
    const c90=cs.find(c=>c.usagePage===0xff90&&matches55(c,true));
    const c=c90||cs.find(c=>c.usagePage===0xff00&&matches55(c,true))||cs.find(c=>c.usagePage>=0xff00&&matches55(c,false));
    if(c) {
      const parseV9=r=>{
        if(r.length<4||r.length>65||r[0]!==85) return;
        if(r[1]===10||r[1]===101&&r[3]===26) return off;
        if(r[1]!==101) return;
        if(r[2]===1&&r.subarray(3).every(b=>!b)) return;
        if(!r[2]&&!r[3]) return;
        if(r[3]===4&&r[2]<=100) return {...level(100,false),full:true};
        if([0,2,3].includes(r[3])&&r[2]<=100) return level(r[2],r[3]===0||r[3]===3);
      };
      return {name:'MCHOSE V9 Pro',kind:'headset',collection:c,prefer:c90?2:1,ids:[85,0],replyIds:[85,0],outputSize:63,tryUnnumbered:true,
        input:parseV9,read:async io=>(await io.ask([85,101,1],parseV9,1000))||(await io.ask([85,101,1],parseV9,1000))};
    }
  }
  if(v===0x3837&&has([0x1014,0x1018,0x1016,0x102c,0x102d,0x101c,0x101d,0x4028],p)&&supports(find(0xff01,1),77,77)&&[63,64].includes(size(report(find(0xff01,1),'output',77))))
    return {kind:'mouse',via:p===0x4028?'cable':'radio',quiet:true,read:io=>io.ask([77,1,1,0,0,9,0,0,8],r=>{
      const n=r[3];
      if(r[0]!==77||r[4]!==0||r[5]!==9||8+n>=r.length) return;
      if(n===1&&r[8]===255) return off;
      if(n<14||r[8]!==55||r[9]!==56||r[8+n]!==xor(r.subarray(2,8+n))) return;
      return r[18]===0?off:level(r[20],r[19]===1);
    })};
  if(v===0x1d57&&has([0xfa60,0xfa65,0xfa61,0x2015,0x212c],p)&&cs.some(c=>(c.usagePage===10||c.usagePage>=0xff00)&&report(c,'input',3))) return ({ids:[3],
    kind:'mouse',confirmFirst:true,via:p<0xfa00?'cable':'radio',input:r=>shark(p,name,r)});
  if(v===0x04f3&&has([0x26e,0x26f],p)) return passive(10,0,4,{kind:'mouse',name:'Solakaka SM809 Pro',
    input:r=>r.length>=12&&r[1]===1&&r[2]===1&&r[3]===1&&r[5]<=1?level(r[4],!!r[5]):undefined});
  if(v===0x093a&&has([0x821d,0x822d],p)) return passive(0xff00,0xff00,6,{kind:'mouse',
    name:p===0x821d?'Glorious Model I 2 Wireless':'Glorious Model O 2 Wireless',input:r=>r[1]===251?level(r[2]):undefined});
  if(v===0xdb0&&has([0xd4b,0xd4c],p)) return passive(0xff10,6,160,{kind:'mouse',name:'MSI Clutch GM41',
    input:r=>r.length>=7&&r[2]===7?level(Math.min(100,Math.floor((r[1]*51+1810)/100)),null,true):undefined});
  if(v===0x373b&&has([0x1216,0x133f,0x11dc],p)&&supports(find(0xff05,1),8,8)&&[63,64].includes(size(report(find(0xff05,1),'output',8)))) return {
    kind:'mouse',via:'radio',read:async io=>{
      const ask=cmd=>io.ask([8,0x76+cmd,0x72,2,0,1,cmd,1],r=>r.length>=8&&r[0]===8&&r[1]===0x72&&r[5]===cmd&&r[2]!==255?r[7]:undefined,720);
      const n=await ask(7);
      if(n>0&&n<=100) return level(n,flag(await ask(15)));
    }};
  if(v===0xc45&&p===0xfefc&&supports(find(0xff80,1),0,0,32)) return {kind:'keyboard',via:'radio',
    read:io=>io.ask([0,170,16],r=>r[0]===85&&r[1]===16&&r[25]>0?level(r[25]):undefined)};
  if((v===0x3151&&p===0x5007||v===0x374a&&p===0xa334)&&report(find(0xffff,2),'feature',5)) return {
    kind:'mouse',via:'radio',read:async io=>{
      await io.set(0,[247],64);
      for(const ms of [35,85,200]) {
        await io.pause(ms);
        const r=await io.get(5);
        if(!r[0]&&!r[1]&&r[2]>0&&r[2]<=100) return level(r[2]);
      }
    }};
  const vgn=v===0x391d&&has([0x1a20,0x1a21,0x1a22,0x1a23,0x1a35,0x1a36,0x1a3b,0x1a3c,0x1a3e],p);
  if((vgn||v===0x3434&&has([0xd028,0xd048,0xd062,0xd029,0xd026,0xd05a,0xd09d],p)||v===0x362d&&has([0xd107,0xd108],p))&&supports(find(0xffc1,1),180,179)&&[63,64].includes(size(report(find(0xffc1,1),'output',179))))
    return {kind:'mouse',read:io=>io.ask([179,6],r=>r[0]===180&&r[1]===6&&(r[20]&127)>0?level(r[20]&127,vgn?null:!!(r[20]&128)):undefined)};
  if((v===0x3434&&has([0xd030,0xd031],p)||v===0x362d&&p===0xd030)&&supports(find(0xff60,0x61),0,0,32))
    return {driver:'key164',kind:'keyboard',via:'radio',read:io=>io.ask([0,164],r=>r[0]===164&&r[4]<=2?level(r[1],r[4]===1):undefined)};
  if(v===0x1b1c&&has([0x1b1c,0x1b27,0xa14,0xa16,0xa17,0xa1d,0xa1a,0x1b2a,0x1b23,0x1b29,0xa55,0xa51,0xa52,0xa38,0xa4f,0xa2b,0xa75,0xa56],p)&&supports(find(0xffc5,1),100,201))
    return {kind:'headset',via:'radio',ids:[100],input:corsair,read:io=>io.ask([201,100],corsair)};
  if(v===0x1038&&has(nova,p)&&supports(find(0xffc0,1),0,0))
    return {kind:p===0x230a||p===0x2317?'buds':'headset',via:'radio',read:io=>io.ask([0,176],r=>arctis(p,r))};
  if(v===0x1038&&has([0x1624,0x1626,0x1630],p)) return passive(0xffc1,1,0,{kind:'keyboard',input:r=>{
    const n=r[1]&127;
    if (r[0]===18&&n>=1&&n<=21) return level((n-1)*5,!!(r[1]&128),true);
  }});
  if(v===0x03f0&&has([0x0fae,0x06be,0x02cc,0x03c6],p)&&supports(find(0x1c0,1),12,12)&&[63,64].includes(size(report(find(0x1c0,1),'output',12)))) {
    const names={0x0fae:'HyperX Cloud MIX 2',0x06be:'HyperX Cloud III S Wireless',0x02cc:'HyperX Cloud III S Wireless',0x03c6:'HyperX Cloud Stinger 3 Wireless'};
    let charging=null,chargingAt;
    return {driver:'hyperx_01c0',kind:'headset',via:'radio',name:names[p],ids:[13],input:r=>{
      if (r[1]!==2||r[2]!==3||r[3]!==0||r[5]>1) return;
      if(r[4]===10) {charging=!!r[5];chargingAt=performance.now();return {power:charging};}
      if(r[4]===12&&!r[5]) {charging=null;return off;}
    },read:io=>io.ask([12,2,3,1,0,6],r=>{
      if(r[0]===12&&r[1]===2&&r[2]===3&&r[3]===1&&r[4]===0&&r[5]===6)
        return r[6]===255?off:level(r[6],performance.now()-chargingAt<120000?charging:null);
    },1500)};
  }
  if(v===0x951&&has([0x1718,0x16ea,0x16eb],p)&&cs.some(c=>(p===0x1718||c.usagePage===0xff13&&c.usage===1)&&supports(c,11,6,61))) return {
    kind:'headset',via:'radio',read:async io=>{
      const ask=cmd=>io.ask([6,0,2,0,154,0,0,104,74,142,10,0,0,0,187,cmd],r=>r.length>=8&&r[0]===11&&r[2]===187&&r[3]===cmd?r:undefined);
      const n=(await ask(2))?.[7];
      if(n<=100) return level(n,flag((await ask(3))?.[4]));
    }};
  // 55 65 family. Check product, report size and collection before any transaction.
  const headsets=[
    [0x3142,0xc3,0xff90,1,'FIFINE AmpliGame HT6'],[0xd8c,0x33b,0xff90,1,'Lunacy Louder'],
    [0xd8c,0x334,0xff02,2,'iKF-V11 Max'],[0xd8c,0x35a,0xff02,2,'picun G2 Pro'],
    [0x3654,0x4255,0xff02,2,'DaiLing G3 / G4'],[0xd8c,0x35b,0xff02,2,'TAIDU THS326'],
    [0x38a6,1,0xff90,1,'AULA-A7Pro'],[0x372e,0x10bb,12,1,'VGN OMNISOUND']
  ];
  const model=headsets.find(([vid,pid])=>vid===v&&pid===p);
  if(model&&(v!==0x38a6||name===model[4])){
    const id=v===0x3654?0:85;
    const c=find(model[2],model[3])||(model[2]===0xff90?find(0xff90):null);
    const ok=id&&model[2]>=0xff00?matches55(c,model[2]===0xff90):supports(c,id,id)&&[63,64].includes(size(report(c,'output',id)));
    if(ok) return {
      name:model[4],kind:'headset',via:'radio',collection:c,prefer:model[2]===0xff90?2:1,
      ids:id?[85,0]:[0],replyIds:id?[85,0]:[0],outputSize:id?63:64,tryUnnumbered:!!id,
      read:io=>io.ask(id?[85,101,1]:[0,85,101,1],r=>{
        if(r.length<4||r.length>65||r[0]!==85||r[1]!==101) return;
        if(v===0x372e) return r[2]!==1?level(r[2]):undefined;
        if(v===0x38a6) return [0,2].includes(r[3])&&r[2]!==1?level(r[2],null):undefined;
        if(r[3]===26) return off;
        if(r[3]===4) return level(100,false);
        if(r[2]&&[2,3].includes(r[3])) return level(r[2],r[3]===3);
      })};
  }
  if((v===0x951&&[0x1723,0x16c4,0x1749].includes(p))||(v===0x3f0&&p===0x0e90)) {
    const c=find(p===0x16c4?0xff53:0xff90,0x303)||find(0xff90,0x303)||find(0xff53,0x303);
    if(c&&report(c,'output',33)&&size(report(c,'output',33))===19) {
      const decode=r=>{
        if(r.length!==20) return;
        if([16,17].includes(r[3])) return r[4]>=20?{level:null,charging:true}:level(100,false);
        const limits=r[3]===14?[90,120,149,160,170,180,190,200,210,220,240]:[20,50,70,100,120,130];
        if([14,15].includes(r[3])) return level((r[3]===14?10:70)+5*limits.filter(n=>n<=r[4]).length,false,true);
      };
      return {kind:'headset',name:'HyperX Cloud Flight Wireless',via:'radio',interval:60000,
        ids:c.inputReports.map(r=>r.reportId),input:decode,read:io=>io.ask([33,255,5],decode,1500)};
    }
  }
  if(v===0x249a&&p===0x5c2f&&(supports(find(1,0),0,0,32)||supports(find(0xff01,16),0,0,32)))
    return {kind:'mouse',via:'radio',read:io=>io.ask([0,16],r=>{
      if(r.length!==32||r[0]!==16) return;
      if(r[1]===2) return off;
      if(r[1]||!r[3]||r[31]!==r.subarray(4,31).reduce((sum,n)=>(sum+n)&255,0)) return;
      return r[14]?level(r[13],r[12]===1):off;
    })};
  if((v===0x5253||v===0x3837&&[0x100c,0x100b,0x100a,0x1001,0x1012].includes(p)||v===0x41e4&&[0x1101,0x1102].includes(p))) {
    const c=find(0xff01,1);
    const ids=[18,17].filter(id=>report(c,'feature',id)&&size(report(c,'feature',id))===64);
    if(ids.length) return {kind:'mouse',quiet:true,read:async io=>{
      const req=new Uint8Array(64).fill(255);req[0]=249;
      for(const id of ids) {
        await io.set(id,req); await io.pause(120);
        const data=await io.get(id);
        if(data[0]!==249) continue;
        const b=data.subarray(1,12).map(n=>n^255);
        if(!b.some(Boolean)) return off;
        if([0x3837,v===0x5253?0x5253:0x41e4].includes(b[0]+256*b[1])&&b[9]<=100)
          return {...level(b[9],!!b[10]),via:!b[8]&&b[10]?'cable':'radio'};
      }
    }};
  }
  if(v===0x2dc8&&[0x6009,0x6012,0x202f,0x202e,0x301b,0x301a,0x310a,0x3106].includes(p)&&cs.some(c=>c.usagePage===1&&[4,5].includes(c.usage)&&(report(c,'input',1)||report(c,'input',4))))
    return {kind:'gamepad',ids:[1,4],throttle:1000,batteryKey:(_,b)=>b.byteLength>=14?b.getUint8(13):undefined,init:p===0x6009&&cs.some(c=>report(c,'feature',6))?io=>io.get(6):undefined,input:r=>{
      const n=r[14]&127;
      if(r.length>=(p===0x6012?34:15)&&n) return level(n,!!(r[14]&128)&&n<100);
    }};
  if(v===0x2dc8&&[0x310b,0x2069].includes(p)&&supports(find(p===0x310b?0xff7a:0xffa0,1),2,129)&&[63,64].includes(size(report(find(p===0x310b?0xff7a:0xffa0,1),'output',129))))
    return {kind:'gamepad',via:'radio',read:io=>p===0x310b?
      io.ask([129,4,33,1,0,0,6],r=>[2,4,4,0,33,1].every((n,i)=>r[i]===n)&&r[18]?level(r[18]):undefined):
      io.ask([129,133,192],r=>r[0]===2&&[4,5].includes(r[1])&&r[4]===192&&r[6]===46&&r[21]?level(r[21]):undefined)};
  if(v===0x46d&&![0xb39,0xb21].includes(p)) return logitech(d,cs);
  if(v===0x1532&&[0x57a,0x579,0x577,0x576,0xa55,0xa4e,0xa58,0xa51,0x57c,0x57d,0xa54,0xa5b].includes(p))return;
  if(v===0x1532&&![0x51a,0x51c,0x51e,0x536,0x528].includes(p)) return razer(d,cs);
}
function flag(n){return n===1?true:n===0?false:null;}
let knownSet;
export function knowsDevice(v,p){
  if(!v||!p)return false;
  if(hasKnownId(v,p)||(v===0x1532&&razer90Spec(p)))return true;
  if(!knownSet){
    knownSet=new Set();
    const put=(vid,pid)=>knownSet.add(((vid<<16)|pid)>>>0);
    for(const [rx,usb] of nordic){if(rx)put(0x24ae,rx);if(usb)put(0x24ae,usb);}
    for(const [vid,pid] of [...db.compx,...db.compxExtra,...db.sonix,...db.atkHub])put(vid,pid);
    for(const pid of db.atkCx)put(0x373b,pid);
    for(const pid of db.lamzu)put(0x37b0,pid);
    for(const [pid] of db.gwolves)put(0x33e4,pid);
    for(const [pid] of db.asus)put(0x0b05,pid);
    for(const [pid] of db.azoth)put(0x0b05,pid);
    for(const [pid] of db.ausdom)put(0x363c,pid);
    for(const [pid] of db.glorious)put(0x258a,pid);
    for(const [pid] of db.jbl_hidv3)put(0x0ecb,pid);
    for(const [,vid,pids] of [...routes,...families])for(const pid of pids)put(vid,pid);
    for(const pid of [...bragiIDs,...slipstreamIDs])put(0x1b1c,pid);
    for(const k of rongyuanIDs)knownSet.add(k>>>0);
    for(const [vid,pid] of [...evisionTable,...m3proTable,...em901xTable,...sxsMice,...blkHeadsets])put(vid,pid);
    for(const [pid] of steelMice)put(0x1038,pid);
    for(const [pid] of eweadnTable)put(0x372e,pid);
    for(const [pid] of wlmouseTable)put(0x36a7,pid);
    for(const [pid] of cherryKbd)put(0x046a,pid);
    for(const pid of [...rawmRx,...rawmCable])put(0x1915,pid);
    for(const [pid] of pressplayTable)put(0x7768,pid);
    for(const pid of gameSirPad)put(0x3537,pid);
    for(const [vid,pid] of [
      [0x291d,0x385d],[0x3837,0x6011],[0x3837,0x6013],[0x3837,0x3033],[0x3837,0x300d],[0x3837,0x1015],
      [0x046d,0xc52b],[0x046d,0xc532],[0x046d,0xc534],[0x046d,0xc539],[0x046d,0xc53f],[0x046d,0xc547],[0x046d,0xc548],
      [0x046d,0x0a66],[0x046d,0x0ab5],[0x046d,0x0b39],[0x046d,0x0b21],
      [0x1532,0x0576],[0x1532,0x0577],[0x1532,0x0579],[0x1532,0x057a],[0x1532,0x0a4e],[0x1532,0x0a51],[0x1532,0x0a55],[0x1532,0x0a58],
      [0x03f0,0x0ac1],[0x03f0,0x0995],[0x03f0,0x0795],[0x03f0,0x0fae],[0x03f0,0x06be],[0x03f0,0x02cc],[0x03f0,0x03c6],[0x03f0,0x0e90],
      [0x0951,0x1718],[0x0951,0x16ea],[0x0951,0x16eb],[0x0951,0x1723],[0x0951,0x16c4],[0x0951,0x1749],
      [0x373b,0x107c],[0x373b,0x1154],[0x373b,0x1155],[0x373b,0x124f],[0x373b,0x1216],[0x373b,0x133f],[0x373b,0x11dc],
      [0x3554,0xfa09],[0x3554,0xfb40],[0x372e,0x106c],[0x248a,0x5b2e],[0x248a,0x5b2f],[0x248a,0xff30],[0x248a,0xff31],
      [0x054c,0x0268],[0x054c,0x05c4],[0x054c,0x09cc],[0x054c,0x0ce6],[0x054c,0x0df2],[0x054c,0x0d5e],
      [0x057e,0x2006],[0x057e,0x2007],[0x057e,0x2009],[0x2dc8,0x6009],[0x2dc8,0x6012],[0x2dc8,0x2028],[0x2dc8,0x202e],[0x2dc8,0x202f],
      [0x2dc8,0x301a],[0x2dc8,0x301b],[0x2dc8,0x310a],[0x2dc8,0x310b],[0x2dc8,0x2069],
      [0x3142,0x00c3],[0x0d8c,0x033b],[0x0d8c,0x0334],[0x0d8c,0x035a],[0x3654,0x4255],[0x0d8c,0x035b],[0x38a6,0x0001],[0x372e,0x10bb],
      [0x3837,0x1014],[0x3837,0x1018],[0x3837,0x1016],[0x3837,0x102c],[0x3837,0x102d],[0x3837,0x101c],[0x3837,0x101d],[0x3837,0x4028],
      [0x1d57,0xfa60],[0x1d57,0xfa65],[0x1d57,0xfa61],[0x1d57,0x2015],[0x1d57,0x212c],[0x093a,0x821d],[0x093a,0x822d],
      [0x046d,0x0b1c],[0x046d,0x0b0b],[0x1532,0x0574],[0x1532,0x0565],[0x1532,0x056b],[0x1532,0x056c],
      [0x361d,0x0100],[0x361d,0x0300],[0x361d,0x0301],[0x395a,0x000a],[0x395a,0x0006],
      [0x36b0,0x3002],[0x36b0,0x3009],[0x36b0,0x3004],[0x36b0,0x302b],[0x36b0,0x3012],
      [0x38b1,0x3411],[0x38b1,0x3412],[0x38b1,0x3419],[0x38b1,0x341a],
      [0x36f9,0xf001],[0x36f9,0xf002],[0x36f9,0xf008],[0x36f9,0xf016],[0x10d6,0x4801],
      [0x35bb,0xa00b],[0x35bb,0xa211],[0x35bb,0xa226],[0x35bb,0xa228]
    ])put(vid,pid);
    for(const k of [
      0x03f0018b,0x03f001bf,0x03f001c5,0x03f005b7,0x03f00696,0x03f0069f,0x03f0098d,0x03f00a8e,0x03f00a93,0x03f00b93,0x03f00c8c,0x03f00c9d,
      0x03f00d93,0x03f00fcc,0x045e02e0,0x045e02fd,0x045e0b05,0x045e0b13,0x045e0b20,0x045e0b21,0x045e0b22,0x046a01e8,0x047f02ee,0x047f02f7,
      0x04a58008,0x04a5800a,0x054c042f,0x054c0ba0,0x054c0ecc,0x056dc077,0x057e200e,0x057e2017,0x057e2019,0x057e201a,0x088d052f,0x088d062e,
      0x089d062f,0x093a522c,0x093a821a,0x0951170b,0x09511713,0x0951173f,0x0b0518d6,0x0b05194f,0x0b051ace,0x0b051cac,0x0b051d41,0x0bdaffe0,
      0x0bdaffe5,0x0db00d3b,0x0db00d3c,0x0db09e22,0x0db0cbe2,0x0ecb203e,0x0ecb205c,0x0ecb2069,0x0ecb206b,0x0ecb2088,0x0ecb2115,0x10381252,
      0x10381260,0x103812ad,0x103812b3,0x103812b6,0x103812c2,0x103812e0,0x103812e5,0x10381726,0x1038172b,0x10381830,0x10381872,0x10382290,
      0x10f5225e,0x10f52280,0x10f55004,0x12d110db,0x12d110dd,0x15320a4c,0x15320a59,0x17ef61eb,0x17ef61ec,0x17ef61ed,0x17ef61ee,0x19150801,
      0x19150805,0x1915ae11,0x1915ae1c,0x19563001,0x19f51036,0x19f52620,0x19f58f01,0x19f58f17,0x19f5a011,0x1a2c8fff,0x1a2ca034,0x1a2ca036,
      0x1d57a001,0x1e712101,0x1e712129,0x1e7d2cb2,0x1e7d2cb6,0x1ea70064,0x1ea70066,0x2023f013,0x2023f015,0x2023f017,0x2023f018,0x2023f019,
      0x20bc5127,0x20bc5128,0x20bc5130,0x20bc5159,0x20bc515c,0x20bc5160,0x20bc516a,0x20bc5173,0x20bc5174,0x20bc5191,0x248a5b4a,0x248afa02,
      0x248aff41,0x248aff43,0x248aff4c,0x248aff4e,0x248affe2,0x248d5b5e,0x248d5b5f,0x24ae189f,0x25160167,0x25160169,0x251601b7,0x258a002f,
      0x258a010c,0x258a0138,0x258a0150,0x258a0193,0x258a0218,0x25a72420,0x25a7fa07,0x25a7fa08,0x25a7fa0c,0x25a7fa0f,0x25a7fa3f,0x25a7fa4a,
      0x25a7fa59,0x25a7fa99,0x25aa2012,0x260d0037,0x260d0042,0x260d0046,0x260d1131,0x260d1148,0x260d2043,0x271750fc,0x27175110,0x27175111,
      0x28de1304,0x28de1305,0x2f0e0203,0x30570005,0x30571001,0x30571002,0x30571011,0x30572001,0x30572002,0x320f22a0,0x320f22ba,0x320f5048,
      0x320f5055,0x320f5088,0x320f706b,0x320f706e,0x32c20018,0x32c20027,0x32c20064,0x32c20066,0x331a502d,0x331a502e,0x331a5032,0x331a503c,
      0x331a503f,0x33671970,0x342de411,0x342de554,0x3434d030,0x3434d031,0x3537100e,0x3537100f,0x3537103e,0x35371040,0x35371050,0x3537105a,
      0x35371098,0x353710bd,0x353710be,0x353710e8,0x353710e9,0x353710ed,0x353710ef,0x35371141,0x3554f512,0x3554fc0a,0x35d80133,0x36546901,
      0x369b0024,0x36b03071,0x36b03075,0x36bc0001,0x36f9aa20,0x37103402,0x37103406,0x37105402,0x37105403,0x37105602,0x37109604,0x372e1014,
      0x372e10f8,0x372e10f9,0x37700136,0x37700194,0x379a0921,0x37d72401,0x37d72414,0x37d72501,0x37d72502,0x37d72601,0x388d0025,0x391d0003,
      0x391d0010,0x391d1a2e,0x391d1a37,0x413d2104,0x413d2131,0x413d2204,0x6993b204,0xb6a44101,0xe2b7122c,0xfff100dd
    ])knownSet.add(k>>>0);
    for(const pid of [0x220e,0x2212,0x2216,0x2236,0x2202,0x2206,0x220a,0x223a,0x227a,0x22a4,0x230a,0x2317,0x2269,0x226d,0x2232,0x2253,0x2264,0x22a1,0x2258,0x229e,0x22ad,0x22a9,0x22a7,0x22ab,0x227e,0x22a5,0x2298,0x1624,0x1626,0x1630])put(0x1038,pid);
    for(const pid of [0x1b1c,0x1b27,0x0a14,0x0a16,0x0a17,0x0a1d,0x0a1a,0x1b2a,0x1b23,0x1b29,0x0a55,0x0a51,0x0a52,0x0a38,0x0a4f,0x0a2b,0x0a75,0x0a56])put(0x1b1c,pid);
  }
  return knownSet.has(((v<<16)|p)>>>0);
}
export function profile(d) {
  if(/bootloader|(?:^|\W)DFU(?:$|\W)|firmware update/i.test(d.productName)) return;
  const cs=collections(d.collections||[]);
  if(!cs.length)return;
  if(cs.some(c=>c.usagePage===0x84&&[4,5].includes(c.usage)))return;
  const vendor=list=>additional(d,list)||controller(d,list)||adapter(d,list)||specific(d,list)||extended(d,list)||extra(d,list)||waves(d,list)||known(d,list);
  // Never select an active vendor transaction on a digitizer.
  if(cs.some(c=>c.usagePage===13)){
    const passive=standard(cs,d.vendorId);
    if(passive)return {via:'hid',name:d.productName||'HID',...passive};
    return;
  }
  let reader=vendor(cs);
  // Prefer a complete match over an empty alias, without constructing synthetic I/O pairs.
  if(!reader&&cs.length>1){
    for(const c of cs.slice(1,65)){
      if(!cs.some(other=>other!==c&&other.usagePage===c.usagePage))continue;
      reader=vendor([c,...cs.filter(item=>item!==c)]);
      if(reader)break;
    }
  }
  // Automatically bind single-collection vendor readers to their exact collection so sibling
  // collections on merged Windows HIDDevices (e.g. keyboard LEDs) never collide in HidLink.length().
  if(reader&&!reader.collection&&!reader.multi&&cs.length>1&&cs.length<=32){
    const hits=cs.filter(c=>{const r=vendor([c]);return r&&r.driver===reader.driver&&r.name===reader.name&&!!r.read===!!reader.read;});
    if(hits.length===1)reader={...reader,collection:hits[0]};
  }
  const generic=standard(cs,d.vendorId);
  if(!reader)reader=generic;
  else if(generic&&!reader.multi){
    if(generic.input&&!generic.multi&&generic.ids.every(id=>id&&!reader.ids?.includes(id))){
      const prev=reader.input;
      reader={...reader,ids:[...(reader.ids||[]),...generic.ids],
        input:r=>generic.ids.includes(r[0])?generic.input(r):prev?.(r)};
    }
    if(reader.read&&(generic.read||generic.input)) reader={...reader,fallback:generic};
  }
  if(reader) return {kind:'device',via:'hid',name:d.productName||'HID',...reader};
}
