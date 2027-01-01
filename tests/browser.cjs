// Optional browser QA. Uses local loopback, no peripheral permission or hardware.
const {createServer}=require('node:http');
const {readFileSync,existsSync}=require('node:fs');
const {resolve,extname}=require('node:path');
const {strict:assert}=require('node:assert');
const pw=require('playwright');
const root=resolve(process.argv[3]||'dist');
const mime={'.js':'text/javascript','.html':'text/html','.css':'text/css','.woff2':'font/woff2','.webmanifest':'application/manifest+json','.txt':'text/plain','.svg':'image/svg+xml','.png':'image/png'};
let down=false;
const server=createServer((req,res)=>{
 if(down){req.socket.destroy();return;}
 const file=req.url==='/'?'index.html':req.url.slice(1);
 if(!/^[\w.-]+$/.test(file)||!mime[extname(file)]||!existsSync(resolve(root,file))){res.writeHead(404);res.end();return;}
 res.writeHead(200,{'Content-Type':mime[extname(file)],'Cache-Control':'no-cache'});res.end(readFileSync(resolve(root,file)));
});
async function run(engine){
 const backend=pw[engine],browser=await backend.launch({executablePath:engine==='chromium'&&existsSync('/usr/bin/chromium')?'/usr/bin/chromium':backend.executablePath(),timeout:35000});
 try{
  const ctx=await browser.newContext({locale:'pt-BR',reducedMotion:'reduce'});
  const url='http://127.0.0.1:'+server.address().port+'/';
  const errors=[],external=[];
  const page=await ctx.newPage();page.setDefaultTimeout(8000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(!r.url().startsWith(url)&&!r.url().startsWith('data:'))external.push(r.url())});
  await page.goto(url);await page.waitForFunction(()=>document.documentElement.lang==='pt-BR');
  const caps=await page.evaluate(()=>Object.fromEntries(['hid','bluetooth','serial','usb','serviceWorker'].map(k=>[k,!!navigator[k]])));
  for(const width of [320,375,768,1366,2560]){
    await page.setViewportSize({width,height:840});await page.evaluate(()=>document.fonts.ready);
    const widths=await page.evaluate(()=>{
      const lang=document.querySelector('#language'),sizes={};
      for(const code of ['en','pt','es','fr','de','it','zh','ja','ko','pt']){
        lang.value=code;lang.dispatchEvent(new Event('change'));
        sizes[code]=document.documentElement.scrollWidth;
      }
      return sizes;
    });
    for(const [lang,scroll] of Object.entries(widths))assert.ok(scroll<=width+1,'overflow '+lang+' '+width+'/'+scroll);
  }
  await page.setViewportSize({width:980,height:840});
  await page.locator('[data-action=settings]').first().click();
  assert.equal(await page.locator('dialog[open]').count(),1);
  await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('dialog[open]'));
  const text=await page.locator('body').innerText();
  assert.doesNotMatch(text,/discord|ferloom|HeadsetControl|Solaar|OpenRazer|BatteryHub|Ver exemplo/i);
  assert.equal(await page.locator('a[href="https://github.com/regxdit/wireless-device-battery-web"][rel="noopener noreferrer"]').count(),2);
  if(caps.serial&&!caps.hid){
    await page.evaluate(()=>{
      window.asked=0;
      Object.defineProperty(navigator,'serial',{configurable:true,value:{requestPort:async opts=>{
        window.asked=opts.filters.length;throw new DOMException('Cancelled','NotFoundError');
      }}});
    });
    await page.locator('#hero [data-action=usb]').click();
    assert.equal(await page.evaluate(()=>window.asked),5);
    assert.ok(await page.locator('#notice').isHidden());
  }
  // Replace only the JS device API with a deterministic fixture. The native picker is not opened.
  await page.evaluate(()=>{
    const device=Object.assign(new EventTarget(),{vendorId:0x24ae,productId:0x14a1,productName:'Mouse',
      collections:[{usagePage:0xff00,usage:2,inputReports:[{reportId:7,items:[{reportCount:18,reportSize:8}]}]}],
      async open(){this.opened=true},async close(){this.opened=false}});
    window.fixture=device;
    Object.defineProperty(navigator,'hid',{configurable:true,value:{requestDevice:async()=>[device]}});

  });
  await page.locator('#hero [data-action=usb]').click();
  const allowed=await page.evaluate(()=>!(document.permissionsPolicy||document.featurePolicy)|| (document.permissionsPolicy||document.featurePolicy).allowsFeature('hid'));
  if(allowed){
    await page.waitForFunction(()=>window.fixture.opened);
    await page.evaluate(()=>{
      const data=new Uint8Array(18);data[0]=32;data[6]=1;data[7]=81;
      fixture.dispatchEvent(Object.assign(new Event('inputreport'),{reportId:7,data:new DataView(data.buffer)}));
    });
    await page.waitForFunction(()=>document.querySelector('#cards')?.innerText.includes('81%'));
    await page.locator('#cards [data-action=remove]').first().click();await page.locator('[data-action=forget]').click();
    await page.waitForFunction(()=>!document.querySelector('#cards article'));
  }
  if(caps.serviceWorker){
    await page.evaluate(async()=>{
      await navigator.serviceWorker.register('./sw.js');await navigator.serviceWorker.ready;
    });
    await page.reload();await page.waitForFunction(()=>navigator.serviceWorker.controller!=null);
    // WPE's offline emulation blocks the service worker itself. Drop actual server
    // sockets for all engines, and emulate client offline mode when available.
    down=true;
    if(engine!=='webkit')await ctx.setOffline(true);
    await page.reload();await page.waitForFunction(()=>document.documentElement.lang==='pt-BR');
    assert.equal(await page.locator('#cards article').count(),0);
    down=false;
    if(engine!=='webkit')await ctx.setOffline(false);
  }
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log(JSON.stringify({engine,version:browser.version(),caps,viewports:5,languages:9,simulatedHid:allowed,errors,offline:caps.serviceWorker}));
 }finally{await browser.close();}
}
server.listen(0,'127.0.0.1',async()=>{
 try{await run(process.argv[2]||'chromium');}catch(e){console.error(e);process.exitCode=1;}finally{server.closeAllConnections();server.close();}
});
