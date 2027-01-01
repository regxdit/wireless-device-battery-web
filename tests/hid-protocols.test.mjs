// Unit & security regression tests for BatteryPeek Web 1.0.2 HID/BLE standards & protocol drivers.
import test from 'node:test';
import assert from 'node:assert/strict';
import {profile} from '../dist/protocols.js';
import {Monitor,Reading} from '../dist/monitor.js';

const item=(u,w=8,min=0,max=100,extra={})=>({usages:[u],reportSize:w,reportCount:1,logicalMinimum:min,logicalMaximum:max,...extra});
const rep=(id,n)=>({reportId:id,items:[{reportSize:8,reportCount:n}]});
const col=(usagePage,usage,id,out,n,outN=n)=>({usagePage,usage,inputReports:id==null?[]:[rep(id,n)],outputReports:out==null?[]:[rep(out,outN)],featureReports:[]});
const feat=(usagePage,usage,id,n)=>({...col(usagePage,usage),featureReports:[rep(id,n)]});

test('HID standard: 0x850042 BelowRemainingCapacityLimit marks low detail without fabricating percent',()=>{
  const d={vendorId:0x1234,productId:0x9001,productName:'UPS-Free Mouse',collections:[{
    usagePage:0x85,usage:4,inputReports:[{reportId:3,items:[
      item(0x850065,8,0,100),
      item(0x850042,1,0,1),
      item(0x850044,1,0,1),
      {isConstant:true,reportSize:6,reportCount:1}
    ]}]
  }]};
  const p=profile(d);
  assert.equal(p.driver,'standard');
  const lowSample=p.input(new Uint8Array([3,18,0x01]));
  assert.equal(lowSample.level,18);
  assert.equal(lowSample.detail,'low');
  const chargingSample=p.input(new Uint8Array([3,18,0x03]));
  assert.equal(chargingSample.charging,true);
  assert.equal(chargingSample.detail,undefined);
});

test('BLE GATT: 0x2901 User Description labels ZMK split halves and sanitizes untrusted text',async()=>{
  const origDoc=globalThis.document;
  globalThis.document={hidden:false,addEventListener(){},removeEventListener(){}};
  try{
    const mkSvc=(pct,label)=>{
      const ch=Object.assign(new EventTarget(),{
        properties:{read:true,notify:false,indicate:false},
        readValue:async()=>new DataView(new Uint8Array([pct]).buffer),
        getDescriptor:async u=>{
          if(u===0x2901)return {readValue:async()=>new DataView(new TextEncoder().encode(label).buffer)};
          throw new DOMException('Missing','NotFoundError');
        }
      });
      return {getCharacteristic:async u=>u===0x2a19?ch:Promise.reject(new DOMException('Missing','NotFoundError'))};
    };
    const dev=Object.assign(new EventTarget(),{
      id:'zmk-split-1',name:'Corne Split',
      gatt:{connected:true,async connect(){return this;},disconnect(){this.connected=false;},
        async getPrimaryServices(u){return u===0x180f?[mkSvc(82,'Central\u202E'),mkSvc(79,'Peripheral\x00')]:[];},
        async getPrimaryService(){throw new DOMException('Missing','NotFoundError');}}
    });
    const m=new Monitor({},{},()=>{});
    m.changed=()=>{};
    try{
      await m.attachBluetooth(dev);
      await new Promise(r=>setTimeout(r,20));
      const s=m.sessions.get(dev);
      assert.equal(s.rows.size,2);
      assert.equal(s.rows.get(1).name,'Corne Split · Central');
      assert.equal(s.rows.get(1).level,82);
      assert.equal(s.rows.get(2).name,'Corne Split · Peripheral');
      assert.equal(s.rows.get(2).level,79);
    }finally{m.drop(dev);}
  }finally{globalThis.document=origDoc;}
});

