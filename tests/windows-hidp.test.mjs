// Regression & structural tests for BatteryPeek Web 1.0.2:
// - Multi-interface wrong-TLC detection & sibling recovery (Section 2.1)
// - Windows 63/64-byte (64/65B total) numbered HID report parity (Section 2.2)
// - New 1.0.2 drivers & security negative guards (Arbiter, Sprime, BlackShark V3 X, Nova Elite, Zenith, MCHOSE A5 Ultra, known_receivers)
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {profile,knowsDevice} from '../dist/protocols.js';
import {isSerialOnly} from '../dist/serial.js';
import {Monitor} from '../dist/monitor.js';

const rep=(reportId,n)=>({reportId,items:[{reportSize:8,reportCount:n}]});
const col=(usagePage,usage,id,out,n,outN=n)=>({usagePage,usage,inputReports:id==null?[]:[rep(id,n)],outputReports:out==null?[]:[rep(out,outN)],featureReports:[]});
const feat=(usagePage,usage,id,n)=>({...col(usagePage,usage),featureReports:[rep(id,n)]});

test('1.0.2 Multi-interface dongle: wrong TLC shows otherInterface with usb action, auto-recovers unambiguous sibling, keeps unknown as unsupported',async()=>{
  const origDoc=globalThis.document;
  globalThis.document={hidden:false};
  try{
    assert.equal(knowsDevice(0x291d,0x385d),true);
    assert.equal(knowsDevice(0x0d8c,0x0343),true);
    assert.equal(knowsDevice(0x373e,0x000a),true);
    assert.equal(knowsDevice(0xdead,0xbeef),false);

    // 1. User selects 0x000C audio buttons interface of MCHOSE V9 Pro (291D:385D), no sibling yet -> specific otherInterface notice!
    let writes=0;
    const audioOnly=Object.assign(new EventTarget(),{
      vendorId:0x291d,productId:0x385d,productName:'MCHOSE V9 PRO',opened:false,
      collections:[col(0x000c,1,1,null,3)],
      async open(){this.opened=true;},async close(){this.opened=false;},
      async sendReport(){writes++;}
    });
    const notices=[];
    const m1=new Monitor({
      hid:Object.assign(new EventTarget(),{getDevices:async()=>[],requestDevice:async()=>[audioOnly]}),
      bluetooth:{requestDevice:async()=>{}}
    },()=>{},(k,a)=>notices.push([k,a]));
    await m1.choose('usb');
    assert.deepEqual(notices,[['otherInterface','usb']]);
    assert.equal(writes,0);
    assert.equal(m1.sessions.size,0);

    // 2. When the sibling FF90 vendor interface is already authorized in getDevices(), auto-attach seamlessly without error!
    const vendorSib=Object.assign(new EventTarget(),{
      vendorId:0x291d,productId:0x385d,productName:'MCHOSE V9 PRO',opened:false,
      collections:[col(0xff90,1,85,85,64)],
      async open(){this.opened=true;},async close(){this.opened=false;},
      async sendReport(id,buf){
        assert.equal(id,85);assert.equal(buf.byteLength,64);
        const reply=new Uint8Array(64);reply.set([101,67,2]);
        queueMicrotask(()=>this.dispatchEvent(Object.assign(new Event('inputreport'),{reportId:85,data:new DataView(reply.buffer)})));
      }
    });
    const notices2=[];
    const m2=new Monitor({
      hid:Object.assign(new EventTarget(),{getDevices:async()=>[vendorSib],requestDevice:async()=>[audioOnly]})
    },()=>{},(k,a)=>notices2.push([k,a]));
    await m2.choose('usb');
    await new Promise(r=>setTimeout(r,20));
    assert.deepEqual(notices2,[]);
    assert.equal(m2.sessions.get(vendorSib)?.rows.get(0)?.level,67);
    m2.suspend();

    // 3. Ambiguous two sibling interfaces (two identical dongles): never guess — show otherInterface!
    const vendorSib2=Object.assign(new EventTarget(),{
      vendorId:0x291d,productId:0x385d,productName:'MCHOSE V9 PRO',opened:false,
      collections:[col(0xff90,1,85,85,64)],async open(){},async close(){}
    });
    const notices3=[];
    const m3=new Monitor({
      hid:Object.assign(new EventTarget(),{getDevices:async()=>[vendorSib,vendorSib2],requestDevice:async()=>[audioOnly]})
    },()=>{},(k,a)=>notices3.push([k,a]));
    await m3.choose('usb');
    assert.deepEqual(notices3,[['otherInterface','usb']]);

    // 4. After otherInterface banner, connecting the right interface clears the banner upon valid reading!
    const notices4=[];
    let seq=[[audioOnly],[vendorSib]];
    const m4=new Monitor({
      hid:Object.assign(new EventTarget(),{getDevices:async()=>[],requestDevice:async()=>seq.shift()||[]})
    },()=>{},(k,a)=>notices4.push([k,a]));
    await m4.choose('usb');
    assert.deepEqual(notices4[0],['otherInterface','usb']);
    await m4.choose('usb');
    await new Promise(r=>setTimeout(r,20));
    assert.equal(m4.sessions.get(vendorSib)?.rows.get(0)?.level,67);
    assert.equal(notices4.at(-1)[0],undefined,'otherInterface banner must clear once valid reading arrives');
    m4.suspend();

    // 5. Truly unknown device still shows unsupported (NOT otherInterface) with bluetooth action and 0 writes.
    const unknown=Object.assign(new EventTarget(),{
      vendorId:0xdead,productId:0xbeef,productName:'Mystery USB',collections:[col(0xff00,1,1,1,16)]
    });
    const notices5=[];
    const m5=new Monitor({
      hid:Object.assign(new EventTarget(),{getDevices:async()=>[],requestDevice:async()=>[unknown]}),
      bluetooth:{requestDevice:async()=>{}}
    },()=>{},(k,a)=>notices5.push([k,a]));
    await m5.choose('usb');
    assert.deepEqual(notices5,[['unsupported','bluetooth']]);
  }finally{globalThis.document=origDoc;}
});

