// Read-only WebHID battery transactions. GPL-3.0-or-later.
// A matching product alone is never enough. Require the expected collection and report pair.
import {level,report,size,matches55} from './protocols.js';
export const families=[
  ['aw610m',0x0461,[0x4e9d,0x4ec0],0xff00,1,0,0,64],
  ['cherry_m50',0x046a,[0x01d3],0xffa0,2,0xa1,0xa0,63],
  ['akko',0x38ee,[0x0c,0x0f,0x24,0x28],0xff1c,0x92,4,4,63],
  ['hyperx_haste',0x03f0,[0x028e,0x048e],0xff00,1,0,0,64],
  ['dart',0x0951,[0x16e1],0xff00,1,0,0,64],
  ['aula_x5',0x38a6,[0x28f9,0x2f1a],0xffa8,2,10,11,63],
  ['keychron_nape',0x3434,[0xd026,0x0440],0xff60,0x61,0,0,32],
  ['jabra',0x0b0e,[0x2e50,0x2e51,0x2e56,0x2e57],0xff00,5,5,5,63],
  ['jabra',0x0b0e,[0x24c7,0x24c8,0x24c9,0x24ca,0x24e9],0xff00,1,5,5,63],
  ['astro_a50_gen4',0x9886,[0x2c,0x2d,0x2a,0x15,0x14,0x18,0x1d,0x26,0x37,0x38,0x39,0x43,0x44,0x45],0xff31,0x74,2,2,63],
  ['mchose_g3',0x3837,[0x418c,0x4245],0xff01,16,0,0,64],
  ['atk_n9v2',0x373b,[0x1262,0x12d4,0x12d6],0xff90,1,85,85,63],
  ['rapoo_v700',0x24ae,[0x1907],0xff00,2,189,null,23],
  ['endgame_we',0x3367,[0x1961],0xff01,null,9,null,16]
];
const fits=(c,type,id,n)=>{const r=report(c,type,id);return !!r&&(Array.isArray(n)?n.includes(size(r)):size(r)===n);};
const pct=(n,flag)=>flag<=1&&n>0?level(n,flag===1):undefined;
const asleep={off:true};
export function adapter(device,cs) {
  const {vendorId:v,productId:p}=device;
  for(const [driver,vid,ids,page,usage,input,output,n] of families){
    if(v!==vid||!ids.includes(p)) continue;
    const want=n===63&&input!==0?[63,64]:n;
    const match=driver==='atk_n9v2'
      ?cs.find(c=>c.usagePage===0xff90&&matches55(c,true))
      :cs.find(c=>(c.usagePage===page||driver==='astro_a50_gen4'&&c.usagePage===0xff32)&&
        (usage==null||c.usage===usage)&&fits(c,'input',input,want)&&(output==null||fits(c,'output',output,want)));
    if(!match)continue;
    const rxLens=Array.isArray(want)?want.map(x=>x+Number(input!==0)):[n+Number(input!==0)];
    const query=(io,cmd,parse)=>io.ask([output,...cmd],r=>{
      if(!rxLens.includes(r.length)||input&&r[0]!==input)return;
      return parse(r);
    },800);
    const mouse=(name,read,cable=false,pair)=>({driver,name,read,kind:'mouse',via:cable?'cable':'radio',pair,collection:match});
    switch(driver) {
      case 'aw610m':return mouse('Alienware AW610M',io=>query(io,[192,10],r=>{
        if(r[0]===192&&r[1]===10&&r[2]===4)return pct(r[10],r[6]);
      }),p===0x4e9d,driver);
      case 'cherry_m50':return mouse('CHERRY XTRFY M50 Wireless',io=>query(io,[2],r=>{
        if(r[1]===2&&r[20]===2&&r[21]===37&&r[22])return level(r[22]);
      }));
      case 'akko':return mouse(p===12?'Akko V9 Dash Pro':p===40?'Akko TAN8 Master':'Akko 8K',io=>
        query(io,p===36?[0,0,26,6]:[114,0,26,3,0,0,85],r=>r[3]===26?pct(r[8],r[9]):undefined));
      case 'dart':
      case 'hyperx_haste':return mouse(driver==='dart'?'HyperX Pulsefire Dart':'HyperX Pulsefire Haste Wireless',io=>query(io,[81],r=>{
        if(r[0]!==81||r[5]>2)return;
        if(driver==='dart')return r[1]===0&&r[2]===0&&r[3]===3&&r[5]<2?level(r[4],!!r[5]):undefined;
        if(r[4]&&r[5]!==2)return level(r[4],r[5]===1);
        if(r[5]===2&&r[4]===100)return level(100,false);
      }),p===0x048e,driver);
      case 'aula_x5':return mouse(p===0x28f9?'AULA Kunlun X5':'AULA L5',async io=>{
        const status=await query(io,[208],r=>r[1]===208&&!r[3]&&r[4]<=1?r[4]:undefined);
        if(status!==1)return status===0?asleep:undefined;
        return query(io,[129],r=>{
          if(r[1]===129&&!r[3]&&r[19]<=1&&(!r[19]||r[18]===100))return pct(r[18],r[19]?0:r[17]);
        });
      });
      case 'keychron_nape':return mouse('Keychron Nape Pro',async io=>{
        if(p===0xd026){
          const online=await query(io,[178],r=>r[0]===178?[2,7,12].some(i=>r[i+2]===64&&r[i+3]===4&&r[i+4]===1):undefined);
          if(!online)return online===false?asleep:undefined;
        }
        return query(io,[167,49],r=>r[0]===167&&r[1]===49&&r[3]<=1?level(r[2],!!r[3]):undefined);
      },p===0x0440,driver);
      case 'mchose_g3':return mouse('MCHOSE G3 V2',io=>query(io,[85,48,165,11,46,1,1,1],r=>{
        if(r[0]===170&&r[1]===48)return pct(r[8],r[9]);
      }),p===0x418c,driver);
      case 'atk_n9v2':return {driver,name:'ATK N9 V2 '+({0x1262:'Ultimate',0x12d4:'Pro',0x12d6:'Ultra'})[p],kind:'headset',via:'radio',
        collection:match,prefer:2,ids:[85,0],replyIds:[85,0],outputSize:63,tryUnnumbered:true,
        read:io=>io.ask([85,101,1],r=>{
          if(![64,65].includes(r.length)||r[0]!==85)return;
          if(r[1]===10||r[1]===101&&r[3]===26)return asleep;
          if(r[1]!==101)return;
          if(r[3]===4)return level(100,false);
          if([2,3].includes(r[3])&&r[2])return level(r[2],r[3]===3);
        },800)};
      case 'rapoo_v700':return {driver,name:'Rapoo V700DIY-75',kind:'keyboard',via:'radio',ids:[189],input:r=>{
        if(r.length===24&&r[0]===189&&[1,2].includes(r[7])&&r[8])return level(r[8],r[7]===2);
      }};
      case 'endgame_we':return {driver,kind:'mouse',via:'radio',ids:[9],input:r=>{
        if(r.length===17&&r[0]===9&&r[1]===4&&r[2]===0&&r[7]<=1)return level(r[6],!!r[7]);
      }};
      case 'jabra':{
        let next=32;
        return {driver,kind:'headset',via:'radio',collection:match,read:io=>{
          const seq=next++&255;
          return query(io,[4,0,seq,70,18,2],r=>{
            const len=r[4]&63;
            if(!r[1]&&r[2]===4&&r[3]===seq&&r[4]>>6===3&&len>=8&&len<r.length&&r[5]===18&&r[6]===2)return level(r[8],!!(r[7]&1));
          });
        }};
      }
      case 'astro_a50_gen4':return {driver,kind:'headset',via:'radio',collection:match,read:async io=>{
        const linked=await query(io,[84],r=>r[1]===2&&(r[2]&63)===1?r[3]:undefined);
        if(linked==null)return;
        if(!(linked&2))return asleep;
        const gen3=[0x15,0x14,0x18,0x1d,0x26].includes(p);
        return query(io,gen3?[114,1,1]:[124],r=>{
          const len=r[2]&63;
          if(r[1]!==2||len>61||(gen3?len<16||r[15]!==2||r[16]!==4:len!==1))return;
          const raw=r[gen3?17:3];return level(raw&127,!!(raw&128));
        });
      }};
    }
  }
}
