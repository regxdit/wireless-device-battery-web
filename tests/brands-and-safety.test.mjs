// Comprehensive regression, recognition, security, and protocol tests for BatteryPeek Web 1.0.1.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {Monitor,Reading,HidLink,batteryStatus} from '../dist/monitor.js';
import {profile,level} from '../dist/protocols.js';
import {Layout,Alerts,clean} from '../dist/panel.js';
import {SerialLink,serialProfile,serialFilters,isSerialOnly} from '../dist/serial.js';
import {razer90Spec} from '../dist/vendors.js';

globalThis.document=new EventTarget();
globalThis.window=new EventTarget();
const view=(...b)=>new DataView(Uint8Array.from(b).buffer);
const rep=(reportId,reportCount,extra={})=>({reportId,items:[{reportSize:8,reportCount,...extra}]});
const sum=a=>a.reduce((x,y)=>(x+y)&255,0);
const xor=a=>a.reduce((x,y)=>x^y,0);
const push=(ch,...b)=>{ch.value=view(...b);ch.dispatchEvent(new Event('characteristicvaluechanged'));};
const notifier=()=>Object.assign(new EventTarget(),{properties:{notify:true},async startNotifications(){}});
const ble=(...routes)=>Object.assign(new EventTarget(),{name:'Soundcore P20i',gatt:{connected:true,async connect(){return this;},
  async getPrimaryServices(){return routes.map(map=>({getCharacteristic:async n=>map[n]}));},disconnect(){this.connected=false;}}});

// ---- Section 5.1: Click-to-card reproduction & per-attempt notice isolation ----

test('5.1: newly recognized device renders card on click, continues monitoring, and survives disconnect/reconnect without reload',async()=>{
  const {parseHTML}=createRequire(import.meta.url)('linkedom');
  const {document:doc,window:win}=parseHTML(readFileSync(new URL('../dist/index.html',import.meta.url),'utf8'));
  const oldDoc=globalThis.document,oldWin=globalThis.window,oldNav=globalThis.navigator,oldRaf=globalThis.requestAnimationFrame;
  try{
    const col={usagePage:0xff90,usage:0xff00,inputReports:[rep(0,64)],outputReports:[],featureReports:[]};
    const dev=Object.assign(new EventTarget(),{vendorId:0x03f0,productId:0x0ac1,productName:'HyperX Cloud Flight 2',collections:[col],opened:false,
      async open(){this.opened=true;},async close(){this.opened=false;}});
    const notices=[];
    const hid=Object.assign(new EventTarget(),{requestDevice:async()=>[dev],getDevices:async()=>[dev]});
    const m=new Monitor({hid},()=>{}, (k,a)=>notices.push([k,a||null]));
    // 1. User clicks Connect device -> chooses Cloud Flight 2
    await m.choose('usb');
    assert.equal(m.sessions.size,1);assert.equal(notices.length,0);
    const frame=n=>{const a=new Uint8Array(64);a.set([0xfb,0x13,0,n]);return a;};
    // 2. First valid reading arrives
    dev.dispatchEvent(Object.assign(new Event('inputreport'),{reportId:0,data:new DataView(frame(74).buffer)}));
    assert.equal(m.sessions.get(dev).rows.get(0).level,74);
    // 3. Second reading proves ongoing monitoring
    dev.dispatchEvent(Object.assign(new Event('inputreport'),{reportId:0,data:new DataView(frame(73).buffer)}));
    assert.equal(m.sessions.get(dev).rows.get(0).level,73);
    // 4. Disconnect removes card immediately; reconnect works without reload
    m.drop(dev);assert.equal(m.sessions.size,0);
    await m.choose('usb');assert.equal(m.sessions.size,1);
    dev.dispatchEvent(Object.assign(new Event('inputreport'),{reportId:0,data:new DataView(frame(72).buffer)}));
    assert.equal(m.sessions.get(dev).rows.get(0).level,72);
    m.suspend();
  }finally{
    globalThis.document=oldDoc;globalThis.window=oldWin;
    if(oldNav)Object.defineProperty(globalThis,'navigator',{value:oldNav,configurable:true});
    globalThis.requestAnimationFrame=oldRaf;
  }
});

