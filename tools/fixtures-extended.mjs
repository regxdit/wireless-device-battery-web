// Deterministic synthetic test fixtures for BatteryPeek Web 1.0.3 extended routes.
// Exercises positive descriptor matching, negative page/size rejection, packet decoding, and DOM projection.
import assert from 'node:assert/strict';
import {profile} from '../dist/protocols.js';
import {slipstreamIDs} from '../dist/readers.js';
import {rongyuanIDs,evisionTable,steelMice,eweadnTable,wlmouseTable,cherryKbd,m3proTable} from '../dist/extra.js';
import {SerialLink,serialProfile} from '../dist/serial.js';
import {report,arr,key} from './fixtures-core.mjs';

const col=(usagePage,usage,id,out,n,outN=n)=>({usagePage,usage,inputReports:id==null?[]:[report(id,n)],outputReports:out==null?[]:[report(out,outN)],featureReports:[]});
const feat=(usagePage,usage,id,n)=>({...col(usagePage,usage),featureReports:[report(id,n)]});
const fix=(driver,v,p,collections,name='Peripheral')=>({driver,device:{vendorId:v,productId:p,productName:name,collections}});
const sum=a=>a.reduce((x,y)=>(x+y)&255,0);
const xor=a=>a.reduce((x,y)=>x^y,0);
const nibl=[0,10,6,15,1,12,2,9,14,3,7,13,4,11,5,8];
const bEnc=x=>(nibl[x>>4]<<4)|((x&15)^8);

