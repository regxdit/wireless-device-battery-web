// Deterministic synthetic test fixtures for BatteryPeek Web 1.0.0 expansion (346 brand-new verified pairs).
import assert from 'node:assert/strict';
import {profile} from '../dist/protocols.js';
import {arbiterTable,sprimeTable,bsV3xTable,knownRows} from '../dist/known.js';
import {report,key} from './fixtures-core.mjs';

const arr=(n,a)=>{const r=new Uint8Array(n);r.set(a);return r;};
const sum=a=>a.reduce((x,y)=>(x+y)&255,0);
const col=(usagePage,usage,id,out,n,outN=n)=>({usagePage,usage,inputReports:id==null?[]:[report(id,n)],outputReports:out==null?[]:[report(out,outN)],featureReports:[]});
const feat=(usagePage,usage,id,n)=>({...col(usagePage,usage),featureReports:[report(id,n)]});
const fix=(driver,v,p,collections,name='Peripheral')=>({driver,device:{vendorId:v,productId:p,productName:name,collections}});

function krCol(fam,isCable){
  switch(fam){
    case 'compx':return [col(0xff02,2,8,8,16)];
    case 'bitmouse':case 'bitmouse_cable':return [col(0xff05,1,8,8,63)];
    case 'holtek':return [{usagePage:0xff10,usage:1,inputReports:[report(0,16)],outputReports:[],featureReports:[report(0,8)]}];
    case 'drivercore':return [feat(0xffff,0,0,64)];
    case 'drivercore_near':return [feat(0xffa0,2,0,64)];
    case 'launcher':case 'crociris':return [col(0xff0a,1,0,0,64)];
    case 'icarus':return [col(0xffb2,1,6,6,63)];
    case 'raigor':return [col(0xffb5,1,0xb5,0xb5,7)];
    case 'telink':return [feat(0x008c,1,0x51,20)];
    case 'sinowealth':return [feat(0xff00,1,5,7)];
    case 'nearlink':return [col(0xffa0,2,0xa1,0xa0,63)];
    case 'yjx':return [col(0xff01,0x10,0,0,64)];
    case 'evision_mouse':case 'hecate_mouse':case 'evision':case 'evision_atk':return [col(0xff1c,0x92,4,4,63)];
    case 'scyrox':return [col(0xff00,2,8,8,63)];
    case 'delux_m800':return [feat(0xff00,1,12,32)];
    case 'semico_mouse':case 'semico':return [col(0xff02,2,0,0,64)];
    case 'hecate':{const rid=isCable?0xe0:0xd0;return [col(0xff02,2,rid,rid,63)];}
    case 'xiberia':return [col(0xff90,1,0x55,0x55,63)];
    default:throw Error('unknown family '+fam);
  }
}

export function* hardware11(){
  for(const [p,name] of arbiterTable) yield fix('arbiter',0x373e,p,[feat(0xffff,0,0,64)],name);
  for(const [p] of sprimeTable) yield fix('sprime',0x1915,p,[feat(0xffa0,1,5,31)],'Sprime PM1');
  for(const [p,,xbox] of bsV3xTable) yield fix('blackshark_v3x',0x1532,p,[feat(xbox?0xff82:0xff00,1,7,63)],'BlackShark V3 X');
  yield fix('steelseries_elite',0x1038,0x2244,[col(0xffc0,1,1,1,63)],'Arctis Nova Elite');
  yield fix('xiberia_c001',0x36f9,0xc001,[col(0xff90,1,0x55,0x55,64)],'XIBERIA K03S');
  yield fix('mchose_a5_ultra',0x0bda,0x4762,[feat(0xff01,1,0x11,64)],'MCHOSE A5 Ultra');
  for(const [v,p,fam,name,isCable] of knownRows) yield fix('kr_'+fam,v,p,krCol(fam,isCable),name||'Peripheral');
}