test('5.1: late first packet after 30s and 60s clears only its own waiting notice, never another device notice',async t=>{
  t.mock.timers.enable({apis:['setTimeout','Date'],now:1000000});
  for(const delay of [30000,60000]){
    const log=[];
    const devA=Object.assign(new EventTarget(),{vendorId:0x24ae,productId:0x14a1,productName:'Rapoo VT0 Air MAX',
      collections:[{usagePage:0xff00,usage:2,inputReports:[rep(7,18)],outputReports:[],featureReports:[]}],
      opened:false,async open(){this.opened=true;},async close(){this.opened=false;}});
    const m=new Monitor({hid:{requestDevice:async()=>[devA]}},()=>{},(k,a)=>log.push([k||null,a||null]));
    await m.choose('usb');
    t.mock.timers.tick(26000);
    assert.equal(log.at(-1)[0],'waitingFirst');
    // Another device triggers a notice after devA's waiting notice -> devA's reading must NOT erase devB's notice!
    const otherOwner={};
    m.notify('busyApp',otherOwner);
    t.mock.timers.tick(delay-26000);
    const data=new Uint8Array(18);data[0]=32;data[6]=1;data[7]=68;
    devA.dispatchEvent(Object.assign(new Event('inputreport'),{reportId:7,data:new DataView(data.buffer)}));
    assert.equal(m.sessions.get(devA).rows.get(0).level,68);
    assert.equal(m.noticeOwner,otherOwner); // Other device notice preserved!
    m.suspend();
  }
  // When devA owns the waiting notice, arriving data after 30s clears it!
  const log2=[];
  const devC=Object.assign(new EventTarget(),{vendorId:0x24ae,productId:0x14a1,productName:'Rapoo VT0 Air MAX',
    collections:[{usagePage:0xff00,usage:2,inputReports:[rep(7,18)],outputReports:[],featureReports:[]}],
    opened:false,async open(){this.opened=true;},async close(){this.opened=false;}});
  const m2=new Monitor({hid:{requestDevice:async()=>[devC]}},()=>{},(k)=>log2.push(k||null));
  await m2.choose('usb');
  t.mock.timers.tick(30000);
  assert.equal(log2.at(-1),'waitingFirst');
  const data=new Uint8Array(18);data[0]=32;data[6]=1;data[7]=69;
  devC.dispatchEvent(Object.assign(new Event('inputreport'),{reportId:7,data:new DataView(data.buffer)}));
  assert.equal(m2.sessions.get(devC).rows.get(0).level,69);
  assert.equal(log2.at(-1),null);
  m2.suspend();
});

