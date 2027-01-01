import {readFileSync,existsSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {strict as assert} from 'node:assert';
const root=new URL('../dist/',import.meta.url);
const read=(name)=>readFileSync(new URL(name,root),'utf8');
const sw=read('sw.js'),files=JSON.parse(sw.match(/files=(\[.*\]);/)[1]);
const digest=createHash('sha256');
for(const file of files){
  assert(/\.(?:js|css|html|woff2|txt|svg|png|webmanifest)$/.test(file));
  const url=new URL(file,root);
  digest.update(file).update(readFileSync(url));
  if(file.endsWith('.js')){
    execFileSync(process.execPath,['--check',fileURLToPath(url)]);
    for(const [,relative] of read(file).matchAll(/from ['"]\.\/([^'"]+)['"]/g))assert(files.includes(relative),relative);
  }
}
assert(sw.includes('batterypeek-web-'+digest.digest('hex').slice(0,16)));
assert.deepEqual(readdirSync(root).sort(),[...files,'sw.js'].sort());
assert.deepEqual(files.filter(f=>f.endsWith('.txt')),['LICENSE.txt','inter-LICENSE.txt']);
for(const file of files.filter(f=>/\.(?:js|html|webmanifest|css)$/.test(f))){
  assert.doesNotMatch(read(file),/github\.com(?!\/regxdit\/wireless-device-battery-web\b)|discord\.(?:gg|com)|ferloom|HeadsetControl|OpenRazer|Solaar|BatteryHub|TaskbarVitals/i,file);
  assert.doesNotMatch(read(file),/showOpenFilePicker|localhost|127\.0\.0\.1|\.(?:exe|msi|pulse|tar\.gz|zip)\b|data-action="(?:winLink|selectFile|stopLink|demo|pads|padHid)"|\bdownload href/i,file);
}
for(const f of JSON.parse(read('manifest.webmanifest')).icons)assert(existsSync(new URL(f.src,root)));
assert(!files.includes('sw.js'));assert(read('index.html').includes("connect-src 'none'"));
console.log('OK',files.length,'versioned assets. Syntax, references, isolation, manifest and cache policy checked.');
