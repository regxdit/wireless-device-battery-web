import {get,set,clean,Layout,Alerts,setProgress} from './panel.js';
import {Monitor,kindOf} from './monitor.js';
import {messages,langs} from './text.js';
import {icon} from './icons.js';

// Static nodes live for the lifetime of the dashboard. Modal contents are replaced.
const nodes=new Map();
const $=selector=>{
  if(nodes.has(selector))return nodes.get(selector);
  const el=document.querySelector(selector);
  if(el&&selector.startsWith('#')&&!selector.includes(' ')&&!el.closest('dialog'))nodes.set(selector,el);
  return el;
};
const modal=$('#modal');
const layout=new Layout(),alerts=new Alerts();
const codes=Object.keys(langs);
const guessed=(navigator.languages||[navigator.language]).map(l=>l.split('-')[0]).find(v=>codes.includes(v))||'en';
let lang=get('language',guessed);
if(!codes.includes(lang))lang='en';
const options=short=>Object.entries(langs).map(([k,label])=>'<option value="'+k+'">'+(short?k.toUpperCase():label)+'</option>').join('');
$('#language').innerHTML=options(true);
const modes=['standard','compact','minimal'];
let mode=get('view',get('compact','0')==='1'?'compact':'standard');
if(!modes.includes(mode))mode='standard';
let tabIcon=get('tabIcon','0')==='1',installer;
let enabled=get('alerts','0')==='1',mini,editItem;
let threshold=Number(get('threshold',15));
if(![5,10,15,20,25,30].includes(threshold)) threshold=15;
const t=key=>messages[key]?.[codes.indexOf(lang)]??messages.unknown[codes.indexOf(lang)];
const tip=key=>'aria-label="'+t(key)+'" title="'+t(key)+'"';
const permitted=key=>{
  const policy=document.permissionsPolicy||document.featurePolicy;
  const method=key==='serial'?'requestPort':'requestDevice';
  try{return globalThis.isSecureContext!==false&&typeof navigator[key]?.[method]==='function'&&(!policy?.allowsFeature||policy.allowsFeature(key));}catch{return false;}
};
let noticeKey, noticeAction, selection, modalKey, queued, timer;
const cardLinks=new WeakMap();
const actionLabels={serial:'connectSerial',bluetooth:'connectBT',usb:'connectUsb',unhide:'unhide'};
function notice(key,action=null) {
  noticeKey=key||null;
  noticeAction=key&&action&&actionLabels[action]?action:null;
  $('#notice').hidden=!noticeKey;
  $('#message').textContent=noticeKey?t(noticeKey):'';
  const btn=$('#notice-action');
  if(btn){
    btn.hidden=!noticeAction;
    if(noticeAction){btn.dataset.action=noticeAction;btn.textContent=t(actionLabels[noticeAction]);}
    else btn.removeAttribute('data-action');
  }
}
function queueRender() {
  if(document.hidden&&!mini){
    if(enabled){
      const rows=[...monitor.sessions.values()].flatMap(s=>[...s.rows.values()].map(r=>({s,r})));
      alerts.check(layout.arrange(rows).filter(x=>!x.hidden),threshold,notify);
    }
    return;
  }
  if(queued)return;
  const callback=()=>{queued=null;render();};
  queued=mini&&!mini.closed?mini.requestAnimationFrame(callback):requestAnimationFrame(callback);
}
const monitor=new Monitor(navigator,queueRender,notice);
monitor.threshold=threshold;
monitor.isHiddenSession=s=>{
  const rows=[...s.rows.values()].map(r=>({s,r}));
  return rows.length>0&&layout.arrange(rows).every(x=>x.hidden);
};
function notify(name,status,value){
  if(window.Notification?.permission!=='granted') return;
  const opts={body:name+' · '+value+'%',icon:'./mark.svg'};
  try{new Notification('BatteryPeek · '+t(status),opts);}
  catch{navigator.serviceWorker?.getRegistration().then(sw=>sw?.showNotification('BatteryPeek · '+t(status),opts)).catch(()=>{});}
}
function showMini(){
  if(!mini||mini.closed) return;
  const copy=$('#cards').cloneNode(true);
  copy.querySelectorAll('button').forEach(b=>b.remove());
  copy.querySelectorAll('progress').forEach(b=>b.remove());
  mini.document.documentElement.lang=document.documentElement.lang;
  if(mini.document.title!==document.title)mini.document.title=document.title;
  mini.document.body.replaceChildren(copy);
}
async function openMini(){
  if(mini&&!mini.closed){mini.close();return;}
  mini=await window.documentPictureInPicture.requestWindow({width:390,height:360});
  $('#mini')?.setAttribute('aria-pressed','true');
  mini.addEventListener('pagehide',()=>{mini=null;queued=null;$('#mini')?.setAttribute('aria-pressed','false');document.dispatchEvent(new Event('visibilitychange'));},{once:true});
  const sheet=mini.document.createElement('link');
  sheet.rel='stylesheet';sheet.href=new URL('./style.css',document.baseURI).href;
  mini.document.head.append(sheet);
  mini.document.title='BatteryPeek';mini.document.body.className='compact mini';
  showMini();
}