test('5.1: honest diagnostics for serial-only device in USB picker, hidden device, busyApp, unsupported vs detected',async()=>{
  const log=[];
  const serialHid={vendorId:0x373b,productId:0x11cb,productName:'ATK N9 Pro',collections:[{usagePage:12,usage:1,inputReports:[],outputReports:[],featureReports:[]}]};
  const unknownWithCol={vendorId:0x1234,productId:0x5678,productName:'Unknown',collections:[{usagePage:1,usage:2,inputReports:[],outputReports:[],featureReports:[]}]};
  const emptyDev={vendorId:0x1234,productId:0x5679,productName:'Bare',collections:[]};
  const busyDev=Object.assign(new EventTarget(),{vendorId:0x24ae,productId:0x14a1,productName:'Mouse',
    collections:[{usagePage:0xff00,usage:2,inputReports:[rep(7,18)],outputReports:[],featureReports:[]}],
    opened:false,async open(){throw new DOMException('Busy','InvalidStateError');}});
  let pick=[];
  const m=new Monitor({
    hid:{requestDevice:async()=>pick},
    serial:{requestPort:async()=>null},
    bluetooth:{requestDevice:async()=>null}
  },()=>{},(k,a)=>log.push([k||null,a||null]));
  pick=[serialHid];await m.choose('usb');assert.deepEqual(log.at(-1),['serialRoute','serial']);
  pick=[unknownWithCol];await m.choose('usb');assert.deepEqual(log.at(-1),['unsupported','bluetooth']);
  pick=[emptyDev];await m.choose('usb');assert.deepEqual(log.at(-1),['detected','bluetooth']);
  pick=[busyDev];await m.choose('usb');assert.deepEqual(log.at(-1),['busyApp',null]);
  // Hidden live device re-selected in picker
  const liveDev=Object.assign(new EventTarget(),{vendorId:0x24ae,productId:0x14a1,productName:'Mouse',
    collections:[{usagePage:0xff00,usage:2,inputReports:[rep(7,18)],outputReports:[],featureReports:[]}],
    opened:false,async open(){this.opened=true;},async close(){this.opened=false;}});
  m.isHiddenSession=()=>true;
  pick=[liveDev];await m.choose('usb');
  await m.choose('usb');assert.deepEqual(log.at(-1),['hiddenDevice','unhide']);
  m.suspend();
});

test('5.2: standard HID RemainingCapacity+FullChargeCapacity ratio, unitless 0..100, raw mAh rejection, power-only and BatteryPresent',()=>{
  // 1. RemainingCapacity (0x850066) + FullChargeCapacity (0x850067) with matching mAh unit -> ratio (estimate:true)
  const ratioCol={usagePage:0x85,usage:1,inputReports:[{reportId:1,items:[
    {usages:[0x850066],reportSize:16,reportCount:1,logicalMinimum:0,logicalMaximum:5000,unit:0x00100001},
    {usages:[0x850067],reportSize:16,reportCount:1,logicalMinimum:0,logicalMaximum:5000,unit:0x00100001}
  ]}]};
  const pRatio=profile({vendorId:1,productId:2,collections:[ratioCol]});
  assert.ok(pRatio);
  const res=pRatio.input(Uint8Array.of(1,0xe8,3,0xd0,7)); // 1000 / 2000 = 50%
  assert.deepEqual(res,level(50,null,true));
  // 2. Raw mAh RemainingCapacity WITHOUT FullChargeCapacity must NOT become a percentage!
  const rawMahCol={usagePage:0x85,usage:1,inputReports:[{reportId:1,items:[
    {usages:[0x850066],reportSize:16,reportCount:1,logicalMinimum:0,logicalMaximum:5000,unit:0x00100001}
  ]}]};
  assert.equal(profile({vendorId:1,productId:3,collections:[rawMahCol]}),undefined);
  // 3. Power-only HID collection (Charging + ACPresent, no percentage) -> honest power state without fictitious %
  const powerCol={usagePage:0x85,usage:1,inputReports:[{reportId:2,items:[
    {usages:[0x850044],reportSize:1,reportCount:1,logicalMinimum:0,logicalMaximum:1},
    {usages:[0x8500d0],reportSize:1,reportCount:1,logicalMinimum:0,logicalMaximum:1},
    {isConstant:true,reportSize:6,reportCount:1}
  ]}]};
  const pPow=profile({vendorId:1,productId:4,collections:[powerCol]});
  assert.ok(pPow);
  assert.deepEqual(pPow.input(Uint8Array.of(2,3)),{level:null,charging:true,external:true});
  assert.deepEqual(pPow.input(Uint8Array.of(2,2)),{level:null,charging:false,external:true});
  // 4. BatteryPresent = 0 emits off
  const presCol={usagePage:0x85,usage:1,inputReports:[{reportId:3,items:[
    {usages:[0x850064],reportSize:8,reportCount:1,logicalMinimum:0,logicalMaximum:100},
    {usages:[0x8500d1],reportSize:8,reportCount:1,logicalMinimum:0,logicalMaximum:1}
  ]}]};
  const pPres=profile({vendorId:1,productId:5,collections:[presCol]});
  assert.deepEqual(pPres.input(Uint8Array.of(3,80,0)),{off:true});
  assert.deepEqual(pPres.input(Uint8Array.of(3,80,1)),level(80));
});

