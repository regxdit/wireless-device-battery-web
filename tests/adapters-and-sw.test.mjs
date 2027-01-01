import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {Reading,Monitor,kindOf} from '../dist/monitor.js';
import {families} from '../dist/adapters.js';
import {profile,level} from '../dist/protocols.js';
import {Alerts,Layout} from '../dist/panel.js';
const mock=(id,n)=>({reportId:id,items:[{reportCount:n,reportSize:8}]});
const frames=(a,...pairs)=>{const b=new Uint8Array(64);b.set(a);for(const [i,n] of pairs)b[i]=n;return b;};
for(const [driver,v,ids,page,u,i,o,n] of families)test(driver+' '+v+' '+ids[0]+' validates interface and frame',async()=>{
  for(const p of ids){
    const collection={usagePage:page,usage:u??1,inputReports:[mock(i,n)],outputReports:o==null?[]:[mock(o,n)]};
    const d={vendorId:v,productId:p,productName:'HID',collections:[collection]};
    const reader=profile(d);
    assert.equal(reader?.driver,driver);
    d.collections=[{...collection,usagePage:0xfffe}];assert.notEqual(profile(d)?.driver,driver);
    d.collections=[{...collection,inputReports:[mock(i,n-1)]}];assert.notEqual(profile(d)?.driver,driver);
    let seen=0;
    const io={ask:async(cmd,parse)=>{
      seen++;
      assert.equal(cmd[0],o);
      let b;
      switch(driver){
        case 'mchose_g3':assert.deepEqual(cmd,[0,85,48,165,11,46,1,1,1]);b=frames([170,48],[8,63],[9,1]);break;
        case 'atk_n9v2':assert.deepEqual(cmd,[85,101,1]);assert.deepEqual(parse(frames([85,10])),{off:true});b=frames([85,101,63,3]);break;
        case 'aw610m':b=frames([192,10,4],[6,1],[10,63]);break;
        case 'cherry_m50':b=frames([161,2],[20,2],[21,37],[22,63]);break;
        case 'akko':b=frames([4,0,0,26],[8,63],[9,1]);break;
        case 'dart':case 'hyperx_haste':b=frames([81,0,0,3,63,1]);break;
        case 'aula_x5':b=frames([10,cmd[1],0,0,1],[17,1],[18,63]);break;
        case 'keychron_nape':b=frames(cmd[1]===178?[178,0,0,0,64,4,1]:[167,49,63,1]).slice(0,32);break;
        case 'jabra':b=frames([5,0,4,cmd[3],200,18,2,1,63]);b[3]++;assert.equal(parse(b),undefined);b[3]--;break;
        case 'astro_a50_gen4':b=cmd[1]===114?frames([2,2,16],[15,2],[16,4],[17,191]):frames([2,2,1,cmd[1]===84?2:191]);break;
      }
      for(let end=0;end<b.length;end++)assert.equal(parse(b.subarray(0,end)),undefined);
      assert.equal(parse(new Uint8Array(b.length).fill(255)),undefined);
      return parse(b);
    }};
    if(reader.input){
      const b=driver==='rapoo_v700'?frames([189,1,0,110,100,100,0,2,63]).slice(0,24):frames([9,4,0,0,0,0,63,1]).slice(0,17);
      assert.equal(reader.input(b.slice(0,9)),undefined);
      assert.deepEqual(reader.input(b),level(63,true));
    }else{
      assert.deepEqual(await reader.read(io),level(63,driver==='cherry_m50'?null:true));
      assert.ok(seen===1||seen===2);
    }
  }
});
test('duplicate sequences, pre-session data, delayed samples and invalid flags cannot renew freshness',()=>{
 const r=new Reading({kind:'mouse',via:'radio'},10);
 const send=(sequence,measuredAt,t,charging=false)=>r.update({...level(32,charging),sequence,measuredAt},t);
 send(1,20,21);assert.equal(r.at,20);
 for(const a of [[1,30,50],[2,20,60],[2,8,70],[2,10000,80],[2,33,90,7]])assert.equal(send(...a),false);
 assert.equal(r.at,20);assert.equal(r.state(120021),'stale');
 send(3,120025,120026);assert.equal(r.state(120026),'active');
 assert.equal(r.quality,'reported');
});
test('high-rate bursts, source switch, cable without confirmed power and replacement',()=>{
 const r=new Reading({name:'unit',kind:'mouse',via:'cable'},1);r.update(level(81,true),10);
 for(let i=1;i<=3;i++)r.update(level(81+i,true),10+100*i);
 assert.equal(r.level,81);r.update({...level(87,false),via:'radio'},500);
 assert.equal(r.level,null);r.update({...level(87,false),via:'radio'},11000);
 assert.equal(r.level,87);assert.equal(r.charging,false);
 r.update(level(34),22000);r.update(level(34),33000);assert.equal(r.level,34);
});
test('startup and threshold changes do not alert, hysteresis and charging cycle rearm',()=>{
 const a=new Alerts(),events=[];
 const push=(n,state='active',limit=15)=>a.check([{id:'d',r:{level:n,state:()=>state}}],limit,(_,k)=>events.push(k));
 push(1);push(100,'full');push(14,'active',20);push(21,'active',20);assert.deepEqual(events,[]);
 push(24);push(15);push(16);push(14);push(5);push(6);push(5);
 push(100,'charging');push(100,'full');push(92,'charging');push(100,'full');push(100,'full');
 assert.deepEqual(events,['low','critical','full']);
});
test('opt-in migration, hide and restore, no level persisted',()=>{
 const data=new Map([['pulse.layout',JSON.stringify([['["mouse","Thing"]1',{name:'Desk',first:true}]])]]);
 globalThis.localStorage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
 const layout=new Layout(),[entry]=layout.arrange([{r:{kind:'mouse',name:'Thing',level:77}}]);
 assert.equal(entry.name,'Desk');layout.update(entry.id,'Desk',true,true);
 assert.ok(new Layout().arrange([entry])[0].hidden);
 assert.ok(!data.get('batterypeek.layout').includes('77'));
 layout.clear();assert.equal(new Layout().saved.size,0);assert.ok(data.get('pulse.layout'));
});
test('specialized accessory icons depend on category, never determine protocol',()=>{
 for(const [name,type] of [['Wacom tablet','tablet'],['soundcore P20i','buds'],['Pencil','pen'],['Presenter','remote'],['trackpad','pad'],['Quest','vr'],['MX Trackball','trackball'],['Numpad','numpad']]){
   assert.equal(kindOf(name),type);assert.equal(profile({productName:name,collections:[]}),undefined);
 }
});
test('incompatible replies from dead sessions never repopulate a replacement',()=>{
 const m=new Monitor({},()=>{},()=>{}),dev={},r={name:'M',kind:'mouse'};
 const first=m.create(dev,r,false);m.drop(dev);const second=m.create(dev,r,false);
 m.emit(first,level(92));m.emit(second,{level:13,slot:1000});
 assert.equal(second.rows.size,1);assert.equal(second.rows.get(0).level,null);
});
test('offline shell verifies corruption, isolates versions and never intercepts private data',async()=>{
 const oldKeys=['pulse-web-dddddddddddddddd','batterypeek-web-0011223344556677'];
 const deleted=[];
 const handlers={},map=new Map(),scope='https://battery.test/';
 const bucket={match:async u=>map.get(u)?.clone(),put:async(u,r)=>map.set(u,r)};
 let online=true,skipped=0;
 const self={registration:{scope,update:async()=>{}},location:new URL(scope),clients:{claim:async()=>{}},skipWaiting:async()=>{skipped++;},addEventListener:(k,f)=>handlers[k]=f};
 runInNewContext(readFileSync('dist/sw.js','utf8'),{self,caches:{open:async()=>bucket,keys:async()=>[...oldKeys,'other-cache'],delete:async n=>deleted.push(n)},crypto,URL,Response,fetch:async u=>{
    assert.ok(online);
    // Static hosting redirects /index.html to / and the worker must reject redirects.
    assert.notEqual(u,scope+'index.html');
    return new Response(readFileSync('dist/'+(new URL(u).pathname.slice(1)||'index.html')));
 }});
 let job;const waitUntil=p=>job=p;
 handlers.install({waitUntil});await job;assert.equal(skipped,1);handlers.activate({waitUntil});await job;assert.deepEqual(deleted,oldKeys);
 const get=async path=>{job=null;handlers.fetch({request:new Request(scope+path),respondWith:waitUntil});return job;};
 online=false;
 assert.match(await (await get('')).text(),/BatteryPeek/);
 assert.match(await (await get('index.html')).text(),/BatteryPeek/);
 for(const f of ['data.json','app.js?x=1','download.zip','disconnect','sw.js'])assert.equal(await get(f),null);
 map.set(scope+'app.js',new Response('tampered'));assert.equal((await get('app.js')).status,503);
 online=true;assert.equal(await (await get('app.js')).text(),readFileSync('dist/app.js','utf8'));
});
test('ATK Web Serial is allowlisted and validates split frames, unsolicited frames and release',async()=>{
 const {SerialLink,serialFilters,serialProfile}=await import('../dist/serial.js');
 for(const info of serialFilters.filter(f=>f.usbVendorId===0x373b)){
   let channel;const requested=[];
   const port={getInfo:()=>info,readable:new ReadableStream({start(c){channel=c;}}),writable:new WritableStream({write(bytes){
    assert.equal(bytes.length,64);assert.equal(bytes[0],2);assert.equal(bytes[1],0);assert.ok(bytes.slice(3).every(n=>!n));
    requested.push(bytes[2]);
    channel.enqueue(frames([3,1,9,1,0]));
    const b=frames([3,0,bytes[2],0,bytes[2]===4?1:201]);channel.enqueue(b.slice(0,10));channel.enqueue(b.slice(10));
   }}),close(){this.done=true;}};
   const io=new SerialLink(port);
   assert.deepEqual(await serialProfile(port).read(io),level(73,true));assert.deepEqual(requested,[4,3]);
   assert.equal(port.readable.locked,false);assert.equal(port.writable.locked,false);
   io.stop();await new Promise(resolve=>setImmediate(resolve));assert.ok(port.done);
 }
 assert.throws(()=>new SerialLink({getInfo:()=>({usbVendorId:0x373b,usbProductId:0x1202})}));
});
test('generic six-step HID scale is never converted to a fictitious percentage',()=>{
 const report=mock(1,1);
 Object.assign(report.items[0],{logicalMinimum:0,logicalMaximum:6,usages:[0x60020]});
 const p=profile({vendorId:8,productId:2,collections:[{usagePage:1,usage:5,inputReports:[report]}]});
 const r=new Reading(p);r.update(p.input(Uint8Array.of(1,5)));assert.equal(r.level,null);assert.equal(r.bars,5);assert.equal(r.scale,6);
});
test('simultaneous identical receiver polls use a single transaction slot',async()=>{
 globalThis.document=new EventTarget();
 const m=new Monitor({},()=>{},()=>{});let release,calls=0;
 const start=()=>m.create({vendorId:85,productId:51,opened:true},{name:'test',kind:'mouse',read:()=>{calls++;return new Promise(resolve=>release=resolve);}},false);
 const a=start(),b=start(),pending=m.poll(a);await m.poll(b);assert.equal(calls,1);release(level(23));await pending;
 assert.equal(m.occupied.size,0);m.drop(a.device);m.drop(b.device);
});
test('invalid first message from another slot keeps the existing peripheral and its reading',()=>{
 const m=new Monitor({},()=>{},()=>{}),d={},s=m.create(d,{kind:'mouse',name:'Receiver'},false);
 m.emit(s,level(43,false));const original=s.rows.get(0);
 for(const msg of [{level:255},{level:34,charging:7},{bars:19,level:null},{level:2,measuredAt:0}]){
   m.emit(s,{...msg,slot:1});assert.equal(s.rows.size,1);assert.equal(s.rows.get(0),original);
 }
 assert.equal(original.level,43);m.drop(d);
});
test('a hidden tab defers authorized BLE retries until visible and cancels them on exit',t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const m=new Monitor({},()=>{},()=>{}),d={},calls=[];
 m.listening=true;m.attachBluetooth=(device,attempt)=>calls.push([device,attempt]);
 const was=document.hidden;
 try{
  document.hidden=true;m.retry(d,0);t.mock.timers.tick(3501);assert.equal(calls.length,0);
  document.hidden=false;m.resume();m.resume();assert.deepEqual(calls,[[d,1]]);
  document.hidden=true;m.retry(d,1);t.mock.timers.tick(12001);m.suspend();
  document.hidden=false;m.resume();assert.equal(calls.length,1);assert.equal(m.retries.size,0);
 }finally{document.hidden=was;}
});
test('a GATT read that fails before the disconnect event also schedules recovery',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const m=new Monitor({},()=>{},()=>{}),d={gatt:{connected:false}},calls=[];
 m.listening=true;m.attachBluetooth=(device,attempt)=>calls.push([device,attempt]);
 const s=m.create(d,{kind:'headset',name:'BT',read:async()=>{throw new DOMException('Lost','NetworkError')}},true);
 s.received=1;s.ownsConnection=true;
 await m.poll(s);assert.equal(m.sessions.size,0);
 t.mock.timers.tick(3501);assert.deepEqual(calls,[[d,1]]);
});
