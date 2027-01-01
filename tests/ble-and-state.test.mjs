import test from 'node:test';
import assert from 'node:assert/strict';
import {Monitor,Reading,HidLink} from '../dist/monitor.js';
import {profile,level} from '../dist/protocols.js';
import {Layout} from '../dist/panel.js';
globalThis.document=new EventTarget();
globalThis.window=new EventTarget();
const monitor=()=>new Monitor({},()=>{},()=>{});
const view=(...b)=>new DataView(Uint8Array.from(b).buffer);
const push=(ch,...b)=>{ch.value=view(...b);ch.dispatchEvent(new Event('characteristicvaluechanged'));};
const notifier=()=>Object.assign(new EventTarget(),{properties:{notify:true},async startNotifications(){}});
const ble=(...routes)=>Object.assign(new EventTarget(),{name:'Soundcore P20i',gatt:{connected:true,async connect(){return this},
 async getPrimaryServices(){return routes.map(map=>({getCharacteristic:async n=>map[n]}))},disconnect(){this.connected=false}}});
for(const [msg,expected] of [['energy',76],['bad',76],['new',77]])test('BLE race with '+msg,async t=>{
 const power=notifier(),battery=notifier();battery.properties.read=true;
 battery.readValue=async()=>{push(power,48);if(msg!=='energy')push(battery,msg==='bad'?255:77);return view(76)};
 const m=monitor(),d=ble({0x2a19:battery,0x2a1a:power});t.after(()=>m.suspend());
 await m.attachBluetooth(d);await new Promise(r=>setImmediate(r));
 const row=m.sessions.get(d).rows.get(1);assert.equal(row?.level,expected);assert.equal(row.charging,true);
 d.gatt.connected=false;d.dispatchEvent(new Event('gattserverdisconnected'));assert.equal(m.sessions.size,0);
});
test('charging verification deadline belongs to candidate',()=>{
 const r=new Reading({via:'cable',kind:'mouse'},1);r.update(level(81,true),100);r.update(level(83,true),12000);
 for(const t of [12101,21999]){r.update(level(83,true),t);assert.equal(r.level,81);}
 r.update(level(83,true),22000);assert.equal(r.level,83);
 r.update(level(88,true),22001);r.state(200000);assert.equal(r.pending,null);
});
test('identical units keep preferences and IDs regardless of enumeration order',()=>{
 const l=new Layout(),a={kind:'mouse',name:'Mouse'},b={...a};const arrange=(...rows)=>l.arrange(rows.map(r=>({r})));
 const [first,second]=arrange(a,b);l.update(first.id,'Desk',false,true);
 assert.equal(arrange(b,a)[0].id,second.id);const [only]=arrange(b);assert.equal(only.name,'Mouse');assert.equal(only.hidden,false);
 const [later]=arrange({...a});assert.equal(later.hidden,false);
});
const input=(id,n)=>({reportId:id,items:[{reportCount:n,reportSize:8}]});
const empty={usagePage:0xff00,usage:2,inputReports:[]},valid={...empty,inputReports:[input(7,18)]};
test('Rapoo 24AE:14A1 ignores empty aliases in either order',()=>{
 for(const collections of [[empty,valid],[valid,empty],[{...empty,children:[valid]}]]){
  const p=profile({vendorId:0x24ae,productId:0x14a1,collections});assert.equal(p?.name,'Rapoo VT0 Air MAX');
  assert.equal(p.input(Uint8Array.of(7,32,0,0,0,0,0,2,84)).level,84);
 }
});
const battery=id=>({reportId:id,items:[{logicalMinimum:0,logicalMaximum:100,reportCount:1,reportSize:8,usages:[0x60020]}]});
const generic=collections=>({productName:'Hub',vendorId:123,productId:45,collections});
const group=(i,j)=>({usagePage:1,usage:1,inputReports:i.map(battery),featureReports:j.map(battery)});
test('generic redundant inputs do not hide a working feature alternative',async()=>{
 const p=profile(generic([group([1,2],[3,4])])),ids=[];
 const v=await p.read({get:async id=>{ids.push(id);return Uint8Array.of(id===3?255:63)}},()=>{});
 assert.deepEqual(ids,[3,4]);assert.equal(v.level,63);assert.equal(p.multi,false);
});
test('independent physical HID collections do not throttle each other',async()=>{
 const d=Object.assign(new EventTarget(),generic([group([1],[3]),group([2],[4])])),p=profile(d);
 const events=[];const link=new HidLink(d,p,x=>events.push(x));
 for(const id of [1,2])link.receive({reportId:id,data:view(id*31)});
 link.stop();assert.deepEqual(events.map(x=>[x.slot,x.level]),[[1,31],[2,62]]);
 const ids=[];await p.read({get:async id=>{ids.push(id);return Uint8Array.of(60)}},()=>{});assert.deepEqual(ids,[3,4]);
});
test('quiet reader still checks periodically without page interaction',async t=>{
 const m=monitor();t.after(()=>m.suspend());let reads=0;
 const s=m.create({opened:true},{quiet:true,kind:'mouse',read:async()=>{reads++;return level(90)}},false);
 m.lastActive=Date.now()-100000;s.last=Date.now()-300000;await m.poll(s);assert.equal(reads,1);
});
test('estimated 100% is not a full charge and valid power is independent',()=>{
 const r=new Reading({kind:'headset'},1);r.update(level(100,null,true),10);assert.equal(r.state(11),'active');
 r.update({power:true},12);r.update(level(100,null,true),13);assert.equal(r.charging,true);
});
test('Flip 7 only accepts a complete product and level within the same request',async t=>{
 const m=monitor();t.after(()=>m.suspend());
 const notify=notifier(),d=ble();d.name='JBL Flip 7';let sent=0;
 d.gatt.getPrimaryService=async uuid=>{
  assert.equal(uuid,'65786365-6c70-6f69-6e74-2e636f6d0000');
  return {getCharacteristic:async id=>id.endsWith('1')?notify:{properties:{write:true},writeValueWithResponse:async q=>{
    assert.deepEqual([...q],[170,17,0]);sent++;
  }}};
 };
 await m.attachBluetooth(d);await new Promise(r=>setImmediate(r));
 const row=m.sessions.get(d).rows.get(0);
 assert.equal(sent,1);push(notify,170,18,4,0,66,0,4,170,18,3,0,68,255);assert.equal(row.level,null);
 push(notify,170,18,4,0,66,33);push(notify,7,170,18,3,0,68,192);
 assert.equal(row.level,64);assert.equal(row.charging,true);m.drop(d);
 d.name='Other speaker';await m.attachBluetooth(d);assert.equal(sent,1);
});
test('Bluetooth status, level and presence stay separate across reordered services',async t=>{
 const m=monitor();t.after(()=>m.suspend());
 const a=notifier(),b=notifier(),d=ble({0x2bed:a},{0x2bed:b});
 await m.attachBluetooth(d);push(a,3,33,0,13,0,73);push(b,3,65,0,14,0,44);
 const session=m.sessions.get(d);assert.equal(session.rows.get(1).component,13);assert.equal(session.rows.get(2).level,44);
 push(a,3,0,0,13,0,0);assert.equal(session.rows.get(1).level,null);assert.equal(session.rows.get(2).level,44);
 m.drop(d);const again=ble({0x2bed:b},{0x2bed:a});await m.attachBluetooth(again);
 push(b,3,65,0,14,0,42);assert.equal(m.sessions.get(again).rows.get(1).component,14);
 assert.equal(m.sessions.get(again).rows.get(1).level,42);
});
test('MCHOSE independent notification after submission wins against a late direct reply',async t=>{
 const reports=[input(85,63)],d=Object.assign(new EventTarget(),{vendorId:0x3837,productId:0x6011,opened:true,collections:[{usagePage:0xff07,usage:0x222,inputReports:reports,outputReports:reports}],async sendReport(){},async close(){}});
 const p=profile(d),io=new HidLink(d,p,()=>{});t.after(()=>io.stop());
 const answer=p.read(io);await new Promise(r=>setImmediate(r));
 for(const [tt,sc,n] of [[4,34,94],[1,11,95]])io.receive({reportId:85,data:view(170,1,0,3,0,tt,sc,1,n,0)});
 assert.equal((await answer).level,94);
 const r=new Reading(p,10);r.update(level(94,false),100);r.update(level(95,false),200);assert.equal(r.level,94);
 r.update(level(95,false),10200);assert.equal(r.level,95);assert.equal(r.charging,false);
});
test('HID++ legacy register reads are restricted to confirmed older Unifying slots',async()=>{
 const c={usagePage:0xff00,usage:1,inputReports:[input(16,6)],outputReports:[input(16,6)]};
 const p=profile({vendorId:0x46d,productId:0xc52b,productName:'Unifying Receiver',collections:[c]});
 const seen=[],reads=[];
 await p.read({ask:async(cmd,parse)=>{
  const [id,slot,f,b]=cmd;
  if(!f)return parse(Uint8Array.of(id,slot,143,0,b,slot<=2?1:8,0));
  assert.equal(f,129);reads.push([slot,b]);
  if(slot===2&&b===13)return parse(Uint8Array.of(id,slot,143,129,13,2,0));
  return parse(Uint8Array.of(id,slot,129,b,slot===1?73:3,0,48));
 }},x=>seen.push(x));
 assert.deepEqual(reads,[[1,13],[2,13],[2,7]]);assert.equal(seen[0].level,73);assert.equal(seen[1].detail,'low');
});
test('ATK N9 recovers from leading junk, concatenation and broken frame boundaries',async()=>{
 const {SerialLink,serialProfile,serialFilters}=await import('../dist/serial.js');let controller;
 const port={getInfo:()=>serialFilters[0],readable:new ReadableStream({start(c){controller=c;}}),writable:new WritableStream({write(a){
  const frame=new Uint8Array(64);frame.set([3,0,a[2],0,a[2]===4?1:61]);
  controller.enqueue(Uint8Array.of(9,3,1,3,0,8,7,3,0));controller.enqueue(frame.slice(2));
 }}),async close(){}};
 const io=new SerialLink(port);assert.equal((await serialProfile(port).read(io)).level,61);
 io.stop();assert.equal(port.readable.locked,false);assert.equal(port.writable.locked,false);
});
test('manual-only and five-minute readers do not poll repeatedly',async t=>{
 const m=monitor();t.after(()=>m.suspend());let count=0;
 const s=m.create({opened:true},{manualOnly:true,interval:300000,read:async()=>{count++;return level(65)}},false);
 await m.poll(s);assert.equal(count,0);await m.poll(s,true);await m.poll(s,true);m.resume();
 assert.equal(count,1);assert.ok(!s.timer);
});
test('stale energy, external power and ordinal status do not become fresh full values',()=>{
 const r=new Reading({kind:'keyboard'},1);r.update(level(80,true),10);
 r.update(level(80),120011);assert.equal(r.charging,null);
 r.update({level:80,external:true,charging:null},120020);assert.equal(r.state(120021),'active');assert.equal(r.external,true);
});
test('independent sequence epochs handle wraparound and reject delayed samples',()=>{
 const r=new Reading({kind:'device',via:'radio'},1);
 for(const [t,sequence] of [[10,254],[20,255],[30,0]])r.update({...level(30),sequence,modulus:256},t);
 assert.equal(r.update({...level(31),sequence:255,modulus:256},40),false);assert.equal(r.at,30);
 r.update({...level(30),sequence:0,modulus:256,via:'cable'},50);assert.equal(r.at,50);
});
test('a passive Rapoo packet during open is retained only after authorization',async t=>{
 const m=monitor();t.after(()=>m.suspend());
 for(const success of [false,true]){
  const d=Object.assign(new EventTarget(),{vendorId:0x24ae,productId:0x14a1,collections:[valid],
   async open(){
     this.dispatchEvent(Object.assign(new Event('inputreport'),{reportId:7,data:view(32,0,0,0,0,0,1,79)}));
     assert.equal(m.sessions.size,0);
     if(!success)throw Error('open refused');
     this.opened=true;
   },async close(){this.opened=false}});
  await m.attachHid(d,true);
  if(success)assert.equal(m.sessions.get(d).rows.get(0).level,79);
  else assert.equal(m.sessions.size,0);
 }
});
test('published Rapoo status examples replay through the correct passive reader',()=>{
 const sample=(productId,id,n,bytes)=>{
   const p=profile({vendorId:0x24ae,productId,collections:[{usagePage:0xff00,usage:2,inputReports:[input(id,n)]}]});
   assert.equal(p.read,undefined);return p.input(Uint8Array.from(Buffer.from(bytes,'hex')));
 };
 assert.deepEqual(sample(0x185a,187,6,'bbb04240060115'),level(21,false));
 assert.deepEqual(sample(0x1870,187,6,'bbb00140060155'),level(85,false));
 assert.deepEqual(sample(0x1417,7,18,'07200020032003004c000301011746000001b8'),level(76,false));
});
test('old transport, wake and external power cannot transfer a percent to another mouse',async t=>{
 const m=monitor();t.after(()=>m.suspend());
 const p=profile({vendorId:0x24ae,productId:0x14a1,collections:[valid]});
 const a=m.create({},p,false),b=m.create({},p,false);
 m.emit(a,level(44));m.emit(b,level(81));
 m.drop(a.device);m.drop(b.device);assert.equal(m.anchors.size,0);
 const wired=m.create({},{...p,via:'cable'},false);
 assert.equal(wired.rows.get(0).level,null);m.emit(wired,{...level(75),external:true});
 assert.equal(wired.rows.get(0).state(),'active');
});
test('a slow read never updates a session after unplug and reconnect',async t=>{
 const m=monitor();t.after(()=>m.suspend());
 const d={opened:true};let answer;
 const p={kind:'headset',read:()=>new Promise(done=>answer=done)};
 const old=m.create(d,p,false),poll=m.poll(old);m.drop(d);
 const live=m.create(d,p,false);m.emit(live,level(30));answer(level(77));await poll;
 assert.equal(live.rows.get(0).level,30);assert.equal(old.rows.get(0).level,null);
});
test('a second earbud update and an absent side never overwrite a real zero',()=>{
 const p=profile({vendorId:0x54c,productId:0xec2,collections:[{usagePage:0xff04,usage:1,inputReports:[input(2,63)]}]});
 const m=monitor(),s=m.create({},p,false);
 function frame(a,b,c){
  const r=new Uint8Array(64);r.set([2,18,4]);r[14]=b;r[16]=a;r[18]=c;r[19]=a+b+117;return p.input(r);
 }
 m.emit(s,frame(0,35,55));m.emit(s,frame(0,255,54));
 assert.equal(s.rows.get(1).level,0);assert.equal(s.rows.get(2).level,null);assert.equal(s.rows.get(3).level,54);
 m.drop(s.device);
});
test('standard pure-power input has independent validity and refuses ambiguous duplicate features',()=>{
 const power={reportId:1,items:[{logicalMinimum:0,logicalMaximum:1,reportCount:1,reportSize:1,usages:[0x850044]}]};
 const c=group([2],[]);c.inputReports.push(power);
 const p=profile(generic([c]));assert.deepEqual(p.input(Uint8Array.of(1,1)),{power:true});
 assert.equal(profile(generic([group([],[1]),group([],[1])])),undefined);
});
test('serial chooser is called synchronously, before a gesture can expire',async()=>{
 const {serialFilters}=await import('../dist/serial.js');
 let count=0;
 const m=new Monitor({serial:{requestPort:async opts=>{count=opts.filters.length;throw new DOMException('Cancel','NotFoundError');}}},()=>{},assert.fail);
 const selecting=m.chooseSerial();assert.equal(count,serialFilters.length);await selecting;assert.equal(m.sessions.size,0);
});
test('an inaccessible BAS instance cannot publish energy to its neighbour',async t=>{
 const m=monitor();t.after(()=>m.suspend());
 const power=notifier(),battery=notifier(),d=ble({0x2a19:{properties:{}},0x2a1a:power},{0x2a19:battery});
 await m.attachBluetooth(d);push(battery,73);push(power,48);
 const rows=m.sessions.get(d).rows;assert.equal(rows.size,1);assert.equal([...rows.values()][0].charging,null);
});
test('BLE levels do not extend the lifetime of an earlier power event',async t=>{
 t.mock.timers.enable({apis:['Date'],now:1000000});
 const m=monitor();t.after(()=>m.suspend());
 const power=notifier(),battery=notifier(),d=ble({0x2a19:battery,0x2a1a:power});
 await m.attachBluetooth(d);push(power,48);push(battery,45);
 const r=m.sessions.get(d).rows.get(1);assert.equal(r.charging,true);
 const at=r.powerAt;t.mock.timers.tick(60000);push(battery,44);assert.equal(r.powerAt,at);
 t.mock.timers.tick(250000);push(battery,43);assert.equal(r.charging,null);
});
test('burst suppression preserves changes of power and controller presence',()=>{
 const power={reportId:1,items:[{logicalMinimum:0,logicalMaximum:1,reportCount:1,reportSize:1,usages:[0x850044]}]};
 const c=group([2],[]);c.inputReports.push(power);
 const d=Object.assign(new EventTarget(),generic([c])),events=[];
 const link=new HidLink(d,profile(d),x=>events.push(x));
 for(const b of [1,1,0])link.receive({reportId:1,data:view(b)});
 assert.deepEqual(events,[{power:true},{power:false}]);link.stop();
 const pad=Object.assign(new EventTarget(),{vendorId:0x17ef,productId:0x61eb,collections:[{usagePage:0xffa0,usage:3,inputReports:[input(4,8)]}]});
 const side=new HidLink(pad,profile(pad),x=>events.push(x));
 for(const b of [1,0])side.receive({reportId:4,data:view(60,116,0,0,87,1,b*66,b)});
 assert.ok(events.at(-1).samples[1].off);side.stop();
});
test('a rapid Rapoo rise is held, a slow rise and separate radio confirmation succeed',()=>{
 for(const slow of [true,false]){
  const mouse=id=>profile({vendorId:0x24ae,productId:id,collections:[valid]});
  const cable=mouse(0x46a1),radio=mouse(0x14a1);
  const r=new Reading(cable,1);let time=10;
  for(const n of [81,82,83,84]){
   const x=cable.input(Uint8Array.of(7,32,0,0,0,0,0,2,n));
   r.update(x,time);assert.equal(r.level,slow?n:81);time+=slow?30000:100;
  }
  const event={...radio.input(Uint8Array.of(7,32,0,0,0,0,0,1,87)),via:radio.via};
  r.update(event,time);assert.equal(r.level,null);assert.equal(r.state(time),'checking');
  r.update(event,time+10000);assert.equal(r.level,87);assert.equal(r.charging,false);
 }
});
test('ambiguous repeated HID fields are discarded, identical declarations agree',()=>{
 const c=group([1],[]),it=c.inputReports[0].items[0];it.reportCount=2;it.usages.push(0x60020);
 const p=profile(generic([c]));
 assert.equal(p.input(Uint8Array.of(1,48,77)),undefined);
 assert.equal(p.input(Uint8Array.of(1,48,48)).level,48);
});
test('numbered Corsair receiver reads only the mask and per-slot levels and isolates losses',async t=>{
 const c={usagePage:0xff42,usage:1,inputReports:[input(1,63)],outputReports:[input(2,63)]};
 const d={vendorId:0x1b1c,productId:0x0a6b,collections:[c]},p=profile(d);
 const m=monitor(),s=m.create(d,p,false);t.after(()=>m.suspend());
 let mask=6,invalid=false;
 async function ask(cmd,parse){
   const slot=cmd[1]-8;
   assert.deepEqual(cmd,[2,8+slot,2,slot?15:54]);
   const r=new Uint8Array(64);r[0]=1;r[1]=slot+1;r[2]=2;
   assert.equal(parse(r),undefined);
   r[1]=slot;r[3]=1;assert.equal(parse(r),undefined);
   r[3]=0;const v=slot===0?mask:invalid?1001:slot===1?310:610;
   r[4]=v;r[5]=v>>>8;return parse(r);
 }
 const poll=async()=>m.emit(s,await p.read({ask}));
 await poll();assert.equal(s.rows.get(1).level,31);assert.equal(s.rows.get(2).level,61);
 mask=2;await poll();assert.equal(s.rows.get(1).level,31);assert.equal(s.rows.get(2).level,null);
 invalid=true;assert.equal((await p.read({ask}))?.samples?.length||0,0);
 mask=6;invalid=false;await poll();assert.equal(s.rows.get(2).level,61);
});
test('failed opens do not accumulate listeners, leases, sessions or timers',async()=>{
 const {getEventListeners}=await import('node:events');
 const m=monitor(),d=Object.assign(new EventTarget(),{vendorId:0x24ae,productId:0x14a1,collections:[valid],async open(){throw new DOMException('Busy','NetworkError')}});
 for(let i=0;i<10000;i++){
   await m.attachHid(d,false);
   assert.equal(getEventListeners(d,'inputreport').length,0);
   assert.equal(m.starting.size+m.sessions.size+m.leases.size+m.retries.size,0);
 }
 m.suspend();
});
test('every N9 variant releases the port if removed in the middle of a frame',async()=>{
 const {SerialLink,serialFilters}=await import('../dist/serial.js');
 for(const info of serialFilters.filter(f=>f.usbVendorId===0x373b)){
   let controller,closed=0;
   const port={getInfo:()=>info,readable:new ReadableStream({start(c){controller=c;}}),
     writable:new WritableStream({write(){controller.enqueue(Uint8Array.of(3,0,4,0,1))}}),close:async()=>closed++};
   const link=new SerialLink(port),pending=link.status();await new Promise(r=>setImmediate(r));link.stop();
   assert.equal(await pending,undefined);await new Promise(r=>setImmediate(r));
   assert.ok(!port.readable.locked&&!port.writable.locked);assert.equal(closed,1);
 }
});
test('every N9 variant times out incomplete data and ignores old response subtypes',async t=>{
 const {SerialLink,serialFilters}=await import('../dist/serial.js');
 t.mock.timers.enable({apis:['setTimeout']});
 for(const info of serialFilters.filter(f=>f.usbVendorId===0x373b)){
   let controller;
   const port={getInfo:()=>info,readable:new ReadableStream({start(c){controller=c;}}),
     writable:new WritableStream({write(){controller.enqueue(Uint8Array.of(3,0,3,0,67,3,0,4))}}),close:async()=>{}};
   const link=new SerialLink(port),pending=link.status();
   await new Promise(r=>setImmediate(r));t.mock.timers.tick(1601);
   await assert.rejects(pending,{name:'TimeoutError'});link.stop();
   await new Promise(r=>setImmediate(r));assert.ok(!port.readable.locked&&!port.writable.locked);
 }
});
test('authorized BLE recovery does not ask for permission, reuse old levels or reopen revoked devices',async t=>{
 const battery=notifier(),d=ble({0x2a19:battery}),errors=[];
 let allowed=[d],asked=0;
 const m=new Monitor({bluetooth:{getDevices:async()=>allowed,requestDevice:async()=>asked++}},()=>{},e=>errors.push(e));
 t.after(()=>m.suspend());
 await m.attachBluetooth(d);push(battery,82);m.suspend();m.suspended=false;d.gatt.connected=true;await m.restore();
 assert.equal(m.sessions.get(d).rows.get(0).level,null);push(battery,77);assert.equal(m.sessions.get(d).rows.get(1).level,77);
 allowed=[];m.suspend();m.suspended=false;await m.restore();assert.equal(m.sessions.size,0);
 assert.equal(asked,0);assert.ok(errors.includes('lost'));
});
test('three BLE components can appear, disappear and return with independent zero levels',async t=>{
 const m=monitor();t.after(()=>m.suspend());
 const [a,b,c]=[notifier(),notifier(),notifier()];
 const d=ble({0x2bed:a},{0x2bed:b},{0x2bed:c});
 await m.attachBluetooth(d);push(a,2,65,0,0);push(b,2,65,0,61);push(c,2,33,0,93);
 const rows=m.sessions.get(d).rows;
 push(b,2,0,0,0);assert.deepEqual([...rows.values()].map(r=>r.level),[0,null,93]);
 push(b,2,65,0,55);assert.deepEqual([...rows.values()].map(r=>r.level),[0,55,93]);
 m.drop(d);assert.equal(m.sessions.size,0);
});
test('Delux M800 empty reply retries at most three times and ignores charge voltage',async()=>{
 const d={vendorId:0x248a,productId:0x5b2f,collections:[{usagePage:0xff00,usage:1,featureReports:[input(12,32)]}]};
 const p=profile(d),sent=[];
 const io={pause:async()=>{},set:async(id,b)=>sent.push(b[3]),get:async()=>{
   const b=new Uint8Array(32);b.set([1,32,0,0,0,sent.length===3?10:0,0,77,56,48,48]);b[17]=100;b[18]=1;return b;
 }};
 const x=await p.read(io);assert.equal(x.charging,true);assert.equal(x.level,null);assert.deepEqual(sent,[1,2,3]);
 assert.equal(await p.read(io),undefined);assert.equal(sent.length,6);
});
