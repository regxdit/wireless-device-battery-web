// Offline engineering inventory generator (never included in dist/).
import {catalog,hardware,exercise} from './fixtures-core.mjs';
import {hardware32,exercise32,serial32} from './fixtures-extended.mjs';
import {hardware10,exercise10} from './fixtures-waves.mjs';
import {hardware11,exercise11} from './fixtures-known.mjs';
import {legacy} from './legacy-matrix.mjs';
import {gamepads} from './gamepads.mjs';
import {verifyHeadsets} from './checked-headsets.mjs';
import {families} from '../dist/adapters.js';
import {serialFilters} from '../dist/serial.js';
import * as db from '../dist/identifiers.js';
import {nordic} from '../dist/rapoo.js';
import {writeFileSync} from 'node:fs';

const rows=new Map(),hex=n=>n.toString(16).toUpperCase().padStart(4,'0');
function add(v,p,group,model='',mode='',test='Identification simulation'){
  if(!p)return;
  const key=hex(v)+':'+hex(p);
  const item=rows.get(key)||[key,new Set(),new Set(),new Set(),new Set()];
  for(const [index,value] of [group,model,mode,test].entries())if(value)item[index+1].add(String(value));
  rows.set(key,item);
}
const connection=c=>c===undefined?'USB / HID':c?'USB cable':'USB receiver';
for(const [a,b,n] of nordic){
  add(0x24ae,a,'Nordic',n,connection(false),'Message simulation');
  add(0x24ae,b,'Nordic',n,connection(true),'Message simulation');
}
for(const [v,p,n,k,c] of [...db.compx,...db.compxExtra])add(v,p,'CompX',n,connection(c));
for(const p of db.atkCx)add(0x373b,p,'ATK / CompX','','USB / HID');
for(const [v,p] of db.sonix)add(v,p,'Sonix','','USB / HID');
for(const [v,p,f,n,c] of db.atkHub)add(v,p,'ATK / '+f,n,connection(c));
for(const p of db.lamzu)add(0x37b0,p,'LAMZU','',connection(db.lamzuCables.includes(p)));
for(const [p,n,k,r,c] of db.gwolves)add(0x33e4,p,'G-Wolves / '+r,n,connection(c));
for(const [p,n] of db.asus)add(0xb05,p,'ASUS',n,'USB / HID');
for(const [p,i,n] of db.azoth)add(0xb05,p,'ASUS Azoth',n,'USB / HID');
for(const [p,n] of db.ausdom)add(0x363c,p,'AUSDOM',n,'USB / HID');
for(const [p,n,c] of db.glorious)add(0x258a,p,'Glorious',n,connection(c));
for(const [p,n] of db.jbl_hidv3)add(0xecb,p,'JBL HIDv3',n,'USB / HID');
for(const [v,p,n] of [
  [0x3837,0x6011,'MCHOSE V9 Pro 2'],[0x291d,0x385d,'MCHOSE V9 Pro'],
  [0x54c,0x268,'DualShock 3'],[0x54c,0x42f,'PlayStation Navigation'],[0x54c,0x9cc,'DualShock 4'],
  [0x45e,0xb13,'Xbox Wireless Controller'],[0x57e,0x2006,'Joy-Con (L)'],[0x57e,0x2007,'Joy-Con (R)'],
  [0x57e,0x2009,'Nintendo Switch Pro Controller'],
  [0x1532,0x577,'BlackShark V3 Pro'],[0x1532,0x57a,'BlackShark V3'],
  [0x1532,0xa55,'BlackShark V3 Pro Xbox'],[0x1532,0xa58,'BlackShark V3 Xbox']
]) add(v,p,'HID',n,v===0x45e?'Bluetooth HID':'HID','Message simulation');
for(const [f,v,ids] of families)for(const p of ids)add(v,p,f,'','WebHID','Simulated interface and frame test');
for(const {usbVendorId:v,usbProductId:p} of serialFilters)add(v,p,v===0x1532?'Razer Kraken V3 Pro':'ATK N9',v===0x1532?'Razer Kraken V3 Pro':'','Web Serial','Simulated fragmented serial test');
verifyHeadsets(add);