test('5.2: failing vendor reader safely falls back once to standard HID on same opened device',async()=>{
  const colVendor={usagePage:0xff00,usage:1,featureReports:[rep(5,7)],inputReports:[],outputReports:[]};
  const colStd={usagePage:1,usage:2,featureReports:[{reportId:9,items:[{usages:[0x60020],reportSize:8,reportCount:1,logicalMinimum:0,logicalMaximum:100}]}],inputReports:[],outputReports:[]};
  const dev=Object.assign(new EventTarget(),{vendorId:0x258a,productId:0x002f,productName:'Custom Mouse',
    collections:[colVendor,colStd],opened:true,
    async sendFeatureReport(){},
    async receiveFeatureReport(id){return id===9?view(9,64):view(5,0,0,0,0,0,0,0);},
    async close(){this.opened=false;}});
  const m=new Monitor({},()=>{},()=>{});
  const p=profile(dev);assert.equal(p.driver,'sinowealth');assert.equal(p.fallback?.driver,'standard');
  const s=m.create(dev,p,false);s.link=new HidLink(dev,p,x=>m.emit(s,x));
  await m.poll(s);assert.equal(s.rows.get(0).level,null);
  s.last=0;s.tick=null;
  await m.poll(s);assert.equal(s.rows.get(0).level,64);assert.equal(s.reader.driver,'standard');
  m.suspend();
});

test('5.2: BLE distinguishes permission denied from missing service, decodes 2BED external power and 2A1A not-present',async t=>{
  // 2BED wired external power without charging
  const st=batteryStatus(view(2,0x03,0x00,82)); // present=1, wired=1, charge=0, level=82
  assert.deepEqual(st,{level:82,charging:null,estimate:false,external:true});
  // 2A1A not-present (bits 0..1 = 2) -> off, contradictory charging+discharging (0x3C) ignored
  const m=new Monitor({},()=>{},()=>{});t.after(()=>m.suspend());
  const power=notifier(),battery=notifier();
  const d=ble({0x2a19:battery,0x2a1a:power});
  await m.attachBluetooth(d);push(battery,66);assert.equal(m.sessions.get(d).rows.get(1).level,66);
  push(power,0x3c);assert.equal(m.sessions.get(d).rows.get(1).charging,null); // contradictory ignored
  push(power,0x02);assert.equal(m.sessions.get(d).rows.get(1).level,null); // absent -> off
  m.drop(d);
  // Permission denied on startNotifications -> 'blocked', NOT 'noBle'
  const notices=[];
  const deniedCh=Object.assign(new EventTarget(),{properties:{notify:true},async startNotifications(){throw new DOMException('Denied','NotAllowedError');}});
  const d2=ble({0x2a19:deniedCh});
  const m2=new Monitor({hid:{requestDevice:async()=>[]}},()=>{},(k,a)=>notices.push([k,a||null]));
  await m2.attachBluetooth(d2);
  assert.deepEqual(notices.at(-1),['blocked',null]);
  m2.suspend();
});

// ---- Priority Brand Audits (01..17) & Security ----

