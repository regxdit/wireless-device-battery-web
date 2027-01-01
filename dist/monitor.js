const isHidden=()=>document.hidden&&!globalThis.documentPictureInPicture?.window;
// Local, in-memory sessions only. No browser battery API, telemetry, server or device history.
import {serialFilters,serialProfile,SerialLink,isSerialOnly} from './serial.js';
import {profile,knowsDevice,collections,report,size,level} from './protocols.js';
export const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function view(v) {return new Uint8Array(v.buffer,v.byteOffset,v.byteLength);}
function bounded(promise,ms=5000) {
  let timer;
  return Promise.race([promise,new Promise((_,fail)=>{timer=setTimeout(()=>fail(new DOMException('Timeout','TimeoutError')),ms);})]).finally(()=>clearTimeout(timer));
}
export function kindOf(name) {
  if(/trackball|nape pro/i.test(name)) return 'trackball';
  if(/stylus|pencil|digital pen|surface pen/i.test(name)) return 'pen';
  if(/tablet|wacom|huion/i.test(name)) return 'tablet';
  if(/touchpad|trackpad/i.test(name)) return 'pad';
  if(/presenter|clicker|remote/i.test(name)) return 'remote';
  if(/keypad|numpad/i.test(name)) return 'numpad';
  if(/quest|vr headset|vive|oculus/i.test(name)) return 'vr';
  if(/dock|charging base/i.test(name)) return 'dock';
  if(/earbuds|airpods|soundcore p20i|galaxy buds|freebuds/i.test(name)) return 'buds';

  if(/speaker|jbl (?:flip|charge|go|xtreme)|motion boom|soundcore (?:motion|boost|flare)/i.test(name)) return 'speaker';
  if(/buds|head|ear|arctis|cloud|airpods|WH-|H[0-9]S|soundcore|nova |blackshark|fone/i.test(name)) return 'headset';
  if(/keyboard|keychron|teclado|blackwidow|huntsman|type|keys/i.test(name)) return 'keyboard';
  if(/mouse|mice|deathadder|basilisk|viper|naga|cobra|trackball|mx master/i.test(name)) return 'mouse';
  if(/controller|gamepad|joystick|xbox|game.?sir|dualsense|dualshock|joy.con|8bitdo|flydigi/i.test(name)) return 'gamepad';
  if(/microphone|wireless mic/i.test(name)) return 'microphone';
  return 'device';
}