test('1.0.2 Windows 63B and 64B (64/65B total) numbered report parity across upgraded families + strict malformed rejection',async()=>{
  const cases=[
    ['atk_n9v2',0x373b,0x1262,col(0xff90,1,85,85,64),r=>{const b=new Uint8Array(65);b.set([85,101,81,2]);return r(b);},81],
    ['akko',0x38ee,0x000c,col(0xff1c,0x92,4,4,64),r=>{const b=new Uint8Array(65);b.set([4,0,0,26,0,0,0,0,77,0]);return r(b);},77],
    ['centurion',0x046d,0x0af7,col(0xffa0,1,81,81,64),null,null],
    ['gamesir',0x3537,0x10b9,col(0xfff0,64,18,15,64),null,null],
    ['blackshark_v3',0x1532,0x0577,col(0xff14,1,2,2,64),null,null],
    ['ml903_nearlink',0x369b,0x0024,col(0xffa0,2,0xa1,0xa0,64),r=>{const b=new Uint8Array(65);b[0]=0xa1;b[1]=2;b[20]=2;b[21]=0x25;b[22]=69;return r(b);},69],
    ['hecate_headset',0x35bb,0xa00b,col(0xff02,2,0xd0,0xd0,64),r=>{const b=new Uint8Array(65);b.set([0xd0,0x35,0xbb,10,0,0,72,0]);return r(b);},72],
    ['xiberia_c001',0x36f9,0xc001,col(0xff90,1,0x55,0x55,64),r=>{const b=new Uint8Array(65);b.set([0x55,0x65,66,2]);return r(b);},66],
    ['steelseries_elite',0x1038,0x2244,col(0xffc0,1,1,1,64),r=>{const b=new Uint8Array(65);b[0]=1;b[1]=0xb0;b[6]=88;return r(b);},88]
  ];
  for(const [tag,v,p,c,reply,want] of cases){
    const d={vendorId:v,productId:p,productName:tag,collections:[c]};
    const pr=profile(d);
    assert.ok(pr,tag+' must match 64B payload (65B total Windows report)');
    if(reply){
      const res=await pr.read({ask:(_,fn)=>reply(fn)});
      assert.equal(res?.level,want,tag);
    }
    // Malformed size (32B) and Consumer page (0x000C) MUST be rejected!
    assert.equal(profile({vendorId:v,productId:p,productName:tag,collections:[col(c.usagePage,c.usage,c.inputReports[0].reportId,c.outputReports[0]?.reportId??null,32)]}),undefined,tag+' 32B rejected');
    assert.equal(profile({vendorId:v,productId:p,productName:tag,collections:[col(0x000c,1,c.inputReports[0].reportId,c.outputReports[0]?.reportId??null,64)]}),undefined,tag+' 0x000C rejected');
  }
});

