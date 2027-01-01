import {test} from 'node:test';
import {getEventListeners} from 'node:events';
import assert from 'node:assert/strict';
import {Monitor,Reading} from '../dist/monitor.js';
import {level,profile} from '../dist/protocols.js';
import {Layout,Alerts} from '../dist/panel.js';
import {messages} from '../dist/text.js';
globalThis.document={hidden:false};
const noop=()=>{};
const bytes=(...a)=>Uint8Array.from(a);
const report=(reportId,n)=>({reportId,items:[{reportSize:8,reportCount:n}]});
function fake(v,p,page,u,id,n){
  return Object.assign(new EventTarget(),{vendorId:v,productId:p,productName:'Wireless',opened:true,open:async function(){this.opened=true;},close:async function(){this.opened=false;},collections:[{usagePage:page,usage:u,inputReports:[report(id,n)],outputReports:[report(id,n)],featureReports:[]}]});
}
test('100,000 session lifecycles with alternating radio and cable, no remaining listeners, locks, readers or timers',async()=>{
  const env=new Monitor({},noop,noop);
  const pair=[0x14a1,0x46a1].map(p=>fake(0x24ae,p,0xff00,2,7,18));
  for(let i=0;i<100000;i++){
    const d=pair[i%2];await env.attachHid(d,true);
    const s=env.sessions.get(d);
    s.link.receive({reportId:7,data:new DataView(bytes(64,0,0,0,0,0,i%2?2:1,73).buffer)});
    assert.equal(s.rows.get(0).level,73);
    assert.equal(s.rows.get(0).charging,i%2===1);
    env.drop(d);
    assert.equal(getEventListeners(d,'inputreport').length,0);
    assert.equal(d.opened,false);assert.equal(s.dead,true);
  }
  env.suspend();
  assert.equal(env.starting.size+env.leases.size+env.anchors.size+env.sessions.size,0);
});
test('Web Locks exclude another tab and release the receiver after disconnect',async()=>{
  const busy=new Set();
  const locks={async request(k,opts,callback){if(busy.has(k))return callback(null);busy.add(k);try{await callback({});}finally{busy.delete(k);}}};
  const e=[],a=new Monitor({locks},noop,noop),b=new Monitor({locks},noop,n=>e.push(n));
  const make=()=>fake(0x24ae,0x14a1,0xff00,2,7,18);
  const x=make(),y=make();await a.attachHid(x,true);await b.attachHid(y,true);
  assert.equal(b.sessions.size,0);assert.deepEqual(e,['busyTab']);a.drop(x);
  await Promise.resolve();await b.attachHid(y,true);assert.equal(b.sessions.size,1);b.drop(y);
  await Promise.resolve();assert.equal(busy.size,0);
});
test('standard battery percent with logical max 255 stays a percentage on Apple and Battery System, not 31%',()=>{
  for(const [vid,usage] of [[1,0x850064],[1,0x850065],[0x5ac,0x60020]]){
    const d=fake(vid,2,1,4,1,1);Object.assign(d.collections[0].inputReports[0].items[0],{logicalMinimum:0,logicalMaximum:255,usages:[usage]});
    const p=profile(d);
    assert.deepEqual(p.input(bytes(1,80)),level(80));assert.equal(p.input(bytes(1,255)),undefined);
    assert.deepEqual(p.input(bytes(1,0)),level(0));
  }
});
test('DS3 and Navigation reject invalid frames and do not invent a level for charging',()=>{
  for(const id of [0x268,0x42f]){
    const p=profile(fake(0x54c,id,1,5,1,48));const r=new Uint8Array(49);r[0]=1;
    r[30]=238;assert.deepEqual(p.input(r),{level:null,charging:true});
    r[30]=239;assert.deepEqual(p.input(r),level(100,false));
    r[30]=3;assert.equal(p.input(r).bars,2);
    r[1]=255;assert.equal(p.input(r),undefined);
  }
});
test('BlackShark valid RF down clears cached percentage until a link up, and ignores unknown levels',async()=>{
  for(const id of [0x577,0x57a,0xa55,0xa58]){
    const p=profile(fake(0x1532,id,0xff14,1,2,63));
    let sent;await p.init({send:r=>sent=r});assert.equal(sent[62],199);assert.equal(p.read,undefined);
    const r=new Uint8Array(64);r.set([2,2,96],0);
    const read=(a,b,c,n)=>{r.set([a,b,c,n],10);return p.input(r);};
    assert.deepEqual(read(33,1,1,37),level(37));
    assert.deepEqual(read(32,2,2,0),{off:true});
    assert.equal(read(33,1,1,85),undefined);
    read(32,2,2,1);read(42,0,0,1);assert.deepEqual(read(33,2,1,63),level(63,true));
    assert.equal(read(33,1,1,255).off,true);
  }
});
test('MCHOSE V9 Pro recognizes two collection layouts only with exact I/O sizes',async()=>{
  for(const page of [0xff90,0xff22]){
    const d=fake(0x291d,0x385d,page,1,85,63);const p=profile(d);
    const r=new Uint8Array(64);r.set([85,101,59,2]);assert.deepEqual(await p.read({ask:(b,f)=>f(r)}),level(59,false));
    d.collections[0].inputReports=[report(85,10)];assert.equal(profile(d),undefined);
  }
});
test('AULA cable freeze remains unknown until a new level is observed and confirmed',()=>{
  const p=profile(fake(0x3554,0xfa09,0xff02,2,19,19)),r=new Reading(p,10);
  const send=(n,chg,t)=>{const b=new Uint8Array(20);b.set([19,74,0,0,0,n,chg?16:1]);b[19]=b.reduce((s,v)=>s+v,0)&255;r.update(p.input(b),t);};
  send(65,false,100);send(65,true,200);assert.equal(r.level,null);send(70,true,300);
  assert.equal(r.state(400),'checking');send(70,true,11300);assert.equal(r.level,70);
});
test('power and source changes invalidate pending jumps, delayed clocks do not turn stale data into fresh',()=>{
  const row=new Reading({kind:'device',name:'Unit'},10);row.update(level(45),100);
  row.update({...level(72),via:'radio'},200);row.update({...level(72),via:'cable'},13200);assert.equal(row.level,null);assert.equal(row.state(13201),'checking');
  row.update({power:true},13300);assert.equal(row.pending,null);
  row.update(level(45),100000);assert.equal(row.state(2000),'stale');
});
test('runtime strings are complete in nine languages and the UI has no catalog of peripheral brands',()=>{
  for(const [key,row] of Object.entries(messages)){
    assert.equal(row.length,9,key);
    for(const v of row)assert.ok(v&&!/Razer|Rapoo|MCHOSE|SteelSeries|Logitech|Keychron|DualShock|8BitDo|Xbox|Nintendo|<|>/.test(v),key);
  }
});
test('per-user names are only persisted on opt-in, title escapes, no battery history',()=>{
  const storage=new Map();globalThis.localStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)};
  const layout=new Layout();const items=['Mouse','Headset'].map(name=>({r:{name,kind:'device',level:69}}));
  layout.arrange(items);assert.equal(storage.size,0);layout.update(items[1].id,'Audio\u202e',true);
  assert.equal(new Layout().arrange(items)[0].name,'Audio');assert.doesNotMatch([...storage.values()].join(''),/level|69/);
  layout.clear();assert.equal(new Layout().saved.size,0);
});
test('alerts distinguish full after charging, ignore repeated low warnings and estimates',()=>{
  let state='active';const r={level:9,state:()=>state};const a=new Alerts(),events=[];
  const poll=()=>a.check([{id:1,r,name:'Mouse'}],15,(n,k)=>events.push(k));
  poll();poll();assert.deepEqual(events,[]);r.level=21;poll();r.level=15;poll();r.level=98;state='charging';poll();r.level=100;state='charging';poll();state='full';poll();poll();
  state='active';r.level=10;r.estimate=true;poll();assert.deepEqual(events,['low','full']);
});