// A burst of identical packets is one observation. Hold abrupt changes until a later sample.
export class Reading {
  constructor(profile,now=Date.now()) {
    this.created=now; this.source=profile.driver||profile.via;this.quality='unknown';
    this.name=profile.name;
    this.kind=profile.kind==='device'?kindOf(this.name):profile.kind;
    this.via=profile.via;
    this.delay=profile.confirmFirst?900:0;
    this.maxAge=profile.maxAge??Math.max(120000,(profile.interval||0)*2.2);
    this.level=null; this.pending=null; this.at=0; this.charging=null;
  }
  update(x,t=Date.now()) {
    const tick=arguments.length>1?t:performance.now();
    if(!x||typeof x!=='object'||!Number.isFinite(t))return false;
    if(x.sequence!=null&&(!Number.isSafeInteger(x.sequence)||x.sequence<0||
      x.modulus!=null&&(!Number.isSafeInteger(x.modulus)||x.modulus<2||x.sequence>=x.modulus)))return false;
    if(x.powerAt!=null&&(!Number.isFinite(x.powerAt)||x.powerAt>t||t-x.powerAt>this.maxAge))return false;
    if(x.estimate!=null&&typeof x.estimate!=='boolean'||x.external!=null&&typeof x.external!=='boolean'||
      x.full!=null&&typeof x.full!=='boolean'||x.full&&x.level!==100)return false;
    // Only the live clock can start a new epoch. An explicit timestamp is a
    // sample timestamp and cannot rewind confirmation or refresh stale data.
    if(!('power' in x)&&arguments.length===1&&t+5000<(this.receivedAt??this.created)&&
      x.measuredAt==null&&(x.off||Number.isInteger(x.level)&&x.level>=0&&x.level<=100||Number.isInteger(x.bars))){
      if(this.level!=null)this.anchor={n:this.level,until:t+45000};
      this.created=t;this.at=0;this.powerAt=this.external=this.charged=null;this.pending=this.level=this.bars=this.parts=this.charging=null;
      this.sequence=this.lastMeasurement=this.receivedAt=undefined;
    }
    if(t<this.created||t<this.receivedAt)return false;
    const changedLink=x.via&&x.via!==this.via;
    if(x.measuredAt!=null&&(!Number.isFinite(x.measuredAt)||x.measuredAt>t+1000||x.measuredAt<this.created||
      t-x.measuredAt>this.maxAge||!changedLink&&x.measuredAt<=this.lastMeasurement)) return false;
    if(!changedLink&&x.sequence!=null&&this.sequence!=null){
      if(x.sequence===this.sequence)return false;
      if(x.modulus>1){
        const step=(x.sequence-this.sequence+x.modulus)%x.modulus;
        if(step<=0||step>=x.modulus/2)return false;
      }
    }
    if(this.pending&&t-this.pending.time>this.maxAge)this.pending=null;
    if(x.off) {
      this.receivedAt=t;this.quality='unknown';this.sequence=null;this.lastMeasurement=undefined;
      this.off=true;this.raw=this.resolution=null;this.powerAt=this.external=this.charged=null;
      this.level=this.at=this.pending=this.charging=this.anchor=this.bars=this.parts=this.detail=null;this.estimate=false;
      return;
    }
    if('power' in x) {
      if(this.off||![null,true,false].includes(x.power))return false;
      if(this.charging!==x.power)this.pending=null;
      this.charging=x.power;this.powerAt=t;
      if(x.power)this.charged=false;
      if(this.level===null&&this.bars==null&&!x.power)this.at=0;
      return;
    }
    if(x.parts!=null&&(!Array.isArray(x.parts)||x.parts.length!==4||
      !x.parts.every(v=>v===null||Number.isInteger(v)&&v>=0&&v<=100)))return false;
    if(x.charging!=null&&typeof x.charging!=='boolean')return false;
    if(x.level!==null&&(!Number.isInteger(x.level)||x.level<0||x.level>100)) return false;
    const max=x.scale??4;
    const bars=Number.isInteger(x.bars)&&x.bars>=0&&Number.isInteger(max)&&max>0&&max<=16&&x.bars<=max;
    if(x.bars!=null&&(!bars||x.level!==null)||x.level===null&&!x.charging&&!x.external&&!bars)return false;
    this.sequence=x.sequence;
    this.receivedAt=t;
    if(changedLink||x.measuredAt!=null)this.lastMeasurement=x.measuredAt;
    const switched=changedLink;
    if(switched){this.powerAt=this.external=this.charged=null;this.pending=null;}
    if(x.charging==null&&this.powerAt!=null&&t-this.powerAt<=this.maxAge&&this.charging!=null)
      x={...x,charging:this.charging};
    else if(x.charging!=null)this.powerAt=x.powerAt??t;
    if(switched) {
      if(this.level!=null)this.anchor={n:this.level,until:t+45000};
      this.detail=this.scale=this.estimate=null;
      this.pending=this.level=this.at=this.charging=this.bars=this.parts=null;
    }
    this.off=false;
    if(x.name) this.name=x.name;
    if(x.via) this.via=x.via;
    if(x.kind) this.kind=x.kind==='device'?kindOf(this.name):x.kind;
    const delta=x.level-this.level;
    let verify=0;
    if(!this.at) {
      verify=this.delay;
      // Never display the old transport's percentage. Use it only as a short-lived check.
      if(this.anchor&&t<this.anchor.until&&(this.anchor.untilTick==null||tick<this.anchor.untilTick)&&x.level!=null&&Math.abs(x.level-this.anchor.n)>=3) verify=10000;
    }
    else if(this.level===null&&x.level!==null&&this.charging&&x.charging) verify=10000;
    else if(this.level!==null&&x.level!==null) {
      if(Math.abs(delta)>=8||delta>=3||delta>0&&!x.charging||delta>0&&t-this.changed<12000) verify=10000;
      if(x.estimate&&delta>0&&x.charging) verify=20000;
    }
    if(this.at&&this.level!=null&&x.level!=null&&!!x.estimate!==!!this.estimate&&delta!==0)verify=Math.max(verify,10000);
    // Once verification starts, crossing an unrelated time threshold cannot waive it.
    if(this.pending&&x.level!=null&&x.level!==this.level)
      verify=Math.max(verify,this.pending.verify??0);
    if(verify) {
      const q=this.pending;
      // A gauge may continue moving while being confirmed. Permit a small
      // consistent drift, never an unbounded series of climbing reports.
      const near=q&&x.level!=null&&q.level!=null&&Math.abs(q.level-x.level)<=1&&
        Math.sign(q.level-(this.level??this.anchor?.n??q.level))===Math.sign(x.level-(this.level??this.anchor?.n??q.level));
      if(!q||q.level!==x.level&&!near||q.bars!==x.bars||q.scale!==x.scale||q.charging!==x.charging||q.via!==x.via||q.estimate!==x.estimate||t<q.time||t-q.time>this.maxAge) {
        this.pending={...x,time:t,tick,verify};this.quality='checking';
        return;
      }
      const minGap=q.level===x.level?verify:Math.max(30000,verify);
      if(t-q.time<minGap||tick-q.tick<minGap||
        x.measuredAt!=null&&q.measuredAt!=null&&x.measuredAt-q.measuredAt<minGap)return;
    }
    if(x.level!==this.level) this.changed=t;
    this.pending=null;
    this.anchor=null;
    this.bars=bars?x.bars:null;this.scale=bars?max:undefined;
    this.detail=bars?x.detail:undefined;
    this.parts=x.parts?.slice()??null;
    this.level=x.level;
    this.charging=x.charging;
    this.external=x.external??null;
    this.charged=x.full??null;
    this.estimate=x.estimate;
    this.at=x.measuredAt??t;
    this.quality=bars?'bars':x.estimate?'estimated':x.level==null?'power':'reported';
    this.raw=x.raw??(bars?x.bars:x.level);
    this.resolution=bars?max:x.resolution??(x.estimate?null:100);
    this.confirmedAt=t;
    return true;
  }
  state(now=Date.now()) {
    if(this.anchor&&this.anchor.until<now) this.anchor=null;
    if(this.pending&&(now-this.pending.time>this.maxAge||now+5000<this.pending.time))this.pending=null;
    if(this.off) return 'sleep';
    if(this.powerAt!=null&&now-this.powerAt>this.maxAge)this.charging=this.powerAt=null;
    if(this.at&&(now-this.at>this.maxAge||now<this.at-5000)) return 'stale';
    if(this.pending&&now-this.pending.time<=this.maxAge) return 'checking';
    if(!this.at) return now-this.created>25000?'silent':'waiting';
    return this.charging?'charging':!this.estimate&&(this.charged||this.level===100)?'full':'active';
  }
}