test('1.0.2 Security & dedicated driver guards: Sprime bootloader, MCHOSE A5 Ultra exact name, BlackShark V3 X 300s, Nova Elite push, Zenith checksum, Arbiter',async()=>{
  // Sprime PM1 bootloader AC0B is NEVER touched
  assert.equal(profile({vendorId:0x1915,productId:0xac0b,productName:'Sprime Bootloader',collections:[feat(0xffa0,1,5,31)]}),undefined);
  const sp=profile({vendorId:0x1915,productId:0xac1c,productName:'Sprime PM1',collections:[feat(0xffa0,1,5,31)]});
  assert.equal(sp?.driver,'sprime');

  // MCHOSE A5 Ultra (0BDA:4762) rejects generic Realtek device, accepts exact names only
  assert.equal(profile({vendorId:0x0bda,productId:0x4762,productName:'Generic Realtek Mouse',collections:[feat(0xff01,1,0x11,64)]}),undefined);
  assert.equal(profile({vendorId:0x0bda,productId:0x4762,productName:'MCHOSE A5 Ultra',collections:[feat(0xff01,1,0x11,64)]})?.driver,'mchose_a5_ultra');
  assert.equal(profile({vendorId:0x0bda,productId:0x4762,productName:'g3 mouse 8k',collections:[feat(0xff01,1,0x11,64)]})?.name,'MCHOSE G3 Ultra 8K');

  // Razer BlackShark V3 X & Xbox enforce 300s protected interval
  for(const [pid,page] of [[0x057d,0xff00],[0x0a5b,0xff82]]){
    const bs=profile({vendorId:0x1532,productId:pid,productName:'BlackShark V3 X',collections:[feat(page,1,7,63)]});
    assert.equal(bs?.driver,'blackshark_v3x');
    assert.equal(bs.interval,300000);
  }
  // Xbox edition rejects wrong usagePage
  assert.equal(profile({vendorId:0x1532,productId:0x0a5b,productName:'BlackShark V3 X Xbox',collections:[feat(0xff00,1,7,63)]}),undefined);

  // SteelSeries Arctis Nova Elite pushed 07 B7 and 07 B5 off
  const el=profile({vendorId:0x1038,productId:0x2244,productName:'Arctis Nova Elite',collections:[col(0xffc0,1,1,1,63)]});
  assert.equal(el?.driver,'steelseries_elite');
  assert.deepEqual(el.input(new Uint8Array([7,0xb7,55,0,2])),{level:55,charging:true,estimate:false});
  assert.deepEqual(el.input(new Uint8Array([7,0xb5,0,0,1])),{off:true});

  // CompX known_receiver (HECATE G3M Ultra 35BB:D018) rejects bad checksum
  const hx=profile({vendorId:0x35bb,productId:0xd018,productName:'HECATE G3M Ultra',collections:[col(0xff02,2,8,8,16)]});
  assert.equal(hx?.driver,'kr_compx');
  const badHx=new Uint8Array(17);badHx.set([8,4,0,0,0,0,73,0]);badHx[16]=0x01;
  assert.equal(await hx.read({ask:(_,fn)=>fn(badHx)}),undefined);

  // Arbiter Studio Akitsu matches cleanly with its own name (never mislabeled as LAMZU)
  const arb=profile({vendorId:0x373e,productId:0x0067,productName:'Akitsu Medium',collections:[feat(0xffff,0,0,64)]});
  assert.equal(arb?.driver,'arbiter');
  assert.equal(arb.name,'Arbiter Studio Akitsu Medium');
});