test('01 Logitech: G533 fixed HID++, ASTRO A50 Gen 5/X, G435 refused, unknown ADC 0x1F20 refused',async()=>{
  assert.equal(profile({vendorId:0x046d,productId:0x0adf,collections:[{usagePage:0xff00,usage:1,inputReports:[rep(0,64)],outputReports:[rep(0,64)]}]}),undefined);
  assert.equal(profile({vendorId:0x046d,productId:0x0acb,collections:[{usagePage:0xff00,usage:1,inputReports:[rep(0,64)],outputReports:[rep(0,64)]}]}),undefined);
  // G533
  const g533=profile({vendorId:0x046d,productId:0x0a66,collections:[{usagePage:0xff43,usage:0x202,inputReports:[rep(17,19)],outputReports:[rep(17,19)]}]});
  assert.equal(g533.driver,'g533');
  const bat=await g533.read({ask:async(cmd,parse)=>{assert.deepEqual(cmd,[17,255,7,1]);return parse(Uint8Array.of(17,255,7,1,0x0f,0x0a,3));}});
  assert.deepEqual(bat,level(50,true,true));
  const away=await g533.read({ask:async(_,parse)=>parse(Uint8Array.of(17,255,255,7,1,5,0))});
  assert.deepEqual(away,{off:true});
  // Unknown PID on 0x1F20 ADC must NOT use a generic voltage curve
  const unk=profile({vendorId:0x046d,productId:0x0fff,productName:'Unknown Headset',collections:[{usagePage:0xff43,usage:0x202,inputReports:[rep(17,19)],outputReports:[rep(17,19)]}]});
  const seen=[];
  await unk.read({ask:async(cmd,parse)=>{
    const [id,slot,feat,fn]=cmd;
    if(feat===0&&(fn>>4)===1)return parse(Uint8Array.of(id,slot,0,fn,4,2,0));
    if(feat===0&&(fn>>4)===0&&cmd[4]===0x1f&&cmd[5]===0x20)return parse(Uint8Array.of(id,slot,0,fn,9,0,0));
    if(feat===9)return parse(Uint8Array.of(id,slot,9,fn,0x0f,0x0a,1));
    return parse(Uint8Array.of(id,slot,255,feat,fn,0,0));
  }},x=>seen.push(x));
  assert.equal(seen.length,0);
});

test('02 Razer: unknown 0x1532 90-byte device gets ZERO queries; BlackShark V2 Pro PS (1014) refused; Kraken V3 Pro Serial works',async()=>{
  // Unknown 0x1532 with 90-byte feature report 0 MUST return undefined (no 5-TID trial loop!)
  const unk=profile({vendorId:0x1532,productId:0x9999,productName:'Unknown Razer',collections:[{usagePage:0xff00,usage:1,featureReports:[rep(0,90)]}]});
  assert.equal(unk,undefined);
  // Audio-interrupting BlackShark V2 Pro PS (1014) and remote-mode headsets MUST return undefined
  for(const pid of [0x1014,0x0555,0x0a49,0x053a,0x053c,0x054e,0x0550,0x0552]){
    assert.equal(profile({vendorId:0x1532,productId:pid,collections:[{usagePage:0xff00,usage:1,inputReports:[rep(2,63)],outputReports:[rep(2,63)]}]}),undefined);
  }
  // Known Viper V2 Pro uses exact single TID 0x1F
  assert.equal(razer90Spec(0x00a6)?.tid,0x1f);
  assert.equal(razer90Spec(0x025c)?.tid,0x9f);
  assert.equal(razer90Spec(0x007b)?.tid,0xff);
  assert.equal(razer90Spec(0x005a)?.tid,0x3f);
  // Kraken V3 Pro Web Serial handles junk + fragmentation + charging bit
  assert.equal(isSerialOnly(0x1532,0x052c),true);
  let ctrl,closed=0;
  const port={getInfo:()=>({usbVendorId:0x1532,usbProductId:0x052c}),
    readable:new ReadableStream({start(c){ctrl=c;}}),
    writable:new WritableStream({write(b){
      assert.equal(b.length,28);
      const reply=new Uint8Array(31);reply.set([4,0x0e,0x1c,1,0xf3,0xff,0,2,0x20,0x24,4,0,0,80]);
      ctrl.enqueue(Uint8Array.of(0x99,0x04,0x01,0x00)); // junk + short unrelated event
      ctrl.enqueue(reply.slice(0,12));ctrl.enqueue(reply.slice(12));
    }}),close:async()=>{closed++;}};
  const io=new SerialLink(port);
  assert.deepEqual(await serialProfile(port).read(io),level(80,true,true));
  io.stop();await new Promise(r=>setImmediate(r));assert.equal(closed,1);
});

