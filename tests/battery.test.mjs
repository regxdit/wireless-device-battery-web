import {test} from 'node:test';
import assert from 'node:assert/strict';
import {getEventListeners} from 'node:events';
import {Monitor,HidLink,Reading,wait} from '../dist/monitor.js';
import {level,mchose,profile} from '../dist/protocols.js';
import {nordic} from '../dist/rapoo.js';
import {messages} from '../dist/text.js';
import {icon} from '../dist/icons.js';
import fs from 'node:fs';
globalThis.document=new EventTarget();
globalThis.window=new EventTarget();
const bytes=x=>Uint8Array.from(x);
const report=(id,len)=>({reportId:id,items:[{reportCount:len,reportSize:8}]});
class Device extends EventTarget {
  constructor(v,p,page,u,ins=[],outs=[],feat=[]) {
    super();this.vendorId=v;this.productId=p;this.productName='Receiver';
    this.collections=[{usagePage:page,usage:u,inputReports:ins,outputReports:outs,featureReports:feat}];
  }
  async open(){this.opened=true;}
  async close(){this.opened=false;}
  fire(id,r){
    // Exercise a DataView with an offset, as returned by some WebHID implementations.
    const v=bytes([99,...r,99]);
    this.dispatchEvent(Object.assign(new Event('inputreport'),{reportId:id,data:new DataView(v.buffer,1,r.length)}));
  }
}
const silent=()=>{};
const watch=()=>new Monitor({},silent,silent);
const rapoo=p=>new Device(0x24ae,p,0xff00,2,[report(7,18)]);
const v9=()=>new Device(0x3837,0x6011,0xff07,0x222,[report(85,63)],[report(85,63)]);
function reply(n,notify=false,online=1) {
  const a=[85,170,1,1,3,0,notify?4:1,notify?34:11,online,n];
  return bytes([...a,a.slice(3).reduce((x,y)=>x^y,0)]);
}
test('nine languages and all static icons are populated',()=>{
  const html=fs.readFileSync(new URL('../dist/index.html',import.meta.url),'utf8');
  for(const [,key] of html.matchAll(/data-(?:msg|tip)="(\w+)"/g)) assert.equal(messages[key]?.length,9,key);
  for(const [,key] of html.matchAll(/data-icon="(\w+)"/g)) assert.doesNotMatch(icon(key),/undefined/);
});
test('Rapoo registered pairs and native captured frames',()=>{
  assert.equal(nordic.length,68);
  for(const [receiver,cable,name] of nordic) for(const p of [receiver,cable].filter(Boolean)) {
    const x=profile(rapoo(p));assert.equal(x.name,name);
    assert.equal(x.via,p===receiver?'radio':'cable');
    assert.deepEqual(x.input(bytes([7,64,0,8,7,8,7,1,84,0,3,1,0,165,70,16,2,2,181])),level(84,false));
    assert.deepEqual(x.input(bytes([7,64,0,8,7,8,7,2,85,0,3,1,0,165,70,16,2,2,163])),level(85,true));
    for(const r of [[7],[7,15,0,0,0,0,0,2,44],[7,0,0,0,0,0,0,5,44],[7,0,0,0,0,0,0,2,101]]) assert.equal(x.input(bytes(r)),undefined);
  }
});
test('MCHOSE V9 Pro 2: checksum, asleep, notifications, charging and invalid values',()=>{
  for(const notify of [false,true]) for(let n=0;n<256;n++){
    const r=reply(n,notify);
    assert.deepEqual(mchose(r),level(n&127,n>=128));
    r[10]^=1;assert.equal(mchose(r),undefined);
    assert.equal(mchose(r.slice(0,10)),undefined);
  }
  assert.deepEqual(mchose(reply(50,false,0)),{off:true});
});
test('direct answer beats a queued notification, USB payload excludes report id',async()=>{
  const d=v9(),m=watch();
  let sent;
  d.sendReport=async(id,b)=>{sent=[id,b.length,...b.slice(0,8)];d.fire(id,reply(95,true).slice(1));d.fire(id,reply(94).slice(1));};
  await m.attachHid(d,true);await wait(2);
  const s=m.sessions.get(d);
  assert.deepEqual(sent,[85,63,170,1,0,1,0,1,11,0]);
  assert.equal(s.rows.get(0).level,94);
  d.fire(85,reply(94|128,true).slice(1));assert.equal(s.rows.get(0).charging,true);
  d.fire(85,reply(90,true,0).slice(1));assert.equal(s.rows.get(0).state(),'sleep');
  m.drop(d);
  assert.equal(getEventListeners(d,'inputreport').length,0);assert.ok(s.timer._destroyed);
});
test('wrong interface, unrelated peripheral and unknown IDs are ignored',()=>{
  const d=v9();d.collections[0].usage=2;assert.equal(profile(d),undefined);
  d.collections[0].usage=0x222;d.productId=123;assert.equal(profile(d),undefined);
  assert.equal(profile(new Device(0x1d57,0xfa60,1,2,[report(3,4)])),undefined);
  assert.equal(profile(rapoo(0)),undefined);
});
test('abnormal increases need a fresh confirmation and stale data is marked',()=>{
  const r=new Reading(profile(rapoo(0x14a1)),100);
  r.update(level(81,false),100);r.update(level(87,false),200);
  for(let i=0;i<1000;i++)r.update(level(87,false),300+i);
  assert.equal(r.state(1300),'checking');assert.equal(r.level,81);
  r.update(level(87,false),10200);assert.equal(r.level,87);
  assert.equal(r.state(135000),'stale');r.update({off:true},135001);
  assert.equal(r.level,null);assert.equal(r.state(135002),'sleep');
});
test('switching VT0 Air MAX from cable to receiver never shows a cached percentage',async()=>{
  const m=watch(),a=rapoo(0x46a1),b=rapoo(0x14a1);
  await m.attachHid(a,true);a.fire(7,[64,0,0,0,0,0,2,84]);m.drop(a);
  await m.attachHid(b,true);const r=m.sessions.get(b).rows.get(0);
  b.fire(7,[64,0,0,0,0,0,1,87]);assert.equal(r.level,null);assert.equal(r.state(),'checking');
  r.update(level(87,false),Date.now()+11000);assert.equal(r.level,87);assert.equal(r.charging,false);
  m.drop(b,true);assert.equal(m.anchors.size,0);
});
test('standard HID packed field, padding, 0%, range and feature id normalization',async()=>{
  const d=new Device(1,1,0xff09,1,[],[],[{reportId:5,items:[
    {isConstant:true,reportSize:3,reportCount:1},
    {usages:[0x60020],reportSize:7,reportCount:1,logicalMinimum:0,logicalMaximum:100}
  ]}]);
  const reader=profile(d);await d.open();const io=new HidLink(d,reader,silent);
  for(const n of [0,4,65,100,101,127]) for(const include of [true,false]) {
    d.receiveFeatureReport=async()=>new DataView(bytes([...(include?[5]:[]),n<<3,n>>5]).buffer);
    assert.deepEqual(await reader.read(io),level(n));
  }
  io.stop();
});
test('Attack Shark confirms first packet and handles tens',async()=>{
  const p=profile(new Device(0x1d57,0xfa60,10,0,[report(3,4)]));
  const r=new Reading(p,1);
  r.update(p.input([3,16,64,1,10]),2);assert.equal(r.level,null);
  r.update(p.input([3,16,64,1,9]),2000);r.update(p.input([3,16,64,1,9]),4000);
  assert.equal(r.level,90);assert.equal(r.estimate,true);
});
test('ATK checksum and two-command battery read',async()=>{
  const d=new Device(0x373b,0x1216,0xff05,1,[report(8,63)],[report(8,63)]),p=profile(d);
  await d.open();const io=new HidLink(d,p,silent);
  d.sendReport=async(id,b)=>{assert.equal(b[0],b.slice(1).reduce((x,y)=>(x+y)&255,0));d.fire(8,[114,0,0,0,b[5],0,b[5]===7?61:1]);};
  assert.deepEqual(await p.read(io),level(61,true));io.stop();
});
test('SteelSeries, Corsair, AULA, Keychron, HyperX and 8BitDo sample replies',async()=>{
  const cases=[
    [new Device(0x1038,0x2269,0xffc0,1,[report(0,7)],[report(0,31)]),[176,3,0,64,1,0,0],level(64,true)],
    [new Device(0x1038,0x220e,0xffc0,1,[report(0,7)],[report(0,31)]),[176,0,3,0,1,0,0],{bars:3,scale:4,level:null,charging:false}],
    [new Device(0x1b1c,0xa4f,0xffc5,1,[report(100,4)],[report(201,1)]),[100,0,59,0,4],level(59,true)],
    [new Device(0xc45,0xfefc,0xff80,1,[report(0,32)],[report(0,32)]),[85,16,...Array(23).fill(0),61],level(61)],
    [new Device(0x3434,0xd031,0xff60,97,[report(0,32)],[report(0,32)]),[164,80,0,0,1],level(80,true)],
    [new Device(0x3f0,0xfae,0x1c0,1,[report(12,63)],[report(12,63)]),[12,2,3,1,0,6,98],level(98)],
    [new Device(0x2dc8,0x2069,0xffa0,1,[report(2,63)],[report(129,63)]),[2,5,0,0,192,0,46,...Array(14).fill(0),98],level(98)]
  ];
  for(const [d,r,expected] of cases) {
    await d.open();const p=profile(d);const io=new HidLink(d,p,silent);
    d.sendReport=async()=>{const id=d.collections[0].inputReports[0].reportId;d.fire(id,id?r.slice(1):r);};
    assert.deepEqual(await p.read(io),expected);io.stop();
  }
});
test('two HID++ 2 slots have independent data and reject unrelated replies',async()=>{
  const d=new Device(0x46d,0xc548,0xff00,2,[report(17,19)],[report(17,19)]);
  await d.open();const p=profile(d);const out=[];const io=new HidLink(d,p,x=>out.push(x));
  d.sendReport=async(id,[slot,f,fn,hi,lo])=>{
    d.fire(id,[slot,f,fn^3,255,255,255]);
    const payload=slot>2?[0,0,0]:f===0&&fn>>4===1?[2,0,90]:f===0?[hi===16&&lo===4?3:0,0,0]:[30*slot,0,slot===1?1:0];
    d.fire(id,[slot,f,fn,...payload]);
  };
  await p.read(io,x=>out.push(x));assert.deepEqual(out.map(x=>[x.slot,x.level,x.charging]),[[1,30,true],[2,60,false]]);
  d.fire(17,[2,3,0,59,0,0]);assert.equal(out[2].slot,2);assert.equal(out[2].level,59);
  io.stop();
});
test('Razer feature reply validates transaction and checksum',async()=>{
  const d=new Device(0x1532,0x25c,0xff00,1,[],[],[report(0,90)]);await d.open();
  const p=profile(d),io=new HidLink(d,p,silent);let response;
  d.sendFeatureReport=async(id,b)=>{assert.equal(id,0);assert.equal(b[1],159);response=b.slice();response[0]=2;response[9]=b[7]===128?204:1;response[88]=response.slice(2,88).reduce((x,y)=>x^y,0);};
  d.receiveFeatureReport=async()=>new DataView(response.buffer);
  assert.deepEqual(await p.read(io),level(80,true));io.stop();
});
class Characteristic extends EventTarget {
  properties={read:true,notify:true};
  constructor(n){super();this.n=n;}
  async startNotifications(){return this;}
  async readValue(){return new DataView(bytes([this.n]).buffer);}
  async send(n){this.n=n;this.value=await this.readValue();this.dispatchEvent(new Event('characteristicvaluechanged'));}
}
function bluetooth(...chars) {
  const d=new EventTarget();d.name='Headset';
  d.gatt={async connect(){this.connected=true;return this;},disconnect(){this.connected=false;d.dispatchEvent(new Event('gattserverdisconnected'));},
    async getPrimaryServices(){return chars.map(([battery,power])=>({async getCharacteristic(id){return id===0x2a19?battery:id===0x2a1a?power:null;}}));}};
  return d;
}
test('BLE multiple batteries, charging, invalid notification, disconnect and cleanup',async()=>{
  const a=new Characteristic(96),b=new Characteristic(85),power=new Characteristic(48),d=bluetooth([a,power],[b]);
  const m=watch();await m.attachBluetooth(d);await wait(1);
  const s=m.sessions.get(d);assert.equal(s.rows.size,2);assert.equal(s.rows.get(1).charging,true);
  assert.equal(s.rows.get(2).charging,null);await b.send(255);assert.equal(s.rows.get(2).level,85);
  await b.send(84);assert.equal(s.rows.get(2).level,84);await power.send(32);assert.equal(s.rows.get(1).charging,false);
  d.gatt.disconnect();assert.equal(m.sessions.size,0);assert.equal(getEventListeners(b,'characteristicvaluechanged').length,0);
  await b.send(80);assert.equal(s.rows.get(2).level,84);
});
test('unsupported BLE does not keep a GATT connection open',async()=>{
  const d=bluetooth(),m=watch();await m.attachBluetooth(d);assert.equal(d.gatt.connected,false);assert.equal(m.sessions.size,0);
});
test('late open after unplug is closed without installing a listener',async()=>{
  const d=rapoo(0x14a1),m=watch();let done;
  d.open=()=>new Promise(resolve=>{done=()=>{d.opened=true;resolve();};});
  const pending=m.attachHid(d,true);m.drop(d);
  done();await pending;assert.equal(d.opened,false);assert.equal(m.sessions.size,0);
});
test('5,000 plug and unplug cycles leave no listeners, timers or sessions',async()=>{
  const d=rapoo(0x14a1),m=watch();
  for(let i=0;i<5000;i++){
    await m.attachHid(d,true);d.fire(7,[32,0,0,0,0,0,1,71]);
    assert.equal(m.sessions.get(d).rows.get(0).level,71);m.drop(d);
    assert.equal(getEventListeners(d,'inputreport').length,0);
  }
  assert.equal(m.sessions.size+m.starting.size,0);assert.equal(d.opened,false);
  assert.equal(m.anchors.size,1);m.anchors.clear();m.expireAnchors();
});
test('queries are serialized, suspended in the background and resumed on return',async()=>{
  let calls=0,complete;
  const m=watch(),d={opened:true},s=m.create(d,{name:'Test',kind:'device',read:()=>{calls++;return new Promise(r=>{complete=r;});}},false);
  document.hidden=true;await m.poll(s);assert.equal(calls,0);
  document.hidden=false;m.resume();assert.equal(calls,1);
  await m.poll(s);assert.equal(calls,1);complete(level(80));await wait(1);
  assert.equal(s.rows.get(0).level,80);
  s.last=0;const reading=m.poll(s);m.drop(d);complete(level(44));await reading;
  assert.equal(m.sessions.size,0);assert.equal(s.rows.get(0).level,80);
});
test('readable Bluetooth fallback without notifications',async()=>{
  const battery=new Characteristic(0);battery.startNotifications=async()=>{throw Error('Not supported');};
  const d=bluetooth([battery]),m=watch();await m.attachBluetooth(d);await wait(1);
  assert.equal(m.sessions.get(d).rows.get(1).level,0);m.drop(d);
  assert.equal(d.gatt.connected,false);
});
test('request cancellation is not an access error and sends no USB query',async()=>{
  const warnings=[];
  const m=new Monitor({hid:{requestDevice:async()=>[]},bluetooth:{requestDevice:async()=>{throw new DOMException('Cancel','NotFoundError');}}},silent,x=>warnings.push(x));
  await m.choose('usb');await m.choose('bluetooth');
  assert.equal(m.sessions.size,0);assert.deepEqual(warnings,[]);
});
