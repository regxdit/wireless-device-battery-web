// Additional battery readers for WebHID. GPL-3.0-or-later.
// Match the product AND the HID channel. Never try vendor output on unknown devices.
import {report,size,level} from './protocols.js';
import * as db from './identifiers.js';

const sleep={off:true};
const kind=(type,name,cable)=>({kind:type,name,via:cable===undefined?'hid':cable?'cable':'radio'});
const mouse=(...args)=>kind('mouse',...args);
const board=(...args)=>kind('keyboard',...args);
const headset=(...args)=>kind('headset',...args);
const match=(db,v,p)=>db.find(row=>row[0]===v&&row[1]===p);
const length=(c,type,id)=>{const r=report(c,type,id);return r?size(r):0;};
const input=(c,id)=>length(c,'input',id);
const output=(c,id)=>length(c,'output',id);
const pair=(c,id,n)=>input(c,id)===n&&output(c,id)===n;
const prefix=(b,...data)=>data.every((n,i)=>b[i]===n);
const check=r=>r.subarray(0,16).reduce((a,b)=>(a-b)&255,85);
const modelName=(d,fallback)=>d.productName&&!/^(?:usb )?(?:receiver|dongle|2\.4g|wireless device)$/i.test(d.productName)?d.productName:fallback;

function compx(d,cs,v,p) {
  const extra=match(db.compxExtra,v,p);
  const atk=v===0x373b&&db.atkCx.includes(p);
  const shared=v===0x3554&&p===0xf515;
  const key=shared?(d.productName||'').trim().toLowerCase():'';
  const item=shared?db.compx.find(x=>x[0]===v&&x[1]===p&&(x[2].toLowerCase()===key||x[2].toLowerCase()==='ausdom '+key)):match(db.compx,v,p)||extra;
  if(!item&&!atk) return;
  const strict=v===0x373b&&p===0x111a;
  const narrow=extra||atk||v===0x3710||v===0x3554&&[0xf5bc,0xf515,0xfb40].includes(p)||v===0x260d&&p===0x1175;
  const channel=cs.find(c=>c.usagePage>=0xff00&&pair(c,8,16)&&(!narrow||c.usagePage===0xff02&&c.usage===2));
  if(!channel||strict&&channel.featureReports?.length) return;
  const name=item?.[2]||'ATK / VXE',group=item?.[3];
  function ask(io,cmd) {
    const b=new Uint8Array(17);b[0]=8;b[1]=cmd;
    if(cmd===1) b[5]=8;
    b[16]=check(b);
    return io.ask(b,r=>{
      if(r.length!==17||r[0]!==8||r[1]!==cmd||r[16]!==check(r)||r.every((n,i)=>n===b[i])) return;
      if(strict&&(r[2]||r[3]||r[4]||r[5]<(cmd===3?1:2)||r[5]>10)) return;
      if(cmd===1) return r[10]===10&&r[11]===25&&!r[12];
      if(cmd===3) return r[6]<=1?!!r[6]:undefined;
      if(r[7]<=1&&r[6]<=100) return level(r[6],!!r[7],group==='madr'&&!!r[7]);
    },450);
  }
  const title=v===0x3554&&p===0xf515?d.productName:
    v===0x3554&&p===0xfb08&&/dark project/i.test(d.productName)?'Dark Project Novus SE':
    item&&name!=='Wireless mouse'?name:modelName(d,name);
  return {driver:"compx",...mouse(title,item?.[4]),pair:group?'compx-'+group:undefined,read:async io=>{
    if(v===0x260d&&p===0x1175&&await ask(io,1)!==true) return;
    if(await ask(io,3)===false) return sleep;
    return ask(io,4);
  }};
}
function featureMouse(d,cs,v,p) {
  const wolf=v===0x33e4&&db.gwolves.find(x=>x[0]===p);
  const glory=v===0x258a&&db.glorious.find(x=>x[0]===p);
  const lamzu=v===0x37b0&&db.lamzu.includes(p);
  const hitscan=v===0x3770&&![0x1136,0x1300].includes(p)&&/hitscan|hyperlight/i.test(d.productName);
  const aurora=lamzu&&p===1;
  if(!wolf&&!glory&&!lamzu&&!hitscan&&!(v===0x373e&&/lamzu|drivercore|pulsar/i.test(d.productName))) return;
  if(!cs.some(c=>length(c,'feature',0)===64&&((wolf||glory)&&c.usagePage>=0xff00||c.usagePage===0xffff&&(!aurora||c.usage===0)))) return;
  const legacy=wolf&&wolf[3]==='Old';
  const cable=wolf?wolf[4]:glory?glory[2]:lamzu?db.lamzuCables.includes(p):hitscan?[0x136,0x194].includes(p):undefined;
  const name=wolf?.[1]||glory?.[1]||modelName(d,lamzu?'LAMZU':'Wireless mouse');
  const packet=legacy?[0,2,143,cable?0:1,0,0]:[0,0,2,2,0,131];
  return {driver:wolf?'gwolves':glory?'glorious':'lamzu',...mouse(name,cable),pair:wolf?'gw-'+wolf[2]:glory?'gl-'+name:undefined,read:async io=>{
    await io.set(0,packet);
    for(const delay of aurora?[30,70,180,380,600,900]:[60,140,350]) {
      await io.pause(delay);
      const r=await io.get(0);
      if((r[0]&240)!==160) continue;
      if(legacy) {
        if(r[1]!==2||r[2]!==143) continue;
        return r[0]===161?level(r[5],r[4]!==0):sleep;
      }
      if(r[5]!==131||(!aurora&&r[3]!==2)||aurora&&(r[3]<2||r[3]>58||r[4])) continue;
      if(wolf&&(r[2]!==2||r[4])) continue;
      if(aurora&&r[0]===162) return sleep;
      if(![161,162].includes(r[0])) continue;
      if(!r[7]&&!r[6]&&!wolf) return sleep;
      return level(r[7],wolf?r[6]!==0:r[6]===1);
    }
  }};
}
function sonix(d,find,v,p) {
  const c=find(0xff60,97),long=pair(c,0,64);
  const only=v===0x0c45&&[0xfef9,0xfefa,0xfefd,0x8012].includes(p);
  if(!(only&&long||pair(c,0,32)&&(only||match(db.sonix,v,p)))) return;
  const alternate=v===0xc45&&p===0xfefe||v===0x5ac&&p===0x24f;
  let info=only;
  const request=new Uint8Array(33);request[1]=32;request[2]=1;request[32]=33;
  return {driver:'sonix',...board(d.productName||'Wireless keyboard',false),read:async io=>{
    if(!info) {
      const result=await io.ask(request,r=>{
        if(!prefix(r,32,1,0)||r.length<4) return;
        return r[3]?level(r[3]):sleep;
      },800);
      if(result&&!result.off||!alternate) return result;
    }
    const query=(n,i,last)=>io.ask([0,170,16,n,i,0,0,last],r=>prefix(r,85,16)?r:undefined,800);
    const b=await query(long?56:24,0,+long);
    if(!b) {info=only;return;}
    if(!long) {await query(24,24,0);await query(8,48,1);}
    if(b.length>26&&b[2]>=19&&!b[3]&&!b[4]&&b[25]>0&&b[25]<=100) {
      info=true;
      // 1 or 2 indicates external power, not necessarily charging.
      return level(b[25]);
    }
  }};
}
function atk(d,find,v,p) {
  const model=match(db.atkHub,v,p);
  if(!model) return;
  const [,,family,name,cable]=model;
  const info={driver:'atk-'+family,...(['Nearlink','Hechi'].includes(family)?mouse:board)(name,cable),pair:'hub-'+name};
  const c=find(0xff60,97);
  if(family==='Hfd'&&output(c,0)>=5&&input(c,0)>=10) return {...info,read:io=>io.ask([0,2,150,36],r=>{
    if(prefix(r,2,150,36)&&r[3]&&r.length>=5) return level(r[3],!!r[4]);
  })};
  if(family==='Bytech') {
    const id=c?.outputReports?.find(r=>r.reportId&&[63,64].includes(size(r))&&input(c,r.reportId)>=10)?.reportId;
    if(!id) return;
    const req=new Uint8Array(64);req.set([id,135,0,0,1]);req[63]=255-((id+136)&255);
    return {...info,read:io=>io.ask(req,r=>{
      if(prefix(r,id,135)&&r.length>=9&&r[7]) return level(r[7],!!(r[8]&240));
    })};
  }
  if(family==='Nearlink') {
    const ch=find(0xffb2,1);
    const id=[5,4].find(id=>output(ch,id)>=9&&input(ch,id)>=10);
    if(id) return {...info,read:io=>io.ask([id,0,0,26],r=>{
      if([4,5].includes(r[0])&&r[3]===26&&r.length>=10&&r[8]) return level(r[8],!!r[9]);
    })};
  }
  if(family==='Hechi'&&output(find(0xffa0,2),11)>=20&&input(find(0xffa0,2),11)>=20)
    return {...info,read:io=>io.ask([11,19],r=>{
      if(prefix(r,11,19)&&r[2]&&r[3]!==255&&r.length>=21&&(cable||r[20]===1)&&r[18]) return level(r[18],r[17]===1);
    })};
  if(family==='Yogo'&&output(c,0)>=32&&input(c,0)>=10) return {...info,read:async io=>{
    await io.send([0,170,16,0,0,0,1]);await io.pause(50);
    return io.ask([0,170,48,0,0,0,2],r=>{
      if(r[0]===170&&r[2]!==255&&r[5]===2&&!r[6]&&r[8]&&r.length>=10) return level(r[8],r[9]===2);
    },1500);
  }};
}
function vgn(d,find,v,p) {
  const c=find(0xff02,2);
  if((v===0x258a&&[0x24f,0x27f,0x27b].includes(p)||v===0x391d&&[0x2a01,0x2a02].includes(p))&&output(c,19)===19&&input(c,19)>=6) {
    const request=new Uint8Array(20);request.set([19,74,1]);request[19]=94;
    return {...board(modelName(d,'VGN'),false),read:io=>io.ask(request,r=>{
      if(prefix(r,19,74)&&r.length>=7&&!request.every((n,i)=>r[i]===n)) return level(r[5],!!(r[6]&240));
    })};
  }
  const evnia=v===0x25aa&&p===0x2012;
  if((evnia||v===0x391d&&[0x1a01,0x1a03,0x1a09,0x1a0a,0x1a14,0x1a16].includes(p))&&pair(find(0xff01,16),0,64))
    return {...mouse(evnia?'Philips Evnia SPK9418':modelName(d,'VGN'),false),read:io=>io.ask(evnia?[0,85,48,165,11,46,1,1,1]:[0,85,48],r=>{
      if(r.length>=10&&prefix(r,evnia?170:85,48)&&r.subarray(2).some(Boolean)) return level(r[8]);
    })};
  if(v===0x391d&&[0x1a18,0x1a29,0x1a2a].includes(p)&&output(find(0xffa0,2),160)===32&&input(find(0xffa0,2),160))
    return {...mouse(modelName(d,'VGN'),false),read:io=>io.ask([160,2,37],r=>{
      if(prefix(r,160,2,37)&&r.subarray(3).some(Boolean)) return level(r[3]);
    })};
  if((v===0x372e&&p===0x10ad||v===0x9981&&p===0x7002)&&output(find(0xff10,16),32)===8&&input(find(0xff10,16),32)>=17)
    return {...mouse('VGN Dragonfly King',false),read:io=>io.ask([32,17,0,1,1,0,1,0,8],r=>{
      if(r[0]===32&&r[8]===8) return level(r[17]);
    })};
}
function asus(d,cs,p) {
  const supports=(id,min=11)=>cs.some(c=>c.usagePage>=0xff00&&input(c,id)>=min&&output(c,id)>=min);
  const model=db.asus.find(row=>row[0]===p);
  if(model&&cs.some(c=>c.usagePage>=0xff00&&pair(c,0,64))) {
    const [,name,steps,cable]=model;
    return {driver:'rog',...mouse(name,cable),pair:'rog-'+name,read:io=>io.ask([0,18,7],r=>{
      if(r.length>=10&&prefix(r,18,7)) return !r[4]&&!r[9]?sleep:level(r[4]*(steps?25:1),!!r[9],steps);
    })};
  }
  function readBoard(io,id,at) {
    return io.ask([id,18,1],r=>{
      if(id&&r[0]!==id) return;
      const b=id?r.subarray(1):r;
      if(prefix(b,255,170)) return sleep;
      if(b.length>=9&&prefix(b,18,1)&&b.subarray(2).some(Boolean)) return level(b[at-1],b[8]===1);
    });
  }
  const keyboard=db.azoth.find(row=>row[0]===p&&supports(row[1]));
  if(keyboard&&p!==0x1ad0) return {driver:'azoth',...board(keyboard[2],keyboard[3]),pair:'rog-'+keyboard[2],read:io=>readBoard(io,keyboard[1],keyboard[4])};
  if(p===0x1a07&&supports(0,64)) return {...board('ROG Strix Scope RX TKL',false),read:io=>readBoard(io,0,6)};
  if([0x1ace,0x1ad0].includes(p)&&(supports(2)||supports(3))) {
    return {driver:'rog-multi',...kind('device','ASUS ROG',false),multi:true,read:async(io,emit)=>{
      let offset=6;
      if(p===0x1ace&&supports(1)) {
        const ids=await io.ask([1,160,0,0],r=>{
          if(r[0]!==1||r.length<9) return;
          const list=[];
          for(let i=5;i+3<r.length&&(r[i]||r[i+1]);i+=4) list.push(r[i]+256*r[i+1]);
          return list;
        });
        if(ids?.includes(0x1b06)) offset=11;
      }
      if(supports(2)) {
        const x=await readBoard(io,2,offset);
        if(x) emit({...x,slot:2,name:keyboard?.[2]||'ROG · Keyboard',kind:'keyboard'});
      }
      if(supports(3)) {
        const x=await io.ask([3,18,7],r=>{
          if(prefix(r,3,255,170)) return sleep;
          if(r.length>=11&&prefix(r,3,18,7)) return !r[5]?sleep:level(r[5],!!r[10]);
        });
        if(x) emit({...x,slot:3,name:p===0x1ad0?'ROG Harpe II Ace':'ROG · Mouse',kind:'mouse'});
      }
    }};
  }
}
function audio(d,cs,v,p,find) {
  if(v===0x54c&&p===0xd5e||v===0x12ba&&[0x35,0x50].includes(p)) {
    if(input(find(0xff01,32),176)>=7) return {...headset(p===0xd5e?'Sony PULSE 3D':p===0x35?'Sony Gold Wireless':'Sony Platinum Wireless',false),
      ids:[176],input:r=>{
        if(r.length<8) return;
        if(!(r[4]&8)) return sleep;
        return r[3]===128?{level:null,charging:true}:level(r[3],false);
      }};
  }
  if(v!==0xecb) return;
  const jbl=db.jbl_hidv3.find(x=>x[0]===p),c=find(0xff12);
  if(jbl&&length(c,'feature',136)>=10&&input(c,134)>=15) {
    const decode=r=>{
      if(r.length>=16&&prefix(r,134,0,221,1,0,1)&&!(r[10]&128)&&r[11]===13&&!r[12]&&(r[13]||r[14]))
        return level(r[15]&127,!!(r[15]&128));
    };
    return {driver:'jbl3',...headset(jbl[1],!jbl[2]),ids:[134],input:decode,read:io=>io.askFeature([136,0,221,1,0,1,0,2,0,13,0],decode)};
  }

}
function family363c(d,find,p) {
  const c=find(0xffa0,2);
  if(output(c,11)<2||Math.max(input(c,10),input(c,11))<20) return;
  const ajazz=[0xed00,0xed05,0xed08,0xed0a,0xed0c,0xed1c,0xed1e,0xed26,0xfc08,0xfc0a,0xfc0c,0xfc1c,0xfc1e,0xfc26].includes(p)&&output(c,11)===127;
  const item=db.ausdom.find(x=>x[0]===p);
  if(!ajazz&&!item) return;
  const cable=item?.[3]||false;
  return {driver:'ausdom',...mouse(item?.[1]||modelName(d,'AJAZZ'),cable),pair:item?'ausdom-'+item[2]:undefined,read:async io=>{
    if(item&&!cable) {
      const awake=await io.ask([11,20,0],r=>[10,11].includes(r[0])&&r[1]===20&&r[2]&&r[3]===0&&r.length>=5?!!r[4]:undefined,500);
      if(awake===false) return sleep;
    }
    return io.ask([11,19,0],r=>{
      if(r.length<21||![10,11].includes(r[0])||r[1]!==19||r[2]<18||r[3]) return;
      if(!r[18]||item&&!cable&&r[20]!==1) return sleep;
      return level(r[18],r[17]===1&&(item?cable&&r[18]<100:r[20]!==1));
    });
  }};
}
function extraModels(d,cs,v,p,find) {
  if(v===0x373b&&[0x1154,0x124f,0x1155,0x12f5,0x12cd].includes(p)&&cs.some(c=>c.usagePage===0xff05&&c.usage===1&&[63,64].includes(output(c,8))&&input(c,8)>=8)) {
    const cable=p===0x1154;
    return {...mouse(p===0x12cd?'ATK Phantom Ultimate':p===0x12f5?'ATK 8K':'ATK Zero',cable),read:async io=>{
      const ask=cmd=>io.ask([8,125,114,2,0,+!cable,cmd,1],r=>r.length>=8&&prefix(r,8,114,0)&&r[5]===cmd&&r[6]===1?r[7]:undefined);
      const n=await ask(7);
      if(n<=100) return level(n,cable&&await ask(8)===2);
    }};
  }
  if(v===0x373b&&[0x1178,0x10f0,0x10f1,0x100d,0x100f,0x1010].includes(p)) {
    const c=find(0xff10,1);
    if(length(c,'feature',0)>=8&&input(c,0)>=10) return {...mouse(p<=0x1010?'MADLIONS MAD G':'ATK Nano',p===0x100d),
      read:io=>io.askFeature([0,130],r=>{
        if(r.length>=10&&r[0]===130) return r[9]&&(r[8]&127)?level(r[8]&127,!!(r[8]&128)):sleep;
      })};
  }
  if(v===0x46d&&p===0xb39&&output(find(0xff00,530),36)>=2&&input(find(0xff00,530),39)>=14)
    return {...headset('Logitech G321 LIGHTSPEED',false),read:io=>io.ask([36,43,0],r=>prefix(r,39,43,0,11)?level(r[14]):undefined)};
  if(v===0x46d&&p===0xb21&&input(find(0xffa0,1),80)>=13&&output(find(0xffa0,1),80)>=10)
    return {...headset('Logitech G325',false),read:io=>io.ask([80,35,11,0,3,26,0,3,0,7,10],r=>{
      if(prefix(r,80,35,11,0,3,16)&&r.length>=14&&prefix(r.subarray(8),0,7,10)&&r[12]) return level(r[12],r[13]===2);
    })};
  if(v===0x1532) {
    // On these radios frequent GETs can interrupt audio. One initial request and passive updates.
    const models=[[0x57a,0x579,'V3'],[0x577,0x576,'V3 Pro'],[0xa55,0xa4e,'V3 Pro for Xbox'],[0xa58,0xa51,'V3 for Xbox']];
    const spec=models.find(([rx,usb])=>rx===p||usb===p);
    if(spec&&cs.some(c=>c.usagePage===0xff14&&(pair(c,2,63)||pair(c,2,64)))){
      let linked=null,power=null,powerTime;
      const cable=p===spec[1];
      return {...headset('Razer BlackShark '+spec[2],cable),pair:'blackshark-'+spec[0],ids:[2],
        init:io=>{
          const query=new Uint8Array(64);
          query.set([2,0,96,0,0,0,4,0,0,128,33]);
          query[62]=query.reduce((v,b)=>v^b,0);
          return io.send(query);
        },
        input:r=>{
          if(![64,65].includes(r.length)||r[0]!==2)return;
          if(!cable&&r[10]===32&&r[2]===96&&!r[9]&&r[11]===2&&r[12]===2&&r[13]<=1){
            linked=!!r[13];power=null;return linked?{power:null}:sleep;
          }
          if(linked===false)return;
          if(r[10]===42&&r[13]<=1){power=!!r[13];powerTime=performance.now();return {power};}
          if(r[10]===33&&[1,2].includes(r[11])&&r[12]===1) {
            if(r[13]===255){power=null;return sleep;}
            return level(r[13],performance.now()-powerTime<300000?power:null);
          }
        }};
    }
  }
  if(v===0x1532&&[0x51a,0x51c,0x51e,0x536,0x528].includes(p)&&length(find(0xff00,1),'feature',255)>=63)
    return {...headset(modelName(d,'Razer'),false),interval:60000,read:async io=>{
      await io.set(255,[10,0,253,4,18,241,2,5]);
      for(const delay of [60,120,240]) {
        await io.pause(delay);
        const b=await io.get(255);
        if(!prefix(b,15,5,254,18,4,31,8,5)) continue;
        if(!b[11]&&!b[12]) return sleep;
        return b[10]===9?{level:null,charging:true}:level(b[13],false);
      }
    }};
  if(v===0xb05&&p===0x1a31&&pair(find(0xff00),0,64)) return {...headset('ROG Delta S',false),
    read:io=>io.ask([0,18,7],r=>prefix(r,255,170)?sleep:prefix(r,18,7)&&r[5]?level(r[5]):undefined)};
  if(v===0xb05&&[0x1b84,0x1b82,0x1afa,0x1e6b].includes(p)&&input(find(0xff00,1),204)>=7&&output(find(0xff00,1),204)>=7)
    return {...headset([0x1b84,0x1b82].includes(p)?'ROG Pelta':'ROG Delta II',p===0x1b82),read:async io=>{
      const ask=cmd=>io.ask([204,18,cmd],r=>{
        if(r[0]!==204||r.length<8) return;
        if(prefix(r,204,255,170)||r[1]===18&&r[5]===255&&r[6]===170) return sleep;
        if(prefix(r,204,18,cmd,0,0)) return r;
      },1200);
      const a=await ask(7);
      if(!a||a.off) return a;
      if(a[6]<=100) return level(a[6],(await ask(8))?.[5]===1);
    }};
  if(v===0x3554&&[0xfa09,0xfb40].includes(p)||v===0x41e4&&[0x2001,0x2004].includes(p)||v===0x258a&&p===0x1bb||
     v===0x5ac&&p===0x24f&&find(0xff04,2)?.featureReports?.length) {
    if(![0xff02,0xff04].some(page=>pair(find(page,2),19,19))) return;
    const sum=r=>r.subarray(0,19).reduce((x,y)=>(x+y)&255,0);
    let seq=0,baseline=null,advanced=false;
    const receive=r=>{
      if(r.length!==20||r[0]!==19||(r[1]&127)!==74||!r[5]||r[5]>100) return;
      if(r[19]!==sum(r)&&!(r[19]===0&&r[2]===1&&!r[3]&&(v===0x41e4||v===0x5ac))) return;
      const connected=(r[6]>>4)===1;
      // Some firmware freezes the field on cable. Do not present that value as fresh.
      if(!connected||r[5]===100){baseline=r[5];advanced=false;return level(r[5],false);}
      if(baseline===null)baseline=r[5];
      if(r[5]>baseline)advanced=true;
      return advanced&&r[5]>=baseline?level(r[5],true):{level:null,charging:true};
    };
    return {...board(modelName(d,'Wireless keyboard'),false),ids:[19],quiet:true,input:receive,read:async io=>{
      const packet=new Uint8Array(20);
      packet.set([19,74,seq++&1]);packet[19]=sum(packet);
      return io.ask(packet,receive,1500);
    }};
  }
}
export function extended(d,cs) {
  const {vendorId:v,productId:p}=d;
  if(/bootloader|(?:^|\W)DFU(?:$|\W)|firmware update/i.test(d.productName)) return;
  const find=(page,u)=>cs.find(c=>c.usagePage===page&&(u===undefined||c.usage===u));
  return extraModels(d,cs,v,p,find)||(v===0xb05&&asus(d,cs,p))||audio(d,cs,v,p,find)||compx(d,cs,v,p)||
    (v===0x363c&&family363c(d,find,p))||atk(d,find,v,p)||vgn(d,find,v,p)||
    featureMouse(d,cs,v,p)||sonix(d,find,v,p);
}
