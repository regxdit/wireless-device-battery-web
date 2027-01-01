// Deterministic synthetic test fixtures for BatteryPeek Web 1.0.3 wave routes.
// Exercises positive descriptor matching, negative page/size rejection, packet decoding, and DOM projection.
import assert from 'node:assert/strict';
import {profile} from '../dist/protocols.js';
import {rawmRx,rawmCable,em901xTable,sxsMice,pressplayTable,blkHeadsets} from '../dist/waves.js';
import {report,key} from './fixtures-core.mjs';

const arr=(n,a)=>{const r=new Uint8Array(n);r.set(a);return r;};

const col=(usagePage,usage,id,out,n,outN=n)=>({usagePage,usage,inputReports:id==null?[]:[report(id,n)],outputReports:out==null?[]:[report(out,outN)],featureReports:[]});
const feat=(usagePage,usage,id,n)=>({...col(usagePage,usage),featureReports:[report(id,n)]});
const fix=(driver,v,p,collections,name='Peripheral')=>({driver,device:{vendorId:v,productId:p,productName:name,collections}});
const sum=a=>a.reduce((x,y)=>(x+y)&255,0);
function crc16ccitt(a){
  let c=0xffff;
  for(const b of a){c^=b<<8;for(let i=0;i<8;i++)c=c&0x8000?((c<<1)^0x1021)&0xffff:(c<<1)&0xffff;}
  return c;
}
function crc16ibm(a){
  let c=0xffff;
  for(const b of a){c^=b;for(let i=0;i<8;i++)c=c&1?((c>>1)^0x8005)&0xffff:(c>>1)&0xffff;}
  return c;
}
function teaEncrypt(buf,off){
  const K=[0xcaa5baca,0xbc2a8a6d,0xca5a9eba,0x9bb88bca],D=0x9e3779b9;
  const dv=new DataView(buf.buffer,buf.byteOffset+off,8);
  let a=dv.getUint32(0,true),b=dv.getUint32(4,true),s=0;
  for(let i=0;i<32;i++){
    s=(s+D)>>>0;
    a=(a+((((b<<4)+K[0])>>>0)^((b+s)>>>0)^(((b>>>5)+K[1])>>>0)))>>>0;
    b=(b+((((a<<4)+K[2])>>>0)^((a+s)>>>0)^(((a>>>5)+K[3])>>>0)))>>>0;
  }
  dv.setUint32(0,a,true);dv.setUint32(4,b,true);
}