const matrix=[],observed=new Set();
function record(x,d){
  const {vendorId:v,productId:p,collections}=d;
  const desc=collections.map(c=>hex(c.usagePage)+':'+hex(c.usage)+' '+['input','output','feature'].flatMap(k=>
    (c[k+'Reports']||[]).map(r=>k[0].toUpperCase()+r.reportId+'['+r.items.reduce((n,it)=>n+it.reportCount*it.reportSize,0)/8+']')
  ).join(' ')).join(' + ');
  const model=['Peripheral','HID'].includes(x.name)?'':x.name;
  const serial=x.driver==='N9'||x.driver==='kraken_serial';
  const test='Simulated descriptor, decoding and DOM card';
  if(rows.get(x.id))rows.get(x.id)[4].delete('Identification simulation');
  add(v,p,x.driver,model,x.via,test);
  observed.add(x.id);
  const scale=x.display.includes('/')?'bars':x.display.startsWith('≈')?'estimate':'percent';
  matrix.push([x.id,x.driver,model,x.kind,serial?'serial-'+x.via:x.via,serial?(x.driver==='kraken_serial'?'HCI, 115200 8N1':'64 B, 9600 8N1'):desc,scale,x.display,x.writes?'query':'input or read',test,'tests/panel-matrix.mjs','simulated (no physical bench)']);
}
for(const f of [...hardware(),...catalog()])record(await exercise(f),f.device);
for(const f of hardware32())record(await exercise32(f),f.device);
for(const f of hardware10())record(await exercise10(f),f.device);
for(const f of hardware11())record(await exercise11(f),f.device);
for(const x of [...await serial32(),...await gamepads(),...await legacy()])record(x,x.device);

for(const [id,driver,kind,desc,scale,source] of [
  ['046D:C52B','HID++ 1.0','receiver','FF00:0001 I16[6] O16[6]','percent or bars','tests/ble-and-state.test.mjs'],
  ['046D:C548','HID++ 2.0','receiver','FF00:0002 I17[19] O17[19]','per slot','tests/battery.test.mjs'],
  ['BLE','BAS','device','180F, 2A19, 2A1A, 2BED, 2901, 2904 (+optional read-only 180A)','percent','tests/hid-protocols.test.mjs'],
  ['BLE','Flip 7','speaker','65786365-6c70-6f69-6e74-2e636f6d0000','percent','tests/ble-and-state.test.mjs'],
  ['BLE','Cyclone','gamepad','8650 / 865F','percent','tests/expanded.test.mjs'],
  ['HID','standard','device','0006:0020 / 0085:0064-67, 0042, 0044-45, 00D0-D1','percent, estimate, bars or power','tests/hid-protocols.test.mjs']
]){
  if(id.includes(':'))add(...id.split(':').map(n=>parseInt(n,16)),driver,'','WebHID','Protocol simulation');
  matrix.push([id,driver,'',kind,id==='BLE'?'ble':'hid',desc,scale,'','','Protocol simulation',source,'simulated (no physical bench)']);
}

const quoted=s=>'"'+s.replaceAll('"','""')+'"';
const result=['VID/PID;Family;Product or Variant;Channel;Verification',...[...rows.values()].sort((a,b)=>a[0].localeCompare(b[0])).map(([id,...sets])=>[id,...sets.map(x=>[...x].join(' / '))].map(quoted).join(';'))];
writeFileSync(process.argv[2],result.join('\n')+'\n');
if(process.argv[3]){
  const header=['ID','Driver','Model','Kind','Route','Descriptor','Scale','Synthetic Sample','Mode','Evidence','Test','Limit'];
  writeFileSync(process.argv[3],[header,...matrix].map(row=>row.map(quoted).join(';')).join('\n')+'\n');
}
console.log({ids:rows.size,simulatedPanelIDs:observed.size,identificationOnly:[...rows.values()].filter(row=>row[4].size===1&&row[4].has('Identification simulation')).length});