window.addEventListener('pagehide',()=>{
  clearTimeout(timer);queued=null;
});
function localize() {
  document.documentElement.lang=lang==='pt'?'pt-BR':lang==='zh'?'zh-CN':lang;
  formatAge=new Intl.RelativeTimeFormat(lang,{numeric:'always',style:'short'});
  $('#language').value=lang;
  document.querySelectorAll('[data-msg]').forEach(el=>el.textContent=t(el.dataset.msg));
  document.querySelectorAll('[data-tip]').forEach(el=>{
    const label=t(el.dataset.tip);
    el.setAttribute('aria-label',label);
    el.title=label;
  });
  notice(noticeKey,noticeAction);
  render();
}
const cached=new WeakMap();
let formatAge;
function card(item) {
  const {s,r,id}=item;
  const name=r.part?item.name+' · '+t(r.part):item.name;
  const state=r.state();
  const age=r.at?Math.max(0,Math.floor((Date.now()-r.at)/60000)):0;
  const low=(r.level!=null&&r.level<=threshold||r.bars!=null&&(r.detail?['critical','empty','low'].includes(r.detail):r.bars/(r.scale||4)<=threshold/100))&&state==='active';
  const critical=low&&(r.level!=null?r.level<=5:!r.bars||r.detail==='critical');
  const status=critical?'critical':low?'low':state;
  const dim=['stale','sleep','silent','waiting','checking'].includes(state);
  const signature=[lang,name,id,state,age,low,r.kind,r.via,r.level,r.bars,r.scale,r.detail,r.estimate,r.charging,r.external,r.parts].join('|');
  const old=cached.get(r);
  if(old?.signature===signature){
    if(old.refresh&&old.refresh.disabled!==s.busy)old.refresh.disabled=s.busy;
    return old.el;
  }
  const note=(r.external&&!r.charging?t('wired')+' · ':'')+(r.estimate?t('estimate')+' · ':'')+(r.detail?t(r.detail)+' · ':'')+(r.at?(age?formatAge.format(-age,'minute'):t('now')):
    state==='charging'?t('charging'):['sleep','silent'].includes(state)?t('wake'):t('listening'));
  const el=document.createElement('article');
  el.className='card '+status+(dim?' dim':'');
  el.setAttribute('aria-label',name+' · '+t(status));
  const edit='<button class="icon" data-action="edit" '+tip('edit')+'>'+icon('edit')+'</button>';
  const remove='<button class="icon" data-action="remove" '+tip('remove')+'>'+icon('close')+'</button>';
  const refresh=s.reader.read?'<button class="icon" data-action="refresh" '+tip('refresh')+(s.busy?' disabled':'')+'>'+icon('refresh')+'</button>':'';
  const amount=r.bars!=null?r.bars+'/'+(r.scale??4):r.level==null?'—':(r.estimate?'≈':'')+r.level+'%';
  el.innerHTML='<div class="card-top">'+icon(r.kind==='device'?kindOf(r.name):r.kind)+'<div><h3 dir="auto"></h3><small>'+t(r.via)+'</small></div>'+remove+'</div>'+
    '<div class="value">'+amount+'<span class="tag">'+(state==='charging'?icon('bolt'):dim?icon('pulse'):'')+t(status)+'</span></div>'+
    '<progress max="100" value="'+(r.level??(r.bars||0)*25)+'" aria-label="'+amount+'"></progress><div class="meta"><span>'+note+'</span>'+edit+refresh+'</div>';
  const title=el.querySelector('h3');
  title.textContent=name;
  el.title=name+' · '+amount+' · '+t(status);
  title.title=clean(r.name);
  setProgress(el,r,amount);
  if(r.parts){
    const parts=r.parts.map((n,i)=>n===null?'':t(['left','right','case','dock'][i])+' '+n+'%').filter(Boolean);
    if(parts.length) {
      const line=document.createElement('div');
      line.className='parts';line.textContent=parts.join(' · ');el.append(line);
    }
  }
  cached.set(r,{signature,el,refresh:el.querySelector('[data-action=refresh]')});cardLinks.set(el,item);
  return el;
}
let previousPanel;
function render() {
  clearTimeout(timer);monitor.threshold=threshold;
  const cards=$('#cards'),sessions=[...monitor.sessions.values()];
  if(modal.open&&modalKey==='edit'&&editItem?.s.dead){editItem=null;modal.close();}
  const all=layout.arrange(sessions.flatMap(s=>[...s.rows.values()].map(r=>({s,r}))));
  const entries=all.filter(row=>!row.hidden);
  $('#unhide').hidden=all.length===entries.length;
  if(enabled)alerts.check(entries,threshold,notify);
  const items=entries.map(card);
  const panel=[mode,lang,tabIcon,threshold,mini,all.length,...items];
  const unchanged=previousPanel&&previousPanel.length===panel.length&&panel.every((value,i)=>previousPanel[i]===value);
  if(sessions.length&&(!document.hidden||mini))timer=setTimeout(queueRender,entries.some(x=>!x.r.at)?5000:15000);
  if(unchanged&&items.length&&!(modal.open&&modalKey==='remove'))return;
  previousPanel=panel;
  const levels=entries.filter(({r})=>!r.estimate&&r.level!=null&&['active','charging','full'].includes(r.state())).map(({r})=>r.level);
  const lowest=levels.length?Math.min(...levels):null;
  const title=lowest!=null?lowest+'% · BatteryPeek':'BatteryPeek';
  if(document.title!==title)document.title=title;
  const fav=$('#favicon'),href=tabIcon&&lowest!=null&&lowest<=threshold?'./low.svg':'./mark.svg';
  if(fav.getAttribute('href')!==href)fav.setAttribute('href',href);
  const compact=mode==='compact';
  document.body.classList.toggle('minimal',mode==='minimal');
  document.body.classList.toggle('compact',compact);
  $('#compact').hidden=!items.length;
  $('#compact').setAttribute('aria-pressed',String(mode!=='standard'));
  $('#compact').setAttribute('aria-label',t('view')+' · '+t(mode));
  $('#compact').title=t('view')+' · '+t(mode);
  $('#mini').hidden=!items.length||!window.documentPictureInPicture;
  $('#mini').setAttribute('aria-pressed',String(!!(mini&&!mini.closed)));
  const has=!!items.length;
  $('#hero').hidden=has;
  {
    const usb=permitted('hid'),hid=usb||permitted('serial'),ble=permitted('bluetooth');
    for(const [key,primary] of [['usb',hid],['bluetooth',ble&&!hid]]){
      const el=$('#hero [data-action="'+key+'"]');
      el.classList.toggle('primary',primary);el.classList.toggle('secondary',!primary);
      el.classList.toggle('limited',key==='usb'?!hid:!ble);
      el.title=key==='usb'?t(usb?'usbHint':hid?'serialHint':'missingUSB'):ble?'Bluetooth LE':t('missingBT');
    }
  }
  cards.hidden=!has;
  $('#cards-note').hidden=!has;
  $('#add').hidden=!has;
  $('#count').textContent=items.length;
  // Keep keyboard focus and DOM nodes stable while identical reports arrive.
  for(let i=0;i<items.length;i++) {
    const old=cards.children[i], fresh=items[i];
    if(old===fresh)continue;
    if(!old) cards.append(fresh);
    else if(old.outerHTML!==fresh.outerHTML||cardLinks.get(old)!==cardLinks.get(fresh)) {
      const action=old.contains(document.activeElement)?document.activeElement.dataset.action:null;
      old.replaceWith(fresh);
      if(action) fresh.querySelector('[data-action="'+action+'"]')?.focus({preventScroll:true});
    }
  }
  while(cards.children.length>items.length) cards.lastElementChild.remove();

  showMini();
  if(modal.open&&modalKey==='remove'&&selection?.dead) modal.close();
}
function show(key) {
  modalKey=key;$('#modal-title').textContent=t(key);
  const body=$('#body');
  const button=(action,name,primary=false)=>'<button class="'+(primary?'primary':'secondary')+'" data-action="'+action+'">'+t(name)+'</button>';
  const select=(id,label,options)=>'<div class="row"><label for="'+id+'">'+t(label)+'</label><div class="select"><select id="'+id+'">'+options+'</select>'+icon('caret')+'</div></div>';
  const section=(key,title,symbol)=>'<h3>'+icon(symbol)+title+'<span class="badge'+(permitted(key)?'':' no')+'">'+t(permitted(key)?'available':'unavailable')+'</span></h3>';
  if(key==='compat') body.innerHTML='<p>'+t('a1')+'</p>'+section('hid','USB · WebHID','usb','')+section('bluetooth','Bluetooth LE','bt','')+(permitted('serial')?'<div class="row"><span>Web Serial · USB</span>'+button('serial','add')+'</div>':'')+'<p>'+t('a2')+'</p>';
  const actions=action=>'<div class="buttons">'+button('close','cancel')+button(action,'save',true)+'</div>';
  const toggle=(id,key,checked)=>'<label class="toggle"><input type="checkbox" id="'+id+'" '+(checked?'checked':'')+'>'+t(key)+'</label>';
  if(key==='settings') {
    body.innerHTML=select('locale','lang',options(false))+
      select('limit','threshold',[5,10,15,20,25,30].map(n=>'<option value="'+n+'">'+n+'%</option>').join(''))+
      select('mode','view',modes.map(k=>'<option value="'+k+'">'+t(k)+'</option>').join(''))+
      toggle('tabIcon','tabIcon',tabIcon)+(window.Notification?toggle('alerts','alerts',enabled)+'<p class="hint">'+t('alertHelp')+'</p>':'')+
      (layout.saved.size?'<button class="link" data-action="clear">'+t('clear')+'</button>':'')+
      '<div class="prefs"><button class="link" data-action="reset">'+t('reset')+'</button>'+
      (installer?'<button class="link" data-action="install">'+t('install')+'</button>':'')+'</div>'+actions('save');
    $('#mode').value=mode;
    $('#locale').value=lang;$('#limit').value=threshold;
  }
  if(key==='edit'){
    body.innerHTML='<label for="nick">'+t('nickname')+'</label><input id="nick" maxlength="48" autocomplete="off" dir="auto">'+toggle('first','first',editItem.first)+toggle('hide','hide',false)+actions('apply');
    const nick=$('#nick');
    nick.value=layout.saved.get(editItem.id)?.name||'';
    nick.placeholder=clean(editItem.r.name);
    nick.addEventListener('keydown',ev=>{if(ev.key==='Enter'){ev.preventDefault();modal.querySelector('[data-action="apply"]')?.click();}});
  }
  if(key==='license') body.innerHTML='<p>BatteryPeek Web 1.0.2</p><p><a href="LICENSE.txt">GPL-3.0-or-later</a> · <a href="inter-LICENSE.txt">Inter</a></p>';
  if(key==='add') body.innerHTML='<p>'+t('picker')+'</p>'+$('#hero .buttons').outerHTML+
    (permitted('serial')&&permitted('hid')?'<button class="link" data-action="serial">'+t('serialHint')+'</button>':'');
  if(key==='remove') {
    body.innerHTML='<h3 dir="auto"></h3><p>'+t('removeHelp')+'</p><div class="buttons">'+button('close','cancel')+button('forget','remove',true)+'</div>';
    body.querySelector('h3').textContent=selection.reader.name;
  }
  if(!modal.open) modal.showModal();
  modal.scrollTop=0;
  if(key==='edit'){$('#nick')?.focus();$('#nick')?.select?.();}
}
for(const el of document.querySelectorAll('[data-icon]')) el.outerHTML=icon(el.dataset.icon);
$('#frame').hidden=window.top===window.self;
$('#language').addEventListener('change',e=>{lang=e.target.value;set('language',lang);localize();});
modal.addEventListener('click',e=>{
  const r=modal.getBoundingClientRect();
  if(e.target===modal&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)) modal.close();
});
document.addEventListener('click',e=>{
  const b=e.target.closest('button[data-action]');
  if(!b||b.disabled) return;
  const action=b.dataset.action;
  switch(action) {
    case 'compact':mode=modes[(modes.indexOf(mode)+1)%3];set('view',mode);render();break;
    case 'install':if(installer){installer.prompt();installer=null;}modal.close();break;
    case 'unhide':
      notice();
      for(const [id,v] of [...layout.saved])if(v.hidden)layout.update(id,v.name,v.first,false);
      render();break;
    case 'reset':
      lang=guessed;mode='standard';threshold=15;enabled=tabIcon=false;alerts.last.clear();
      for(const [k,v] of Object.entries({language:lang,view:mode,threshold,alerts:0,tabIcon:0}))set(k,v);
      modal.close();localize();break;
    case 'mini':openMini().catch(()=>notice('blocked'));break;
    case 'edit':editItem=cardLinks.get(b.closest('article'));show('edit');break;
    case 'apply':if(!editItem||editItem.s.dead){modal.close();break;}layout.update(editItem.id,$('#nick').value,$('#first').checked,$('#hide').checked);editItem=null;modal.close();render();break;
    case 'clear':layout.clear();modal.close();render();break;
    case 'dismiss':monitor.notify();break;
    case 'close':modal.close();break;
    case 'serial':modal.close();monitor.notify();if(permitted('serial'))monitor.chooseSerial();break;
    case 'usb':case 'bluetooth':{
      const retry=b.id==='notice-action';
      modal.close();if(!retry)monitor.notify();else notice();
      if(globalThis.isSecureContext===false){notice('secure');break;}
      if(action==='usb'&&!permitted('hid')&&permitted('serial')){monitor.chooseSerial();break;}
      if(!permitted(action!=='bluetooth'?'hid':'bluetooth')) {notice(action!=='bluetooth'?'missingUSB':'missingBT');break;}
      monitor.choose(action,retry);
      break;
    }
    case 'save':
      mode=$('#mode').value;set('view',mode);tabIcon=!!$('#tabIcon').checked;set('tabIcon',tabIcon?'1':'0');alerts.last.clear();
      if($('#alerts')?.checked){
        window.Notification.requestPermission().then(p=>{
          enabled=p==='granted';set('alerts',enabled?'1':'0');if(!enabled)notice('blocked');render();
        }).catch(()=>notice('blocked'));
      } else {enabled=false;set('alerts','0');alerts.last.clear();}
      threshold=Number($('#limit').value);lang=$('#locale').value;
      set('threshold',threshold);set('language',lang);
      modal.close();localize();break;
    case 'refresh':monitor.poll(cardLinks.get(b.closest('article')).s,true);break;
    case 'remove':selection=cardLinks.get(b.closest('article')).s;show('remove');break;
    case 'forget':modal.close();if(selection&&monitor.sessions.get(selection.device)===selection)monitor.drop(selection.device,true);selection=null;break;
    case 'compat':case 'settings':case 'add':case 'license':show(action);break;
  }
});
window.addEventListener('beforeinstallprompt',e=>{installer=e;});
document.addEventListener('keydown',e=>{
  if(modal.open||!e.altKey||e.ctrlKey||e.metaKey||e.repeat||e.target?.matches?.('input,select,textarea'))return;
  if(e.code==='KeyR'&&monitor.sessions.size){
    e.preventDefault();
    for(const s of monitor.sessions.values()) if(s.reader?.read&&!s.busy) monitor.poll(s,true);
    return;
  }
  const el=({'KeyV':$('#compact'),'KeyA':$('#add'),'KeyM':$('#mini'),'KeyS':$('[data-action="settings"]')})[e.code];
  if(el&&!el.hidden){e.preventDefault();el.click();}
});
localize();
if(globalThis.isSecureContext!==false)monitor.listen();else notice('secure');
if(window.location?.protocol==='https:'&&'serviceWorker' in navigator){
  const sw=navigator.serviceWorker,hadController=!!sw.controller;
  let reloading=false,lastUpdate=Date.now();
  sw.addEventListener?.('controllerchange',()=>{
    if(!hadController||reloading||monitor.sessions.size)return;
    reloading=true;window.location.reload();
  });
  sw.register('./sw.js',{updateViaCache:'none'}).then(reg=>{
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden||navigator.onLine===false||Date.now()-lastUpdate<900000)return;
      lastUpdate=Date.now();reg?.update?.().catch(()=>{});
    });
  }).catch(()=>{});
}
