// Deterministic, synthetic packets. No personal identifiers or real peripherals.
import assert from 'node:assert/strict';
import {routes,bragiIDs} from '../dist/readers.js';
import {nordic} from '../dist/rapoo.js';
import * as db from '../dist/identifiers.js';
import {profile} from '../dist/protocols.js';
export const report=(reportId,n)=>({reportId,items:[{reportSize:8,reportCount:n}]});
const col=(usagePage,usage,id,out,n)=>({usagePage,usage,inputReports:id==null?[]:[report(id,n)],outputReports:out==null?[]:[report(out,n)],featureReports:[]});
const feature=(page,u,id,n)=>({...col(page,u),featureReports:[report(id,n)]});
const fixture=(driver,v,p,collections,name='Peripheral')=>({driver,device:{vendorId:v,productId:p,productName:name,collections}});
export function* hardware(){
 for(const p of bragiIDs)for(const id of [1,2])yield fixture('bragi',0x1b1c,p,[col(0xff42,1,id,2,63)]);
 for(const [driver,v,products,page,u,id,out,n] of routes){
  for(const p of products)for(const usage of [u].flat()){
   const c=col(page,usage,id,out,n);
   if(driver==='alpha2'){c.inputReports.push(report(83,n));c.outputReports.push(report(82,n));}
   yield fixture(driver,v,p,[c]);
  }
 }
 yield fixture('glorious-i2',0x93a,0x821a,[feature(0xff00,1,3,63)]);
 for(const p of [0x2088,0x206b,0x205c,0x2115,0x2069]){
  const c=feature(1,0,104,1);c.featureReports.push(report(73,1));yield fixture('jbl-first',0xecb,p,[c]);
 }
 for(const p of [0xa4c,0xa59])yield fixture('wolverine',0x1532,p,[feature(0xff00,1,4,90)]);
 for(const [v,p] of [[0x24ae,0x189f],[0x1956,0x3001]])yield fixture('vt3se',v,p,[col(0xff01,1,6,null,7),feature(0xff02,1,0,8)]);
 for(const p of [0x8008,0x800a])yield fixture('zowie',0x4a5,p,[col(0xff03,1,null,8,15),col(0xff04,1,9,null,15)]);
 for(const p of [0x5110,0x5111])yield fixture('xiaomi',0x2717,p,[feature(0xffef,1,5,63)]);
 for(const p of [0x5b2e,0x5b2f])yield fixture('m800',0x248a,p,[feature(0xff00,1,12,32)]);
 for(const p of [0xff30,0xff31]){
  const c=feature(140,1,81,19);c.inputReports.push(report(84,3));yield fixture('darmoshark',0x248a,p,[c]);
 }
}
export function* catalog(){
 yield fixture('rog-multi',0xb05,0x1ace,[col(0xff00,1,2,2,11)]);
 for(const p of db.lamzu)yield fixture('lamzu',0x37b0,p,[feature(0xffff,0,0,64)]);
 for(const [p] of db.gwolves)yield fixture('gwolves',0x33e4,p,[feature(0xffff,0,0,64)]);
 for(const [p] of db.glorious)yield fixture('glorious',0x258a,p,[feature(0xffff,0,0,64)]);
 for(const [p] of db.ausdom)yield fixture('ausdom',0x363c,p,[col(0xffa0,2,10,11,127)]);
 for(const [p] of db.asus)yield fixture('rog',0xb05,p,[col(0xff00,1,0,0,64)]);
 for(const [p,id] of db.azoth)yield fixture(p===0x1ad0?'rog-multi':'azoth',0xb05,p,[col(0xff00,1,id,id,11)]);
 for(const [p] of db.jbl_hidv3){
   const c=feature(0xff12,1,136,63);c.inputReports.push(report(134,63));yield fixture('jbl3',0xecb,p,[c]);
 }
 for(const [v,p,f,n] of db.atkHub){
   const spec={Hfd:[0xff60,97,0,0,32],Bytech:[0xff60,97,4,4,63],Nearlink:[0xffb2,1,5,5,63],Yogo:[0xff60,97,0,0,32],Hechi:[0xffa0,2,11,11,127]}[f];
   yield fixture('atk-'+f,v,p,[col(...spec)],n);
 }
 for(const [a,b,name] of nordic)for(const p of [a,b].filter(Boolean))yield fixture('nordic',0x24ae,p,[col(0xff00,2,7,null,18)],name);
 for(const [v,p,name] of [...db.compx,...db.compxExtra,...db.atkCx.map(p=>[0x373b,p])])
  yield fixture('compx',v,p,[col(0xff02,2,8,8,16)],name);
 for(const [v,p] of db.sonix)yield fixture(v===0x362d&&p===0xd030?'key164':v===0x373b&&p===0x11ff?'atk-Yogo':v===0x373b&&[0x111f,0x1151].includes(p)?'atk-Hfd':'sonix',v,p,[col(0xff60,97,0,0,32)]);
}
export const arr=(n,...bytes)=>{const r=new Uint8Array(n);r.set(bytes);return r;};
export const key=d=>[d.vendorId,d.productId].map(x=>x.toString(16).padStart(4,'0').toUpperCase()).join(':');
export async function exercise(f,render,select=profile){
 const {driver,device:d}=f,p=select(d);const tag=driver+' '+key(d);
 assert.ok(p,tag);let writes=0,op=0;
 if(select===profile)assert.equal(p.driver,driver,tag);
 if(driver==='nordic')assert.equal(p.name,d.productName);
 if(select===profile){
  const bad=structuredClone(d);bad.collections.forEach(c=>{c.usagePage=2;c.usage=7;});
  assert.equal(profile(bad),undefined,tag+' page');
  const size=structuredClone(d);
  size.collections.forEach(c=>{for(const k of ['inputReports','featureReports','outputReports'])for(const r of c[k])r.items[0].reportCount=2;});
  const mismatched=profile(size);
  assert.ok(!mismatched?.read&&!mismatched?.init,tag+' active with wrong length');
  if(driver!=='nordic')assert.equal(mismatched,undefined,tag+' length');
 }
 const io={
  pause:async()=>{},send:async cmd=>{writes++;assert.deepEqual(cmd,[0,170,16,0,0,0,1]);},
  set:async(id,b)=>{
   writes++;op=b[0];
   assert.ok(d.collections.some(c=>c.featureReports.some(r=>r.reportId===id)),tag);
   if(driver==='xiaomi')assert.deepEqual(b,[1,22]);
   if(driver==='m800')assert.deepEqual(b.slice(0,3),[1,32,0]);
   if(driver==='wolverine')assert.equal(b[88],133);
   if(driver==='darmoshark')assert.ok([3,6].includes(op));
  },
  get:async id=>{
   switch(driver){
    case 'gwolves':case 'glorious':case 'lamzu':{
      const old=driver==='gwolves'&&db.gwolves.find(a=>a[0]===d.productId)[3]==='Old';
      return old?arr(64,161,2,143,0,0,73):arr(64,161,0,2,2,0,131,0,73);
    }
    case 'glorious-i2':assert.equal(id,3);assert.equal(op,8);return arr(63,8,20,73);
    case 'jbl-first':return Uint8Array.of(id===104?1:73);
    case 'xiaomi':return arr(63,1,22,3,1,73);
    case 'darmoshark':{const pid=d.productId===0xff30?18:24;return op===3?arr(19,3,0,138,36,pid,255,1):arr(19,6,1,0,138,36,pid,255,0,0,0,73);}
    case 'm800':{const r=arr(32,1,32,0,1,0,10,0,77,56,48,48);r[17]=73;return r;}
    case 'wolverine':{const r=arr(90,2,31,0,0,0,2,7,128,0,186);r[88]=133^186;return r;}
    default:assert.fail(tag);
   }
  },
  askFeature(cmd,parse){
   if(driver==='jbl3'){
    writes++;assert.equal(cmd[0],136);
    const r=arr(64,134,0,221,1,0,1);r[11]=13;r[13]=1;r[15]=73;return parse(r);
   }
   assert.deepEqual(cmd,[0,128,1,0,0,0,0,0,126]);writes++;return parse(arr(8,6,86,73));},
  ask(cmd,parse){
   writes++;let r;
   const out=cmd[0];
   assert.ok(d.collections.some(c=>c.outputReports.some(o=>o.reportId===out)),tag);
   switch(driver){
    case 'bragi':{
      const slot=cmd[1]-8;assert.deepEqual(cmd,[2,8+slot,2,slot?15:54]);
      r=arr(64,d.collections[0].inputReports[0].reportId,slot,2,0,...(slot?[218,2]:[2,0]));
      break;
    }
    case 'compx':{
      const op=cmd[1];assert.ok([1,3,4].includes(op));
      r=arr(17,8,op,0,0,0,2,op===3?1:73,0,0,0,10,25);
      r[16]=r.slice(0,16).reduce((a,b)=>(a-b)&255,85);break;
    }
    case 'ausdom':{
      assert.ok([19,20].includes(cmd[1]));r=arr(128,10,cmd[1],20,0,1);r[18]=73;r[20]=1;break;
    }
    case 'rog-multi':case 'azoth':{
      const index=d.productId===0x1ace?6:db.azoth.find(a=>a[0]===d.productId&&a[1]===out)[4];
      r=out?arr(12,out,18,1):arr(11,18,1);r[index-1+Number(!!out)]=73;break;
    }
    case 'rog':r=arr(64,18,7,0,0,db.asus.find(x=>x[0]===d.productId)[2]?3:73);break;
    case 'atk-Bytech':r=arr(64,4,135);r[7]=73;break;
    case 'atk-Nearlink':r=arr(64,out,0,0,26);r[8]=73;break;
    case 'atk-Hechi':r=arr(128,11,19,20,0);r[18]=73;r[20]=1;break;
    case 'key164':assert.deepEqual(cmd,[0,164]);r=arr(32,164,73,0,0,0);break;
    case 'atk-Yogo':assert.equal(cmd[2],48);r=arr(32,170,48,1,0,0,2,0,0,73);break;
    case 'atk-Hfd':assert.deepEqual(cmd,[0,2,150,36]);r=arr(32,2,150,36,73,0);break;
    case 'sonix':assert.deepEqual([...cmd.slice(0,3)],[0,32,1]);r=arr(32,32,1,0,73);break;
    case 'maono':{
      assert.equal(cmd.reduce((a,b,i)=>a+(i===8?256*b:b),0)&65535,0);
      r=arr(64,196,11,0,0,4,66,0,73,0);
      const sum=-r.reduce((a,b)=>a+b);r[9]=sum;r[10]=sum>>8;
      assert.equal(parse(Uint8Array.from(r,(v,i)=>i===9?v^1:v)),undefined);break;
    }
    case 'mg6':assert.deepEqual(cmd,[0,1,1,2,1]);r=arr(64,1,1,2,16,120,15,73,0,0,0,1);break;
    case 'v9x':assert.deepEqual(cmd,[85,101,1]);r=arr(64,85,101,73,2);break;
    case 'inzone':{
      assert.equal(cmd.slice(6,13).reduce((s,v)=>s+v,0)&255,cmd[13]);
      r=arr(64,2,14,4,255,10,0,150,195,20,4,16,cmd[11],cmd[12],0,73);
      r[15]=r.slice(5,15).reduce((a,b)=>a+b,0);const bad=r.slice();bad[11]++;bad[15]++;assert.equal(parse(bad),undefined);break;
    }
    case 'centurion':{
      const prefix=out===81?[81]:[80,35],data=cmd.slice(prefix.length+2),bridge=data[1]===17;
      const [index,sw]=data.slice(bridge?5:0);
      const a=index?[73,80,0]:[cmd.at(-1)===3?5:9,0,3];
      const resp=bridge?[5,16,0,6,0,index,sw,...a]:[index,sw,...a];
      r=arr(64,...prefix,resp.length+1,0,...resp);
      const wrong=r.slice();wrong[prefix.length+2+(bridge?6:1)]^=1;assert.equal(parse(wrong),undefined);break;
    }
    case 'g735':r=arr(271,242);r.set([cmd[16],cmd[17],cmd[16]?73:5,20,0],16);break;
    case 'maxwell':r=arr(62,7,9,128,5,93,5,0,214,12,0,0,73);break;
    case 'alpha2':if(out===82){r=arr(64,83,1,1);break;}
    case 'ngenuity':assert.deepEqual(cmd,[80,2]);r=arr(64,81,2,73,0);break;
    case 'aj139':r=arr(64,170,48,165,11,10,1,1,1,73,0);break;
    case 'synmax':r=arr(64,138,131,6,2,3,0,80,15,80,15,0);break;
    case 'zowie':assert.deepEqual(cmd,[8,180,21]);r=arr(16,9,1,144,0,200);break;
    default:assert.fail(tag);
   }
   assert.equal(parse(r.slice(0,2)),undefined,tag+' truncated');
   return parse(r);
  }
 };
 let x;
 if(driver==='buds'){
  const b=arr(64,2,18,4);b[14]=75;b[16]=73;b[18]=64;b[19]=8;
  assert.equal(p.input(b),undefined);b[19]=75+73+117;x=p.input(b);
  assert.deepEqual(x.samples.map(o=>o.level),[73,75,64]);
 }else if(driver==='rog-multi')await p.read(io,y=>{x=y});
 else if(driver==='nordic')x=p.input(arr(19,7,32,0,0,0,0,0,1,73));
 else x=await p.read(io);
 const stepped=driver==='rog'&&db.asus.find(x=>x[0]===d.productId)[2];
 const display=driver==='zowie'||stepped?'≈75%':driver==='synmax'?'3/5':driver==='wolverine'?'≈73%':'73%';
 if(driver==='synmax')assert.equal(x?.bars,3,tag);else assert.equal((x?.samples?.[0]||x)?.level,driver==='zowie'||stepped?75:73,tag);
 if(driver==='mg6'){assert.equal(x.external,true);assert.equal(x.charging,null);}
 if(render)await render(d,p,x,display,io);
 return {id:key(d),driver,name:p.name,kind:p.kind,via:p.via,display,writes,charging:(x.samples?.[0]||x).charging,external:x.external};
}