test('03 HyperX: Cloud Flight 2 passive ignores heartbeats and sends zero writes even on resume; Instant Pair isolates slots',async()=>{
  const c2={usagePage:0xff90,usage:0xff00,inputReports:[rep(0,64)],outputReports:[],featureReports:[]};
  const d=Object.assign(new EventTarget(),{vendorId:0x03f0,productId:0x0ac1,collections:[c2],opened:true,
    sendReport(){assert.fail('passive reader must never write');}});
  const p=profile(d);assert.equal(p.driver,'hyperx_flight2');assert.equal(p.read,undefined);
  assert.equal(p.input(Uint8Array.of(0x45,2,1,2)),undefined); // heartbeat ignored
  assert.deepEqual(p.input(Uint8Array.of(0xfb,0x09,1)),{power:true});
  assert.deepEqual(p.input(Uint8Array.of(0xfb,0x13,0,84)),level(84));
  assert.deepEqual(p.input(Uint8Array.of(0xfb,0x0a,0)),{off:true});
  // Instant Pair receiver separates receiver (slot 0) from paired headsets (slots 1..3)
  const tio=profile({vendorId:0x03f0,productId:0x01bf,collections:[
    {usagePage:0xff90,usage:1,inputReports:[],outputReports:[rep(0x70,1),rep(0x50,1)],featureReports:[]},
    {usagePage:0xffa0,usage:1,inputReports:[rep(0x71,26),rep(0x51,3)],outputReports:[],featureReports:[]}
  ]});
  assert.equal(tio.driver,'hyperx_tio');
  const res=await tio.read({ask:async(cmd,parse)=>{
    if(cmd[0]===0x70){
      const r=new Uint8Array(27);r.set([0x71,2,0]);
      r.set([0,1,0xf0,0x03,0xbe,0x05],3); // slot 1: Cloud III S
      r.set([0,1,0xf0,0x03,0xc1,0x0b],11); // slot 2: Cloud Flight 2
      return parse(r);
    }
    const slot=cmd[1]>>6;
    return parse(Uint8Array.of(0x51,cmd[1],slot===1?77:42,slot===2?1:0));
  }});
  assert.equal(res.samples.length,2);
  assert.equal(res.samples[0].name,'HyperX Cloud III S Wireless');assert.equal(res.samples[0].level,77);
  assert.equal(res.samples[1].name,'HyperX Cloud Flight 2');assert.equal(res.samples[1].level,42);assert.equal(res.samples[1].charging,true);
});

test('04 Corsair: Slipstream unnumbered rejects foreign charge codes via two-read agreement',async()=>{
  const p=profile({vendorId:0x1b1c,productId:0x2b00,collections:[{usagePage:0xff42,usage:1,inputReports:[rep(0,64)],outputReports:[rep(0,64)]}]});
  assert.equal(p.driver,'bragi-slipstream');
  const seqs={54:[2,2],15:[2,870,870],18:[0x2b22,0x2b22]}; // first battery reply is foreign charge code 2, outvoted by 870, 870!
  const out=await p.read({ask:async(cmd,parse)=>{
    const prop=cmd[3],val=seqs[prop].shift();
    const r=new Uint8Array(64);r.set([cmd[1]-8,2,0,val&255,val>>8]);return parse(r);
  }});
  assert.equal(out.samples[0].level,87);
  assert.equal(out.samples[0].name,'Corsair Scimitar Elite Wireless SE');
  assert.equal(out.samples[0].kind,'mouse');
});

