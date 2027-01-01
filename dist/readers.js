// Battery-only routes. Protocol notes, evidence and test vectors are in the source archive.
import {level,report,size,matches55} from './protocols.js';
const off={off:true};
const le=(r,i)=>r[i]+256*r[i+1];
const sum=(r,i,n)=>{let s=0;for(;i<n;i++)s+=r[i];return s;};
const starts=(r,a)=>a.every((n,i)=>r[i]===n);
const fits=(c,k,id,n)=>{const f=report(c,k,id);return !!f&&(Array.isArray(n)?n.includes(size(f)):size(f)===n);};
const has=(cs,page,usage,k,id,n)=>cs.some(c=>c.usagePage===page&&(usage==null||usage===c.usage)&&fits(c,k,id,n));
const exchange=(io,cmd,id,n,parse,ms=1200)=>io.ask(cmd,r=>{
  if((Array.isArray(n)?n.includes(r.length):r.length===n)&&(!id||r[0]===id))return parse(r);
},ms);

// driver, vendor, products, page, usage, input, output, data bytes (excluding report ID)
export const routes=[
 ['ngenuity',0x3f0,[0x6bf,0xd97,0xf98,0xda0,0xcbd,0xab5],0xff00,1,81,80,63],
 ['alpha2',0x3f0,[0x8be],0xff13,0xff00,81,80,63],
 ['aj139',0xa8a5,[0x2255,0x2266],0xff01,16,0,0,64],
 ['aj139',0xa8a4,[0x2255],0xff01,16,0,0,64],
 ['synmax',0x1e7d,[0x3a3f],0xff00,1,0,0,64],
 ['v9x',0x3837,[0x6045,0x600a,0x600d,0x6009],0xff90,1,85,85,63],
 ['maono',0x352f,[0x040e,0x041a],12,1,196,196,63],
 ['mg6',0x2e3c,[0xa6,0xe6],0xff00,1,0,0,64],
 ['mg6',0x2e3c,[0xa5,0xe5],0xfff2,1,0,0,64],
 ['inzone',0x054c,[0x0ebf,0x0fa8],0xff04,[1,2],2,2,63],
 ['buds',0x054c,[0x0ec2],0xff04,[1,2],2,null,63],
 ['centurion',0x46d,[0xaf7],0xffa0,1,81,81,63],
 ['centurion',0x46d,[0xb18,0xb19,0xb35,0xb45],0xffa0,1,80,80,63],
 ['g735',0x46d,[0xad8],0xff03,1,242,242,270],
 ['maxwell',0x3329,[0x4b18,0x4b19,0x4b1a,0x4b1e,0x4b28,0x4b29,0x4b2a,0x4b2e],0xff13,1,7,6,61]
];
const x9names={0x6045:'X9',0x600a:'V9 Turbo+',0x600d:'V9 Turbo',0x6009:'V9 Turbo'};
function x9(r){
  if(r.length<4||r.length>65||!starts(r,[85,101]))return;
  if(r[3]===26)return off;
  if(r[2]>100||![2,3,4].includes(r[3]))return;
  return {...level(r[2],r[3]===3),full:r[3]===4&&r[2]===100};
}
function maono(r){
  const end=r[1]-2;
  if(end<9||end>62||(end-5)%4||r[2]||r[3]||r[4]!==4||le(r,end)!==(-sum(r,0,end)&65535))return;
  for(let i=5;i<end;i+=4)if(le(r,i)===66)return level(le(r,i+2));
}
function mg6(r){
  if((r[0]&31)!==1||(r[1]&15)!==1||r[2]!==2)return;
  if(!(r[3]&16))return off;
  const n=le(r,6);
  if(n<=100)return {...level(n),external:!!r[10]};
}
function inzone(b,tid){
  const n=b[1];
  if(n<14||n>62||b[2]!==4||b[3]!==255||b[5]||b[6]!==150||b[7]!==195||b[8]>>4!==1||
    b[9]!==4||![16,160].includes(b[10])||le(b,11)!==tid||b[n+1]!== (sum(b,5,n+1)&255))return;
  return b[14]===255?off:level(b[14],b[13]!==0);
}
function buds(r){
  if(r.length!==64||!starts(r,[2,18,4])||r[19]!==((r[14]+r[16]+117)&255))return;
  const parts=[r[16],r[14],r[18]];
  if(parts.some(n=>n>100&&n!==255))return;
  // Keep each component independently validated. Never use the case to fill a missing earbud.
  return {samples:parts.map((n,i)=>({...n===255?off:level(n),slot:i+1,part:['left','right','case'][i]}))};
}
function logi(driver,p,reportId){
  const name=({0xaf7:'G PRO X 2 LIGHTSPEED',0xb18:'G522 LIGHTSPEED',0xb19:'G522 LIGHTSPEED',
    0xb35:'ASTRO A20 X',0xb45:'G PRO X 3 LIGHTSPEED',0xad8:'G735'})[p];
  let bridge=0,index=0,software=10;
  const pre=reportId===81?[81]:[80,35];
  function payload(r){
    const h=pre.length;
    if(![64,65].includes(r.length)||!starts(r,pre)||r[h]<2||h+r[h]>=r.length||r[h+1])return;
    return r.subarray(h+2,h+r[h]+1);
  }
  async function call(io,feature,args=[],tunnel=0){
    const sw=software=software===14?9:software+1;
    const cmd=[feature,sw,...args];
    if(driver==='g735'){
      const head=[242,1,5,30,250,130,64,206,0,0,0,32,0,0,0,0];
      return exchange(io,[...head,...cmd],242,271,r=>{
        if(!r[1]&&r[16]===feature&&r[17]===sw)return r.subarray(18);
      });
    }
    const body=tunnel?[tunnel,17,0,cmd.length+1,0,...cmd]:cmd;
    return exchange(io,[...pre,body.length+1,0,...body],reportId,[64,65],r=>{
      const data=payload(r);if(!data)return;
      if(tunnel&&(data[0]!==tunnel||data[1]!==16||data[4]!==0))return;
      const start=tunnel?5:0;
      if(data[start]===feature&&data[start+1]===sw&&data.length>start+2)return data.subarray(start+2);
    },1500);
  }
  const tunnel=driver==='centurion'&&p!==0xb19;
  return {name:'Logitech '+name,via:p===0xb19?'cable':'radio',quiet:true,ids:[reportId],
    input:r=>{
      if(!bridge)return;
      const b=payload(r);
      if(b?.length===4&&b[0]===bridge&&!b[1]&&!b[2]&&b[3]<=1){
        index=0;return b[3]?{wake:true}:off;
      }
    },
    read:async io=>{
      if(tunnel&&!bridge)bridge=(await call(io,0,[0,3]))?.[0]||0;
      if(!index&&(!tunnel||bridge))index=(await call(io,0,[1,4],bridge))?.[0]||0;
      if(index){
        const data=await call(io,index,[],bridge);
        if(data?.length>=3&&data[0]<=100&&data[2]<=4)
          return level(data[0],[1,2].includes(data[2]));
        index=bridge=0;return;
      }
      if(p===0xaf7)return exchange(io,[81,8,0,3,26,0,3,0,4,10],81,[64,65],r=>{
        if(r[1]===5&&!r[6])return off;
        if(r[1]===11&&r[8]===4)return level(r[10],r[12]===2);
      });
    }};
}
function maxwell(p){
  // WebHID has no GetInputReport. Only firmware forwarding input events can answer.
  let tail=[];
  function parse(r){
    if(r.length!==62||r[0]!==7||!r[1]||r[1]>59)return;
    tail.push(...r.subarray(3,3+r[1]));
    if(tail.length>160){tail=[];return;}
    while(tail.length>=4){
      if(tail[0]!==5){tail.shift();continue;}
      const n=le(tail,2);if(n>80){tail=[];return;}
      if(tail.length<n+4)return;
      const msg=tail.splice(0,n+4);
      if(starts(msg,[5,93,5,0,214,12,0,0]))return level(msg[8]);
    }
  }
  return {name:'Audeze Maxwell'+(p>=0x4b28?' 2':''),via:[10,14].includes(p&15)?'cable':'radio',
    transactionOnly:true,ids:[7],input:parse,interval:90000,read:io=>{
      tail=[];return exchange(io,[6,7,128,5,90,3,0,214,12,0],7,62,parse,1250);
    }};
}
// These numbered receivers echo the slot, but not the property. Read just
// one property per address and require agreement. No mode or profile changes.
export const bragiIDs=[0x0a64,0x0a62,0x0a3e,0x0a3d,0x0a97,0x2a08,0x0a6b,0x0a42,0x0a73,0x2a0f];
export const slipstreamIDs=[0x2b00,0x1bdc,0x1ba6,0x2b07,0x1b94,0x2b22,0x1bd4,0x1bb5,0x1bf0,0x1b95,0x1b80,0x1b7e,0x1b4c,0x1b5e,0x1b98,0x1bde,0x1bd8,0x1b6e,0x1bc3,0x1bc7,0x2b10,0x2b11,0x2b12,0x2b23,0x2b26,0x2b37];
const bragiProducts={
  0x0a69:['headset','Corsair HS80 RGB Wireless'],0x0a6a:['headset','Corsair HS80 RGB Wireless'],0x0a71:['headset','Corsair HS80 RGB Wireless'],
  0x0a96:['headset','Corsair HS80 MAX Wireless'],0x2a07:['headset','Corsair Void Wireless v2'],
  0x0a41:['headset','Corsair Virtuoso Wireless'],0x0a51:['headset','Corsair Virtuoso Wireless'],0x0a52:['headset','Corsair Virtuoso Wireless'],0x0a3c:['headset','Corsair Virtuoso Wireless'],0x0a63:['headset','Corsair Virtuoso Wireless'],
  0x2b22:['mouse','Corsair Scimitar Elite Wireless SE'],0x1bd4:['mouse','Corsair Scimitar Elite Wireless'],
  0x1bb5:['mouse','Corsair M65 RGB Ultra Wireless'],0x1bf0:['mouse','Corsair M75 Wireless'],0x1b95:['mouse','Corsair M75 Wireless'],
  0x1b80:['mouse','Corsair Dark Core RGB Pro'],0x1b7e:['mouse','Corsair Dark Core RGB Pro'],0x1b4c:['mouse','Corsair Ironclaw RGB Wireless'],
  0x1b5e:['mouse','Corsair Harpoon RGB Wireless'],0x1b98:['mouse','Corsair Sabre RGB Pro Wireless'],0x1b94:['mouse','Corsair Katar Pro Wireless'],
  0x1bde:['mouse','Corsair Katar Elite Wireless'],0x1bd8:['mouse','Corsair Nightsabre Wireless'],0x1b6e:['keyboard','Corsair K57 RGB Wireless'],
  0x1bc3:['keyboard','Corsair K70 Pro Mini Wireless'],0x1bc7:['keyboard','Corsair K100 Air Wireless'],
  0x2b10:['keyboard','Corsair K65 Plus Wireless'],0x2b11:['keyboard','Corsair K65 Plus Wireless'],0x2b12:['keyboard','Corsair K65 Plus Wireless'],
  0x2b23:['keyboard','Corsair K65 Plus Wireless'],0x2b26:['keyboard','Corsair K65 Plus Wireless'],0x2b37:['keyboard','Corsair K65 Plus Wireless']
};
function bragiSlipstream(p,c){
  const rx=[0x2b00,0x1bdc,0x1ba6,0x2b07,0x1b94].includes(p);
  let seen=0;
  async function agreed(read){
    let prev=await read();
    if(prev==null)return;
    for(let i=0;i<3;i++){
      const next=await read();
      if(next==null)return;
      if(next===prev)return next;
      prev=next;
    }
  }
  async function getProp(io,slot,prop,ok){
    return agreed(()=>io.ask([0,8+slot,2,prop],r=>{
      if(r.length<5||r[0]!==slot||r[1]!==2||r[2])return;
      const n=le(r,3);
      if(ok(n))return n;
    },450));
  }
  if(!rx){
    const meta=bragiProducts[p]||['device','Corsair'];
    return {driver:'bragi-usb',kind:meta[0],name:meta[1],via:'cable',quiet:true,read:async io=>{
      const raw=await getProp(io,0,15,n=>n<=1000);
      if(raw!=null)return {...level(raw===1000?100:Math.min(99,Math.round(raw/10))),resolution:1000,raw};
    }};
  }
  return {driver:'bragi-slipstream',kind:'device',name:'Corsair',via:'radio',multi:true,quiet:true,read:async io=>{
    const mask=await getProp(io,0,54,n=>n<=254&&!(n&1));
    if(mask==null)return;
    const samples=[];
    for(let slot=1;slot<=7;slot++){
      const bit=1<<slot;
      if(!(mask&bit)){
        if(seen&bit)samples.push({slot,off:true});
        continue;
      }
      const raw=await getProp(io,slot,15,n=>n<=1000);
      if(raw==null)continue;
      const pid=await getProp(io,slot,18,n=>n>0&&n<=0xffff);
      const meta=bragiProducts[pid];
      samples.push({...level(raw===1000?100:Math.min(99,Math.round(raw/10))),resolution:1000,raw,slot,
        kind:meta?.[0]||'device',name:meta?.[1]||'Corsair · '+slot});
    }
    seen=mask;
    return samples.length?{samples}:undefined;
  }};
}
function bragi(c){
  const ids=[1,2].filter(id=>fits(c,'input',id,[63,64]));
  if(!ids.length)return;
  let seen=0;
  async function confirmed(io,slot){
    const cmd=[2,8+slot,2,slot?15:54];
    const read=()=>io.ask(cmd,r=>{
      if(![64,65].includes(r.length)||!ids.includes(r[0])||r[1]!==slot||r[2]!==2||r[3]||r[6]||r[7])return;
      const n=le(r,4);
      if(slot?n<=1000:n<=254&&!(n&1))return n;
    },450);
    const n=await read();
    if(n!=null&&n===await read())return n;
  }
  return {driver:'bragi',kind:'device',name:'Corsair',via:'radio',collection:c,multi:true,replyIds:ids,quiet:true,read:async io=>{
    const mask=await confirmed(io,0);
    if(mask==null)return;
    const samples=[];
    for(let slot=1;slot<=7;slot++){
      const bit=1<<slot;
      if(!(mask&bit)){
        if(seen&bit)samples.push({slot,off:true});
        continue;
      }
      const raw=await confirmed(io,slot);
      if(raw!=null)samples.push({...level(raw===1000?100:Math.min(99,Math.round(raw/10))),resolution:1000,raw,slot,name:'Corsair · '+slot});
    }
    seen=mask;
    return samples.length?{samples}:undefined;
  }};
}
export function additional(d,cs){
  const {vendorId:v,productId:p}=d;
  if(v===0x1b1c&&bragiIDs.includes(p)){
    const c=cs.find(c=>c.usagePage===0xff42&&fits(c,'output',2,[63,64])&&[1,2].some(id=>fits(c,'input',id,[63,64])));
    return c&&bragi(c);
  }
  if(v===0x1b1c&&slipstreamIDs.includes(p)){
    const c=cs.find(c=>c.usagePage===0xff42&&fits(c,'output',0,64)&&fits(c,'input',0,64));
    return c&&bragiSlipstream(p,c);
  }
  for(const [driver,vid,pids,page,u,id,out,n] of routes){
    if(v!==vid||!pids.includes(p))continue;
    const want=n===63&&id!==0?[63,64]:n;
    const c=driver==='v9x'
      ?cs.find(c=>c.usagePage===0xff90&&matches55(c,true))
      :cs.find(c=>c.usagePage===page&&(Array.isArray(u)?u.includes(c.usage):u===c.usage)&&
        fits(c,'input',id,want)&&(out==null||fits(c,'output',out,want)));
    if(!c)return;
    const base={driver,kind:'headset',via:'radio',collection:c,replyIds:[id]};
    switch(driver){
      case 'ngenuity':case 'alpha2':{
        const alpha=driver==='alpha2';
        if(alpha&&(!fits(c,'input',83,[63,64])||!fits(c,'output',82,[63,64])))return;
        const names={0x6bf:'Saga Pro',0xd97:'Haste 2 Wireless',0xf98:'Haste 2 Wireless',0xda0:'Haste 2 Mini',0xcbd:'Haste 2 Pro',0xab5:'Haste 2 Core Wireless'};
        return {...base,kind:alpha?'headset':'mouse',confirmFirst:p===0xab5,replyIds:[81,83],
          name:alpha?'HyperX Cloud Alpha 2 Wireless':'HyperX Pulsefire '+names[p],read:async io=>{
            if(alpha){
              const link=await exchange(io,[82,1],83,[64,65],r=>r[1]===1?r[2]:undefined);
              if(!link)return link===0?off:undefined;
              await io.pause(15);
            }
            return exchange(io,[80,2],81,[64,65],r=>{
              if(r[1]===2&&[0,1,2,3,255].includes(r[3]))return level(r[2],r[3]<=2?r[3]===1:null);
            });
          }};
      }
      case 'aj139':{
        if(/smailwolf|\brs6\b/i.test(d.productName))return;
        const cable=v===0xa8a4,v3=p===0x2266;
        return {...base,name:v3?'AJAZZ AJ139P V3 MAX':'AJAZZ',kind:'mouse',via:cable?'cable':'radio',confirmFirst:!cable,
          read:io=>exchange(io,v3?[0,85,48,165,11,10,1,1,1]:[0,85,48,165,46,46],0,64,r=>{
            if(r[0]!==170||r[1]!==48||r[8]>100||r[9]>1)return;
            if(v3&&!starts(r,[170,48,165,11,10,1,1,1]))return;
            if(!cable&&!r[8])return off;
            return {...level(r[8]),external:r[9]===1};
          })};
      }
      case 'synmax':return {...base,name:'ROCCAT Syn Max Air',read:io=>exchange(io,[0,138,7,6,1],0,64,r=>{
        if(!starts(r,[138,131,6,2])||r[10]>1)return;
        if(r[4]===6&&r[10])return {level:null,charging:true};
        if(r[4]<=5)return {bars:r[4],scale:5,level:null,charging:!!r[10]};
      })};
      case 'buds':return {...base,kind:'buds',name:'Sony INZONE Buds',multi:true,ids:[2],input:buds};
      case 'v9x':return {...base,name:'MCHOSE '+x9names[p],prefer:2,ids:[85,0],replyIds:[85,0],outputSize:63,tryUnnumbered:true,input:x9,
        read:io=>io.ask([85,101,1],x9,1200)};
      case 'maono':return {...base,kind:'microphone',name:'MAONO '+(p===0x40e?'PD200W':'DGM20W'),
        read:io=>exchange(io,[196,9,0,0,4,66,0,237,254],196,[64,65],maono)};
      case 'mg6':return {...base,kind:'mouse',name:'Royal Kludge MG6 Pro',via:page===0xfff2?'cable':'radio',
        read:io=>exchange(io,[0,1,1,2,1],0,64,mg6)};
      case 'inzone':{
        let tid=1;
        return {...base,name:'Sony INZONE '+(p===0xebf?'H5':'H9 II'),read:io=>{
          tid=tid>=65535?2:tid+1;
          const request=[2,12,1,0,252,8,150,195,65,4,1,tid&255,tid>>8];
          request.push(sum(request,6,13)&255);
          return exchange(io,request,2,[64,65],r=>inzone(r,tid));
        }};
      }
      case 'centurion':case 'g735':return {...base,...logi(driver,p,id)};
      case 'maxwell':return {...base,...maxwell(p)};
    }
  }
  if(v===0xecb){
    const model=({0x2088:910,0x206b:350,0x205c:610,0x2115:360,0x2069:810})[p];
    if(model&&cs.some(c=>(c.usagePage>=0xff00||c.usagePage===1&&!c.usage)&&fits(c,'feature',104,1)&&fits(c,'feature',73,1))){
      return {driver:'jbl-first',name:'JBL Quantum '+model+' Wireless',kind:'headset',via:'radio',read:async io=>{
        const a=await io.get(104);
        if(a[0]===0)return off;
        if(a[0]===1)return level((await io.get(73))[0]);
      }};
    }
  }
  if(v===0x1532&&[0xa4c,0xa59].includes(p)&&cs.some(c=>c.usagePage>=0xff00&&fits(c,'feature',4,90))){
    // This read can prevent sleep. Only on explicit selection or manual refresh.
    return {driver:'wolverine',kind:'gamepad',via:'radio',name:'Razer Wolverine V3 Pro',manualOnly:true,interval:300000,
      read:async io=>{
        const q=new Uint8Array(90);q[1]=31;q[5]=2;q[6]=7;q[7]=128;q[88]=133;
        await io.set(4,q);await io.pause(100);
        const r=await io.get(4);
        if(r.length===90&&r[0]===2&&r[1]===31&&r[5]===2&&r[6]===7&&r[7]===128&&r[9]&&
          r.subarray(2,88).reduce((a,b)=>a^b,0)===r[88])return level(Math.round(r[9]*100/255),null,true);
      }};
  }
  return mouse(d,cs,v,p);
}

