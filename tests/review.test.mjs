// BatteryPeek 1.0.3 • synthetic transport and data-quality regressions.
import test from 'node:test';
import assert from 'node:assert/strict';
import {getEventListeners} from 'node:events';
import {Monitor,Reading,HidLink} from '../dist/monitor.js';
import {level,profile} from '../dist/protocols.js';
import {Alerts} from '../dist/panel.js';
globalThis.document=new EventTarget();
globalThis.window=new EventTarget();
const ignore=()=>{};
const report=(id,n)=>({reportId:id,items:[{reportSize:8,reportCount:n}]});
const steel=p=>profile({vendorId:0x1038,productId:p,productName:'SteelSeries',collections:[{usagePage:0xffc0,usage:1,inputReports:[report(0,7)],outputReports:[report(0,31)]}]});
const answer=(reader,...bytes)=>reader.read({ask:(_,parse)=>parse(Uint8Array.from(bytes))});

test('Arctis four-step indicators retain their scale and reject invalid levels',()=>{
 for(const p of [0x220e,0x2212,0x2216,0x2236,0x2202,0x2206,0x220a,0x223a,0x227a,0x22a4]){
  for(let n=0;n<=4;n++){
   const x=answer(steel(p),176,0,n,1,0,0,0);
   assert.equal(x.level,null);assert.equal(x.bars,n);assert.equal(x.scale,4);assert.equal(x.charging,true);
  }
  assert.equal(answer(steel(p),176,0,5,1,0,0,0),undefined);
 }
});
test('GameBuds preserve independent batteries including zero and ignore missing sides',()=>{
 for(const p of [0x230a,0x2317]){
  const reader=steel(p),row=new Reading(reader,1);
  assert.equal(reader.kind,'buds');
  row.update(answer(reader,176,0,0,3,3,13,0),10);
  assert.equal(row.level,0);assert.deepEqual(row.parts,[13,0,null,null]);
  row.update(answer(reader,176,0,0,0,3,69,0),20);
  assert.deepEqual(row.parts,[null,0,null,null]);
  assert.equal(answer(reader,176,0,0,3,3,255,101),undefined);
  row.update({off:true},21);assert.equal(row.parts,null);
 }
});
test('part changes update a live card even when the minimum stays equal',()=>{
 let renders=0;
 const m=new Monitor({},()=>renders++,ignore),d={},s=m.create(d,steel(0x230a),false);
 const emit=n=>m.emit(s,{...level(21),parts:[21,n,null,null]});
 emit(46);const first=renders;emit(46);assert.equal(renders,first);
 emit(42);assert.equal(renders,first+1);emit(255);
 assert.deepEqual(s.rows.get(0).parts,[21,42,null,null]);m.drop(d);
});
test('a powered-only sample cannot renew an old battery, preserve a jump or revive a sleeping device',()=>{
 const r=new Reading({kind:'headset'},1);
 r.update(level(80,false),2);r.update(level(90,false),3);
 r.update({power:true},4);assert.equal(r.pending,null);assert.equal(r.at,2);
 r.update({power:true},130000);assert.equal(r.state(130000),'stale');
 r.update({off:true},140000);r.update({power:true},140002);assert.equal(r.state(140002),'sleep');
});
test('USB receiver hub cannot send via an ambiguous report size',async()=>{
 const d=new EventTarget();let sends=0;
 Object.assign(d,{opened:true,collections:[{outputReports:[report(5,21)]},{outputReports:[report(5,63)]}],sendReport:async()=>sends++,close:async()=>{}});
 const link=new HidLink(d,{},ignore);
 try{await assert.rejects(link.send([5,33]),RangeError);assert.equal(sends,0);}
 finally{link.stop();}
});
test('a delayed HID picker completion cannot open hardware after the page has been abandoned',async()=>{
 let done,opened=0;
 const device=new EventTarget();
 Object.assign(device,{vendorId:0x24ae,productId:0x14a1,productName:'Rapoo',collections:[{usagePage:0xff00,usage:2,inputReports:[report(7,18)]}],open:async()=>{opened++;},close:async()=>{}});
 const hid=Object.assign(new EventTarget(),{getDevices:async()=>[],requestDevice:()=>new Promise(resolve=>done=resolve)});
 const m=new Monitor({hid},ignore,ignore);await m.listen();const pick=m.choose('usb');
 window.dispatchEvent(new Event('pagehide'));done([device]);await pick;
 assert.equal(opened,0);assert.equal(m.sessions.size,0);assert.equal(getEventListeners(device,'inputreport').length,0);
});
test('a GATT report older than a notification stays suppressed when a pending read resolves',async()=>{
 const m=new Monitor({},ignore,ignore),d=new EventTarget(),ch=new EventTarget();let answer;
 const view=n=>new DataView(Uint8Array.of(n).buffer);
 ch.properties={notify:true,read:true};ch.startNotifications=async()=>{};ch.readValue=()=>new Promise(resolve=>answer=resolve);
 const service={getCharacteristic:async id=>id===0x2a19?ch:null};
 d.gatt={connected:true,connect:async function(){return this;},disconnect(){this.connected=false;},getPrimaryServices:async()=>[service]};
 await m.attachBluetooth(d);
 try{
  ch.value=view(76);ch.dispatchEvent(new Event('characteristicvaluechanged'));
  answer(view(75));await new Promise(resolve=>setImmediate(resolve));
  assert.equal(m.sessions.get(d).rows.get(1).level,76);
 }finally{m.drop(d);}
});
test('critical threshold rearms independently from the low threshold',()=>{
 const a=new Alerts(),seen=[];
 for(const n of [97,15,14,16,14,5,7,5,8,5])a.check([{id:'a',r:{level:n,state:()=>'active'}}],15,(_,k)=>seen.push(k));
 assert.deepEqual(seen,['low','critical','critical']);
});
test('generic digitizer stays passive and a UPS is never a peripheral',()=>{
 const gauge=report(1,1);Object.assign(gauge.items[0],{logicalMinimum:0,logicalMaximum:100,usages:[0x60020]});
 const make=(usagePage,passive=false)=>profile({vendorId:123,productId:77,collections:[{usagePage,usage:4,inputReports:passive?[gauge]:[],featureReports:[gauge]}]});
 assert.equal(make(13),undefined);assert.equal(make(0x84,true),undefined);
 const tablet=make(13,true);assert.equal(tablet.read,undefined);
 assert.equal(tablet.input(Uint8Array.of(1,77)).level,77);
});
test('a backwards clock correction cannot freeze future live samples or validate an old pending jump',t=>{
 t.mock.timers.enable({apis:['Date'],now:1000000});
 const r=new Reading({kind:'mouse'});r.update(level(66,false));
 t.mock.timers.tick(5000);r.update(level(80,false));assert.ok(r.pending);
 t.mock.timers.setTime(500000);r.update(level(65,false));
 assert.equal(r.level,65);assert.equal(r.state(),'active');assert.equal(r.pending,null);
 assert.equal(r.update(level(60,false),400000),false);
});
test('standard gauge with a nonzero logical minimum reports an ordinal position and rejects sentinels',()=>{
 const gauge=report(2,1);
 Object.assign(gauge.items[0],{logicalMinimum:1,logicalMaximum:7,usages:[0x60020]});
 const p=profile({vendorId:123,productId:322,collections:[{usagePage:1,usage:5,inputReports:[gauge]}]});
 assert.equal(p.input(Uint8Array.of(2,0)),undefined);
 assert.equal(p.input(Uint8Array.of(2,255)),undefined);
 assert.deepEqual(p.input(Uint8Array.of(2,3)),{bars:2,scale:6,level:null,charging:null});
});
test('a malformed MCHOSE interface is not probed even with a correct output descriptor',()=>{
 const d={vendorId:0x3837,productId:0x6011,collections:[{usagePage:0xff07,usage:0x222,inputReports:[report(85,1)],outputReports:[report(85,63)]}]};
 assert.equal(profile(d),undefined);
});
test('a delayed Bluetooth chooser cannot restart access after leaving and restoring a tab',async()=>{
 const d=new EventTarget();let opened=0,resolve;
 d.gatt={connect:async()=>{opened++;throw Error('unreachable')}};
 const m=new Monitor({bluetooth:{requestDevice:()=>new Promise(done=>resolve=done)}},ignore,ignore);
 await m.listen();
 const picked=m.choose('bluetooth');
 window.dispatchEvent(new Event('pagehide'));
 window.dispatchEvent(Object.assign(new Event('pageshow'),{persisted:true}));
 assert.equal(m.suspended,false);
 resolve(d);await picked;
 assert.equal(opened,0);assert.equal(m.sessions.size,0);
});
test('separate engineering inventory verifies all 47 headset profile fixtures',async()=>{
 const {verifyHeadsets}=await import('../tools/checked-headsets.mjs');
 const pairs=new Set();verifyHeadsets((vid,pid)=>pairs.add(vid+'-'+pid));
 assert.equal(pairs.size,47);
});

test('a tab restored with no authorized devices clears the previous cards',async()=>{
 const hid=Object.assign(new EventTarget(),{getDevices:async()=>[]});
 let visible=0;
 const m=new Monitor({hid},()=>{if(!m.suspended)visible=m.sessions.size;},ignore);
 await m.listen();
 m.create({},{name:'Mouse',kind:'mouse',via:'radio'},false);
 assert.equal(visible,1);
 window.dispatchEvent(new Event('pagehide'));
 assert.equal(m.sessions.size,0);
 window.dispatchEvent(Object.assign(new Event('pageshow'),{persisted:true}));
 assert.equal(visible,0);
});
