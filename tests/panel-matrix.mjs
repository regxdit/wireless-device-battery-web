// DOM projection only. This does not simulate layout, rendering or assistive technology.
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {Monitor} from '../dist/monitor.js';
import {level} from '../dist/protocols.js';
const {parseHTML}=createRequire(import.meta.url)('linkedom');
const {document,window}=parseHTML(readFileSync('dist/index.html','utf8'));
Object.defineProperty(window.HTMLSelectElement.prototype,'value',{
 get(){return [...this.options].find(o=>o.selected)?.value||this.options[0]?.value},
 set(n){const el=[...this.options].find(o=>o.value===n);if(el)el.selected=true;}
});
const $=s=>document.querySelector(s);
const ready=()=>new Promise(resolve=>setImmediate(resolve));
const nav={language:'en-US'};
Object.defineProperty(globalThis,'navigator',{value:nav,configurable:true});
Object.assign(globalThis,{document,window,requestAnimationFrame:setImmediate});
let m;
Monitor.prototype.listen=function(){m=this;};
await import('../dist/app.js');
const devices=[];
const names=['buds','mouse','keyboard','headset','gamepad','microphone','speaker','pen','tablet','pad','remote','numpad'];
let checked=0;
for(const count of [0,1,2,3,6,12]){
 while(devices.length<count){
  const i=devices.length;
  const reader={name:i?('Device '+i+' x'.repeat(65)):'<img onerror=invalid>',kind:names[i],via:i%2?'radio':'ble'};
  const s=m.create({},reader,false);
  devices.push(s);
  const x=[{...level(19),parts:[19,50,74,null]},level(80,true),level(100,false),level(4),{bars:3,scale:4,level:null},null,{off:true},level(74,false,true),level(9),level(10),level(99),level(0)][i];
  if(x)m.emit(s,x);
  if(i===7)s.rows.get(0).at-=300000;
 }
 await ready();
 for(const lang of ['en','pt','es','de','fr','it','zh','ja','ko']){
  $('#language').value=lang;$('#language').dispatchEvent(new window.Event('change'));
  for(const mode of ['standard','compact','minimal']){
    if(count===0&&mode!=='standard')continue;
    assert.equal(document.querySelectorAll('#cards article').length,count);
    assert.equal($('#count').textContent,String(count));
    assert.equal($('#hero').hidden,count>0);
    assert.equal(document.body.classList.contains('compact'),mode==='compact');
    assert.equal(document.body.classList.contains('minimal'),mode==='minimal');
    assert.doesNotMatch($('#cards').textContent,/undefined|NaN%|null%/);
    assert.equal($('#cards img'),null);
    if(count)assert.match($('.parts').textContent,/19%.*50%.*74%/);
    if(count===12){
      assert.ok($('.card.waiting'));assert.ok($('.card.stale'));assert.ok($('.card.sleep'));
      assert.ok($('.card.charging'));assert.ok($('.card.critical'));assert.ok($('.card.full'));
      assert.match($('#cards').textContent,/3\/4/);
      for(const el of document.querySelectorAll('#cards button'))assert.ok(el.getAttribute('aria-label'));
    }
    if(count)$('#compact').click();
    checked++;
  }
 }
}
m.emit(devices[0],{...level(19),parts:[19,62,74,null]});await ready();
assert.match($('.parts').textContent,/62%/);
for(const s of devices)m.drop(s.device);
await ready();assert.equal($('#count').textContent,'0');assert.equal($('#hero').hidden,false);
console.log('OK',checked,'DOM combinations, 9 locales, 0/1/2/3/6/12 devices, 3 views with devices, independent earbuds and cleanup');

// Actual profile -> simulated exchange -> session -> rendered card.
const {catalog,hardware,exercise}=await import('../tools/fixtures-core.mjs');
$('#language').value='pt';$('#language').dispatchEvent(new window.Event('change'));
let scenarios=0;
const renderScenario=async (d,p,x,display,io)=>{
  const s=m.create(d,p,false);m.emit(s,x);
  const row=s.rows.get(0);
  if(row?.pending){
    // Independent second query on a controlled clock.
    row.update(await p.read(io),row.pending.time+12000);
    m.changed();
  }
  await ready();
  const card=$('#cards article');
  assert.ok(card, p.name);
  assert.ok(card.querySelector('.value').textContent.includes(display),p.driver+' '+card.textContent);
  if(p.driver==='buds'){
    assert.equal(s.rows.size,3);assert.match($('#cards').textContent,/Estojo/);
  }
  if(p.driver==='mg6')assert.match(card.textContent,/Energia externa/);
  m.drop(d,false,false);await ready();assert.equal($('#count').textContent,'0');
  scenarios++;
};
for(const f of [...hardware(),...catalog()])await exercise(f,renderScenario);
const {hardware32,exercise32,serial32}=await import('../tools/fixtures-extended.mjs');
for(const f of hardware32())await exercise32(f,renderScenario);
await serial32(renderScenario);
const {hardware10,exercise10}=await import('../tools/fixtures-waves.mjs');
for(const f of hardware10())await exercise10(f,renderScenario);
const {hardware11,exercise11}=await import('../tools/fixtures-known.mjs');
for(const f of hardware11())await exercise11(f,renderScenario);
const {gamepads}=await import('../tools/gamepads.mjs');
await gamepads(renderScenario);
const {legacy}=await import('../tools/legacy-matrix.mjs');
await legacy(renderScenario);
console.log('OK',scenarios,'descriptor, reader, synthetic response and DOM scenarios');