test('1.0.2 Windows HidP quirks for MCHOSE V9 Pro & all C-Media 55 65 headsets: empty caps, reportId 0, merged collections, prefer FF90, S9 exclusion, retry & persistent otherInterface banner',async()=>{
  const origDoc=globalThis.document;
  globalThis.document={hidden:false};
  try{
    // 1. MCHOSE S9 Pro on 291D:385D is left alone (no battery telemetry), while MCHOSE V9 Pro matches!
    assert.equal(profile({vendorId:0x291d,productId:0x385d,productName:'MCHOSE S9 PRO',collections:[col(0xff90,1,85,85,63)]}),undefined);
    assert.ok(profile({vendorId:0x291d,productId:0x385d,productName:'MCHOSE V9 PRO',collections:[col(0xff90,1,null,null,0)]}));
    assert.ok(profile({vendorId:0x291d,productId:0x385d,productName:'MCHOSE V9 PRO',collections:[col(0xff90,1,0,0,64)]}));
    assert.ok(profile({vendorId:0x291d,productId:0x385d,productName:'MCHOSE V9 PRO',collections:[{usagePage:0xff90,usage:1,inputReports:[{reportId:85,items:[]}],outputReports:[{reportId:85,items:[]}],featureReports:[]}]}));

    // All sibling C-Media 55 65 headsets also handle Windows HidP empty caps & reportId 0 on FF90!
    for(const [vid,pid,name] of [
      [0x0d8c,0x0343,'MCHOSE V9 PRO HEADSET'],[0x0d8c,0x05c7,'MCHOSE G9 Pro'],
      [0x3837,0x6045,'MCHOSE X9'],[0x3837,0x600a,'MCHOSE V9 Turbo+'],
      [0x373b,0x1262,'ATK N9 V2 Ultimate'],[0x3142,0x00c3,'FIFINE AmpliGame HT6'],
      [0x1b1c,0x2a13,'Corsair HS35 v3 Wireless'],[0x10d6,0x0019,'VXE V1'],
      [0x38a6,0x0020,'AULA A8'],[0x36f9,0xc001,'XIBERIA K03S'],[0x36f9,0xf009,'CROCIRIS T7 GT']
    ]){
      assert.ok(profile({vendorId:vid,productId:pid,productName:name,collections:[col(0xff90,1,null,null,0)]}),`${name} empty caps FF90`);
      assert.ok(profile({vendorId:vid,productId:pid,productName:name,collections:[col(0xff90,1,0,0,64)]}),`${name} reportId 0 FF90`);
      assert.equal(profile({vendorId:vid,productId:pid,productName:name,collections:[col(0xff90,1,85,85,10)]}),undefined,`${name} 10B rejected`);
      assert.equal(profile({vendorId:vid,productId:pid,productName:name,collections:[col(0x000c,1,null,null,0)]}),undefined,`${name} 0x000C rejected`);
    }

    // 2. End-to-end MCHOSE V9 Pro with Windows HidP empty caps (outputReports:[], inputReports:[]) + merged sibling collections
    //    (000C, 000B, FF82 with conflicting report 85 size 10, FF21, FF22, FF90) + 1 dropped query retry + empty [55,65,0,0] ignored!
    let sends=0;
    const winV9=Object.assign(new EventTarget(),{
      vendorId:0x291d,productId:0x385d,productName:'MCHOSE V9 PRO',opened:false,
      collections:[
        col(0x000c,1,1,null,3),
        col(0x000b,5,2,null,2),
        col(0xff82,1,85,85,10),
        col(0xff21,1,null,null,0),
        col(0xff90,1,null,null,0)
      ],
      async open(){this.opened=true;},async close(){this.opened=false;},
      async sendReport(id,buf){
        sends++;
        assert.equal(id,85);
        assert.equal(buf.byteLength,63,'empty-caps FF90 must pad to 63 data bytes (64B total)');
        assert.equal(buf[0],101);assert.equal(buf[1],1);
        // Reply arrives with [55, 65, 0, 0] empty frame first (ignored!), then real 74% discharging!
        const empty=new Uint8Array(63);empty.set([101,0,0]);
        const real=new Uint8Array(63);real.set([101,74,2]);
        queueMicrotask(()=>{
          this.dispatchEvent(Object.assign(new Event('inputreport'),{reportId:85,data:new DataView(empty.buffer)}));
          this.dispatchEvent(Object.assign(new Event('inputreport'),{reportId:85,data:new DataView(real.buffer)}));
        });
      }
    });
    const mWin=new Monitor({hid:Object.assign(new EventTarget(),{getDevices:async()=>[],requestDevice:async()=>[winV9]})},()=>{},()=>{});
    await mWin.choose('usb');
    await new Promise(r=>setTimeout(r,25));
    assert.equal(sends,1);
    assert.equal(mWin.sessions.get(winV9)?.rows.get(0)?.level,74);
    mWin.suspend();

    // 3. Windows HidP reportId:0 fallback when sendReport(85) throws + reply arrives with reportId:0 [0x55, 0x65, 62, 0x03]!
    let sentIds=[];
    const v9Zero=Object.assign(new EventTarget(),{
      vendorId:0x291d,productId:0x385d,productName:'MCHOSE V9 PRO',opened:false,
      collections:[col(0xff90,1,0,0,64)],
      async open(){this.opened=true;},async close(){this.opened=false;},
      async sendReport(id,buf){
        sentIds.push(id);
        if(id===85)throw new DOMException('Invalid report ID','NotAllowedError');
        assert.equal(id,0);assert.equal(buf[0],85);assert.equal(buf[1],101);assert.equal(buf[2],1);
        const reply=new Uint8Array(64);reply.set([85,101,62,3]);
        queueMicrotask(()=>this.dispatchEvent(Object.assign(new Event('inputreport'),{reportId:0,data:new DataView(reply.buffer)})));
      }
    });
    const mZero=new Monitor({hid:Object.assign(new EventTarget(),{getDevices:async()=>[],requestDevice:async()=>[v9Zero]})},()=>{},()=>{});
    await mZero.choose('usb');
    await new Promise(r=>setTimeout(r,25));
    assert.deepEqual(sentIds,[85,0]);
    assert.equal(mZero.sessions.get(v9Zero)?.rows.get(0)?.level,62);
    assert.equal(mZero.sessions.get(v9Zero)?.rows.get(0)?.charging,true);
    mZero.suspend();

    // 4. Separate HIDDevices [FF22, FF90] returned in one requestDevice() click -> attaches ONLY FF90 (1 card, no duplicate!)
    const devFF22=Object.assign(new EventTarget(),{
      vendorId:0x291d,productId:0x385d,productName:'MCHOSE V9 PRO',opened:false,
      collections:[col(0xff22,1,85,85,63)],async open(){this.opened=true;},async close(){this.opened=false;},async sendReport(){}
    });
    const devFF90=Object.assign(new EventTarget(),{
      vendorId:0x291d,productId:0x385d,productName:'MCHOSE V9 PRO',opened:false,
      collections:[col(0xff90,1,85,85,63)],async open(){this.opened=true;},async close(){this.opened=false;},
      async sendReport(){
        const r=new Uint8Array(63);r.set([101,88,2]);
        queueMicrotask(()=>this.dispatchEvent(Object.assign(new Event('inputreport'),{reportId:85,data:new DataView(r.buffer)})));
      }
    });
    const mDedup=new Monitor({hid:Object.assign(new EventTarget(),{getDevices:async()=>[],requestDevice:async()=>[devFF22,devFF90]})},()=>{},()=>{});
    await mDedup.choose('usb');
    await new Promise(r=>setTimeout(r,25));
    assert.equal(mDedup.sessions.size,1,'must not open duplicate cards for FF22 + FF90 siblings');
    assert.ok(mDedup.sessions.has(devFF90),'FF90 must win over FF22');
    assert.equal(mDedup.sessions.get(devFF90)?.rows.get(0)?.level,88);
    mDedup.suspend();

    // 5. CRITICAL BUG REPRO: Unrelated already-connected peripheral (e.g. Rapoo mouse) emitting routine packets MUST NOT
    //    dismiss otherInterface banner! Only connecting the target VID:PID clears it! And retry passes exclusionFilters!
    const rapoo=Object.assign(new EventTarget(),{
      vendorId:0x24ae,productId:0x14a1,productName:'Rapoo VT0 Air MAX',opened:false,
      collections:[col(0xff00,2,7,null,18)],async open(){this.opened=true;},async close(){this.opened=false;}
    });
    const v9Audio=Object.assign(new EventTarget(),{
      vendorId:0x291d,productId:0x385d,productName:'MCHOSE V9 PRO',opened:false,
      collections:[col(0x000c,1,1,null,3)],async open(){this.opened=true;},async close(){this.opened=false;}
    });
    const v9Real=Object.assign(new EventTarget(),{
      vendorId:0x291d,productId:0x385d,productName:'MCHOSE V9 PRO',opened:false,
      collections:[col(0xff90,1,null,null,0)],async open(){this.opened=true;},async close(){this.opened=false;},
      async sendReport(){
        const r=new Uint8Array(63);r.set([101,55,2]);
        queueMicrotask(()=>this.dispatchEvent(Object.assign(new Event('inputreport'),{reportId:85,data:new DataView(r.buffer)})));
      }
    });
    const optsSeen=[],notices=[];
    const picks=[[rapoo],[v9Audio],[v9Real]];
    const mPersist=new Monitor({
      hid:Object.assign(new EventTarget(),{
        getDevices:async()=>[],
        requestDevice:async opts=>{optsSeen.push(opts);return picks.shift()||[];}
      })
    },()=>{},(k,a)=>notices.push([k||null,a||null]));

    await mPersist.choose('usb');
    rapoo.dispatchEvent(Object.assign(new Event('inputreport'),{reportId:7,data:new DataView(Uint8Array.from([64,0,0,0,0,0,1,84]).buffer)}));
    assert.equal(mPersist.sessions.get(rapoo)?.rows.get(0)?.level,84);

    // Select wrong audio TLC of MCHOSE V9 Pro -> banner appears
    await mPersist.choose('usb');
    assert.deepEqual(notices.at(-1),['otherInterface','usb']);

    // Rapoo mouse ticks immediately afterward -> MUST NOT wipe out otherInterface banner!
    rapoo.dispatchEvent(Object.assign(new Event('inputreport'),{reportId:7,data:new DataView(Uint8Array.from([64,0,0,0,0,0,1,83]).buffer)}));
    assert.equal(mPersist.sessions.get(rapoo)?.rows.get(0)?.level,83);
    assert.equal(mPersist.noticeKey,'otherInterface','unrelated peripheral packet must never clear otherInterface');
    assert.deepEqual(notices.at(-1),['otherInterface','usb']);

    // User clicks #notice-action (retry=true) -> passes exclusionFilters hiding 0x000C audio TLC, connects FF90, clears banner!
    await mPersist.choose('usb',true);
    await new Promise(r=>setTimeout(r,25));
    assert.deepEqual(optsSeen[2],{filters:[],exclusionFilters:[{vendorId:0x291d,productId:0x385d,usagePage:0x000c,usage:1}]});
    assert.equal(mPersist.sessions.get(v9Real)?.rows.get(0)?.level,55);
    assert.equal(mPersist.noticeKey,null);
    assert.deepEqual(notices.at(-1),[null,null]);
    mPersist.suspend();
  }finally{globalThis.document=origDoc;}
});