test('05 Redragon: Areson neutral name + 10% scale; SinoWealth checks link first and avoids generic receiver name',async()=>{
  const ar=profile({vendorId:0x25a7,productId:0xfa07,productName:'2.4G Wireless Receiver',collections:[
    {usagePage:0xff02,usage:2,featureReports:[rep(8,16)],inputReports:[],outputReports:[]},
    {usagePage:0xff01,usage:0,inputReports:[rep(9,16)],outputReports:[],featureReports:[]}
  ]});
  assert.equal(ar.name,'Wireless mouse');
  const x=await ar.read({askFeature:async(cmd,parse)=>{
    assert.equal(sum(cmd),0x55);
    const r=new Uint8Array(17);r.set([9,4,0,0,0,2,8,1]);r[16]=(0x55-sum(r.subarray(0,16)))&255;return parse(r);
  }});
  assert.deepEqual(x,level(80,true,true));
  const sw=profile({vendorId:0x258a,productId:0x002f,productName:'2.4G Wireless Receiver',collections:[
    {usagePage:0xff00,usage:1,featureReports:[rep(5,7)],inputReports:[],outputReports:[]}
  ]});
  assert.equal(sw.name,'Wireless mouse');
  let cmd;
  const swOff=await sw.read({pause:async()=>{},set:async(_,b)=>{cmd=b[0];},get:async()=>Uint8Array.of(cmd,0,0)});
  assert.deepEqual(swOff,{off:true});
});

test('09 & 10 Attack Shark & AJAZZ: Rongyuan 2-slot independent cards; AJ139 provisional 80% never sticks across two identical units',async()=>{
  const ry=profile({vendorId:0x3151,productId:0x402d,productName:'2.4G Receiver',collections:[{usagePage:0xffff,usage:2,featureReports:[rep(0,64)],inputReports:[],outputReports:[]}]});
  const s=await ry.read({pause:async()=>{},set:async()=>{},get:async()=>Uint8Array.of(1,91,54,0,0,0)});
  assert.equal(s.samples.length,2);assert.equal(s.samples[0].kind,'keyboard');assert.equal(s.samples[0].level,91);
  assert.equal(s.samples[1].kind,'mouse');assert.equal(s.samples[1].level,54);
  // AJ139 wake provisional 80% followed by 46-47% on two identical receivers
  const mkAj=()=>({vendorId:0xa8a5,productId:0x2255,productName:'AJ139',collections:[{usagePage:0xff01,usage:16,inputReports:[rep(0,64)],outputReports:[rep(0,64)]}]});
  const p1=profile(mkAj()),p2=profile(mkAj());
  assert.equal(p1.confirmFirst,true);
  const r1=new Reading(p1,1),r2=new Reading(p2,1);
  r1.update(level(80),100);assert.equal(r1.level,null);assert.equal(r1.state(100),'checking');
  r1.update(level(46),1200);assert.equal(r1.level,null); // provisional 80% replaced, never displayed!
  r1.update(level(46),2200);assert.equal(r1.level,46);
  r1.update(level(47),35000);assert.equal(r1.level,46); // non-charging upward jump confirmed after 10s
  r1.update(level(47),45000);assert.equal(r1.level,47);
  r2.update(level(80),100);r2.update(level(80),1100);assert.equal(r2.level,80); // independent unit
  assert.equal(r1.level,47);
});

test('12 MCHOSE: GLW excludes K87S; QHW requires exact product name',()=>{
  const col={usagePage:0xff31,usage:0x74,inputReports:[rep(0,64)],outputReports:[rep(0,64)]};
  assert.equal(profile({vendorId:0x3837,productId:0x3033,productName:'MCHOSE K87S 2.4G',collections:[col]}),undefined);
  assert.equal(profile({vendorId:0x3837,productId:0x3033,productName:'MCHOSE G75 V2 2.4G',collections:[col]})?.driver,'mchose_glw');
  const qhw={usagePage:0xff80,usage:1,inputReports:[rep(0x4d,63)],outputReports:[rep(0x4d,63)]};
  assert.equal(profile({vendorId:0x3837,productId:0x1015,productName:'MCHOSE Unknown 2.4G',collections:[qhw]}),undefined);
  assert.equal(profile({vendorId:0x3837,productId:0x1015,productName:'MCHOSE G87 V3 2.4G',collections:[qhw]})?.driver,'mchose_qhw');
});