export function* hardware10(){
  // Wave 1 & 4 routes:
  yield fix('vgn_beiying',0x258a,0x0150,[col(0xff02,2,0x13,0x13,19)]);
  yield fix('vgn_hub',0x25aa,0x2012,[col(0xff01,0x10,0,0,64)]);
  yield fix('rog_pelta',0x0b05,0x1d41,[col(0xff00,1,0xcc,0xcc,63)]);
  yield fix('rog_cetra',0x0b05,0x1cac,[col(0xff00,1,0xcc,0xcc,63)]);

  // Wave 2: Esports mice (Finalmouse, Hitscan cables, Scyrox, RAWM, DAREU, EM901X/Fantech/Kensington/ENDORFY/G-Wolves/Lenovo, EWEADN G2)
  yield fix('finalmouse',0x361d,0x0100,[col(0xff00,1,5,4,63)]);
  for(const p of [0x0300,0x0301]) yield fix('finalmouse',0x361d,p,[col(0xff00,1,2,1,63)]);
  for(const p of [0x0136,0x0194]) yield fix('hitscan_cable',0x3770,p,[feat(0xffff,0,0,64)]);
  yield fix('scyrox',0x395a,0x000a,[col(0xff00,2,8,8,63)]);
  yield fix('scyrox_v12m',0x395a,0x0006,[col(0xff00,2,8,8,63)]);
  for(const p of [...rawmRx,...rawmCable]) yield fix('rawm',0x1915,p,[col(0xff00,1,0,0,64)]);
  for(const p of [0x0042,0x0046,0x1131,0x1148]) yield fix('dareu_togran',0x260d,p,[feat(0x000c,1,0x0a,64)]);
  yield fix('dareu_togran',0x260d,0x0037,[feat(0x000c,1,0,64)]);
  for(const [v,p] of em901xTable) yield fix('dareu_em901x',v,p,[feat(0xff02,2,8,16),col(0xff01,0,9,null,16)]);
  yield fix('eweadn_g2',0x1d57,0xa001,[col(0xff01,1,0x11,null,4)]);

  // Wave 3: Mechanical & Custom Keyboards (NuPhy, EVO75s, QwertyKey, WOBKEY/PMO/VIA, 8BitDo Retro87, I-CHIP, Lofree, CHERRY, RK, Akko, Icefall)
  for(const p of [0xa011,0x8f01,0x2620,0x1036]) yield fix('nuphy',0x19f5,p,[col(1,0,0,0,64)]);
  yield fix('evo75s',0x19f5,0x8f17,[col(1,0,0,0,64)]);
  yield fix('qwertykey',0x248a,0xff41,[feat(0x008c,1,0x51,20)],'QKM1');
  for(const p of [0x3002,0x3009,0x3004,0x302b,0x3012]) yield fix('via_pmo',0x36b0,p,[col(0xff60,0x61,0,0,32)]);
  yield fix('retro87',0x2dc8,0x2028,[col(1,6,1,null,8),col(0xffa0,1,2,0x81,63)]);
  yield fix('ichip',0x056d,0xc077,[col(0xff00,1,0x0a,0x0a,63)]);
  yield fix('lofree_hyzen',0x388d,0x0025,[col(0xff1c,0x92,8,8,63)]);
  yield fix('cherry_pixiu98',0x046a,0x01e8,[col(0xff1c,0x92,4,4,63)]);
  yield fix('bytech916',0x258a,0x0193,[feat(0xff00,1,9,519)]);
  yield fix('bytech916',0x258a,0x0218,[feat(0xff00,1,9,519)]);
  yield fix('bytech916',0x258a,0x010c,[feat(0xff00,1,6,519)]);
  yield fix('akko_yzw',0x25a7,0x2420,[feat(1,6,0,64)]);
  yield fix('icefall_g375',0x379a,0x0921,[col(0xff87,0x20,6,6,63)]);

  // Wave 6 & 7: Poly, HAVIT, Niceboy/Zircon, Raigor/HS6209, Thunderobot, SXS/Yixintong, IPI, Ulanzi, CROCIRIS, DARKRIM, PressPlay/AJAZZ NearLink, ROCCAT, Huawei, Xiaomi, ATK Battle Axe, ZD, DAREU A3, Yealink, Realtek8K, Lingbao, Turtle Beach, MSI Versa, Darmoshark V2, Machenike L8/ARDOR, VGN Siren, iKF, XIBERIA K03S, Chimera, Zebronics
  for(const p of [0x02ee,0x02f7]) yield fix('poly',0x047f,p,[col(0xffa2,3,7,7,63)]);
  yield fix('havit_houyi',0x32c2,0x0027,[col(0xff0f,1,0x0e,0x0e,31,15)]);
  for(const [v,p] of [[0x248a,0xfa02],[0x331a,0x502d],[0x331a,0x502e],[0x331a,0x503c]]) yield fix('niceboy_zircon',v,p,[col(1,0,5,5,32)]);
  for(const p of [0x5032,0x503f]) yield fix('zircon_880',0x331a,p,[feat(0xff00,1,3,63)]);
  for(const [v,p] of [[0x1ea7,0x0066],[0x1ea7,0x0064],[0x32c2,0x0064],[0x32c2,0x0066]]) yield fix('raigor',v,p,[col(0xffb5,1,0xb5,0xb5,7)]);
  yield fix('hs6209',0x32c2,0x0018,[col(0xffb5,1,0xb5,0xb5,7)]);
  yield fix('ml903_nearlink',0x369b,0x0024,[col(0xffa0,2,0xa1,0xa0,63)]);
  yield fix('sxs_w910',0xb6a4,0x4101,[feat(0xff01,1,6,40)]);
  for(const [v,p] of sxsMice) yield fix('sxs_w910',v,p,[feat(0xff01,1,6,40)]);
  yield fix('piao',0x372e,0x1014,[feat(0xff00,1,3,63)]);
  for(const [v,p] of [[0x391d,0x1a2e],[0x391d,0x1a37],[0x372e,0x10f8],[0x372e,0x10f9]]) yield fix('mouse_uni',v,p,[col(0xff04,1,8,8,63)]);
  yield fix('ulanzi',0xfff1,0x00dd,[col(0xfffc,1,0x55,0x55,63)]);
  yield fix('crociris',0x36f9,0xaa20,[col(0xff0a,1,0,0,64)]);
  yield fix('darkrim',0x3654,0x6901,[col(0xff02,2,0,0,64)]);
  for(const [p] of pressplayTable) yield fix('pressplay_ajazz',0x7768,p,[col(0xffb2,1,6,6,63)]);
  for(const p of [0x2cb2,0x2cb6]) yield fix('roccat_xp_air',0x1e7d,p,[feat(0xff03,0xff00,6,29)]);
  for(const p of [0x10dd,0x10db]) yield fix('huawei_cd28',0x12d1,p,[col(0xffb0,1,5,5,63)]);
  yield fix('xiaomi_mi4pro',0x2717,0x50fc,[col(0xff03,0,0,0,32)]);
  yield fix('feature09_mouse',0x258a,0x0138,[feat(0xff02,2,9,519)]);
  yield fix('atk_battle_axe',0x413d,0x2131,[col(0xff10,1,0x81,0x80,63)]);
  yield fix('zd_legend',0x413d,0x2204,[col(0xff7a,1,0,0,64)]);
  yield fix('dareu_a3',0x260d,0x2043,[col(0x008c,1,2,2,63)]);
  yield fix('yealink',0x6993,0xb204,[col(0xff00,0,0xc8,0xc8,63)]);
  for(const p of [0xffe0,0xffe5]) yield fix('realtek_8k',0x0bda,p,[col(0xffc1,1,0xb6,0xb5,63)]);
  yield fix('lingbao',0x088d,0x052f,[feat(0xff00,1,0x0f,32)]);
  yield fix('tb_burst_air',0x10f5,0x5004,[feat(0xff00,1,3,63)]);
  for(const p of [0x2280,0x225e]) yield fix('tb_airoha',0x10f5,p,[col(0xff13,1,7,6,61)]);
  yield fix('msi_versa',0x0db0,0xcbe2,[col(0xff02,2,0,0,64)]);
  for(const p of [0x0801,0x0805]) yield fix('darmoshark_v2',0x1915,p,[col(0xff0a,1,0,0,64)]);
  yield fix('telink_51',0x248a,0xffe2,[feat(0xff01,1,0x51,20)]);
  yield fix('telink_51',0x248a,0xff43,[feat(0x008c,1,0x51,20)]);
  for(const p of [0x0003,0x0010]) yield fix('vgn_siren',0x391d,p,[col(0x008c,1,2,2,12,64)]);
  for(const p of [0x3411,0x3412,0x3419,0x341a]) yield fix('ikf',0x38b1,p,[col(0xff00,1,3,2,63)]);
  for(const [v,p,n] of blkHeadsets) yield fix('blk_headset',v,p,[col(0xff90,1,0x55,0x55,64)],n);
  yield fix('xiberia_k03s',0x10d6,0x4801,[col(0xff90,1,0x55,0x55,63)],'XIBERIA K03S');
  yield fix('chimera_v2',0x3554,0xf512,[col(0xff02,2,8,8,16)]);
  yield fix('zebronics',0x3554,0xfc0a,[feat(0xff02,2,6,7)]);
}