test('1.0.2 Global prevention across ALL peripherals: 100% knowsDevice coverage (incl. VID >= 0x8000), auto-isolated merged collections (no Ambiguous HID report), and full 63/64B Windows parity',async()=>{
  const origDoc=globalThis.document;
  globalThis.document={hidden:false};
  try{
    // 1. Every single one of the 1,818 inventoried VID/PID pairs is covered by knowsDevice() or isSerialOnly()!
    const lines=readFileSync(new URL('../reports/inventory-1.0.2.csv',import.meta.url),'utf8').replace(/^\uFEFF/,'').trim().split(/\r?\n/).slice(1);
    const missing=[];
    let checked=0;
    for(const l of lines){
      const id=l.split(';')[0].replace(/^"|"$/g,'');
      if(!/^[0-9A-F]{4}:[0-9A-F]{4}$/.test(id))continue;
      checked++;
      const [vs,ps]=id.split(':');
      const v=parseInt(vs,16),p=parseInt(ps,16);
      if(!knowsDevice(v,p)&&!isSerialOnly(v,p))missing.push(id);
    }
    assert.ok(checked>=1818,`expected >=1818 pairs, saw ${checked}`);
    assert.deepEqual(missing,[],'every supported HID VID:PID must be recognized by knowsDevice()');
    // Explicitly check high-bit VIDs (>= 0x8000) to guard against signed 32-bit shift bugs
    for(const [v,p] of [[0xb6a4,0x4101],[0xe2b7,0x122c],[0xfff1,0x00dd],[0xa8a6,0x3353],[0x9886,0x002c]]){
      assert.equal(knowsDevice(v,p),true,`high-bit VID ${v.toString(16)}:${p.toString(16)}`);
    }

    // 2. Merged Windows keyboard HIDDevice: 0001:0006 keyboard (output report 0 = 1B LEDs) + FF60:0061 vendor (output report 0 = 64B).
    //    profile() automatically isolates reader.collection so HidLink.length('output', 0) returns 64B instead of throwing Ambiguous HID report!
    let sentLen=0;
    const mergedKbd=Object.assign(new EventTarget(),{
      vendorId:0x36b0,productId:0x3009,productName:'WAVE 75',opened:false,
      collections:[
        col(0x0001,6,0,0,8,1),
        col(0xff60,0x61,0,0,64,64)
      ],
      async open(){this.opened=true;},async close(){this.opened=false;},
      async sendReport(id,buf){
        sentLen=buf.byteLength;
        assert.equal(id,0);assert.equal(buf.byteLength,64);
        const r=new Uint8Array(64);
        if(buf[1]===0x10){r.set([0xaa,0x10,0,0,0,0,0,0x55]);}
        else if(buf[1]===0x30){r.set([0xaa,0x30,0,0,0,0,0,0x55,82]);}
        else return;
        queueMicrotask(()=>this.dispatchEvent(Object.assign(new Event('inputreport'),{reportId:0,data:new DataView(r.buffer)})));
      }
    });
    const mKbd=new Monitor({hid:Object.assign(new EventTarget(),{getDevices:async()=>[],requestDevice:async()=>[mergedKbd]})},()=>{},()=>{});
    await mKbd.choose('usb');
    await new Promise(r=>setTimeout(r,30));
    assert.equal(sentLen,64);
    assert.equal(mKbd.sessions.get(mergedKbd)?.rows.get(0)?.level,82);
    mKbd.suspend();

    // 3. Remaining numbered 63B drivers now also accept Windows 64B payload (65B total):
    for(const [tag,v,p,c] of [
      ['corsair_bragi',0x1b1c,0x0a6b,col(0xff42,1,1,2,64)],
      ['astro_a50_gen5',0x046d,0x0b1c,col(0xff32,0x74,2,2,64)],
      ['razer_kraken_v4',0x1532,0x056c,col(0xff14,1,2,2,64)],
      ['razer_bs_v3x',0x1532,0x057d,feat(0xff00,1,7,64)],
      ['scyrox_v12m_ultra',0x395a,0x000a,col(0xff00,2,8,8,64)],
      ['cherry_pixiu98',0x046a,0x01e8,col(0xff1c,0x92,4,4,64)],
      ['huawei_cd28',0x12d1,0x10dd,col(0xffb0,1,5,5,64)],
      ['ikf_v11pro',0x38b1,0x3411,col(0xff00,1,3,2,64)],
      ['beitong_kp70',0x20bc,0x5130,col(0x00ff,3,2,2,64)],
      ['8bitdo_310b',0x2dc8,0x310b,col(0xff7a,1,2,129,64)]
    ]){
      assert.ok(profile({vendorId:v,productId:p,productName:tag,collections:[c]}),`${tag} must accept 64B Windows payload`);
    }
  }finally{globalThis.document=origDoc;}
});