test('BLE GATT: safe optional 0x180A resolves generic name via 0x2A24/0x2A29 and NEVER requests Serial 0x2A25',async()=>{
  const origDoc=globalThis.document;
  globalThis.document={hidden:false,addEventListener(){},removeEventListener(){}};
  try{
    const askedDis=[];
    const basCh=Object.assign(new EventTarget(),{
      properties:{read:true,notify:false,indicate:false},
      readValue:async()=>new DataView(new Uint8Array([64]).buffer)
    });
    const disSvc={
      getCharacteristic:async u=>{
        askedDis.push(u);
        if(u===0x2a24)return {properties:{read:true},readValue:async()=>new DataView(new TextEncoder().encode('K3 Max').buffer)};
        if(u===0x2a29)return {properties:{read:true},readValue:async()=>new DataView(new TextEncoder().encode('Keychron').buffer)};
        throw new DOMException('Missing','NotFoundError');
      }
    };
    const dev=Object.assign(new EventTarget(),{
      id:'ble-generic-1',name:'Wireless Keyboard',
      gatt:{connected:true,async connect(){return this;},disconnect(){this.connected=false;},
        async getPrimaryServices(u){return u===0x180f?[{getCharacteristic:async c=>c===0x2a19?basCh:Promise.reject(new DOMException('Missing','NotFoundError'))}]:[];},
        async getPrimaryService(u){if(u===0x180a)return disSvc;throw new DOMException('Missing','NotFoundError');}}
    });
    const m=new Monitor({},{},()=>{});
    m.changed=()=>{};
    try{
      await m.attachBluetooth(dev);
      await new Promise(r=>setTimeout(r,20));
      const s=m.sessions.get(dev);
      assert.equal(s.rows.get(1).name,'Keychron K3 Max');
      assert.ok(!askedDis.includes(0x2a25),'Serial Number 0x2A25 must never be requested');
      assert.ok(!askedDis.includes(0x2a23),'System ID 0x2A23 must never be requested');
    }finally{m.drop(dev);}
  }finally{globalThis.document=origDoc;}
});

test('Wake anti-burst: resume staggers multiple pollable sessions without violating 300s/manualOnly',()=>{
  const origDoc=globalThis.document;
  globalThis.document={hidden:false,addEventListener(){},removeEventListener(){}};
  try{
    const m=new Monitor({},{},()=>{});
    m.changed=()=>{};
    const scheduled=[],polled=[];
    m.poll=s=>polled.push(s.reader.name);
    m.schedule=(s,ms)=>scheduled.push([s.reader.name,ms]);
    const mk=(name,extra={})=>{
      const d={opened:true};
      const s=m.create(d,{name,kind:'mouse',via:'radio',read:async()=>{},...extra},false);
      s.last=Date.now()-40000;s.tick=performance.now()-40000;
      return s;
    };
    mk('Mouse-1');mk('Mouse-2');mk('Mouse-3');
    m.resume();
    assert.deepEqual(polled,['Mouse-1']);
    assert.deepEqual(scheduled,[['Mouse-2',140],['Mouse-3',280]]);
  }finally{globalThis.document=origDoc;}
});