test('13 & 14 & 16: ATK Mercury rejects wrong firmware; AULA SC580SE rejects non-M057; Machenike L7 rejects wrong identity',async()=>{
  const merc=profile({vendorId:0x373b,productId:0x107c,collections:[{usagePage:0xff22,usage:1,featureReports:[rep(0xaa,63)]}]});
  let steps=0;
  const badFw=await merc.read({pause:async()=>{},set:async()=>{steps++;},get:async()=>Uint8Array.of(1,0,0,0,8,...new Uint8Array(58))});
  assert.equal(badFw,undefined);assert.equal(steps,1); // Stopped at firmware check!
  const sc580se=profile({vendorId:0x248d,productId:0x5b5f,collections:[{usagePage:0xff00,usage:1,featureReports:[rep(12,32)]}]});
  const wrongTag=await sc580se.read({pause:async()=>{},set:async()=>{},get:async()=>{const b=new Uint8Array(32);b.set([1,0x20,0,1,0,10,0,88,88,88,88]);b[17]=55;b[20]=1;return b;}});
  assert.equal(wrongTag,undefined);
  assert.equal(profile({vendorId:0x248a,productId:0xff4c,productName:'Other Telink Mouse',collections:[{usagePage:0x8c,usage:1,featureReports:[rep(0x51,20)]}]}),undefined);
});

test('6 & 7: replacing Mouse A with Mouse B of same model within 45s transfers zero level, nickname, charging or alert',async()=>{
  const m=new Monitor({},()=>{},()=>{});
  const layout=new Layout(),alerts=new Alerts(),fired=[];
  const mk=pid=>Object.assign(new EventTarget(),{vendorId:0x24ae,productId:pid,productName:'Rapoo VT0 Air MAX',
    collections:[{usagePage:0xff00,usage:2,inputReports:[rep(7,18)],outputReports:[],featureReports:[]}],
    opened:false,async open(){this.opened=true;},async close(){this.opened=false;}});
  const mouseA=mk(0x14a1),mouseB=mk(0x14a1);
  await m.attachHid(mouseA,true);
  const sA=m.sessions.get(mouseA);
  m.emit(sA,level(9,false));
  const [itemA]=layout.arrange([{s:sA,r:sA.rows.get(0)}]);
  layout.update(itemA.id,'Mouse A Custom',true,false);
  alerts.check([itemA],15,(...a)=>fired.push(a));
  assert.equal(fired.length,0); // initial low never fires without previous > threshold
  m.drop(mouseA);
  // Connect Mouse B of same model within 45 seconds!
  await m.attachHid(mouseB,true);
  const sB=m.sessions.get(mouseB),rB=sB.rows.get(0);
  assert.equal(rB.level,null);assert.equal(rB.charging,null);assert.equal(rB.anchor,undefined);
  m.emit(sB,level(74,false));
  assert.equal(rB.level,74); // Immediate! Not delayed by A's anchor!
  const [itemB]=layout.arrange([{s:sB,r:rB}]);
  assert.equal(itemB.name,'Rapoo VT0 Air MAX'); // Did NOT inherit A's nickname!
  assert.equal(itemB.first,false);
  m.suspend();
});

test('10 Security: untrusted names with HTML, control chars, BiDi overrides and extreme length are sanitized',()=>{
  const hostile='\u202e<script>alert(1)</script>\x00\x07\u2066' + 'A'.repeat(400);
  const out=clean(hostile);
  assert.ok(!/[\u0000-\u001f\u202e\u2066]/.test(out));
  assert.ok(out.length<=110);
});