export class HidLink {
  constructor(device,reader,emit) {
    this.device=device; this.emit=emit; this.reader=reader;
    this.cs=collections(device.collections);
    this.listener=e=>this.receive(e);
    device.addEventListener('inputreport',this.listener);
  }
  receive({reportId:id,data}) {
    if(this.closed||data.byteLength>4096) return;
    const {ids,input,throttle,batteryKey}=this.reader;
    const accepts=input&&ids?.includes(id);
    if(!accepts&&!this.pending) return;
    const last=this.lastById?.get(id);
    // Compare only battery fields. Never retain an input packet or controls.
    const key=accepts&&batteryKey?batteryKey(id,data):undefined;
    const limited=throttle&&last!=null&&performance.now()-last<throttle&&
      (!batteryKey||key!==undefined&&key===this.keys?.get(id));
    if(limited&&!this.pending) return;
    let frame=view(data);
    if(id) {const raw=new Uint8Array(frame.length+1);raw[0]=id;raw.set(frame,1);frame=raw;}
    const tx=this.pending;
    if(tx&&(!this.reader.replyIds||this.reader.replyIds.includes(id))) {
      let result;try{result=tx.parse(frame);}catch{return;}
      if(result!==undefined) {tx.finish(result);return;}
    }
    if(tx&&this.reader.transactionOnly)return;
    if(accepts&&!limited) {
      let x;try{x=input(frame);}catch{return;}
      if(x) {
        if(batteryKey)(this.keys??=new Map()).set(id,key);
        if(throttle)(this.lastById??=new Map()).set(id,performance.now());
        if(tx?.preferDirect&&!tx.sent&&!x.off) tx.fallback=x;
        else if(tx?.preferDirect)tx.finish(x);
        else this.emit(x);
      }
    }
  }
  check() {if(this.closed||!this.device.opened) throw new DOMException('Closed','AbortError');}
  length(type,id) {
    if(this.reader.collection){
      const r=report(this.reader.collection,type,id);
      if(!r)return 0;
      const bytes=size(r);
      if(bytes===0&&type==='output'&&this.reader.outputSize)return 0;
      if(!Number.isSafeInteger(bytes)||bytes<=0)throw new RangeError('Ambiguous HID report');
      return bytes;
    }
    let n;
    for(const c of this.cs){
      const r=report(c,type,id);
      if(!r)continue;
      const bytes=size(r);
      if(!Number.isSafeInteger(bytes)||bytes<=0||(n!=null&&n!==bytes))throw new RangeError('Ambiguous HID report');
      n=bytes;
    }
    return n??0;
  }
  packet(type,id,data,fallback=0) {
    this.check();
    const length=this.length(type,id)||fallback||(type==='output'?this.reader.outputSize||0:0);
    if(!length||length<data.length||length>512) throw new RangeError('Unexpected report size');
    const packet=new Uint8Array(length);
    packet.set(data);
    return packet;
  }
  async send([id,...data]) {
    const packet=this.packet('output',id,data);
    await bounded(this.device.sendReport(id,packet));
  }
  askFeature(frame,parse) {return this.ask(frame,parse,1000,false,true);}
  async ask([id,...data],parse,timeout=1000,preferDirect=false,feature=false) {
    if(this.pending) throw Error('Concurrent query');
    const packet=this.packet(feature?'feature':'output',id,data);
    const txn={parse,preferDirect};
    const response=new Promise(resolve=>{
      const timer=setTimeout(()=>txn.finish(txn.fallback),timeout);
      txn.finish=x=>{clearTimeout(timer);if(this.pending===txn) this.pending=null;resolve(x);};
      this.pending=txn;
    });
    try {
      try {
        await bounded(feature?this.device.sendFeatureReport(id,packet):this.device.sendReport(id,packet));
      } catch(err) {
        let sent=false;
        if(!feature&&id&&this.reader.tryUnnumbered) {
          if(this.reader.outputSize&&packet.length>this.reader.outputSize&&data.length<=this.reader.outputSize) {
            try {await bounded(this.device.sendReport(id,packet.subarray(0,this.reader.outputSize)));sent=true;} catch {}
          }
          if(!sent&&!this.length('output',id)) {
            const altLen=this.length('output',0)||(this.reader.outputSize?this.reader.outputSize+1:0);
            if(altLen>=data.length+1&&altLen<=512) {
              const alt=new Uint8Array(altLen);alt[0]=id;alt.set(data,1);
              await bounded(this.device.sendReport(0,alt));sent=true;
            }
          }
        }
        if(!sent) throw err;
      }
      txn.sent=true;return await response;
    } finally {txn.finish();}
  }
  async get(id) {
    this.check();
    const len=this.length('feature',id);
    if(!len||len>512) throw new RangeError('Unexpected feature');
    const r=view(await bounded(this.device.receiveFeatureReport(id)));
    if(r.length===len+1&&r[0]===id) return r.subarray(1);
    if(r.length!==len) throw new RangeError('Unexpected feature size');
    return r;
  }
  set(id,data,len) {return bounded(this.device.sendFeatureReport(id,this.packet('feature',id,data,len)));}
  async pause(ms) {await wait(ms);this.check();}
  stop(close=true) {
    this.closed=true;this.pending?.finish();
    this.device.removeEventListener('inputreport',this.listener);
    if(close&&this.device.opened) this.device.close().catch(()=>{});
  }
}