export function* hardware32(){
  // 01 Logitech
  yield fix('g533',0x046d,0x0a66,[col(0xff43,0x202,17,17,19)]);
  for(const p of [0x0b1c,0x0b0b]) yield fix('astro5',0x046d,p,[col(0xff32,0x74,2,2,63)]);
  // 02 Razer
  for(const p of [0x0574,0x0565,0x056b,0x056c]) yield fix('razer_ff14',0x1532,p,[col(0xff14,1,2,2,63)]);
  // 03 HyperX
  yield fix('hyperx_flight2',0x03f0,0x0ac1,[col(0xff90,0xff00,0,null,64)]);
  for(const p of [0x06be,0x02cc,0x03c6]) yield fix('hyperx_01c0',0x03f0,p,[col(0x01c0,1,12,12,63)]);
  for(const p of [0x0995,0x0795,0x05b7,0x0c9d,0x0fcc,0x069f]) yield fix('hyperx_core',0x03f0,p,[col(0xff13,1,0x66,0x66,61)]);
  for(const p of [0x01bf,0x01c5]){
    const outC={usagePage:0xff90,usage:1,inputReports:[],outputReports:[report(0x70,1),report(0x50,1)],featureReports:[]};
    const inC={usagePage:0xffa0,usage:1,inputReports:[report(0x71,26),report(0x51,3)],outputReports:[],featureReports:[]};
    yield fix('hyperx_tio',0x03f0,p,[outC,inC]);
  }
  yield fix('hyperx_alpha',0x03f0,0x098d,[col(0xff43,0x202,0x21,0x21,30)]);
  for(const p of [0x0696,0x018b,0x0c8c,0x0d93]) yield fix('hyperx_cloud2_hp',0x03f0,p,[col(0xff90,0x303,6,6,19)]);
  for(const [v,p] of [[0x0951,0x170b],[0x0951,0x1713],[0x0951,0x173f],[0x03f0,0x0a8e],[0x03f0,0x0a93],[0x03f0,0x0b93]])
    yield fix('hyperx_stinger',v,p,[feat(0xff00,1,255,63)]);
  // 04 Corsair Slipstream / Bragi unnumbered + direct
  for(const p of [0x2b00,0x1bdc,0x1ba6,0x2b07,0x1b94]) yield fix('bragi-slipstream',0x1b1c,p,[col(0xff42,1,0,0,64)]);
  for(const p of slipstreamIDs.filter(x=>![0x2b00,0x1bdc,0x1ba6,0x2b07,0x1b94].includes(x)))
    yield fix('bragi-usb',0x1b1c,p,[col(0xff42,1,0,0,64)]);
  // 05 Redragon & shared Areson / SinoWealth / Evision
  for(const p of [0xfa07,0xfa08,0xfa4a,0xfa59,0xfa3f,0xfa0c,0xfa0f,0xfa99])
    yield fix('areson',0x25a7,p,[feat(0xff02,2,8,16),col(0xff01,0,9,null,16)]);
  yield fix('sinowealth',0x258a,0x002f,[feat(0xff00,1,5,7)]);
  for(const [v,p] of evisionTable) yield fix('evision',v,p,[col(0xff1c,0x92,4,4,63)]);
  yield fix('evision-iqunix',0x320f,0x5048,[col(0xff1c,0x92,4,4,63)]);
  for(const p of [0x706b,0x706e]) yield fix('evision-g3m',0x320f,p,[col(0xff1c,0x92,4,4,63)]);
  for(const p of [0x5088,0x5055]) yield fix('evision',0x320f,p,[col(0xff1c,0x92,4,4,63)],'AJAZZ AK966');
  // 06-10 Rongyuan / Semico / Gsky
  for(const id of rongyuanIDs) yield fix('rongyuan',id>>>16,id&0xffff,[feat(0xffff,2,0,64)]);
  for(const p of [0x8fff,0xa034,0xa036]) yield fix('semico',0x1a2c,p,[col(0xff02,2,0,0,64)]);
  yield fix('gsky',0x342d,0xe411,[col(0xff60,0x61,0,0,32)]);
  // 12 MCHOSE
  for(const p of [0xf013,0xf015,0xf018,0xf017,0xf019]) yield fix('mchose_a5',0x2023,p,[feat(0xffff,1,0,64)]);
  for(const p of [0x3033,0x300d]) yield fix('mchose_glw',0x3837,p,[col(0xff31,0x74,0,0,64)],'MCHOSE G75 V2 2.4G');
  yield fix('mchose_qhw',0x3837,0x1015,[col(0xff80,1,0x4d,0x4d,63)],'MCHOSE G87 V3 2.4G');
  // 13 ATK Mercury
  yield fix('atk_mercury',0x373b,0x107c,[feat(0xff22,1,0xaa,63)]);
  // 14 AULA
  yield fix('aula_hero',0x372e,0x106c,[col(0xff60,0x61,9,9,19)]);
  for(const [v,p] of [[0x089d,0x062f],[0x088d,0x062e]]) yield fix('aula_sc580',v,p,[col(0xff02,1,0,0,32)]);
  for(const p of [0x5b5f,0x5b5e]) yield fix('aula_sc580se',0x248d,p,[feat(0xff00,1,12,32)]);
  for(const p of [0x22a0,0x22ba]) yield fix('aula_mouse',0x320f,p,[col(0xff1c,0x92,4,4,63)],'AULA-8K Dongle');
  // 16 Machenike & EWEADN
  for(const p of [0xff4c,0xff4e]) yield fix('machenike_l7',0x248a,p,[feat(0x8c,1,0x51,20)],'Machenike L7 Mix');
  for(const [p] of eweadnTable) yield fix('eweadn_s9',0x372e,p,[feat(0xff00,1,3,63)]);
  // 17 Darmoshark M3 Pro / Orbital / WAIZOWL / Keychron M3 4K
  for(const [v,p,,,mode] of m3proTable) yield fix(mode==='orb'?'orbital':'darmoshark_m3pro',v,p,[col(0xff0a,1,0,0,64)]);
  // Stage 2
  for(const [p] of steelMice) yield fix('steel_mouse',0x1038,p,[col(0xffc0,1,0,0,64)]);
  for(const p of [0x1830,0x1872,0x1726,0x172b]) yield fix('steel_rival',0x1038,p,[col(0xffc0,1,0,0,64)]);
  for(const p of [0x12e0,0x12e5]) yield fix('arctis_nova_pro',0x1038,p,[col(0xffc0,1,6,6,16,2)]);
  yield fix('arctis_omni',0x1038,0x2290,[col(0xffc0,1,1,1,17,2)]);
  for(const p of [0x12b3,0x12b6,0x1260,0x12ad,0x1252,0x12c2]) yield fix('arctis_classic',0x1038,p,[col(0xff43,0x202,6,6,6,2)]);
  for(const [p] of cherryKbd) yield fix('cherry_kbd',0x046a,p,[col(0xff1c,0x92,4,4,63)]);
  for(const [p] of wlmouseTable) yield fix('wlmouse',0x36a7,p,[feat(0xffff,1,0,64)]);
  for(const p of [0xae1c,0xae11]) yield fix('ninjutso_v2',0x1915,p,[feat(0xffa0,1,5,31)]);
  for(const p of [0x3402,0x3406,0x5402,0x5403]) yield fix('pulsar_sonix',0x3710,p,[feat(0xff00,1,0,64)]);
  for(const [v,p] of [[0x3057,5],[0x3057,0x1001],[0x3057,0x1002],[0x3057,0x2001],[0x3057,0x2002],[0x3057,0x1011],[0x3710,0x5602],[0x3710,0x9604]])
    yield fix('vaxee',v,p,[feat(0xff05,1,0x0e,62)]);
  yield fix('endgame_4k',0x3367,0x1970,[feat(0xff01,2,0xa1,63)]);
  for(const p of [0x0167,0x0169,0x01b7]) yield fix('coolermaster',0x2516,p,[col(0xff0a,1,0,0,64)]);
  yield fix('msi_mouse',0x0db0,0x9e22,[col(0xff0d,0xb0,0,0,64)]);
  for(const p of [0x0d3b,0x0d3c]) yield fix('msi_mouse',0x0db0,p,[col(0xff00,1,0,0,64)]);
  for(const p of [0x2101,0x2129]) yield fix('nzxt',0x1e71,p,[col(0xffca,1,0x4e,0x4e,63)]);
  for(const p of [0x3071,0x3075]) yield fix('rainy75v2',0x36b0,p,[col(0xff60,0x61,0,null,256)]);
  yield fix('weikav',0x342d,0xe554,[col(0xff60,0x61,0,0,32)]);
  yield fix('fractal',0x36bc,0x0001,[col(0xff00,1,2,2,63)]);
  yield fix('jbl_q800',0x0ecb,0x203e,[{usagePage:0xff00,usage:1,inputReports:[],outputReports:[],featureReports:[report(0x68,63),report(0x49,63)]}]);
  yield fix('pslink',0x054c,0x0ecc,[{usagePage:0xff01,usage:0x20,inputReports:[],outputReports:[],featureReports:[report(0x82,63),report(0xa0,63),report(0xb0,63)]}]);
  yield fix('incott',0x093a,0x522c,[col(0xff05,1,9,null,8)]);
  yield fix('leobog',0x248a,0x5b4a,[col(0xff05,1,9,null,8)]);
  yield fix('fnatic',0x2f0e,0x0203,[col(0xff,1,0,0,64)]);
  for(const p of [0x5128,0x515c,0x516a]) yield fix('beitong_cipher',0x20bc,p,[col(0xff,3,2,2,63)]);
  yield fix('mojhon',0xe2b7,0x122c,[col(0xffab,1,0,0,64)]);
  yield fix('moondrop',0x35d8,0x0133,[col(0x0c,1,0x4b,0x4b,63)]);
  for(const p of [0xf001,0xf002,0xf008,0xf016]) yield fix('xiberia',0x36f9,p,[col(0xff90,1,0x55,0x55,63)]);
  for(const p of [0xd030,0xd031]) yield fix('keychron_mouse',0x3434,p,[feat(0x8c,1,0x51,20)]);
  for(const [p,rid] of [[0xa00b,0xd0],[0xa211,0xe0],[0xa226,0xd0],[0xa228,0xd0]])
    yield fix('hecate_headset',0x35bb,p,[col(0xff02,2,rid,rid,63)]);
  for(const p of [0x18d6,0x194f]) yield fix('rog_strix_go',0x0b05,p,[feat(0xff00,1,255,63)]);
}

