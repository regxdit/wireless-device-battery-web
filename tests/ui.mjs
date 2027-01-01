// Optional DOM smoke tests. Requires linkedom 0.18.12, only in the development environment.
import {createRequire} from 'node:module';
const {parseHTML}=createRequire(import.meta.url)('linkedom');
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const {document,window}=parseHTML(readFileSync(new URL('../dist/index.html',import.meta.url),'utf8'));
const $=k=>document.querySelector(k);
let data=new Map();
Object.defineProperty(window.HTMLSelectElement.prototype,'value',{get(){return [...this.options].find(o=>o.selected)?.value||this.options[0]?.value;},set(n){const option=[...this.options].find(o=>o.value===String(n));if(option) option.selected=true;}});
const modal=$('dialog');
modal.close=()=>{modal.open=false;};modal.showModal=()=>{modal.open=true;};modal.getBoundingClientRect=()=>({left:0,top:0,right:640,bottom:640});
Object.defineProperty(globalThis,'navigator',{value:{language:'en-US'},configurable:true});
Object.assign(globalThis,{document,window,localStorage:{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)},requestAnimationFrame:fn=>setImmediate(fn)});
const {Monitor}=await import('../dist/monitor.js');
let monitor;
Monitor.prototype.listen=function(){monitor=this;};
const ready=()=>new Promise(resolve=>setImmediate(resolve));
await import('../dist/app.js');
const go=action=>{const el=document.querySelector((modal.open?'dialog ':'')+'[data-action="'+action+'"]');assert.ok(el,action);el.click();};
assert.ok(!$('#hero').hidden);
assert.equal($('h1 span').textContent,'My devices');
assert.equal($('img, picture, [data-action="demo"], [data-action="pads"], [data-action="padHid"]'),null);
assert.equal(document.querySelectorAll('#hero button').length,2);
assert.equal(document.querySelectorAll('.coverage li').length,8);
assert.equal(document.querySelectorAll('.card').length,0);
go('usb');assert.match($('#message').textContent,/WebHID/);go('dismiss');assert.ok($('#notice').hidden);
go('bluetooth');assert.match($('#message').textContent,/Web Bluetooth/);go('dismiss');
go('compat');assert.equal(document.querySelectorAll('.badge.no').length,2);go('close');
go('settings');$('#locale').value='pt';$('#limit').value='30';go('save');
assert.equal($('h1 span').textContent,'Meus dispositivos');assert.equal(data.get('batterypeek.threshold'),30);
assert.equal($('[data-action="usb"]').textContent,'Conectar dispositivo');
assert.equal($('[data-action="bluetooth"]').textContent,'Conectar via Bluetooth');
go('license');
assert.deepEqual([...document.querySelectorAll('dialog a')].map(a=>a.getAttribute('href')),['LICENSE.txt','inter-LICENSE.txt']);
assert.doesNotMatch(modal.textContent,/Avisos/);go('close');
assert.doesNotMatch(document.toString(),/undefined/);
console.log('OK • initial state, coverage, USB and Bluetooth notices, settings, language, low battery threshold and licenses');
assert.equal($('#coverage-title').textContent,'Quais periféricos posso monitorar?');
assert.match($('.coverage').textContent,/Joysticks/);
assert.match($('.coverage').textContent,/Microfones/);
async function connect(){
  const pad=monitor.create({},{name:'<img src=x>',kind:'gamepad',via:'hid'},false);
  const buds=monitor.create({},{name:'Buds',kind:'headset',via:'ble'},true);
  monitor.emit(pad,{bars:2,scale:4,level:null});
  monitor.emit(buds,{level:44,charging:true,parts:[44,55,67,null]});
  await ready();
}
async function disconnect(){
  for(const d of monitor.sessions.keys())monitor.drop(d);
  await ready();
}
await connect();
go('add');
assert.equal($('dialog [data-action="usb"]').textContent,'Conectar dispositivo');
assert.equal($('dialog [data-action="bluetooth"]').textContent,'Conectar via Bluetooth');go('close');
assert.equal(document.querySelectorAll('.card').length,2);
assert.equal($('.card h3').textContent,'<img src=x>');assert.equal($('.card img'),null);
assert.match($('.card .value').textContent,/2\/4/);
assert.match(document.querySelectorAll('.card')[1].textContent,/67%/);
go('remove');go('forget');await ready();assert.equal(monitor.sessions.size,1);await disconnect();assert.equal(document.querySelectorAll('.card').length,0);
assert.doesNotMatch(document.toString(),/undefined/);
console.log('OK • controllers, untrusted names, battery bars, individual batteries and disconnection');
for(const locale of ['en','pt','es','de','fr','it','zh','ja','ko']){
  $('#language').value=locale;$('#language').dispatchEvent(new window.Event('change'));
  assert.equal(document.documentElement.lang.split('-')[0],locale);
  assert.equal(new Set([...document.querySelectorAll('.coverage li')].map(li=>li.textContent)).size,8);
  assert.ok($('#coverage-title').textContent.trim());
  for(const key of ['compat','settings','license']){
    go(key);assert.doesNotMatch(modal.textContent,/undefined|Razer|SteelSeries|MCHOSE|Rapoo|Logitech/);go('close');
  }
}
await connect();go('compact');assert.ok(document.body.classList.contains('compact'));go('compact');assert.ok(document.body.classList.contains('minimal'));go('compact');
go('edit');$('#nick').value='<img src=bad>';$('#first').checked=true;go('apply');
assert.equal($('.card h3').textContent,'<img src=bad>');assert.equal($('.card img'),null);
go('settings');go('clear');assert.equal($('.card h3').textContent,'<img src=x>');
await disconnect();
assert.equal(document.querySelectorAll('.card').length,0);
console.log('OK • nine languages, connection help with no model list, compact view, custom titles and removal');
await connect();
go('edit');$('#hide').checked=true;go('apply');assert.equal(document.querySelectorAll('.card').length,1);assert.equal($('#unhide').hidden,false);
go('unhide');assert.equal(document.querySelectorAll('.card').length,2);
go('settings');$('#mode').value='minimal';go('save');assert.ok(document.body.classList.contains('minimal'));
go('settings');go('reset');assert.ok(!document.body.classList.contains('minimal'));await disconnect();
console.log('OK • hiding, restoring, minimal dashboard and reset');
// Send real button clicks through the two browser pickers. A cancellation must
// leave the empty panel usable, without a misleading error.
const calls=[];
navigator.hid={async requestDevice(opts){calls.push(['usb',opts]);return [];}};
navigator.bluetooth={async requestDevice(opts){calls.push(['bluetooth',opts]);throw new DOMException('Cancelled','NotFoundError');}};
go('usb');await ready();go('bluetooth');await ready();
await connect();go('add');go('usb');await ready();go('add');go('bluetooth');await ready();await disconnect();
assert.deepEqual(calls.map(c=>c[0]),['usb','bluetooth','usb','bluetooth']);
assert.equal(calls[0][1].filters.length,0);
assert.ok(calls[1][1].optionalServices.includes(0x180f));
assert.deepEqual(calls[2][1],calls[0][1]);
assert.ok($('#notice').hidden);assert.equal(monitor.sessions.size,0);
console.log('OK • both connection buttons use the correct browser picker and respect cancellation');
// Verify UX, metadata & official repository links: same-origin OG tags, repo links, aria-pressed state, Enter-to-save nickname, and Alt+R.
assert.equal($('meta[property="og:image"]')?.getAttribute('content'),'./bp512.png');
assert.equal($('meta[name="twitter:card"]')?.getAttribute('content'),'summary');
const repoLinks=[...document.querySelectorAll('a[href="https://github.com/regxdit/wireless-device-battery-web"]')];
assert.equal(repoLinks.length,2);
for(const a of repoLinks){assert.equal(a.getAttribute('target'),'_blank');assert.equal(a.getAttribute('rel'),'noopener noreferrer');}
await connect();
assert.equal($('#compact').getAttribute('aria-pressed'),'false');
go('compact');assert.equal($('#compact').getAttribute('aria-pressed'),'true');
go('edit');$('#nick').value='Desk Mouse';
$('#nick').dispatchEvent(Object.assign(new window.Event('keydown',{bubbles:true,cancelable:true}),{key:'Enter'}));
assert.equal(modal.open,false);assert.equal($('.card h3').textContent,'Desk Mouse');
document.dispatchEvent(Object.assign(new window.Event('keydown',{bubbles:true,cancelable:true}),{code:'KeyR',altKey:true}));
go('settings');go('reset');await disconnect();
console.log('OK • Open Graph metadata, aria-pressed toolbar state, Enter-to-save edit, and Alt+R shortcut');
