// Regenerate with Node and sharp. The symbol does not depend on a font.
const fs=require('node:fs'),sharp=require('sharp');
const save=fs.writeFileSync;
const mark=(ink='#49e5ae',bg='#0d1418',scale=1)=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64"><rect width="64" height="64" rx="15" fill="${bg}"/><g transform="translate(32 32) scale(${scale}) translate(-32 -32)" fill="${ink}" fill-rule="evenodd"><path d="M16 14h28a10 10 0 0 1 10 10v16a10 10 0 0 1-10 10H16A10 10 0 0 1 6 40V24a10 10 0 0 1 10-10Zm-4 18q18-24 36 0-18 24-36 0ZM57 25q5 0 5 5v4q0 5-5 5Z"/><circle cx="30" cy="32" r="7"/></g></svg>`;
const svg=mark();
save('dist/mark.svg',svg);save('dist/low.svg',mark('#ff836e'));
(async()=>{
 for(const n of [180,192,512]){
  const data=await sharp(Buffer.from(svg)).resize(n,n).png().toBuffer();
  save('dist/bp'+n+'.png',data);
 }
 save('dist/mask512.png',await sharp(Buffer.from(mark('#49e5ae','#0d1418',.76).replace('rx="15"','rx="0"'))).resize(512,512).png().toBuffer());
})();
