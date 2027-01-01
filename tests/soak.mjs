// Optional wall-clock run, not hardware certification. node --expose-gc tests/soak.mjs 24
import {Reading} from '../dist/monitor.js';
import {strict as assert} from 'node:assert';
const hours=Number(process.argv[2]||24);
assert(Number.isFinite(hours)&&hours>0&&hours<=168);
const samples=Array.from({length:12},()=>new Reading({kind:'mouse',via:'radio'}));
const start=performance.now(),stop=start+hours*3600000;
let checkpoint=start;
for(;;){
 const now=performance.now();
 for(const row of samples){
  row.update({level:66,charging:false});assert.equal(row.state(),'active');
 }
 if(now>=checkpoint||now>=stop){
  global.gc?.();console.log(JSON.stringify({seconds:(now-start)/1000,memory:process.memoryUsage(),cpu:process.cpuUsage(),resources:process.getActiveResourcesInfo()}));
  checkpoint=now+60000;
 }
 if(now>=stop)break;
 await new Promise(resolve=>setTimeout(resolve,Math.min(stop-now,15000)));
}
