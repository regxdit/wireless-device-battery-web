// Web Serial picker restricted to verified battery-only serial protocols. GPL-3.0-or-later.
import {level} from './protocols.js';
const n9Products=new Map([[0x11cb,['Pro',false]],[0x11ca,['Pro',true]],[0x1204,['Ultra',false]],[0x1203,['Ultra',true]]]);
export const serialFilters=[
  ...[...n9Products.keys()].map(usbProductId=>({usbVendorId:0x373b,usbProductId})),
  {usbVendorId:0x1532,usbProductId:0x052c}
];
export function isSerialOnly(vendorId,productId){
  return vendorId===0x373b&&n9Products.has(productId)||vendorId===0x1532&&productId===0x052c;
}
export function serialProfile(port){
  const {usbVendorId,usbProductId}=port.getInfo();
  if(usbVendorId===0x1532&&usbProductId===0x052c){
    return {driver:'kraken_serial',name:'Razer Kraken V3 Pro',kind:'headset',via:'radio',pair:'razer-052c',
      read:link=>link.kraken()};
  }
  const model=n9Products.get(usbProductId);
  if(usbVendorId!==0x373b||!model)return;
  const [name,cable]=model;
  return {driver:'atk_serial',name:'ATK N9 '+name,kind:'headset',via:cable?'cable':'radio',pair:'atk-n9-'+name,
    read:async link=>{
      const status=await link.status();
      if(status===0)return {off:true};
      if(status!==1)return;
      const n=await link.battery();
      if(n!=null)return level(n&127,!!(n&128));
    }};
}
export class SerialLink{
  constructor(port){
    if(!serialProfile(port))throw Error('Unsupported port');
    this.port=port;
  }
  status(){return this.#read(4);}
  battery(){return this.#read(3);}
  async kraken(){
    if(this.closed||this.reader||!this.port.readable||!this.port.writable)throw Error('Port busy');
    const reader=this.reader=this.port.readable.getReader();
    let timer,writer;
    try{
      writer=this.writer=this.port.writable.getWriter();
      const request=new Uint8Array(28);request.set([1,0xf3,0xff,0x18,2,0x20,0x24]);
      const receive=async()=>{
        await writer.write(request);
        const buf=[];
        for(let count=0;count<256&&!this.closed;count++){
          const {value,done}=await reader.read();
          if(done||this.closed||!value||value.length>4096)return;
          for(const b of value)buf.push(b);
          if(buf.length>4096)buf.splice(0,buf.length-512);
          let i=0;
          while(i<buf.length){
            if(buf[i]!==4){i++;continue;}
            if(i+3>buf.length)break;
            const len=buf[i+2],end=i+3+len;
            if(end>buf.length)break;
            if(len>=11&&buf[i+1]===0x0e&&buf[i+2]===0x1c&&buf[i+3]===1&&buf[i+4]===0xf3&&buf[i+5]===0xff&&
              buf[i+7]===2&&buf[i+8]===0x20&&buf[i+9]===0x24&&buf[i+13]<=100){
              return level(buf[i+13],!!(buf[i+10]&4),true);
            }
            i=end;
          }
          if(i>0)buf.splice(0,i);
        }
      };
      return await Promise.race([receive(),new Promise((_,reject)=>{
        timer=setTimeout(()=>reject(new DOMException('Serial timeout','TimeoutError')),1600);
      })]);
    }finally{
      clearTimeout(timer);
      try{reader.releaseLock();}finally{writer?.releaseLock();}
      this.reader=this.writer=null;
    }
  }
  async #read(sub){
    if(this.closed||this.reader||!this.port.readable||!this.port.writable)throw Error('Port busy');
    const reader=this.reader=this.port.readable.getReader();
    let timer,writer;
    try{
      writer=this.writer=this.port.writable.getWriter();
      const request=new Uint8Array(64);request.set([2,0,sub]);
      const receive=async()=>{
        await writer.write(request);
        const frame=new Uint8Array(64),header=[3,0,sub];
        let used=0;
        for(let count=0;count<256&&!this.closed;count++){
          const {value,done}=await reader.read();
          if(done||this.closed||!value||value.length>4096)return;
          for(const byte of value){
            // Reacquire the expected response header after a partial or unrelated frame.
            if(used<3&&byte!==header[used]){
              used=byte===3?1:0;
              if(used)frame[0]=byte;
              continue;
            }
            frame[used++]=byte;
            if(used!==64)continue;
            const n=frame[4];used=0;
            if(sub===4?n<=1:(n&127)<=100)return n;
          }
        }
      };
      return await Promise.race([receive(),new Promise((_,reject)=>{
        timer=setTimeout(()=>reject(new DOMException('Serial timeout','TimeoutError')),1600);
      })]);
    }finally{
      clearTimeout(timer);
      try{reader.releaseLock();}finally{writer?.releaseLock();}
      this.reader=this.writer=null;
    }
  }
  stop(){
    if(this.closed)return;
    this.closed=true;
    const {reader,writer,port}=this;
    Promise.allSettled([reader?.cancel(),writer?.abort()]).then(()=>port.close()).catch(()=>{});
  }
}
