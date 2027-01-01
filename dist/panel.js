// Store only opt-in preferences, never a device inventory, Bluetooth ID or serial.
export const get=(key,fallback)=>{
  try{
    const value=localStorage.getItem('batterypeek.'+key);
    if(value!=null)return value;
    const old=localStorage.getItem('pulse.'+key);
    if(old!=null&&old.length<=65536){set(key,old);return old;}
  }catch{}
  return fallback;
};
export const set=(key,value)=>{try{localStorage.setItem('batterypeek.'+key,value);}catch{}};
export const clean=s=>String(s??'').replace(/[\u0000-\u001f\u007f-\u009f\u061c\u200b\u200e\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g,'').trim().slice(0,110);
export class Layout{
  constructor(){
    this.saved=new Map();
    this.ids=new WeakMap();
    this.used=new Set();
    this.serial=0;
    try{
      for(const [id,v] of JSON.parse(get('layout','[]')).slice(0,128)){
        if(typeof id==='string'&&typeof v.name==='string')this.saved.set(id,{name:clean(v.name).slice(0,48),first:v.first===true,hidden:v.hidden===true});
      }
    }catch{}
  }
  update(id,name,first,hidden=false){
    name=clean(name).slice(0,48);
    if(name||first||hidden)this.saved.set(id,{name,first:!!first,hidden:!!hidden});
    else this.saved.delete(id);
    set('layout',JSON.stringify([...this.saved].filter(([key])=>!key.startsWith('@')).slice(-128)));
  }
  clear(){this.saved.clear();set('layout','[]');}
  arrange(items){
    let counts;
    for(const item of items){
      const r=item.r;
      item.title=clean(r.name)||'HID';
      item.id=this.ids.get(r);
      if(!item.id){
        const key=JSON.stringify(r.part?[r.kind,item.title,r.part]:[r.kind,item.title]);
        item.base=key;
        (counts??=new Map()).set(key,(counts.get(key)||0)+1);
      }
    }
    for(const item of items){
      const {r,title,base}=item;
      let id=item.id;
      if(!id){
        const duplicate=this.used.has(base)||counts.get(base)>1||item.s?.bt&&!r.part&&item.s.rows.size>1;
        id=duplicate?'@'+(++this.serial):base+1;
        this.ids.set(r,id);
        this.used.add(base);
        if(this.used.size>256)this.used.delete(this.used.values().next().value);
      }
      item.id=id;
      const pref=this.saved.get(item.id);
      item.name=pref?.name||title;
      item.first=!!pref?.first;item.hidden=!!pref?.hidden;
    }
    for(const key of this.saved.keys()){
      if(key.startsWith('@')&&!items.some(item=>item.id===key))this.saved.delete(key);
    }
    return items.sort((a,b)=>Number(b.first)-Number(a.first));
  }
}
export class Alerts{
  last=new Map();
  check(items,limit,notify){
    const visible=new Set();
    for(const {r,id,name} of items){
      visible.add(id);
      const state=r.state();
      const prev=this.last.get(id);
      if(!['full','charging','active'].includes(state)||r.level==null||r.estimate) {
        if(['sleep','stale','silent'].includes(state)||r.estimate)this.last.delete(id);
        continue;
      }
      const n=r.level,critical=Math.min(5,limit);
      const current=state==='active'?(n<=critical?'critical':n<=limit?'low':'active'):state;
      const flags=prev&&prev.limit===limit?prev:{};
      if(n>limit+3)flags.low=false;
      if(n>critical+2)flags.critical=false;
      if(n<96)flags.full=false;
      const low=state==='active'&&n<=limit,full=current==='full'&&n===100;
      if(flags.current&&((low&&!flags[current]&&flags.level>(current==='critical'?critical:limit))||
          (full&&flags.current==='charging'&&flags.charged&&!flags.full)))notify(name,current,n);
      if(low)flags.low=true;
      if(current==='critical')flags.critical=true;
      if(full)flags.full=true;
      flags.charged=current==='charging'&&(n<100||flags.charged);
      Object.assign(flags,{limit,level:n,current});
      this.last.set(id,flags);
    }
    for(const key of this.last.keys()) if(!visible.has(key))this.last.delete(key);
  }
}
export function setProgress(el,r,amount){
  const bar=el.querySelector('progress');
  bar.setAttribute('aria-label',amount);
  if(r.level==null&&r.bars==null){bar.hidden=true;return;}
  bar.hidden=false;bar.max=r.bars!=null?(r.scale??4):100;bar.value=r.bars??r.level;
}
