// Virtual time & simulated fixtures. Run with node --expose-gc tests/endurance.mjs.
import {Monitor,Reading,HidLink} from '../dist/monitor.js';
import {mchose,level,profile} from '../dist/protocols.js';
import {getEventListeners} from 'node:events';
import {strict as assert} from 'node:assert';
import {existsSync,readdirSync,readFileSync} from 'node:fs';
globalThis.document=new EventTarget();globalThis.window=new EventTarget();
const measure=()=>{global.gc?.();return {heap:process.memoryUsage().heapUsed,rss:process.memoryUsage().rss,resources:process.getActiveResourcesInfo(),fds:existsSync('/proc/self/fd')?readdirSync('/proc/self/fd').length:null,threads:existsSync('/proc/self/status')?readFileSync('/proc/self/status','utf8').match(/Threads:\s*(\d+)/)[1]:null};};
const quiet=()=>{},m=new Monitor({},quiet,quiet);
const base={kind:'mouse',name:'Wireless',via:'cable',pair:'pair'};
const d=new EventTarget();d.collections=[];d.opened=false;
const start=measure();
for(let i=0;i<1000000;i++){
 const s=m.create(d,base,false);s.link=new HidLink(d,base,quiet);
 m.emit(s,level(i%101));m.drop(d,false,false);
 assert.equal(m.sessions.size,0);assert.equal(s.dead,true);
}
assert.equal(getEventListeners(d,'inputreport').length,0);
const after=measure();
let t=10;
const r=new Reading(base,1);
r.update(level(50,false),t);
for(let i=0;i<100000;i++){
 const x={...level(51-i%2,i%2===0),via:i%2?'cable':'radio'};
 r.update(x,t+=30000);assert.equal(r.level,x.level);assert.equal(r.via,x.via);assert.equal(r.charging,x.charging);
 const a=new Uint8Array(i%11);a.set([85,170,1,1,3,0,1,11,1,101].slice(0,a.length));assert.equal(mchose(a),undefined);
}
d.opened=true;const s=m.create(d,{...base,read:async()=>{throw Error('temporary')}},false);s.link={stop:quiet};
for(let i=0;i<10000;i++){
 s.last=0;await m.poll(s);assert.ok(!s.busy&&s.misses<=6);
 document.hidden=true;m.schedule(s,1);document.hidden=false;s.last=Date.now();m.resume();
 assert.ok(s.timer);s.rows.get(0).update(level(70),Date.now());assert.equal(s.rows.get(0).state(Date.now()+300000),'stale');
}
m.drop(d,false,false);
let opened=0;
const ch=new EventTarget();ch.properties={notify:true};ch.startNotifications=async()=>{};
const service={async getCharacteristic(n){return n===0x2a19?ch:null;}};
d.name='Soundcore P20i';d.gatt={async connect(){opened++;this.connected=true;return this;},disconnect(){this.connected=false;d.dispatchEvent(new Event('gattserverdisconnected'));},getPrimaryServices:async()=>[service]};
for(let i=0;i<10000;i++){
 await m.attachBluetooth(d);ch.value=new DataView(Uint8Array.of(80).buffer);ch.dispatchEvent(new Event('characteristicvaluechanged'));
 assert.equal(m.sessions.get(d).rows.get(1).level,80);d.gatt.disconnect();
 assert.equal(m.sessions.size,0);assert.equal(getEventListeners(ch,'characteristicvaluechanged').length,0);
}
assert.equal(opened,10000);
const tabs=new Monitor({},quiet,quiet);tabs.listen();
for(let i=0;i<10000;i++){
 document.hidden=true;document.dispatchEvent(new Event('visibilitychange'));
 document.hidden=false;document.dispatchEvent(new Event('visibilitychange'));
}
for(let i=0;i<10;i++){
 const dev={},s=tabs.create(dev,{...base,pair:null},false);
 for(let slot=1;slot<=6;slot++)tabs.emit(s,{...level(i+slot),slot});
 assert.equal(s.rows.size,6);
}
for(const dev of tabs.sessions.keys())tabs.drop(dev);
const hours=[];
for(let i=1;i<=24*3600;i++){
 const now=t+1000*i;
 if(i%30===0)r.update(level(50,false),now);
 assert.equal(r.state(now),'active');
 if([1,6,12,24].includes(i/3600))hours.push({virtualHours:i/3600,...measure()});
}
await new Promise(resolve=>setImmediate(resolve));
assert.equal(m.anchors.size,0);assert.equal(m.leases.size,0);assert.equal(m.starting.size,0);assert.equal(m.retries.size,0);
const end=measure();
assert.equal(end.resources.filter(x=>x==='Timeout').length,0);
console.log(JSON.stringify({start,after,hours,end,elapsedMs:Math.round(performance.now()),cpu:process.cpuUsage()}));