function mock11(f){
  const {driver,device}=f;
  let writes=0,lastSet=[];
  const io={
    get writes(){return writes;},
    pause:async()=>{},
    send:async()=>{writes++;},
    set:async(id,d)=>{writes++;lastSet=[id,...d];},
    get:async id=>{
      if(driver==='arbiter'||driver==='kr_drivercore'||driver==='kr_drivercore_near') return arr(64,[0xa1,0,0,2,0,0x83,0,73]);
      if(driver==='sprime') return arr(31,[0x15,0,0,0,0,0,0,0,73,0,0,1]);
      if(driver==='blackshark_v3x') return arr(63,[2,lastSet[2],0,0,0,2,7,lastSet[8],0,lastSet[8]===0x80?73:0]);
      if(driver==='mchose_a5_ultra'){
        const b=new Uint8Array(64).fill(255);b[0]=249;
        const plain=[0xda,0x0b,0x62,0x47,0,0,0,0,9,73,0];
        for(let i=0;i<plain.length;i++)b[1+i]=plain[i]^255;
        return b;
      }
      if(driver==='kr_telink') return arr(20,[6,1,0,0x8a,0x24,0,0,0,0,9,73,0]);
      if(driver==='kr_sinowealth') return lastSet[1]===0x80?arr(7,[0x80,1,0]):arr(7,[0x90,0x11,73]);
      if(driver==='kr_delux_m800') return arr(32,[0,0x20,0,0,0,1,0,0,0,0,0,0,0,0,0,0,0,73,0,0,1]);
      throw Error('unexpected get '+driver+' '+id);
    },
    askFeature:async(req,fn)=>{
      writes++;
      if(driver==='kr_holtek') return fn(arr(16,[0x82,0,0,0,0,0,0,0,73,1]));
      throw Error('unexpected askFeature '+driver);
    },
    ask:async(req,fn)=>{
      writes++;
      if(driver==='steelseries_elite'){const r=arr(64,[1,0xb0]);r[6]=73;r[14]=0;r[15]=0;return fn(r);}
      if(driver==='kr_compx'){const r=arr(17,[8,4,0,0,0,0,73,0]);r[16]=(0x55-sum(r.subarray(0,16)))&255;return fn(r);}
      if(driver==='xiberia_c001') return fn(arr(65,[0x55,0x65,73,2]));
      if(driver==='kr_bitmouse'||driver==='kr_bitmouse_cable') return fn(arr(64,[8,0x72,0,0,0,req[6],1,req[6]===7?73:0]));
      if(driver==='kr_launcher') return fn(arr(64,[8,0,0,1,0,0,0,0,0,0,0,73]));
      if(driver==='kr_icarus'){const r=arr(64,[6,5,0x26]);r[13]=73;return fn(r);}
      if(driver==='kr_raigor') return fn(arr(8,[0xb5,0x67,0,0,0,0,0,73]));
      if(driver==='kr_nearlink'){const r=arr(64,[0xa1,2]);r[20]=2;r[21]=0x25;r[22]=73;return fn(r);}
      if(driver==='kr_yjx'){const r=arr(64,[0xaa,0x30]);r[8]=73;r[9]=0;return fn(r);}
      if(driver==='kr_evision_mouse'||driver==='kr_evision'||driver==='kr_evision_atk') return fn(arr(64,[4,req[1],req[2],0x1a,0,0,0,1,73,0]));
      if(driver==='kr_hecate_mouse') return fn(arr(64,[4,0x20,0,0x1a,0,0,0,1,73,0]));
      if(driver==='kr_crociris') return fn(arr(64,[0x55,0x12,4,0,0,73,0,1]));
      if(driver==='kr_scyrox') return fn(arr(64,[8,0x0e,0,1,73,0,1]));
      if(driver==='kr_semico_mouse'||driver==='kr_semico') return fn(arr(64,[0xaa,0x55,0xcc,0x33,0x0e,73,1]));
      if(driver==='kr_hecate'){const rid=req[0];return fn(arr(64,[rid,0x35,0xbb,rid===0xe0?7:10,0,0,73,0]));}
      if(driver==='kr_xiberia') return fn(arr(64,[0x55,0x65,0,73]));
      throw Error('unexpected ask '+driver);
    }
  };
  return io;
}

export async function exercise11(f,render,select=profile){
  const p=select(f.device);
  if(select!==profile&&!p)return null;
  assert.ok(p,f.driver+' '+key(f.device));
  if(select===profile){
    const bad={...f.device,collections:[col(0x000c,1,85,85,2)]};
    assert.equal(select(bad),undefined,'negative '+f.driver+' '+key(f.device));
  }
  const io=mock11(f);
  const x=await p.read(io);
  if(select!==profile&&!x)return null;
  assert.ok(x,f.driver+' '+key(f.device)+' empty');
  const display=x.bars!=null?x.bars+'/'+(x.scale??4):(x.estimate?'≈':'')+x.level+'%';
  if(render) await render(f.device,p,x,display,io);
  return {id:key(f.device),driver:p.driver||f.driver,name:p.name,kind:p.kind,via:p.via,display,writes:io.writes,x};
}