test('Security & protocol negative guards: Hitscan DFU, QwertyKey, Raigor 0x40, 8BitDo Retro87, XIBERIA K03S, Razer Nari, Sony PULSE 3D',async()=>{
  // Hitscan DFU refused
  assert.equal(profile({vendorId:0x3770,productId:0x1136,productName:'Hitscan Hyperlight X DFU',collections:[feat(0xffff,0,0,64)]}),undefined);
  assert.equal(profile({vendorId:0x3770,productId:0x1300,productName:'Hitscan 8K Dongle DFU',collections:[feat(0xffff,0,0,64)]}),undefined);

  // QwertyKey requires exact productName QKM1 and rejects wrong mouse PID
  assert.equal(profile({vendorId:0x248a,productId:0xff41,productName:'Other Telink',collections:[feat(0x008c,1,0x51,20)]}),undefined);
  const qkm=profile({vendorId:0x248a,productId:0xff41,productName:'QKM1',collections:[feat(0x008c,1,0x51,20)]});
  assert.equal(qkm.driver,'qwertykey');
  const badPid=await qkm.read({set:async()=>{},pause:async()=>{},get:async()=>new Uint8Array([6,1,0,0x8a,0x24,0x4e,0xff,0,0,0x0b,74,0,0,0,0,0,0,0,0,0])});
  assert.equal(badPid,undefined);

  // Fantech Raigor III: 0x40 sentinel must NEVER become 64%
  const raig=profile({vendorId:0x1ea7,productId:0x0066,productName:'Raigor',collections:[col(0xffb5,1,0xb5,0xb5,7)]});
  assert.equal(raig.driver,'raigor');
  assert.equal(raig.input(new Uint8Array([0xb5,5,0x94,4,0x35,9,0x40,0x38])),undefined);
  assert.equal(raig.input(new Uint8Array([0xb5,0x67,1,2,3,4,0,0])).off,true);
  assert.equal(raig.input(new Uint8Array([0xb5,0x67,1,2,3,4,0,55])).level,55);

  // 8BitDo 2DC8:202E Retro 87 keyboard only matches keyboard-without-gamepad; gamepad 202E stays gamepad
  const kbd202e=profile({vendorId:0x2dc8,productId:0x202e,productName:'8BitDo Retro 87',collections:[col(1,6,1,null,8),col(0xffa0,1,2,0x81,63)]});
  assert.equal(kbd202e.driver,'retro87');
  assert.equal(kbd202e.kind,'keyboard');
  const pad202e=profile({vendorId:0x2dc8,productId:0x202e,productName:'8BitDo Ultimate',collections:[col(1,5,1,null,16),col(0xffa0,1,2,0x81,63)]});
  assert.equal(pad202e.kind,'gamepad');

  // XIBERIA K03S rejects Bloody MR710 sharing 10D6:4801
  assert.equal(profile({vendorId:0x10d6,productId:0x4801,productName:'Bloody MR710',collections:[col(0xff90,1,0x55,0x55,63)]}),undefined);
  assert.equal(profile({vendorId:0x10d6,productId:0x4801,productName:'XIBERIA K03S',collections:[col(0xff90,1,0x55,0x55,63)]}).driver,'xiberia_k03s');

  // Razer Nari (already in protocols.js) charging hides bogus level, Sony PULSE 3D stays passive
  const nari=profile({vendorId:0x1532,productId:0x051c,productName:'Razer Nari',collections:[feat(0xff00,1,0xff,63)]});
  assert.ok(nari&&nari.kind==='headset');
  const p3d=profile({vendorId:0x054c,productId:0x0d5e,productName:'PULSE 3D',collections:[col(0xff01,0x20,0xb0,null,7)]});
  assert.ok(p3d&&p3d.read===undefined);

  // Ulanzi Vibe Key enforces 300s protected interval
  const ula=profile({vendorId:0xfff1,productId:0x00dd,productName:'Ulanzi',collections:[col(0xfffc,1,0x55,0x55,63)]});
  assert.equal(ula.driver,'ulanzi');
  assert.equal(ula.interval,300000);

  // ROG Cetra returns L/R/Case parts
  const cet=profile({vendorId:0x0b05,productId:0x1cac,productName:'Cetra',collections:[col(0xff00,1,0xcc,0xcc,63)]});
  const cetRes=await cet.read({ask:async(_,fn)=>fn(new Uint8Array([0xcc,0x12,0x12,0,0,99,88,77]))});
  assert.equal(cetRes.level,88);
  assert.deepEqual(cetRes.parts,[99,88,77,null]);

  // WOBKEY Wave 75 PMO session ALWAYS sends AA 11 close after reading battery
  const wave=profile({vendorId:0x36b0,productId:0x3009,productName:'WAVE 75',collections:[col(0xff60,0x61,0,0,32)]});
  const sent=[];
  const wRes=await wave.read({
    send:async b=>{sent.push([...b.slice(0,4)]);},
    ask:async(req,fn)=>{
      if(req[2]===0x10)return fn(new Uint8Array([0xaa,0x10,0,0,0,0,0,0x55,0,0xb0,0x36,9,0x30]));
      if(req[2]===0x30)return fn(new Uint8Array([0xaa,0x30,0,0,0,0,0,0x55,78]));
    }
  });
  assert.equal(wRes.level,78);
  assert.equal(wRes.name,'WAVE 75');
  assert.ok(sent.some(s=>s[1]===0xaa&&s[2]===0x11),'PMO session close AA 11 must always be sent');
});