// Separate interfaces are never paired on vendor/product alone. Both collections
// must be exposed on the same authorized HIDDevice for a cross-collection request.
function mouse(d,cs,v,p){
  const base={kind:'mouse',via:'radio'};
  if(v===0x93a&&p===0x821a&&has(cs,0xff00,1,'feature',3,63)){
    return {...base,driver:'glorious-i2',name:'Glorious Model I 2 Wireless',via:'cable',read:async io=>{
      await io.set(3,[8,250,20]);await io.pause(55);
      const b=await io.get(3);
      if(b.length===63&&starts(b,[8,20]))return level(b[2]);
    }};
  }
  if(v===0x24ae&&p===0x189f||v===0x1956&&p===0x3001){
    if(!has(cs,0xff01,1,'input',6,7)||!has(cs,0xff02,1,'feature',0,8))return;
    return {...base,driver:'vt3se',name:v===0x24ae?'Rapoo VT3SE':'Bloody R36',replyIds:[6],
      read:io=>io.askFeature([0,128,1,0,0,0,0,0,126],r=>{
        if(r.length===8&&r[0]===6&&r[1]===86)return level(r[2]);
      })};
  }
  if(v===0x4a5&&[0x8008,0x800a].includes(p)){
    if(!has(cs,0xff03,null,'output',8,15)||!has(cs,0xff04,null,'input',9,15))return;
    return {...base,name:'ZOWIE '+(p===0x8008?'U2':'DW'),driver:'zowie',replyIds:[9],
      read:io=>exchange(io,[8,180,21],9,16,r=>{
        if(r[4]!==200||r[1]===230)return;
        const mv=(256*r[1]+r[2])*10;
        if(!mv)return off;
        if(mv<3000||mv>4500)return;
        const volts=[3500,3680,3760,3890,4000,4200],percent=[0,10,25,50,75,100];
        for(let i=1;i<volts.length;i++)if(mv<=volts[i]){
          const fraction=Math.max(0,(mv-volts[i-1])/(volts[i]-volts[i-1]));
          return level(Math.round(percent[i-1]+fraction*(percent[i]-percent[i-1])),null,true);
        }
        return level(100,null,true);
      })};
  }
  if(v===0x2717&&[0x5110,0x5111].includes(p)&&has(cs,0xffef,null,'feature',5,63)){
    return {...base,name:'Xiaomi Gaming Mouse 2',driver:'xiaomi',via:p===0x5110?'cable':'radio',
      read:async io=>{
        await io.set(5,[1,22]);
        for(let n=0;n<5;n++){
          await io.pause(50);const r=await io.get(5);
          if(r.length!==63||r[1]!==22)return;
          if(r[0]===17)continue;
          if(r[0]===1&&r[2]>=2&&r[3]>=1&&r[3]<=4)return level(r[4],r[3]===2);
          return;
        }
      }};
  }
  if(v===0x248a&&[0x5b2e,0x5b2f].includes(p)&&[32,64].some(n=>has(cs,0xff00,1,'feature',12,n))){
    let seq=0;
    return {...base,driver:'m800',via:p===0x5b2e?'cable':'radio',name:d.productName||'Wireless mouse',
      read:async io=>{
        seq=(seq+1)&255;
        let b;
        for(let i=0;i<3;i++){
          await io.set(12,[1,32,0,seq]);await io.pause(20);
          b=await io.get(12);
          if(![32,64].includes(b.length)||!starts(b,[1,32,0]))return;
          if(b[5])break;
          seq=(seq+1)&255;
        }
        if(!b[5]||b[17]>100||b[18]>2)return;
        const model=String.fromCharCode(...b.subarray(7,11));
        const name=/\bsora\b/i.test(d.productName)?'Ninjutso Sora':model==='M800'?'Delux M800':model==='M802'?'Delux M800 Pro':null;
        if(!name)return;
        if(!b[17]&&(!b[5]||!b[18]))return off;
        // During charge the ADC sees the charger instead of battery voltage.
        if(b[18]===1)return {level:null,charging:true,name};
        return {...level(b[18]===2?100:b[17],false),name};
      }};
  }
  if(v===0x248a&&[0xff30,0xff31].includes(p)){
    const pid=p===0xff30?0xff12:0xff18;
    const c=cs.find(c=>c.usagePage===140&&c.usage===1&&[19,31,63].some(n=>fits(c,'feature',81,n))&&
      report(c,'input',84)&&size(report(c,'input',84))>=3);
    if(!c)return;
    let lost=false;
    async function query(io,op){
      await io.set(81,[op]);
      for(let i=0;i<5&&!lost;i++){
        await io.pause(40);if(lost)return;
        const b=await io.get(81);
        if(!lost&&b.length>=19&&b[0]===op)return b;
      }
    }
    return {...base,driver:'darmoshark',name:'Darmoshark '+(p===0xff30?'M3':'M3S'),ids:[84],
      input:r=>{if(starts(r,[84,228,2])){lost=true;return off;}},
      read:async io=>{
        lost=false;
        const bond=await query(io,3);
        if(!bond||le(bond,2)!==v||le(bond,4)!==pid)return;
        if(!bond[6])return off;
        const data=await query(io,6);
        if(data&&data[1]===1&&le(data,3)===v&&le(data,5)===pid)return level(data[10]);
      }};
  }
}
