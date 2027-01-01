import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Monitor,kindOf,batteryStatus,HidLink} from '../dist/monitor.js';
import {level,profile} from '../dist/protocols.js';
import * as db from '../dist/identifiers.js';
globalThis.document={hidden:false};
const bytes=(...a)=>Uint8Array.from(a);
const view=(...a)=>new DataView(bytes(...a).buffer);
const report=(reportId,n)=>({reportId,items:[{reportCount:n,reportSize:8}]});
function fake(vendorId,productId,usagePage,usage,id=0,out=0,n=64,outLen=n) {
  const c={usagePage,usage,inputReports:id===null?[]:[report(id,n)],outputReports:out===null?[]:[report(out,outLen)],featureReports:[]};
  return Object.assign(new EventTarget(),{vendorId,productId,collections:[c],productName:'Receiver',opened:true,async close(){this.opened=false;}});
}
const game=(v,p,id,n)=>profile(fake(v,p,1,5,id,null,n));
function feature(v,p,page,id,n,u=1) {
  const d=fake(v,p,page,u,null,null);
  d.collections[0].featureReports=[report(id,n)];
  return d;
}
async function simulate(d,answer) {
  const p=profile(d);assert.ok(p,d.productId.toString(16));
  const io=new HidLink(d,p,()=>{});
  const fire=raw=>{
    const id=d.collections[0].inputReports[0].reportId;
    const data=Uint8Array.from(raw.slice(id?1:0));
    d.dispatchEvent(Object.assign(new Event('inputreport'),{reportId:id,data:new DataView(data.buffer)}));
  };
  d.sendReport=d.sendFeatureReport=async(id,data)=>{fire(answer(id,data));};
  try{return await p.read(io);}finally{io.stop();}
}
test('Xbox Bluetooth only interprets battery report 04, ignoring USB-only states',()=>{
  const x=game(0x45e,0x0b13,4,1);
  for(let i=0;i<4;i++) assert.deepEqual(x.input(bytes(4,4+i)),{level:null,bars:i+1,charging:null});
  for(const b of [bytes(4,0),bytes(4,3),bytes(4,255),bytes(3,7)]) assert.equal(x.input(b),undefined);
  assert.equal(game(0x45e,0x028e,4,1),undefined);
});
test('Switch and Joy-Con ignore short reports and impossible levels',()=>{
  for(const p of [0x2006,0x2007,0x2009,0x200e]){
    const c=game(0x57e,p,48,63);const r=new Uint8Array(64);r[0]=48;
    r[2]=0x50;assert.deepEqual(c.input(r),{level:null,bars:2,charging:true});
    r[2]=0x90;assert.deepEqual(c.input(r),{level:null,bars:4,charging:false});
    r[2]=0xe0;assert.equal(c.input(r),undefined);assert.equal(c.input(bytes(48,0,80)),undefined);
  }
});
test('DualShock 4 does not show a spurious 5% on USB or treat the powered scale as wireless',()=>{
  const c=game(0x54c,0x09cc,1,63),r=new Uint8Array(64);r[0]=1;
  assert.equal(c.input(r),undefined);r[30]=0x18;assert.deepEqual(c.input(r),level(80,true,true));
  r[30]=0x1b;assert.deepEqual(c.input(r),level(100,false,true));
  const ps5=game(0x54c,0x0df2,49,77);r[0]=49;r[54]=0x21;
  assert.deepEqual(ps5.input(r),level(100,false,false));r[54]=0x4a;assert.equal(ps5.input(r),undefined);
});
test('Legion Go dual batteries are independent, sleeping side loses its percentage',()=>{
  const d=fake(0x17ef,0x61eb,0xffa0,3,4,null,63),p=profile(d);
  const m=new Monitor({},()=>{},()=>{}),s=m.create(d,p,false);
  assert.equal(p.input(bytes(4,0,16,0,0,0,0,0,0)),undefined);
  m.emit(s,p.input(bytes(4,60,116,0,0,88,1,72,4)));
  assert.equal(s.rows.size,2);assert.equal(s.rows.get(1).level,88);assert.equal(s.rows.get(2).charging,true);
  m.emit(s,p.input(bytes(4,60,116,0,0,87,1,0,0)));
  assert.equal(s.rows.get(1).level,87);assert.equal(s.rows.get(2).level,null);
});
test('Steam battery status and explicit disconnect',()=>{
  const p=profile(fake(0x28de,0x1304,0xff00,1,67,null,14));
  assert.deepEqual(p.input(bytes(67,2,92,...Array(12).fill(0))),level(92,true));
  assert.deepEqual(p.input(bytes(70,1)),{off:true});
  assert.equal(p.input(bytes(67,1,92)),undefined);
});
test('GameSir G7 Pro, status, bit7, Cyclone and charging-only frames',async()=>{
  const d=fake(0x3537,0x10c6,0xfff0,64,18,15,63);
  assert.deepEqual(await simulate(d,(id,data)=>{
    assert.equal(data[0],242);const r=new Uint8Array(64);r[0]=18;r[35]=1;r[36]=94;return r;
  }),level(94,true));
  const status=(p,n)=>simulate(fake(0x3537,p,0xff7a,1),()=>[1,1,21,...Array(15).fill(0),n]);
  assert.deepEqual(await status(0x1098,255),{level:null,charging:true});
  assert.deepEqual(await status(0x1141,0xb0),level(48,true));
  const x=fake(0x3537,0x10ed,0xff7a,1);
  assert.deepEqual(await simulate(x,()=>[32,0,35,...Array(18).fill(0),94,1,...Array(12).fill(0)]),level(94,true));
});
test('BEITONG, BIGBIG WON and Flydigi vendor responses',async()=>{
  assert.deepEqual(await simulate(fake(0x20bc,0x5130,255,3,2,2,63),()=>[2,21,47,0,17]),level(47,true));
  assert.deepEqual(await simulate(fake(0x413d,0x2104,0xff7a,1),()=>[165,6,4,79,0,254]),level(79,false,true));
  const x=await simulate(fake(0x37d7,0x2502,0xffa0,1),(id,r)=>r[2]===7?[90,165,7,1,0]:[90,165,1,0,0,149,1,0,0,0,0,7]);
  assert.equal(x.level,70);assert.equal(x.name,'Flydigi Apex 6');assert.equal(x.estimate,true);
});
test('BAS 1.1 handles optional identifier, missing batteries and invalid data',()=>{
  assert.deepEqual(batteryStatus(view(2,33,0,55)),level(55,true));
  assert.deepEqual(batteryStatus(view(7,65,0,4,0,50,0)),level(50,false));
  assert.deepEqual(batteryStatus(view(2,0,0,0)),{off:true});
  assert.equal(batteryStatus(view(3,1,0,51)),undefined);
  assert.equal(batteryStatus(view(2,1,0,255)),undefined);
  assert.deepEqual(batteryStatus(view(0,33,0)),{power:true});
});
test('generic joystick handles Battery System fields, padding, standard full range, power conflict',()=>{
  const d=fake(0x8888,0x7777,1,4,1,null);
  const item=(u,w,max)=>({usages:[u],reportCount:1,reportSize:w,logicalMinimum:0,logicalMaximum:max});
  d.collections[0].inputReports[0].items=[item(0x850065,8,100),item(0x850044,1,1),item(0x850045,1,1)];
  const p=profile(d);assert.equal(p.kind,'gamepad');
  assert.deepEqual(p.input(bytes(1,80,1)),level(80,true));
  assert.deepEqual(p.input(bytes(1,80,3)),level(80,null));
  assert.equal(p.input(bytes(1,64)),undefined);
});
test('CompX: checksummed query, wake, echoed command ignored, no query for wrong interface',async()=>{
  const d=fake(0x373b,0x111a,0xff02,2,8,8,16);
  const make=(cmd,n,power)=>{const r=new Uint8Array(17);r[0]=8;r[1]=cmd;r[5]=2;r[6]=n;r[7]=power;r[16]=r.slice(0,16).reduce((a,b)=>(a-b)&255,85);return r;};
  const x=await simulate(d,(id,data)=>{
    assert.equal(id,8);assert.equal(data[15],85-8-data[0]);
    d.dispatchEvent(Object.assign(new Event('inputreport'),{reportId:8,data:new DataView(data.buffer)}));
    const bad=make(data[0],100,1);bad[16]^=1;
    d.dispatchEvent(Object.assign(new Event('inputreport'),{reportId:8,data:new DataView(bad.buffer,1)}));
    return data[0]===3?make(3,1,0):make(4,71,0);
  });
  assert.deepEqual(x,level(71,false));
  d.collections[0].usage=4;assert.equal(profile(d),undefined);
  d.collections[0].usage=2;d.productName='Receiver DFU';assert.equal(profile(d),undefined);
});
test('ASUS percentages, tier scale, Sonix, AJAZZ, VGN and ATK',async()=>{
  assert.deepEqual(await simulate(fake(0xb05,0x1a72,0xff00,1),()=>[18,7,0,0,76,0,0,0,0,1]),level(76,true));
  assert.deepEqual(await simulate(fake(0xb05,0x18e5,0xff00,1),()=>[18,7,0,0,3,0,0,0,0,0]),level(75,false,true));
  assert.deepEqual(await simulate(fake(0xc45,0xfdfd,0xff60,97,0,0,32),(id,d)=>{assert.equal(d[31],33);return [32,1,0,76];}),level(76));
  assert.deepEqual(await simulate(fake(0x363c,0xed00,0xffa0,2,10,11,127),()=>[10,19,18,0,...Array(13).fill(0),1,67,0,0]),level(67,true));
  assert.deepEqual(await simulate(fake(0x391d,0x1a03,0xff01,16),()=>[85,48,0,0,0,0,0,0,50,1]),level(50));
  assert.deepEqual(await simulate(fake(0x373b,0x111f,0xff60,97,0,0,32),()=>[2,150,36,87,1]),level(87,true));
});
test('JBL Quantum HIDv3 feature request, Sony PULSE 3D, Logitech G321',async()=>{
  const d=feature(0xecb,0x2125,0xff12,136,63);
  d.collections[0].inputReports.push(report(134,63));
  assert.deepEqual(await simulate(d,(id,data)=>{assert.equal(id,136);assert.equal(data[8],13);return [134,0,221,1,0,1,0,0,0,0,0,13,0,2,0,211];}),level(83,true));
  const p=profile(fake(0x54c,0xd5e,0xff01,32,176,null,7));
  assert.deepEqual(p.input([176,0,0,128,8,0,0,0]),{level:null,charging:true});
  assert.deepEqual(await simulate(fake(0x46d,0xb39,0xff00,530,39,36,14,2),()=>[39,43,0,11,...Array(10).fill(0),77]),level(77));
});
test('LAMZU, Glorious and G-Wolves decode a feature response and reject firmware updater mode',async()=>{
  for(const [v,p] of [[0x37b0,0xe],[0x33e4,0x3808],[0x258a,0x2011]]) {
    const d=feature(v,p,0xffff,0,64);
    const reader=profile(d);
    const x=await reader.read({set:async(id,req)=>assert.deepEqual(req,[0,0,2,2,0,131]),get:async()=>bytes(161,0,2,2,0,131,1,75),pause:async()=>{}});
    assert.deepEqual(x,level(75,true));
    d.productName='Firmware update';assert.equal(profile(d),undefined);
  }
});
test('Catalogue entries require matching device and report descriptors',()=>{
  const ids=new Set();
  function included(d){
    const tag=d.vendorId.toString(16)+':'+d.productId.toString(16);
    assert.ok(profile(d),tag);ids.add(tag);
  }
  for(const [v,p,name] of [...db.compx,...db.compxExtra,...db.atkCx.map(p=>[0x373b,p])]){
    const d=fake(v,p,0xff02,2,8,8,16);if(name)d.productName=name;included(d);
  }
  for(const [v,p] of db.sonix) included(fake(v,p,0xff60,97,0,0,32));
  for(const p of db.lamzu) included(feature(0x37b0,p,0xffff,0,64,0));
  for(const [p] of db.gwolves) included(feature(0x33e4,p,0xffff,0,64));
  for(const [p] of db.glorious) included(feature(0x258a,p,0xffff,0,64));
  for(const [p] of db.asus) included(fake(0xb05,p,0xff00,1));
  for(const [p,i] of db.azoth) included(fake(0xb05,p,0xff00,1,i,i));
  for(const [p] of db.ausdom) included(fake(0x363c,p,0xffa0,2,10,11,127));
  for(const [p] of db.jbl_hidv3) {
    const d=feature(0xecb,p,0xff12,136,63);d.collections[0].inputReports.push(report(134,63));included(d);
  }
  for(const [v,p,f] of db.atkHub) {
    const spec={Hfd:[0xff60,97,0,0,32],Bytech:[0xff60,97,4,4,63],Nearlink:[0xffb2,1,5,5,63],Yogo:[0xff60,97,0,0,32],Hechi:[0xffa0,2,11,11,127]}[f];
    included(fake(v,p,...spec));
  }
  console.log('Distinct VID/PID pairs in table-driven matching tests:',ids.size);
  assert.ok(ids.size>=550);
});
test('a recent passive event must not consume or suppress an explicit query response',async()=>{
  const d=fake(1,1,1,5,1,1,1);
  const hits=[];
  const link=new HidLink(d,{ids:[1],throttle:900,input:r=>r[1]},x=>hits.push(x));
  const fire=n=>link.receive({reportId:1,data:view(n)});
  d.sendReport=async()=>{fire(22);fire(42);};
  fire(10);
  assert.equal(await link.ask([1,99],r=>r[1]===42?42:undefined,50),42);
  assert.deepEqual(hits,[10]);link.stop();
});
test('GameSir Cyclone LE needs both a matching name and the exact characteristic',async()=>{
  const ch=Object.assign(new EventTarget(),{
    properties:{notify:true,writeWithoutResponse:true},async startNotifications(){},
    async writeValueWithoutResponse(b){
      assert.deepEqual(Array.from(b),[1,1]);this.value=view(201,...new Array(18).fill(0),71);
      this.dispatchEvent(new Event('characteristicvaluechanged'));
    }
  });
  const gatt={async connect(){this.connected=true;return this;},disconnect(){this.connected=false;},
    async getPrimaryServices(){return [];},async getPrimaryService(id){
      assert.equal(id,0x8650);return {async getCharacteristic(id){assert.equal(id,0x865f);return ch;}};
    }};
  const d=Object.assign(new EventTarget(),{name:'GameSir-Cyclone 2',gatt});
  const m=new Monitor({},()=>{},()=>{});
  await m.attachBluetooth(d);await new Promise(r=>setTimeout(r,5));
  const row=m.sessions.get(d).rows.get(0);assert.equal(row.level,71);
  m.drop(d);ch.value=view(...new Array(18).fill(0),70);
  ch.dispatchEvent(new Event('characteristicvaluechanged'));assert.equal(row.level,71);
  d.name='Other';await m.attachBluetooth(d);assert.equal(m.sessions.size,0);
});
test('common picker accepts controllers and mice and stops on suspension',async()=>{
  const d=fake(0x57e,0x2009,1,5,48,null,48),other=fake(0x3554,0xf515,0xff02,2,8,8,16);
  assert.equal(profile(other),undefined);other.productName='EWEADN Z7';assert.equal(profile(other).name,'EWEADN Z7');
  const m=new Monitor({hid:{async requestDevice({filters}){assert.deepEqual(filters,[]);return [other,d];}}},()=>{},()=>{});
  await m.choose('usb');assert.equal(m.sessions.size,2);assert.ok(m.sessions.has(other));assert.equal(m.sessions.get(d).reader.kind,'gamepad');
  m.suspend();assert.equal(m.sessions.size,0);
  await m.choose('usb');assert.equal(m.sessions.size,0);
});

test('categories require a readable battery field regardless of the device name',async()=>{
  for(const [name,kind] of [['Mouse','mouse'],['Keyboard','keyboard'],['Headset','headset'],['Earbuds','buds'],
    ['Wireless Microphone','microphone'],['Joystick','gamepad'],['Speaker','speaker'],['Pen Tablet','tablet']]){
    const d=fake(0x1234,1,kind==='tablet'?13:1,kind==='gamepad'?4:1,9,null,1);
    d.productName=name;
    assert.equal(kindOf(name),kind);
    assert.equal(profile(d),undefined);
    const item=d.collections[0].inputReports[0].items[0];
    Object.assign(item,{usages:[0x60020],logicalMinimum:0,logicalMaximum:100});
    const m=new Monitor({hid:{requestDevice:async()=>[d]}},()=>{},()=>{});
    await m.choose('usb');
    try{
      const s=m.sessions.get(d);
      assert.ok(s,name);
      s.link.receive({reportId:9,data:view(61)});
      assert.equal(s.rows.get(0).level,61,name);
      assert.equal(s.reader.read,undefined);
    }finally{m.suspend();}
  }
});