export async function exercise32(f,render,select=profile){
  const {driver,device:d}=f,p=select(d);
  const tag=driver+' '+key(d);
  assert.ok(p,tag);
  if(select===profile){
    assert.equal(p.driver,driver,tag);
    // Negative test: wrong usagePage must never select an active driver.
    const bad=structuredClone(d);bad.collections.forEach(c=>{c.usagePage=2;c.usage=7;});
    assert.equal(profile(bad),undefined,tag+' bad page');
    // Negative test: wrong report length must never select an active driver.
    if(!['hyperx_tio','jbl_q800','pslink'].includes(driver)){
      const wrong=structuredClone(d);
      wrong.collections.forEach(c=>{for(const k of ['inputReports','outputReports','featureReports'])for(const r of c[k])r.items[0].reportCount=1;});
      const m=profile(wrong);
      assert.ok(!m?.read&&!m?.init,tag+' wrong length active');
    }
  }
  let writes=0,lastCmd,lastFeat;
  const io={
    pause:async()=>{},
    send:async cmd=>{writes++;lastCmd=cmd;},
    set:async(id,b)=>{writes++;lastFeat=[id,b];},
    get:async id=>{
      switch(driver){
        case 'hyperx_stinger':return lastFeat[1][1]===1?arr(63,0x12,1,0,0,0,0,0,0,0,0,1):arr(63,0x12,5,0,0,0,0,0,0,3,0,0x4e,0x0f); // 3918mV -> ~73%
        case 'sinowealth':return lastFeat[1][0]===0x80?arr(7,0x80,1):arr(7,0x90,0x11,73);
        case 'rongyuan':return arr(64,1,73,68,0,0);
        case 'mchose_a5':return arr(64,0xa1,0,0,0,0,0x83,0,73);
        case 'atk_mercury':
          if(lastFeat[1][0]===1)return arr(63,1,0,0,0,7);
          if(lastFeat[1][7]===0x94)return arr(63,3,4,0x5c,0xfe,0,1);
          return arr(63,3,4,73,0,0,0);
        case 'aula_sc580se':{const r=arr(32,1,0x20,0,1,0,10,0,77,48,53,55);r[17]=73;r[18]=0;r[20]=1;return r;}
        case 'machenike_l7':{const r=arr(20,6,0,0,0x8a,0x24,0x4e,0xff,0,0,d.productId===0xff4e?0:9,73,0);return r;}
        case 'eweadn_s9':{const seq=lastFeat[1][3],cmd=lastFeat[1][4];return arr(63,0,0,2,seq,1,cmd===0x47?1:73);}
        case 'wlmouse':return arr(64,0xa1,0,0,2,0,0x83,0,73);
        case 'ninjutso_v2':{const r=arr(31,0x15);r[8]=73;r[9]=0;r[10]=0;r[11]=1;return r;}
        case 'pulsar_sonix':return arr(64,1,8,0x81,1,0,0,73);
        case 'vaxee':return arr(62,0xa5,lastFeat[1][1],3,1,0,lastFeat[1][1]===0x0b?75:0);
        case 'endgame_4k':{const r=arr(63,1);r[15]=73;return r;}
        case 'jbl_q800':return arr(63,id===0x68?1:73);
        case 'pslink':{
          if(id===0x82)return arr(63,1);
          if(id===0xa0){const r=arr(63);r.set(new TextEncoder().encode('PULSE Explore'));return r;}
          const r=arr(63);r[54]=0xbb;return r; // 11/15 -> 73%
        }
        case 'keychron_mouse':{const r=arr(20,6,1,0,0x34,0x34,0x01,0xd0,0,0,73,0);return r;}
        case 'rog_strix_go':{const r=arr(63,0x1b,0,0xfe,0,0,0,0,1,0,0,0x04,0x0f);return r;} // 3844mV -> 75%
        default:assert.fail(tag);
      }
    },
    askFeature(cmd,parse){
      writes++;
      if(driver==='areson'){
        const r=arr(17,9,4,0,0,0,2,7,0);r[16]=(0x55-sum(r.subarray(0,16)))&255;return parse(r);
      }
      assert.fail(tag);
    },
    ask(cmd,parse){
      writes++;
      let r;
      switch(driver){
        case 'g533':r=arr(20,17,255,7,1,0x0f,0x0a,1);break; // 3850mV -> 50%
        case 'astro5':r=arr(64,2,12,6,0,6,12,73,0,0);break;
        case 'razer_ff14':{
          const isCh=cmd[10]===0x2a,dom=cmd[9];
          r=arr(64,2,2,cmd[2],0,0,0,5,0,0x80,dom,cmd[10],1,1,isCh?0:73);
          r[62]=xor(r.subarray(1,62));break;
        }
        case 'hyperx_core':r=cmd[1]===0x89?arr(62,0x66,0x89,1,0,73):arr(62,0x66,0x8a,0);break;
        case 'hyperx_01c0':r=arr(64,12,2,3,1,0,6,73);break;
        case 'hyperx_tio':
          if(cmd[0]===0x70){r=arr(27,0x71,2,0,0,1,0xf0,0x03,0xbe,0x05);}
          else{r=arr(4,0x51,cmd[1],73,0);}
          break;
        case 'hyperx_alpha':r=arr(31,0x21,0xbb,cmd[2],cmd[2]===3?0:cmd[2]===0x0b?73:0);break;
        case 'hyperx_cloud2_hp':r=cmd[3]===2?arr(20,6,255,0xbb,2,0,0,0,73):arr(20,6,255,0xbb,3,0);break;
        case 'bragi-slipstream':
        case 'bragi-usb':{
          const slot=cmd[1]-8,prop=cmd[3];
          const val=prop===54?2:prop===18?0x2b22:730;
          r=arr(64,slot,2,0,val&255,val>>8);break;
        }
        case 'evision':r=arr(64,4,cmd[1],cmd[2],0x1a,0,0,0,0,73,0);break;
        case 'evision-iqunix':r=arr(64,4,0,0,0x1a,0,0,0,1,73,1);break;
        case 'evision-g3m':r=arr(64,4,0x20,0,0x1a,0,0,0,0,73,0);break;
        case 'aula_mouse':r=cmd[3]===0x1a?arr(64,4,0,0,0x1a,0,0,0,0,73,0):arr(64,4,0,0,cmd[3],0,0,0,0);break;
        case 'cherry_kbd':r=arr(64,4,0,0,0x1a,0,0,0,0,73,0);break;
        case 'semico':r=arr(64,0xaa,0x55,0xcc,0x33,0x0e,73,1);break;
        case 'gsky':r=arr(32,5,0xa1,1,10,7,0x8b,0,0,73);break;
        case 'mchose_glw':{
          r=arr(64,0xaa,5,0,0,56,0,0,0);r[40]=73;
          r[3]=(sum(r.subarray(4,8))+sum(r.subarray(8,64)))&255;break;
        }
        case 'mchose_qhw':r=arr(64,0x4d,1,3,2,4,9,0,cmd[7],0,73);break;
        case 'aula_hero':{
          r=arr(20,9,0x66,5,1,0x0e,0x87,0,0,0,0,0,73,0);r[19]=sum(r.subarray(1,19));break;
        }
        case 'aula_sc580':{
          r=arr(32,0x30,0,1,11,77,49,51,55,0,0,0,0,0,73,1);r[31]=sum(r.subarray(4,31));break;
        }
        case 'darmoshark_m3pro':
        case 'orbital':{
          r=arr(64,cmd[1],0,driver==='orbital'?0x8e:0x8c,1,0,0,73);
          r[63]=(0xa1-sum(r.subarray(0,63)))&255;break;
        }
        case 'steel_mouse':{
          const pct=[0x1890,0x1892].includes(d.productId);
          r=pct?arr(64,cmd[1],0,73):arr(64,cmd[1],16);break; // (16-1)*5 = 75%
        }
        case 'steel_rival':r=arr(64,73,0,0);break;
        case 'arctis_nova_pro':{r=arr(16,6);r[6]=6;r[7]=4;r[15]=0;break;} // 6/8
        case 'arctis_omni':{r=arr(17,1,0xb0);r[6]=73;r[7]=50;r[14]=8;r[15]=0;break;}
        case 'arctis_classic':r=d.productId===0x12c2?arr(6,0,0,0,0x8b,0):[0x12b3,0x12b6].includes(d.productId)?arr(6,6,0x12,0,73):arr(6,6,0x18,73);break;
        case 'coolermaster':{r=arr(64,0x47,0x81,0x50);r[10]=73;r[11]=0;r[12]=1;break;}
        case 'msi_mouse':{r=arr(64,0x0f,0x20);r[14]=73;break;}
        case 'nzxt':{r=arr(64,0x4e,2,0x97);r[17]=73;r[22]=0;break;}
        case 'weikav':r=arr(32,0x2e,0,73,6,2,2,0);break;
        case 'fractal':{r=arr(64,2,0xf1,0x21,0);r[15]=73;break;}
        case 'fnatic':r=arr(64,0x0c,73);break;
        case 'beitong_cipher':r=arr(64,2,bEnc(0x15),bEnc(73),bEnc(0),bEnc(0));break;
        case 'mojhon':{r=arr(64,0xa5,6,4,73,0);r[5]=sum(r.subarray(0,5));break;}
        case 'moondrop':r=cmd[2]===0x31?arr(10,0x4b,0x80,0x31,1,1):arr(12,0x4b,0x80,0x27,6,0,0,0,0,1,73);break;
        case 'xiberia':r=d.productId===0xf002?arr(64,0x55,0x10,9,1,73):[0xf001,0xf016].includes(d.productId)?arr(64,0x55,0x10,1,0,1,0,73):arr(64,0x55,0x65,0,73);break;
        case 'hecate_headset':r=arr(64,cmd[0],0x35,0xbb,cmd[0]===0xe0?7:10,0,1,73,0);break;
        default:assert.fail(tag);
      }
      return parse(r);
    }
  };
  let x;
  if(driver==='hyperx_flight2') x=p.input(arr(64,0xfb,0x13,0,73));
  else if(driver==='rainy75v2') x=p.input(arr(256,0xbe,0xbb,6,73,0,0xed));
  else if(driver==='incott') x=p.input(arr(9,9,73,0));
  else if(driver==='leobog') x=p.input(arr(9,9,73,0));
  else x=await p.read(io);
  if(!x&&select!==profile)return null;
  assert.ok(x,tag+' reading');
  const first=x.samples?.[0]||x;
  const display=first.bars!=null?first.bars+'/'+(first.scale||4):(first.estimate?'≈':'')+first.level+'%';
  if(render)await render(d,p,x,display,io);
  return {id:key(d),driver,name:p.name,kind:p.kind,via:first.via||p.via,display,writes,charging:first.charging,external:first.external,device:d};
}

export async function serial32(render){
  let ctrl,closed=0;
  const info={usbVendorId:0x1532,usbProductId:0x052c};
  const port={getInfo:()=>info,collections:[],vendorId:0x1532,productId:0x052c,
    readable:new ReadableStream({start(c){ctrl=c;}}),
    writable:new WritableStream({write(q){
      assert.equal(q.length,28);assert.equal(q[6],0x24);
      const rep=arr(31,4,0x0e,0x1c,1,0xf3,0xff,0,2,0x20,0x24,0,0,0,70);
      ctrl.enqueue(rep.slice(0,9));ctrl.enqueue(rep.slice(9));
    }}),close:async()=>{closed++;}};
  const io=new SerialLink(port),p=serialProfile(port),x=await p.read(io);
  assert.equal(x.level,70);assert.equal(x.estimate,true);io.stop();
  await new Promise(r=>setImmediate(r));assert.equal(closed,1);
  if(render)await render(port,p,x,'≈70%',io);
  return [{id:'1532:052C',driver:'kraken_serial',name:p.name,kind:p.kind,via:p.via,display:'≈70%',writes:1,charging:x.charging,device:port}];
}
