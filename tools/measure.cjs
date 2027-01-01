// Browser timings for local, synthetic devices. No driver or user-data access.
const pw=require('playwright'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(process.argv[2]||'dist');
const server=http.createServer((req,res)=>{
 const file=req.url==='/'?'index.html':req.url.slice(1);
 if(!/^[\w.-]+$/.test(file)||!fs.existsSync(path.join(root,file))||!path.extname(file)){res.writeHead(404);res.end();return;}
 res.setHeader('Content-Type',({'.css':'text/css','.html':'text/html','.js':'text/javascript','.svg':'image/svg+xml','.woff2':'font/woff2'})[path.extname(file)]||'application/octet-stream');
 res.end(fs.readFileSync(path.join(root,file)));
});
server.listen(0,'127.0.0.1',async()=>{
 let browser;
 try{
 browser=await pw.chromium.launch({executablePath:fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined});
 const page=await browser.newPage();
 await page.addInitScript(()=>{
   Object.defineProperty(navigator,'hid',{configurable:true,value:Object.assign(new EventTarget(),{getDevices:async()=>[]})});
 });
 await page.goto('http://127.0.0.1:'+server.address().port+'/');
 const cdp=await page.context().newCDPSession(page);await cdp.send('Performance.enable');
 const metrics=async()=>Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x=>[x.name,x.value]));
 const perf=await page.evaluate(async()=>{
   const d=Object.assign(new EventTarget(),{vendorId:0x24ae,productId:0x14a1,productName:'Mouse',
     collections:[{usagePage:0xff00,usage:2,inputReports:[{reportId:7,items:[{reportCount:18,reportSize:8}]}]}],opened:false,
     async open(){this.opened=true},async close(){this.opened=false}});
   const tick=()=>new Promise(r=>requestAnimationFrame(r));
   const connect=async device=>{navigator.hid.dispatchEvent(Object.assign(new Event('connect'),{device}));for(let i=0;i<20&&!device.opened;i++)await new Promise(r=>setTimeout(r,1));
     // Wait for open completion and the HID listener in both builds.
     await new Promise(r=>setTimeout(r,1));};
   const fire=device=>{const a=new Uint8Array(18);a[0]=32;a[6]=1;a[7]=73;device.dispatchEvent(Object.assign(new Event('inputreport'),{reportId:7,data:new DataView(a.buffer)}));};
   const unplug=device=>navigator.hid.dispatchEvent(Object.assign(new Event('disconnect'),{device}));
   const times=[],paint=[],gone=[];let failed=0;
   for(let i=0;i<40;i++){
     const t=performance.now();await connect(d);const f=performance.now();fire(d);await tick();
     if(document.querySelector('.value')?.textContent.includes('73%')){times.push(performance.now()-t);paint.push(performance.now()-f);}else failed++;
     const u=performance.now();unplug(d);await tick();gone.push(performance.now()-u);
     if(document.querySelector('.value'))throw Error('stale');
   }
   const samples=a=>{a.sort((a,b)=>a-b);return [a[19],a[37]].map(n=>Math.round(n*100)/100);};
   const ds=[];
   window.populate=async n=>{while(ds.length<n){const device=Object.assign(new EventTarget(),{...d});ds.push(device);await connect(device);fire(device);}await tick();};
   window.simulate=async()=>{for(let i=0;i<30;i++){for(const device of ds)fire(device);await tick();}};
   window.finish=()=>ds.forEach(unplug);
   return {attempts:40,failed,firstMs:samples(times),reportMs:samples(paint),disconnectMs:samples(gone),
     bytes:performance.getEntriesByType('resource').reduce((n,r)=>n+r.encodedBodySize,0)+performance.getEntriesByType('navigation')[0].encodedBodySize};
 });
 const rows=[];
 for(const n of [0,1,2,3,6,12]){
   await page.evaluate(n=>window.populate(n),n);
   if(await page.locator('#cards article').count()!==n)throw Error('wrong card count');
   await cdp.send('HeapProfiler.collectGarbage');const a=await metrics();
   await page.waitForTimeout(600);const b=await metrics();
   await page.evaluate(()=>window.simulate());const c=await metrics();
   rows.push({n,heapKiB:Math.round(a.JSHeapUsedSize/1024),idleTaskMs:+((b.TaskDuration-a.TaskDuration)*1000).toFixed(3),
     activeTaskMs:+((c.TaskDuration-b.TaskDuration)*1000).toFixed(3)});
 }
 await page.evaluate(()=>window.finish());
 console.log(JSON.stringify({engine:browser.version(),...perf,rows}));
 }finally{if(browser)await browser.close();server.close();}
});
