// Engineering fixtures. No chooser, device access or calls to browser transports.
// These products share decoders in protocols.js and are absent from identifiers.js.
import {strict as assert} from 'node:assert';
import {profile} from '../dist/protocols.js';
const report=(reportId,reportCount)=>({reportId,items:[{reportSize:8,reportCount}]});
function check(select,collect,vendorId,productId,usagePage,usage,input,output,cmd,reply,expected){
 const collection={usagePage,usage,inputReports:[input],outputReports:[output]};
 const match=c=>select({vendorId,productId,productName:'HID',collections:[c]});
 const driver=match(collection);
 assert.equal(match({...collection,usagePage:0x17}),undefined);
 assert.equal(match({...collection,outputReports:[]}),undefined);
 let called=false;
 const result=driver.read({ask:(bytes,parse)=>{
  called=true;
  assert.deepEqual(bytes,cmd);
  for(let n=0;n<reply.length;n++)assert.equal(parse(Uint8Array.from(reply.slice(0,n))),undefined);
  return parse(Uint8Array.from(reply));
 }});
 assert.equal(called,true);
 if(collect)collect({vendorId,productId,productName:'HID',collections:[collection]},driver,result);
 for(const [key,value] of Object.entries(expected))assert.deepEqual(result[key],value);
}
export function verifyHeadsets(add,collect,select=profile){
 const discrete=[0x220e,0x2212,0x2216,0x2236,0x2202,0x2206,0x220a,0x223a,0x227a,0x22a4];
 const separate=[0x230a,0x2317];
 const newer=[0x2269,0x226d,0x2232,0x2253,0x2264];
 const rest=[0x22a1,0x2258,0x229e,0x22ad,0x22a9,0x22a7,0x22ab,0x227e,0x22a5,0x2298];
 const evidence='Simulated interface, query, reply and truncation test';
 for(const pid of [...discrete,...newer,...separate,...rest]){
  const bars=discrete.includes(pid),buds=separate.includes(pid);
  const frame=buds?[176,0,0,3,3,68,61]:newer.includes(pid)?[176,0,0,61,1,0,0]:[176,0,bars?3:61,1,0,0,0];
  const expected=buds?{level:61,parts:[68,61,null,null]}:bars?{level:null,bars:3,scale:4,charging:true}:{level:61,charging:true};
  check(select,collect,0x1038,pid,0xffc0,1,report(0,7),report(0,31),[0,176],frame,expected);
  add(0x1038,pid,'SteelSeries Arctis',buds?'GameBuds':'','USB receiver',evidence);
 }
 for(const pid of [0x1b1c,0x1b27,0xa14,0xa16,0xa17,0xa1d,0xa1a,0x1b2a,0x1b23,0x1b29,0xa55,0xa51,0xa52,0xa38,0xa4f,0xa2b,0xa75,0xa56]){
  check(select,collect,0x1b1c,pid,0xffc5,1,report(100,4),report(201,1),[201,100],[100,0,61,0,4],{level:61,charging:true});
  add(0x1b1c,pid,'Corsair HID','','USB receiver',evidence);
 }
 for(const [pid,name] of [[0x6011,'MCHOSE V9 Pro 2'],[0x6013,'MCHOSE R9']]){
  check(select,collect,0x3837,pid,0xff07,0x222,report(85,63),report(85,63),[85,170,1,0,1,0,1,11,0],[85,170,1,0,3,0,1,11,1,61,0],{level:61,charging:false});
  add(0x3837,pid,'HID',name,'USB receiver',evidence);
 }
}