function mock10(f){
  const {driver,device}=f,p=device.productId;
  let writes=0,lastSet=[],lastCmd=0;
  const io={
    get writes(){return writes;},
    pause:async()=>{},
    send:async b=>{writes++;lastCmd=b[1]||b[0];},
    set:async(id,d)=>{writes++;lastSet=[id,...d];},
    get:async id=>{
      if(driver==='ajazz_8k') return arr(4,[0,0,73]);
      if(driver==='razer_nari') return arr(63,[0x0f,0x05,0xfe,0x12,0x04,0x1f,0x08,0x05,3,5,2,0x0f,0xa0,80]);
      if(driver==='hitscan_cable') return arr(64,[0xa1,0,2,2,0,0x83,0,73]);
      if(driver==='dareu_togran'){
        if(p===0x0037) return arr(64,[0x12,3,7,0x80,0,0,0,73,100]);
        if(lastSet[4]===0xa0) return arr(64,[0x02,6,0,0xa0,0,0,1,1,0,0x46]);
        return arr(64,[0x12,4,7,0x80,0,0,0,73,100]);
      }
      if(driver==='qwertykey') return arr(20,[6,1,0,0x8a,0x24,0x20,0xff,0,0,0x0b,73,0]);
      if(driver==='zircon_880') return arr(63,[0x50,0,0x0b,2,1,73]);
      if(driver==='sxs_w910') return arr(40,[0,lastSet[2],0x81,lastSet[4],0,0,0,3,1,73]);
      if(driver==='piao') return arr(63,[0x50,0,1,0,lastSet[5],lastSet[6],lastSet[5]===0x47?1:73]);
      if(driver==='roccat_xp_air'){
        if(lastSet[3]===4) return arr(29,[0,0,8]);
        if(lastSet[3]===5) return arr(29,[0,0,8,0,0,0,0,0,0,0,0,0,1]);
        return arr(29,[0,0x44,8,3,0,1,73]);
      }
      if(driver==='feature09_mouse') return arr(519,[0x0c,9,1,1,0,1,0,73]);
      if(driver==='bytech916') return arr(519,[0x87,0,0,1,0,2,0,73,0]);
      if(driver==='akko_yzw') return arr(64,[0,73,0,1,0,1]);
      if(driver==='lingbao') return arr(32,[0,0,0,0,0,0,0x4d,0x35,0x33,0x36,0,0,0x4c,0x58,0,0,0,73,0]);
      if(driver==='tb_burst_air'){
        const cmd=lastSet[2];
        if(cmd===0x80||cmd===0x81) return arr(63,[cmd,0,0,0]);
        if(lastSet[6]===0x40) return arr(63,[0x82,0,10,0,0x40,0,0,0,0,0,0,10,0,0]);
        return arr(63,[0x82,0,11,0,0x81,0,0,0,0,0,73,0,0]);
      }
      if(driver==='telink_51') return arr(20,[6,1,0,0x8a,0x24,0,0,0,0,9,73,0]);
      if(driver==='zebronics') return arr(7,[0,2,0,0xdb,73,0x14,0x80]);
      throw Error('unexpected get '+driver+' '+id);
    },
    askFeature:async(req,fn)=>{
      writes++;
      if(driver==='atk_nano') return fn(arr(11,[0x82,0,0,0,0,0,0,0,73,1]));
      if(driver==='dareu_em901x') return fn(arr(17,[9,4,0,0,0,0,73,0]));
      throw Error('unexpected askFeature '+driver);
    },
    ask:async(req,fn)=>{
      writes++;
      if(driver==='ajazz_aj200p'){const r=arr(128,[0x0a,0x13,55,0]);r[18]=73;r[20]=1;return fn(r);}
      if(driver==='aula_hub'){const r=arr(32,[0x55,0x10,0x18]);r[25]=73;return fn(r);}
      if(driver==='atk_zero') return fn(arr(64,[8,0x72,0,0,0,req[6],1,req[6]===7?73:0]));
      if(driver==='vgn_beiying'){const r=arr(20,[0x13,0x4a]);r[5]=73;return fn(r);}
      if(driver==='vgn_hub'){
        if(req[0]===0x20){const r=arr(18,[0x20]);r[8]=8;r[16]=2;r[17]=73;return fn(r);}
        if(req[0]===0xa0) return fn(arr(32,[0xa0,2,0x25,73]));
        const hdr=req[3]===0xa5?[0xaa,0x30]:[0x55,0x30];
        const r=arr(64,hdr);r[8]=73;r[9]=0;return fn(r);
      }
      if(driver==='rog_scope_rx') return fn(arr(64,[0x12,1,0,0,0,73,2,1,0]));
      if(driver==='rog_pelta') return fn(req[2]===7?arr(64,[0xcc,0x12,7,0,0,10,73,15]):arr(64,[0xcc,0x12,8,0,0,0]));
      if(driver==='rog_cetra') return fn(arr(64,[0xcc,0x12,0x12,0,0,73,80,90]));
      if(driver==='rog_delta_s') return fn(arr(64,[0x12,7,0,0,0,73]));
      if(driver==='finalmouse'){
        const id=p===0x0100?5:2;
        fn(arr(10,[id,3,37,1,0]));
        return fn(arr(10,[id,5,38,3,73,0xa8,0x0f]));
      }
      if(driver==='scyrox') return fn(arr(64,[8,0x0e,0,1,73,0,1]));
      if(driver==='scyrox_v12m'){const r=arr(64,[8,1,0,1,2,2,0,3]);r[20]=73;return fn(r);}
      if(driver==='rawm'){
        const payload=new TextEncoder().encode('{"dn":"LEVIATHAN V4","battery":73,"chr":0,"x":1}');
        const cable=rawmCable.includes(p);
        const r=cable?arr(64,[0x80|payload.length,...payload]):arr(64,[0xc0,0x80|payload.length,...payload]);
        return fn(r);
      }
      if(driver==='nuphy'){const r=arr(64,[0xaa,5,0,0,1,0x20,0,0,70]);r[3]=sum(r.subarray(4));return fn(r);}
      if(driver==='evo75s'){
        if(req[2]===4){const r=arr(64,[0xaa,4,0,0,0,0,0,0,1]);r[3]=sum(r.subarray(4));return fn(r);}
        const r=arr(64,[0xaa,5,0,0,0,0,0,0,73]);r[3]=sum(r.subarray(4));return fn(r);
      }
      if(driver==='poly'){
        if(req[8]===1) return fn(arr(64,[7,1,1,0x10,7,req[5]===0?0:2,0,0,8,1,2]));
        return fn(arr(64,[7,1,1,0x10,11,2,0,0,3,0x0a,0x1a,8,11,0]));
      }
      if(driver==='havit_houyi'){const r=arr(32,[0x0e,0x20,3,0x13,0x43,7,0x1b,0,73,0x89]);return fn(r);}
      if(driver==='niceboy_zircon') return fn(arr(33,[5,0x28,0xfa,0x48,0xea,0x03,0]));
      if(driver==='raigor') return fn(arr(8,[0xb5,0x67,1,2,3,4,0,73]));
      if(driver==='hs6209') return fn(arr(8,[0xb5,1,1,73,0,0,0,0]));
      if(driver==='ml903_nearlink'){const r=arr(64,[0xa1,2]);r[20]=2;r[21]=0x25;r[22]=73;return fn(r);}
      if(driver==='mouse_uni'){const r=arr(64,[8,2,0,0,4,0,1,73,0,0]);r[9]=(0xff-sum(r.subarray(0,9)))&255;return fn(r);}
      if(driver==='ulanzi'){
        const r=arr(64,[0x55]);
        r.set([0x81,1,2,0x11,0xab,0x0e,73,0,0xea,1,0,0,0,0,0,0],1);
        teaEncrypt(r,1);teaEncrypt(r,9);return fn(r);
      }
      if(driver==='crociris') return fn(arr(64,[0x55,0x12,4,0,0,73,0,1]));
      if(driver==='darkrim'){
        const seq=req[2];
        const body=new Uint8Array([0xfe,seq,0x10,0,2,0,0,3,0,1,1,73]);
        const c=crc16ccitt(body);
        return fn(arr(64,[...body,c>>8,c&255]));
      }
      if(driver==='pressplay_ajazz'){const r=arr(64,[6,5,0x26]);r[13]=73;return fn(r);}
      if(driver==='via_pmo'){
        if(req[2]===0x10){const r=arr(32,[0xaa,0x10,0,0,0,0,0,0x55,0,0xb0,0x36,9,0x30]);return fn(r);}
        if(req[2]===0x30){const r=arr(32,[0xaa,0x30,0,0,0,0,0,0x55,73]);return fn(r);}
        return fn(arr(32,[8,0,7,73]));
      }
      if(driver==='retro87') return fn(arr(64,[2,4,3,req[2],0,0,0,0,0,0,req[2]===0x0b?1:73]));
      if(driver==='ichip'){const r=arr(64,[0x0a,5]);r[14]=73;return fn(r);}
      if(driver==='lofree_hyzen') return fn(arr(64,[8,4,0,0,0,0,73]));
      if(driver==='cherry_pixiu98') return fn(arr(64,[4,0,0,0x1a,0,0,0,1,73,0]));
      if(driver==='huawei_cd28') return fn(arr(64,[5,0,0,0x1a,0,0,0,1,73,0]));
      if(driver==='xiaomi_mi4pro') return fn(arr(32,[0x16,2,1,73]));
      if(driver==='atk_battle_axe'){const r=arr(64,[0x81,0xf9,0,0,0x0f]);r[13]=0x10;return fn(r);}
      if(driver==='zd_legend') return fn(arr(64,[0x5a,1,3,1,73,0]));
      if(driver==='icefall_g375') return fn(arr(64,[6,0x1f,0,0,0,0,0,0x55,73,0]));
      if(driver==='dareu_a3'){const r=arr(64,[2,0x12,1,0,73]);const c=crc16ibm(r.subarray(0,62));r[62]=c>>8;r[63]=c&255;return fn(r);}
      if(driver==='yealink'){const r=arr(64,[0xc8,0x39,0,0,0x3f,0,0x4a,0,0xda,0xda,0xda,0xda,0,0,0,0,0,0xc8,3,0,0,0x10,0x0e,0,0,0,0,73,0,0,0]);return fn(r);}
      if(driver==='realtek_8k'){const r=arr(64,[0xb6,req[1]]);r[20]=73;return fn(r);}
      if(driver==='tb_airoha') return fn(arr(62,[7,10,0x80,5,0x5d,5,0,0xd6,0x0c,0,0,73]));
      if(driver==='msi_versa') return fn(arr(64,[0xaa,1,0,73]));
      if(driver==='darmoshark_v2'){const r=arr(64,[1,0,0,1,1,0,0x15,0x19,0,0,0,73]);r[63]=(0xa1-sum(r.subarray(0,63)))&255;return fn(r);}
      if(driver==='vgn_siren') return fn(arr(13,[2,0x0b,1,0,6]));
      if(driver==='ikf') return fn(arr(64,[3,0x55,0x80,0,0,0,0xff,1,2,0x0c,73,0xaa]));
      if(driver==='blk_headset') return fn(arr(65,[0x55,0x65,73,2]));
      if(driver==='xiberia_k03s') return fn(arr(64,[0x55,0x65,73,2]));
      if(driver==='chimera_v2') return fn(arr(17,[8,4,0,0,0,0,73,0]));
      throw Error('unexpected ask '+driver);
    }
  };
  return io;
}