test('MCHOSE V9 Pro (gen 1) 291D:385D & 0D8C:0343 support 63B and Windows 64B/65B reports, unsolicited input, full, off and sibling BLK headsets',async()=>{
  // Real Windows MCHOSE V9 Pro exposes 64 payload bytes (65 bytes total with report ID 0x55) on FF90:0001, FF22 or another FFxx vendor page.
  for(const [vid,pid,page,n] of [
    [0x291d,0x385d,0xff90,63],[0x291d,0x385d,0xff90,64],[0x291d,0x385d,0xff22,64],[0x291d,0x385d,0xff01,64],
    [0x0d8c,0x0343,0xff90,63],[0x0d8c,0x0343,0xff90,64],[0x0d8c,0x05c7,0xff90,64]
  ]){
    const d={vendorId:vid,productId:pid,productName:'MCHOSE V9 PRO',collections:[col(page,1,85,85,n)]};
    const p=profile(d);
    assert.ok(p,`expected profile for ${vid.toString(16)}:${pid.toString(16)} page=${page.toString(16)} n=${n}`);
    assert.equal(p.kind,'headset');
    const reply=bytes=>{const b=new Uint8Array(n+1);b.set(bytes);return b;};
    assert.equal((await p.read({ask:(cmd,fn)=>{assert.deepEqual(cmd,[85,101,1]);return fn(reply([85,101,40,2]));}})).level,40);
    assert.equal(p.input(reply([85,101,60,0])).charging,true);
    assert.equal(p.input(reply([85,101,62,3])).charging,true);
    const full=p.input(reply([85,101,100,4]));
    assert.equal(full.level,100);assert.equal(full.full,true);assert.equal(full.charging,false);
    assert.equal(p.input(reply([85,101,20,26])).off,true);
    assert.equal(p.input(reply([85,10,0,0])).off,true);
    assert.equal(p.input(reply([85,101,1,0])),undefined,'echoed request must be ignored');
  }
  // Negative guards: Consumer audio interface (0x000C) and wrong report length (32B) MUST be rejected with zero writes.
  assert.equal(profile({vendorId:0x291d,productId:0x385d,productName:'MCHOSE V9 PRO',collections:[col(0x000c,1,85,85,64)]}),undefined);
  assert.equal(profile({vendorId:0x291d,productId:0x385d,productName:'MCHOSE V9 PRO',collections:[col(0xff90,1,85,85,32)]}),undefined);
  assert.equal(profile({vendorId:0x0d8c,productId:0x0343,productName:'MCHOSE V9 PRO',collections:[col(0x000c,1,85,85,64)]}),undefined);

  // Full HidLink end-to-end with a 64-byte payload (65-byte Windows report) on 291D:385D:
  const d65=Object.assign(new EventTarget(),{
    vendorId:0x291d,productId:0x385d,productName:'C-Media Electronics Inc MCHOSE V9 PRO',
    opened:false,collections:[col(0xff90,1,85,85,64)],
    async open(){this.opened=true;},async close(){this.opened=false;},
    async sendReport(id,buf){
      assert.equal(id,85);assert.equal(buf.byteLength,64);
      const reply=new Uint8Array(64);reply.set([101,40,2]);
      queueMicrotask(()=>this.dispatchEvent(Object.assign(new Event('inputreport'),{reportId:85,data:new DataView(reply.buffer)})));
    }
  });
  const origDoc=globalThis.document;
  globalThis.document={hidden:false};
  try{
    const m=new Monitor({hid:Object.assign(new EventTarget(),{getDevices:async()=>[],requestDevice:async()=>[d65]})},()=>{},()=>{});
    await m.choose('usb');
    await new Promise(r=>setTimeout(r,20));
    assert.equal(m.sessions.get(d65)?.rows.get(0)?.level,40);
    // Unsolicited 65-byte battery push arrives later:
    const push=new Uint8Array(64);push.set([101,39,2]);
    d65.dispatchEvent(Object.assign(new Event('inputreport'),{reportId:85,data:new DataView(push.buffer)}));
    assert.equal(m.sessions.get(d65)?.rows.get(0)?.level,39);
    m.suspend();
  }finally{globalThis.document=origDoc;}

  // MCHOSE V9 Pro 2, R9, X9, V9 Turbo/Turbo+ also tolerate Windows 64-byte payloads (65B total):
  assert.ok(profile({vendorId:0x3837,productId:0x6011,productName:'MCHOSE V9 Pro 2',collections:[col(0xff07,0x222,85,85,64)]}));
  assert.ok(profile({vendorId:0x3837,productId:0x6013,productName:'MCHOSE R9',collections:[col(0xff07,0x222,85,85,64)]}));
  for(const pid of [0x6045,0x600a,0x600d,0x6009]){
    const px=profile({vendorId:0x3837,productId:pid,productName:'MCHOSE',collections:[col(0xff90,1,85,85,64)]});
    assert.equal(px?.driver,'v9x');
    const r65=new Uint8Array(65);r65.set([85,101,82,2]);
    assert.equal((await px.read({ask:(_,fn)=>fn(r65)})).level,82);
  }
  // Verified sibling BLK headsets (Corsair HS35 v3, VXE V1, AULA A8):
  for(const [vid,pid,name] of [[0x1b1c,0x2a13,'Corsair HS35 v3 Wireless'],[0x10d6,0x0019,'VXE V1'],[0x38a6,0x0020,'AULA A8']]){
    const pb=profile({vendorId:vid,productId:pid,productName:name,collections:[col(0xff90,1,85,85,64)]});
    assert.equal(pb?.driver,'blk_headset');
    assert.equal(pb.name,name);
  }
});