// Bluetooth Battery Service 1.1, Battery Level Status (0x2BED).
export function batteryStatus(v) {
  if(!v||v.byteLength<3||typeof v.getUint8!=='function') return;
  const flags=v.getUint8(0),state=v.getUint16(1,true);
  const pos=3+(flags&1?2:0);
  if(state&0x8000||flags&248||v.byteLength!==pos+(flags&2?1:0)+(flags&4?1:0)) return;
  if(!(state&1)) return {off:true};
  const charge=state>>5&3, fault=state>>12&7;
  const charging=charge&&!fault?charge===1:null;
  const wired=(state>>1&3)===1||(state>>3&3)===1;
  if(flags&2) {
    const out=level(v.getUint8(pos),charging);
    if(out&&wired&&!charging) out.external=true;
    return out;
  }
  return wired&&charging==null?{level:null,charging:null,external:true}:{power:charging};
}
async function cyclone(s,gatt,emit) {
  if(!/^gamesir[- ]cyclone/i.test(s.device.name||'')) return false;
  const service=await bounded(gatt.getPrimaryService(0x8650));
  const ch=await bounded(service.getCharacteristic(0x865f));
  if(s.dead||!ch.properties.notify||!(ch.properties.write||ch.properties.writeWithoutResponse)) return false;
  const listen=e=>{
    if(s.dead) return;
    const b=view(e.target.value);
    if(b.length!==19&&(b.length!==20||b[0]!==201)) return;
    const value=b.at(-1);
    if(value===255) emit({level:null,charging:true});
    else if(value<=100) emit(level(value,false));
  };
  ch.addEventListener('characteristicvaluechanged',listen);
  s.cleanup.push(()=>ch.removeEventListener('characteristicvaluechanged',listen));
  await bounded(ch.startNotifications());
  s.reader.read=async()=>{
    if(s.dead) return;
    const cmd=new Uint8Array([1,1]);
    await bounded(ch.properties.writeWithoutResponse?ch.writeValueWithoutResponse(cmd):ch.writeValueWithResponse(cmd));
  };
  return true;
}
// Only the selected speaker and its documented information channel. Never use the
// Bluetooth address returned in other messages, or open a generic serial service.
const speakerUUID=i=>'65786365-6c70-6f69-6e74-2e636f6d000'+i;
async function flip(s,gatt,emit){
  if(!/\bjbl[ -]+flip[ -]*7\b/i.test(s.device.name||'')||!gatt.getPrimaryService)return false;
  const service=await bounded(gatt.getPrimaryService(speakerUUID(0)));
  const out=await bounded(service.getCharacteristic(speakerUUID(2)));
  const input=await bounded(service.getCharacteristic(speakerUUID(1)));
  if(s.dead||!(out.properties.write||out.properties.writeWithoutResponse)||!input.properties.notify)return false;
  let buffer=[],match=false,reading,until=0;
  const receive=e=>{
    if(s.dead||performance.now()>until||!e.target.value?.byteLength||e.target.value.byteLength>512)return;
    buffer.push(...view(e.target.value));
    if(buffer.length>768){buffer=[];return;}
    while(buffer.length>=3){
      if(buffer[0]!==170){buffer.shift();continue;}
      const long=buffer[1]===146||buffer[1]>=150&&buffer[1]<=153;
      if(long&&buffer.length<4)return;
      const length=long?4+256*buffer[2]+buffer[3]:3+buffer[2];
      if(length>512){buffer=[];return;}
      if(buffer.length<length)return;
      const msg=buffer.splice(0,length);
      if(msg[1]!==18||msg[3]!==0)continue;
      if(msg[4]===66&&length===7)match=msg[5]===33&&msg[6]===7;
      if(msg[4]===68&&length===6)reading=level(msg[5]&127,!!(msg[5]&128));
      if(match&&reading){until=0;buffer=[];emit(reading);return;}
    }
  };
  input.addEventListener('characteristicvaluechanged',receive);
  s.cleanup.push(()=>input.removeEventListener('characteristicvaluechanged',receive));
  await bounded(input.startNotifications());
  s.reader.kind='speaker';s.reader.driver='flip7';
  s.reader.read=async()=>{
    if(s.dead)return;
    match=false;reading=null;buffer=[];until=performance.now()+3000;
    const request=Uint8Array.of(170,17,0);
    await bounded(out.properties.write?out.writeValueWithResponse(request):out.writeValueWithoutResponse(request));
  };
  return true;
}
async function prepareBluetooth(s,emit) {
  const device=s.device;
  const check=()=>{if(s.dead) throw new DOMException('Closed','AbortError');};
  const opening=device.gatt.connect();
  opening.then(g=>{if(s.dead&&!s.current()) g.disconnect();},()=>{});
  const gatt=await bounded(opening,15000);
  check();
  let services=[],denied=false;
  try {
    services=typeof gatt.getPrimaryServices==='function'?await bounded(gatt.getPrimaryServices(0x180f)):[await bounded(gatt.getPrimaryService(0x180f))];
  } catch(e) {if(e.name!=='NotFoundError') throw e;}
  const sanitizeLabel=raw=>String(raw||'').replace(/[\u0000-\u001f\u007f-\u009f\u061c\u200b\u200e\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g,'').trim().slice(0,28);
  // Optionally resolve generic BLE names via read-only Device Information (Model 0x2A24 / Manufacturer 0x2A29 only — never Serial 0x2A25).
  if(services.length&&/^(?:bluetooth le|ble device|wireless (?:device|mouse|keyboard|headset)|hid|peripheral)?$/i.test((s.reader.name||'').trim())){
    try{
      const dis=await bounded(gatt.getPrimaryService(0x180a),1200);
      const readStr=async u=>{
        try{
          const ch=await bounded(dis.getCharacteristic(u),1000);
          if(!ch?.properties?.read)return '';
          return sanitizeLabel(new TextDecoder('utf-8',{fatal:false}).decode(view(await bounded(ch.readValue(),1000))));
        }catch{return '';}
      };
      const model=await readStr(0x2a24),mfg=await readStr(0x2a29);
      const resolved=model?(mfg&&!model.toLowerCase().includes(mfg.toLowerCase())?mfg+' '+model:model):mfg;
      if(resolved)s.reader.name=resolved.slice(0,64);
    }catch{}
  }
  const parts=[];
  async function optional(service,uuid) {
    try {check();return await bounded(service.getCharacteristic(uuid),2500);}
    catch(e){
      check();
      if(['SecurityError','NotAllowedError'].includes(e.name))denied=true;
      if(!gatt.connected)throw e;
      return null;
    }
  }
  for(const [index,service] of services.slice(0,8).entries()) {
    check();
    const battery=await optional(service,0x2a19);
    const status=await optional(service,0x2bed);
    if(!battery&&!status) continue;
    const power=await optional(service,0x2a1a);
    const slot=index+1;
    let charging=null,absent=false,statusTime=-Infinity,levelVersion=0,powerVersion=0,powerTime=-Infinity,powerAt;
    let descriptor,userDesc='';
    if(services.length>1&&battery?.getDescriptor){
      try{
        const format=await bounded(battery.getDescriptor(0x2904),1500);
        const v=await bounded(format.readValue(),1500);
        if(v.byteLength===7&&v.getUint8(4)===1)descriptor=v.getUint16(5,true);
      }catch{}
      try{
        const desc=await bounded(battery.getDescriptor(0x2901),1500);
        const v=await bounded(desc.readValue(),1500);
        userDesc=sanitizeLabel(new TextDecoder('utf-8',{fatal:false}).decode(view(v)));
      }catch{}
    }
    const name=s.reader.name+(services.length>1?' · '+(userDesc||slot):'');
    const publish=x=>emit({...x,name,slot,component:descriptor});
    function publishLevel(n,now){
      const age=s.readable?132000:300000;
      if(powerAt!=null&&Date.now()>=powerAt&&Date.now()-powerAt<=age&&now-powerTime<=age)
        publish({...level(n,charging),powerAt});
      else publish(level(n));
    }
    // Protect each field separately when notifications overlap GATT reads.
    function accept(ch,v,oldLevel=levelVersion,oldPower=powerVersion) {
      if(s.dead||!v||typeof v.getUint8!=='function') return;
      const now=performance.now();
      if(ch===status) {
        const x=batteryStatus(v);
        if(!x)return;
        if(oldLevel!==levelVersion&&(x.off||absent))return;
        if(oldLevel===levelVersion&&v.getUint8(0)&1)descriptor=v.getUint16(3,true);
        if(x.off){
          if(oldLevel!==levelVersion)return;
          levelVersion++;powerVersion++;charging=null;powerAt=undefined;absent=true;publish(x);return;
        }
        if(oldLevel===levelVersion)absent=false;
        const current=x.charging??x.power;
        if(current!=null&&oldPower===powerVersion){
          charging=current;powerAt=Date.now();powerTime=now;powerVersion++;publish({power:charging});
        }
        if(x.level!=null&&oldLevel===levelVersion){
          statusTime=now;levelVersion++;publishLevel(x.level,now);
        }
      }else if(v.byteLength===1){
        const value=v.getUint8(0);
        if(ch===power) {
          if(oldPower!==powerVersion||now-statusTime<5000)return;
          const present=value&3,discharging=(value>>2)&3,state=(value>>4)&3;
          if(present===2){levelVersion++;powerVersion++;charging=null;powerAt=undefined;absent=true;publish({off:true});return;}
          if(state<2||state===3&&discharging===3)return;
          charging=state===3;powerVersion++;powerAt=Date.now();powerTime=now;publish({power:charging});
        }else if(value<=100&&!absent&&oldLevel===levelVersion&&now-statusTime>2000){
          levelVersion++;publishLevel(value,now);
        }
      }
    }
    const readable=[];

    let channel=false;
    for(const ch of [...new Set([power,status,battery].filter(Boolean))]) {
      check();
      if(ch.properties.read) {readable.push(ch);if(ch!==power) channel=true;}
      if(ch.properties.notify||ch.properties.indicate) {
        const listener=e=>accept(ch,e.target.value);
        ch.addEventListener('characteristicvaluechanged',listener);
        s.cleanup.push(()=>ch.removeEventListener('characteristicvaluechanged',listener));
        try {
          await bounded(ch.startNotifications());
          if(ch!==power) channel=true;
        } catch(e) {
          ch.removeEventListener('characteristicvaluechanged',listener);
          if(['SecurityError','NotAllowedError'].includes(e.name))denied=true;
          if(!gatt.connected)throw e;
        }
      }
    }
    if(!channel) continue;
    if(readable.length)s.readable=true;
    parts.push(async ()=>{
      for(const ch of readable) {
        check();
        const beforeLevel=levelVersion,beforePower=powerVersion;
        try {
          const value=await bounded(ch.readValue());
          // Notifications and read completions can reach JS in different orders.
          accept(ch,value,beforeLevel,beforePower);
        }catch(e){if(!gatt.connected)throw e;}
      }
    });
  }
  if(!parts.length) {
    if(await cyclone(s,gatt,emit)||await flip(s,gatt,emit)) return;
    if(denied) throw new DOMException('Permission denied','NotAllowedError');
    throw new DOMException('Battery Service','NotFoundError');
  }
  if(s.readable) s.reader.read=async()=>{for(const read of parts) await read();};
}

export class Monitor {
  epoch=0;
  sessions=new Map();
  occupied=new Set();
  ignored=new WeakSet();
  starting=new Map();
  anchors=new Map();
  lastActive=Date.now();
  noticeOwner=null;
  constructor(env,changed,notice) {
    this.env=env; this.changed=changed; this.notice=notice;
  }
  notify(key,owner=null,action=null,pairs=null,exclude=null){
    this.noticeKey=key||null;
    this.noticeOwner=key?owner:null;
    this.noticePairs=key==='otherInterface'&&pairs?.size?pairs:null;
    this.noticeExclude=key==='otherInterface'&&exclude?.length?exclude:null;
    this.noticeAt=key?Date.now():0;
    if(action)this.notice(key,action);
    else this.notice(key);
  }
  clearNotice(owner){
    if(!owner)return;
    const pair=owner.device?.vendorId!=null?owner.device.vendorId+':'+owner.device.productId:null;
    const match=this.noticeOwner===owner||
      (this.noticeKey==='otherInterface'&&pair&&this.noticePairs?.has(pair))||
      (this.noticeKey==='lost'&&owner.created>=this.noticeAt);
    if(match){
      this.noticeKey=null;this.noticeOwner=null;this.noticePairs=null;this.noticeExclude=null;this.notice();
    }
  }
  // The browser manages lock lifetime. Do not persist serial numbers or BLE addresses.
  leases=new Map();
  async acquire(d,bluetooth=false) {
    if(!this.env.locks?.request) return ()=>{};
    const key=bluetooth?'ble-'+d.id:'hid-'+d.vendorId+'-'+d.productId;
    let lease=this.leases.get(key);
    if(!lease) {
      lease={count:0};
      this.leases.set(key,lease);
      lease.available=new Promise(resolve=>{
        const hold=new Promise(release=>lease.release=release);
        this.env.locks.request('pulse-'+key,{ifAvailable:true},lock=>{
          resolve(!!lock);
          if(lock) return hold;
        }).catch(()=>resolve(false));
      });
    }
    lease.count++;
    let released=false;
    const free=()=>{
      if(released) return;
      released=true;
      if(--lease.count===0){lease.release();this.leases.delete(key);}
    };
    if(!await lease.available){free();this.notice('busyTab');return;}
    return free;
  }
  listen() {
    if(this.listening)return;
    this.listening=true;
    const hid=this.env.hid;
    hid?.addEventListener('connect',e=>this.attachHid(e.device,false));
    hid?.addEventListener('disconnect',e=>this.drop(e.device));
    document.addEventListener('visibilitychange',()=>{
      if(!isHidden()) this.resume();
      else for(const s of this.sessions.values()) clearTimeout(s.timer);
    });
    const active=()=>{this.lastActive=Date.now();};
    document.addEventListener('pointerdown',active,{passive:true});
    document.addEventListener('keydown',active);
    window.addEventListener('pagehide',()=>this.suspend());
    window.addEventListener('pageshow',e=>{
      if(!e.persisted)return;
      this.suspended=false;
      // A restored page may still display the cards from before pagehide.
      this.changed();
      this.restore();
    });
    return this.restore();
  }
  suspend() {
    this.epoch++;this.suspended=true;
    this.paused=[...this.sessions.values()].filter(s=>s.serial||s.bt).map(({device,bt})=>({device,bt}));
    this.cancelRetries();
    for(const token of this.starting.values())token.link?.stop(false);
    this.starting.clear();
    for(const d of this.sessions.keys()) this.drop(d,false,false);
    this.anchors.clear();clearTimeout(this.purge);
  }
  async restore() {
    if(this.suspended)return;
    const epoch=this.epoch;
    try {
      const devices=await this.env.hid?.getDevices?.()||[];
      if(epoch===this.epoch)for(const d of devices)this.attachHid(d,false);
    } catch { /* The picker explains unavailable access. */ }
    if(epoch!==this.epoch)return;
    const previous=this.paused;
    this.paused=null;
    if(previous)await Promise.allSettled(previous.map(async ({device,bt})=>{
      if(this.ignored.has(device))return;
      try{
        const allowed=await (bt?this.env.bluetooth?.getDevices?.():this.env.serial?.getPorts?.());
        if(epoch!==this.epoch||this.suspended)return;
        const handle=allowed?.find(d=>d===device||(bt&&device.id&&device.id===d.id));
        if(!handle){this.notice('lost');return;}
        if(bt)await this.attachBluetooth(handle);
        else await this.chooseSerial(handle);
      }catch{this.notice('lost');}
    }));
  }
  async chooseSerial(approved){
    if(this.suspended)return;
    const epoch=this.epoch;
    try{
      if(epoch!==this.epoch)return;
      const port=approved||await this.env.serial.requestPort({filters:serialFilters});
      if(epoch!==this.epoch||this.suspended||this.sessions.has(port)||this.starting.has(port))return;
      const profile=serialProfile(port);
      if(!profile){this.notice('unsupported');return;}
      const id={};this.starting.set(port,id);
      try{
        const opening=port.open({baudRate:9600,dataBits:8,stopBits:1,parity:'none',flowControl:'none',bufferSize:256});
        opening.then(()=>{if(!this.starting.has(port)&&!this.sessions.has(port))port.close().catch(()=>{});},()=>{});
        await bounded(opening,6000);
        if(this.starting.get(port)!==id||this.suspended){await port.close();return;}
        const link=new SerialLink(port);
        const s=this.create(port,profile,false);s.serial=true;s.link=link;
        const lost=()=>{if(!s.dead){this.drop(port);this.notify('lost');}};
        port.addEventListener('disconnect',lost);
        s.cleanup.push(()=>port.removeEventListener('disconnect',lost));
        this.poll(s);
      }finally{if(this.starting.get(port)===id)this.starting.delete(port);}
    }catch(e){if(!['AbortError','NotFoundError'].includes(e.name))this.notice(['SecurityError','NotAllowedError'].includes(e.name)?'blocked':'access');}
  }
  async choose(type,retry=false) {
    if(this.suspended)return;
    const epoch=this.epoch;
    const pickPreferred=devs=>{
      const entries=devs.map(d=>[d,profile(d)]).filter(([,p])=>p);
      const best=new Map();
      for(const [d,p] of entries){
        const k=d.vendorId+':'+d.productId,score=p.prefer||0;
        if((best.get(k)??-1)<score)best.set(k,score);
      }
      return entries.filter(([d,p])=>(p.prefer||0)===best.get(d.vendorId+':'+d.productId)).map(([d])=>d);
    };
    try {
      if(type==='usb') {
        // The same chooser handles receivers, wired devices and paired controllers.
        const opts={filters:[]};
        if(retry&&this.noticeExclude?.length) opts.exclusionFilters=this.noticeExclude;
        this.noticeExclude=null;
        const list=await this.env.hid.requestDevice(opts);
        if(epoch!==this.epoch||this.suspended||!list.length)return;
        if(list.some(d=>isSerialOnly(d.vendorId,d.productId))&&!list.some(d=>profile(d))) {
          this.notify('serialRoute',null,typeof this.env.serial?.requestPort==='function'?'serial':null);
          return;
        }
        const usable=pickPreferred(list);
        if(!usable.length) {
          const knownPicked=list.filter(d=>knowsDevice(d.vendorId,d.productId));
          if(knownPicked.length) {
            const liveSiblings=[...this.sessions.values()].filter(s=>!s.bt&&!s.serial&&
              knownPicked.some(k=>k.vendorId===s.device.vendorId&&k.productId===s.device.productId));
            if(liveSiblings.length===1) {
              const s=liveSiblings[0];
              if(this.isHiddenSession?.(s)){this.notify('hiddenDevice',s.device,'unhide');return;}
              if(s.reader.read)this.poll(s,true);
              return;
            }
            try {
              const allowed=await this.env.hid?.getDevices?.()||[];
              const siblings=pickPreferred(allowed.filter(sib=>!this.sessions.has(sib)&&!this.starting.has(sib)&&
                knownPicked.some(k=>k.vendorId===sib.vendorId&&k.productId===sib.productId)));
              if(siblings.length===1) {
                this.ignored.delete(siblings[0]);
                await this.attachHid(siblings[0],true);
                return;
              }
            } catch {}
            const pairs=new Set(knownPicked.map(k=>k.vendorId+':'+k.productId));
            const seen=new Set(),exclude=[];
            for(const k of knownPicked) {
              for(const c of k.collections||[]) {
                if(!Number.isInteger(c.usagePage)||c.usagePage<=0)continue;
                const key=k.vendorId+':'+k.productId+':'+c.usagePage+':'+(c.usage??'');
                if(seen.has(key)||exclude.length>=8)continue;
                seen.add(key);
                const f={vendorId:k.vendorId,productId:k.productId,usagePage:c.usagePage};
                if(Number.isInteger(c.usage)&&c.usage>=0)f.usage=c.usage;
                exclude.push(f);
              }
            }
            this.notify('otherInterface',null,'usb',pairs,exclude);
            return;
          }
          const hasCollections=list.some(d=>d.collections?.length);
          const bleAction=typeof this.env.bluetooth?.requestDevice==='function'?'bluetooth':null;
          this.notify(hasCollections?'unsupported':'detected',null,bleAction);
          return;
        }
        const hiddenLive=usable.find(d=>{const s=this.sessions.get(d);return s&&this.isHiddenSession?.(s);});
        if(hiddenLive&&usable.every(d=>this.sessions.has(d))) {
          this.notify('hiddenDevice',hiddenLive,'unhide');
          return;
        }
        await Promise.allSettled(usable.map(d=>{this.ignored.delete(d);return this.attachHid(d,true);}));
      } else if(type==='bluetooth') {
        const d=await this.env.bluetooth.requestDevice({acceptAllDevices:true,optionalServices:[0x180f,0x180a,0x8650,speakerUUID(0)]});
        if(epoch===this.epoch&&!this.sessions.has(d))await this.attachBluetooth(d);
      }
    } catch(e) {
      if(!['NotFoundError','AbortError'].includes(e.name)) this.notify(['SecurityError','NotAllowedError'].includes(e.name)?'blocked':'access');
    }
  }
  create(device,reader,bt) {
    const s={device,reader,bt,cleanup:[],created:Date.now(),rows:new Map(),misses:0,last:0,busy:false};
    s.current=()=>this.sessions.has(device);
    const initial=new Reading(reader);
    const other=reader.pair&&[...this.sessions.values()].find(x=>x.reader.pair===reader.pair);
    if(other){other.ambiguous=s.ambiguous=true;this.anchors.delete(reader.pair);}
    const previous=this.anchors.get(reader.pair);
    if(previous&&previous.via!==reader.via&&Date.now()<previous.until&&(previous.untilTick==null||performance.now()<previous.untilTick)) initial.anchor=previous; // Risk check only, never a displayed measurement.
    if(this.anchors.delete(reader.pair)) this.expireAnchors();
    s.rows.set(0,initial);
    this.sessions.set(device,s); this.changed();
    return s;
  }
  async attachHid(d,manual) {
    if(this.suspended||this.ignored.has(d)||this.starting.has(d))return;
    const live=this.sessions.get(d);
    if(live){if(manual&&live.reader.read)this.poll(live,true);return;}
    const reader=profile(d);
    if(!reader) return;
    const token={};
    this.starting.set(d,token);
    let free;
    try {
      if(this.env.locks?.request){
        free=await this.acquire(d);
        if(!free||this.starting.get(d)!==token||this.suspended)return;
      }
      // A receiver can send its only status packet as open() resolves. Arm the
      // listener first and retain only parsed battery data until access succeeds.
      if(reader.input&&!d.opened){
        token.link=new HidLink(d,reader,x=>{
          if(this.starting.get(d)===token){
            const early=token.early??=new Map();
            if(early.size<32)early.set(x.slot??0,x);
          }
        });
      }
      if(!d.opened) {
        const opening=d.open();
        opening.then(()=>{if(!this.starting.has(d)&&!this.sessions.has(d)&&d.opened) d.close().catch(()=>{});},()=>{});
        await bounded(opening,8000);
      }
      if(this.starting.get(d)!==token) {if(!this.sessions.has(d)&&!this.starting.has(d)&&d.opened) await d.close();return;}
      const s=this.create(d,reader,false);
      if(free){s.cleanup.push(free);free=null;}
      const publish=x=>this.emit(s,x);
      s.link=token.link??new HidLink(d,reader,publish);
      token.link=null;s.link.emit=publish;
      if(token.early)for(const x of token.early.values())publish(x);
      if(reader.init) await reader.init(s.link).catch(()=>{});
      if(!reader.manualOnly||manual)this.poll(s,!!reader.manualOnly);
      if(manual&&!s.received&&!reader.read){
        s.waitTimer=setTimeout(()=>{
          if(!s.dead&&!s.received)this.notify('waitingFirst',s);
        },25000);
        s.cleanup.push(()=>clearTimeout(s.waitTimer));
      }
    } catch(e) {
      if(manual) this.notify(e?.name==='InvalidStateError'?'busyApp':['SecurityError','NotAllowedError'].includes(e?.name)?'blocked':'access');
    } finally {token.link?.stop(false);free?.();if(this.starting.get(d)===token) this.starting.delete(d);}
  }
  retries=new Map();
  cancelRetry(d){
    clearTimeout(this.retries.get(d)?.timer);
    this.retries.delete(d);
  }
  cancelRetries(){
    for(const {timer} of this.retries.values())clearTimeout(timer);
    this.retries.clear();
  }
  retry(d,attempt,type='bt'){
    if(!this.listening||this.suspended||this.ignored.has(d)||attempt>=3||this.retries.has(d)||this.sessions.has(d))return;
    const pending={attempt:attempt+1,type};
    pending.timer=setTimeout(()=>{
      if(this.retries.get(d)!==pending)return;
      pending.timer=null;
      if(isHidden())return; // Resume once on the next visible event, without a background loop.
      this.retries.delete(d);
      this.reopen(d,pending);
    },[3500,12000,45000][attempt]);
    this.retries.set(d,pending);
  }
  async reopen(d,pending){
    if(pending.type==='bt')return this.attachBluetooth(d,pending.attempt);
    const epoch=this.epoch;
    try{
      const allowed=await this.env.hid?.getDevices?.();
      if(epoch!==this.epoch||!allowed?.includes(d)||this.ignored.has(d))return;
      await this.attachHid(d,false);
      if(epoch===this.epoch&&!this.sessions.has(d))this.retry(d,pending.attempt,'hid');
    }catch{}
  }
  async attachBluetooth(d,attempt=0) {
    if(this.suspended||this.sessions.has(d)) return;
    this.cancelRetry(d);
    if(!attempt)this.ignored.delete(d);
    const s=this.create(d,{name:d.name||'Bluetooth LE',kind:'device',via:'ble',interval:60000},true);
    s.attempt=attempt;
    const lost=()=>this.connectionLost(s);
    d.addEventListener('gattserverdisconnected',lost);
    s.cleanup.push(()=>d.removeEventListener('gattserverdisconnected',lost));
    try {
      if(this.env.locks?.request){
        const free=await this.acquire(d,true);
        if(s.dead){free?.();return;}
        if(!free){this.drop(d);return;}
        s.cleanup.push(free);
      }
      s.ownsConnection=true;
      await prepareBluetooth(s,x=>this.emit(s,x));
      if(!s.dead){this.poll(s);if(attempt)this.clearNotice(s);}
    } catch(e) {
      if(!s.dead) {
        this.drop(d);
        const hidAction=e.name==='NotFoundError'&&typeof this.env.hid?.requestDevice==='function'?'usb':null;
        this.notify(e.name==='NotFoundError'?'noBle':e.name==='SecurityError'||e.name==='NotAllowedError'?'blocked':'access',null,hidAction);
        if(attempt&&['NetworkError','TimeoutError'].includes(e.name))this.retry(d,attempt);
      }
    }
  }
  emit(s,x) {
    if(s.dead||!x||typeof x!=='object'||this.sessions.get(s.device)!==s)return;
    if(x.slot!=null&&(!Number.isInteger(x.slot)||x.slot<0||x.slot>255))return;
    if(x.samples) {if(Array.isArray(x.samples)&&x.samples.length<=128)for(const part of x.samples)if(!part?.samples)this.emit(s,part);return;}
    if(x.wake) {s.wake=true;this.schedule(s,1000);return;}
    const slot=x.slot||0;
    const existing=s.rows.get(slot);
    if(!existing&&('power' in x||x.off||s.rows.size>=128))return;
    const row=existing||new Reading(s.reader,s.created);
    if(s.bt&&!s.readable&&!s.reader.read)row.maxAge=300000;
    if(!s.reader.read&&!s.bt)row.maxAge=s.reader.maxAge??300000;
    const sameParts=row.parts==null?x.parts==null:
      Array.isArray(x.parts)&&row.parts.every((n,i)=>n===x.parts[i]);
    const same=sameParts&&!!row.at&&!row.pending&&!row.off&&!x.off&&row.state()!=='stale'&&row.level===x.level&&row.bars==x.bars&&(row.bars==null||row.scale===(x.scale??4))&&row.detail===x.detail&&row.charging===x.charging&&row.estimate===x.estimate&&row.external==x.external&&row.charged==x.full&&(!x.name||x.name===row.name)&&(!x.via||x.via===row.via)&&(!x.kind||x.kind===row.kind);
    if(row.update(x)===false)return;
    if(x.component!=null)row.component=x.component;
    if(['left','right','case','dock'].includes(x.part))row.part=x.part;
    row.stable=same?Math.min(8,(row.stable||0)+1):0;
    if(!('power' in x)){row.lastSeen=Date.now();row.misses=0;}
    if(!existing){
      // Discard only an empty placeholder, never a live channel zero.
      const placeholder=s.rows.get(0);
      if(placeholder&&!placeholder.at&&!placeholder.pending)s.rows.delete(0);
      s.rows.set(slot,row);
    }
    s.stable=row.stable;
    if(!('power' in x)){
      if(x.off){if(!s.received)this.notify('wakeDevice',s);}
      else{s.received=Date.now();s.misses=0;clearTimeout(s.waitTimer);this.clearNotice(s);}
    }
    if(same) return;
    this.changed();
    if(row.pending&&s.reader.read&&!s.busy&&s.reader.interval!==300000&&!s.confirmDue) {s.confirmDue=true;this.schedule(s,11000);}
  }
  connectionLost(s){
    if(s.dead||this.sessions.get(s.device)!==s)return;
    this.drop(s.device);
    this.notify('lost');
    if(s.bt&&s.ownsConnection&&(s.received||s.attempt))this.retry(s.device,s.received?0:s.attempt);
    else if(!s.bt&&s.received&&s.device.opened!==undefined)this.retry(s.device,0,'hid');
  }
  schedule(s,ms) {
    clearTimeout(s.timer);
    if(!s.dead&&!s.reader.manualOnly&&s.reader.read&&!isHidden()) s.timer=setTimeout(()=>this.poll(s),ms);
  }
  async poll(s,manual=false) {
    if(s.dead||s.busy||!s.reader.read||s.reader.manualOnly&&!manual||isHidden()&&!manual) return;
    const now=Date.now(),min=s.reader.interval===300000?300000:2500;
    const elapsed=s.last&&s.tick!=null?Math.max(0,performance.now()-s.tick):now-s.last;
    if(s.last&&elapsed<min) {
      if(manual) this.notice('cooldown');
      this.schedule(s,min-elapsed); return;
    }
    if(s.reader.quiet&&s.last&&!manual&&!s.confirmDue&&!s.wake&&now-this.lastActive>90000&&elapsed<90000) {
      this.schedule(s,90000-elapsed);return;
    }
    const group=!s.bt&&!s.serial&&s.device.vendorId!=null?s.device.vendorId+'-'+s.device.productId:null;
    if(group&&this.occupied.has(group)){this.schedule(s,1200);return;}
    if(group)this.occupied.add(group);
    s.busy=true; s.confirmDue=false;s.wake=false; s.last=now;s.tick=performance.now();
    clearTimeout(s.timer);
    this.changed();
    try {
      const x=await s.reader.read(s.link,y=>this.emit(s,y));
      if(x) this.emit(s,x);
      if(s.dead) return;
      s.misses=s.received>=s.last?0:Math.min(6,s.misses+1);
      if(!s.received&&s.misses>=2&&s.reader.fallback&&!s.usedFallback&&s.link) {
        s.usedFallback=true;
        const fb=s.reader.fallback;
        s.reader={...s.reader,ids:fb.ids,input:fb.input,read:fb.read,throttle:fb.throttle,batteryKey:fb.batteryKey,driver:fb.driver,collection:undefined,outputSize:undefined,tryUnnumbered:undefined,fallback:undefined};
        s.link.reader=s.reader;
        if(fb.read){const y=await fb.read(s.link,z=>this.emit(s,z));if(y)this.emit(s,y);}
      }
    } catch(e) {
      if(s.dead) return;
      if(s.bt&&!s.device.gatt.connected||!s.bt&&!s.serial&&!s.device.opened||s.serial&&!s.device.readable||e.name==='TimeoutError') {this.connectionLost(s);return;}
      if(!s.misses||manual) this.notice('access');
      s.misses=Math.min(6,s.misses+1);
    } finally {
      if(group)this.occupied.delete(group);
      s.busy=false;
      if(!s.dead) {
        const rows=[...s.rows.values()];
        for(const r of rows){
          r.state();
          if(!r.off&&(!r.lastSeen||r.lastSeen<s.last))r.misses=Math.min(6,(r.misses||0)+1);
        }
        const confirm=rows.some(r=>r.pending&&r.misses<2);
        s.confirmDue=confirm;
        const idle=rows.every(r=>r.off);
        const charging=rows.some(r=>r.charging);
        const low=rows.some(r=>r.level!=null&&r.level<=(this.threshold??15)&&!r.estimate);
        const interval=s.reader.interval||(charging?12000:low?20000:rows.every(r=>r.off||r.stable>=4)?60000:30000);
        const delay=s.wake?1000:idle?90000:confirm&&s.misses<2?11000:s.misses?[0,4000,14000,30000,60000,90000,120000][s.misses]:interval;
        this.schedule(s,Math.max(interval===300000?interval:0,delay));
        this.changed();
      }
    }
  }
  resume() {
    if(this.suspended||isHidden())return;
    for(const [d,pending] of this.retries){
      if(pending.timer!==null)continue;
      this.retries.delete(d);
      if(!this.ignored.has(d))this.reopen(d,pending);
    }
    this.lastActive=Date.now();
    let idx=0;
    for(const s of this.sessions.values()) {
      if(s.bt&&s.ownsConnection&&!s.device.gatt.connected&&!s.busy&&s.received) {this.drop(s.device);this.retry(s.device,0);continue;}
      const elapsed=s.last&&s.tick!=null?Math.max(0,performance.now()-s.tick):Date.now()-s.last;
      if(elapsed>=15000||s.last>Date.now()) {
        if(s.last>Date.now()&&s.tick==null) s.last=0;
        if(idx===0) this.poll(s);
        else this.schedule(s,Math.min(1400,idx*140));
        idx++;
      } else this.schedule(s,Math.max(2500,(s.confirmDue?11000:s.reader.interval||30000)-elapsed));
    }
    this.changed();
  }
  expireAnchors() {
    clearTimeout(this.purge);
    const now=Date.now();
    let next=Infinity;
    for(const [key,a] of this.anchors) {
      if(a.until<=now) this.anchors.delete(key);
      else next=Math.min(a.until,next);
    }
    if(next!==Infinity) this.purge=setTimeout(()=>this.expireAnchors(),next-now);
  }
  drop(d,forget=false,transition=true) {
    this.starting.get(d)?.link?.stop(false);
    this.starting.delete(d);
    this.cancelRetry(d);
    const s=this.sessions.get(d);
    if(!s) return;
    this.sessions.delete(d);s.dead=true;
    const {pair,via}=s.reader, row=s.rows.get(0);
    if(transition&&!forget&&!s.ambiguous&&pair&&row?.level!=null&&Date.now()-row.at<row.maxAge&&
      ![...this.sessions.values()].some(x=>x.reader.pair===pair)) {
      const anchor={via,n:row.level,until:Date.now()+45000,untilTick:performance.now()+45000};
      this.anchors.set(pair,anchor);
      this.expireAnchors();

    }
    this.clearNotice(s);
    if(forget) this.ignored.add(d);
    clearTimeout(s.timer);
    for(const clean of s.cleanup)try{clean();}catch{}
    s.link?.stop();
    if(s.bt&&s.ownsConnection&&d.gatt?.connected)try{d.gatt.disconnect();}catch{}
    if(forget&&d.forget) d.forget().catch(()=>this.notice('forgetFailed'));
    this.changed();
  }
}