export async function exercise10(f,render,select=profile){
  const p=select(f.device);
  if(select!==profile&&!p)return null;
  assert.ok(p,f.driver+' '+key(f.device));
  if(select===profile){
    const bad={...f.device,collections:[col(0xff99,0x0099,1,1,2)]};
    assert.equal(select(bad),undefined,'negative '+f.driver+' '+key(f.device));
  }
  const io=mock10(f);
  let x;
  if(p.read) x=await p.read(io);
  else if(f.driver==='eweadn_x23') x=p.input(arr(32,[4,1,2,2,73]));
  else if(f.driver==='solakaka') x=p.input(arr(32,[4,1,1,1,73,0]));
  else if(f.driver==='eweadn_g2') x=p.input(arr(5,[0x11,0x10,0x48,1,73]));
  else if(f.driver==='glorious_rx') x=p.input(arr(8,[6,0xfb,73]));
  else if(f.driver==='msi_gm41') x=p.input(arr(7,[0xa0,0x4d,7,0,0x94,0,0x94]));
  else if(f.driver==='sony_pulse3d') x=p.input(arr(8,[0xb0,5,64,73,0x0c,0x13,0x11,0]));
  if(select!==profile&&!x)return null;
  assert.ok(x,f.driver+' '+key(f.device)+' empty');
  const display=x.bars!=null?x.bars+'/'+(x.scale??4):(x.estimate?'≈':'')+x.level+'%';
  if(render) await render(f.device,p,x,display,io);
  return {id:key(f.device),driver:p.driver||f.driver,name:p.name,kind:p.kind,via:p.via,display,writes:io.writes,x};
}
