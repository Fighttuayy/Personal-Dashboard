// Fullscreen adapter: preferences stay on this device, while task data remains untouched.
(()=>{
 const key='fortor.fullscreen-display.v1',panel=$('displayView'),api=fullscreenProtection;
 let storageOK=true,settings=api.normalize(),interval=null,wasActive=false,lastSleep='',wakeClickUntil=0,lastIdleSignature='',lastRenderDay='',restoredFocus=null;
 try{settings=api.normalize(JSON.parse(localStorage.getItem(key)||'null'));}catch{storageOK=false;}
 const clock=()=>performance.now();
 const svg='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 17h16M8 4v6m8 4v6"/></svg>';
 const options=selected=>[0,1,2,5,10,15,30,60,120].map(n=>'<option value="'+n+'"'+(n===selected?' selected':'')+'>'+(n===0?'Never':n<60?n+' '+(n===1?'minute':'minutes'):(n/60)+' '+(n===60?'hour':'hours'))+'</option>').join('');
 const active=()=>document.fullscreenElement===panel||displayFocus;
 function persist(){try{localStorage.setItem(key,JSON.stringify(settings));storageOK=true;}catch{storageOK=false;}const hint=$('fsStorageStatus');if(hint)hint.textContent=storageOK?'Display settings are saved on this device only.':'Browser storage is unavailable. Settings stay in this tab.';}
 function build(){
  const controls=panel.querySelector('.display-controls>div');if(!controls)return;
  if(!$('fsDisplaySettings')){
   const details=document.createElement('details');details.id='fsDisplaySettings';details.className='fs-display-settings';
   details.innerHTML='<summary>'+svg+'<span>Display settings</span></summary><div class="fs-settings-panel"><div class="fs-settings-heading"><h2>Night & OLED</h2><button type="button" class="icon-button" id="fsCloseSettings" aria-label="Close display settings"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div><label class="fs-toggle"><span>Night mode<small>Dim text and borders. Shortcut: N.</small></span><input type="checkbox" id="fsNightMode"></label><label class="fs-range">Text brightness<output id="fsTextValue" for="fsTextBrightness"></output><input type="range" id="fsTextBrightness" min="10" max="100" step="1"></label><label class="fs-range">Border brightness<output id="fsBorderValue" for="fsBorderBrightness"></output><input type="range" id="fsBorderBrightness" min="0" max="60" step="1"></label><label class="fs-toggle"><span>OLED protection<small>Pixel shift every minute and roaming Idle text. Shortcut: O.</small></span><input type="checkbox" id="fsOledProtection"></label><div class="fs-timers"><label>Idle after<select id="fsIdleAfter">'+options(settings.idleMinutes)+'</select></label><label>Blackout after<select id="fsBlackoutAfter">'+options(settings.blackoutMinutes)+'</select></label></div><p>Both timers count from your last input. Move the mouse, press a key or touch the screen to return immediately.</p><div class="fs-preview-actions"><button type="button" id="fsPreviewIdle">Preview Idle</button><button type="button" id="fsPreviewBlackout">Blackout now</button></div><p id="fsStorageStatus" role="status"></p></div>';
   controls.insertBefore(details,$('displayFullscreen'));
   $('fsCloseSettings').onclick=()=>{details.open=false;details.querySelector('summary').focus();};
   const bind=(id,prop,read,event='change')=>$(id).addEventListener(event,e=>{const value=read(e.target);controller.activity();settings={...settings,[prop]:value};controller.configure(settings);persist();});
   bind('fsNightMode','night',e=>e.checked);bind('fsOledProtection','oled',e=>e.checked);bind('fsTextBrightness','textBrightness',e=>Number(e.value),'input');bind('fsBorderBrightness','borderBrightness',e=>Number(e.value),'input');bind('fsIdleAfter','idleMinutes',e=>Number(e.value));bind('fsBlackoutAfter','blackoutMinutes',e=>Number(e.value));
   $('fsPreviewIdle').onclick=()=>{details.open=false;controller.preview('idle');};$('fsPreviewBlackout').onclick=()=>{details.open=false;controller.preview('blackout');};
  }
  if(!$('fsSleepScreen')){
   const sleep=document.createElement('div');sleep.id='fsSleepScreen';sleep.hidden=true;sleep.tabIndex=-1;
   sleep.innerHTML='<div id="fsIdleContent"><div id="fsIdleClock"></div><div id="fsIdleDate"></div><div id="fsIdleDeadlines"></div></div>';
   panel.append(sleep);lastIdleSignature='';
  }
  updateControls();
 }
 function updateControls(){
  if(!$('fsNightMode'))return;
  $('fsNightMode').checked=settings.night;$('fsOledProtection').checked=settings.oled;
  $('fsTextBrightness').value=settings.textBrightness;$('fsBorderBrightness').value=settings.borderBrightness;
  $('fsTextBrightness').disabled=!settings.night;$('fsBorderBrightness').disabled=!settings.night;
  $('fsTextValue').textContent=settings.textBrightness+'%';$('fsBorderValue').textContent=settings.borderBrightness+'%';$('fsIdleAfter').value=settings.idleMinutes;$('fsBlackoutAfter').value=settings.blackoutMinutes;
  $('fsStorageStatus').textContent=storageOK?'Display settings are saved on this device only.':'Browser storage is unavailable. Settings stay in this tab.';
 }
 function idleContent(value){
  const date=new Date(),day=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(date);
  $('fsIdleClock').textContent=date.toLocaleTimeString('en-GB',{timeZone:'Asia/Bangkok',hour:'2-digit',minute:'2-digit'});
  $('fsIdleDate').textContent=date.toLocaleDateString('en-GB',{timeZone:'Asia/Bangkok',weekday:'long',day:'numeric',month:'long',year:'numeric'});
  const deadlines=api.priority(scopedTasks()),signature=JSON.stringify(deadlines)+day;
  if(signature!==lastIdleSignature){
   lastIdleSignature=signature;const list=$('fsIdleDeadlines');list.replaceChildren();
   for(const item of deadlines){const line=document.createElement('div'),name=document.createElement('strong'),due=document.createElement('span');name.textContent=item.name;due.textContent=dateLabel(item.due);line.append(name,due);list.append(line);}
  }
  const content=$('fsIdleContent'),bounds=content.getBoundingClientRect(),area=panel.getBoundingClientRect(),pad=28;
  const x=pad+Math.max(0,area.width-bounds.width-pad*2)*value.anchor[0],y=pad+Math.max(0,area.height-bounds.height-pad*2)*value.anchor[1];
  content.style.left=Math.round(x)+'px';content.style.top=Math.round(y)+'px';
 }
 function apply(value){
  if(!value.active)return;
  settings=value.settings;panel.classList.add('fs-protection-active');document.body.classList.add('fullscreen-night-active');panel.dataset.sleepMode=value.mode;
  const ink=Math.round((settings.night?settings.textBrightness:100)*255/100),border=Math.round((settings.night?settings.borderBrightness:30)*255/100);
  panel.style.setProperty('--fs-ink',String(ink));panel.style.setProperty('--fs-border',String(border));panel.style.setProperty('--fs-shift-x',value.shift[0]+'px');panel.style.setProperty('--fs-shift-y',value.shift[1]+'px');
  const asleep=value.mode==='idle'||value.mode==='blackout',overlay=$('fsSleepScreen');if(!overlay)return;
  if(asleep&&lastSleep==='dashboard')restoredFocus=document.activeElement;
  for(const node of panel.querySelectorAll(':scope>.display-controls,:scope>.display-top,:scope>.display-metrics,:scope>.display-grid')){node.inert=asleep;if(asleep)node.setAttribute('aria-hidden','true');else node.removeAttribute('aria-hidden');}
  overlay.hidden=!asleep;overlay.setAttribute('aria-label',value.mode==='blackout'?'Screen blacked out. Move the mouse, press a key or touch to wake.':'Idle display. Move the mouse, press a key or touch to wake.');
  $('fsIdleContent').hidden=value.mode!=='idle';
  if(asleep&&lastSleep!==value.mode)overlay.focus({preventScroll:true});
  if(value.mode==='idle')idleContent(value);
  if(!asleep&&lastSleep!=='dashboard'&&lastSleep){if(restoredFocus?.isConnected&&panel.contains(restoredFocus))restoredFocus.focus({preventScroll:true});restoredFocus=null;}
  lastSleep=value.mode;updateControls();
 }
 const controller=api.create({settings,now:clock,onChange:apply});
 function cleanup(){
  if(interval!==null){clearInterval(interval);interval=null;}controller.setActive(false);panel.classList.remove('fs-protection-active');document.body.classList.remove('fullscreen-night-active');delete panel.dataset.sleepMode;
  for(const name of ['--fs-ink','--fs-border','--fs-shift-x','--fs-shift-y'])panel.style.removeProperty(name);
  for(const node of panel.querySelectorAll(':scope>.display-controls,:scope>.display-top,:scope>.display-metrics,:scope>.display-grid')){node.inert=false;node.removeAttribute('aria-hidden');}
  if($('fsSleepScreen'))$('fsSleepScreen').hidden=true;if($('fsDisplaySettings'))$('fsDisplaySettings').open=false;wasActive=false;lastSleep='';restoredFocus=null;
 }
 function sync(){
  if(!active()){if(wasActive)cleanup();return;}
  build();if(!wasActive){wasActive=true;lastSleep='dashboard';lastIdleSignature='';lastRenderDay=iso(new Date());controller.setActive(true);interval=setInterval(()=>{if(!active()){cleanup();return;}if(document.querySelector('dialog[open]'))controller.activity();else{const day=iso(new Date());if(day!==lastRenderDay){lastRenderDay=day;renderDisplay();}else controller.tick();}},1000);}else controller.tick();
 }
 const previousSync=syncDisplayFullscreen;syncDisplayFullscreen=function(){previousSync();sync();};
 const previousClock=updateDisplayClock;updateDisplayClock=function(){previousClock();if(wasActive&&controller.snapshot().mode==='idle'&&$('fsIdleContent'))idleContent(controller.snapshot());};
 // The first wake input must not accidentally open a task underneath the sleep screen.
 function activity(event){
  if(!wasActive)return;
  const sleeping=['idle','blackout'].includes(controller.snapshot().mode);
  if(event.type==='click'&&clock()<wakeClickUntil){event.preventDefault();event.stopImmediatePropagation();return;}
  if(sleeping){wakeClickUntil=clock()+400;if(event.cancelable)event.preventDefault();event.stopImmediatePropagation();controller.activity();return;}
  if(event.type==='keydown'&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&!event.repeat&&!event.target?.closest?.('input,textarea,select,[contenteditable=true]')){
   const prop={n:'night',o:'oled'}[event.key.toLowerCase()];if(prop){event.preventDefault();settings={...settings,[prop]:!settings[prop]};controller.configure(settings);persist();}
  }
  controller.activity();
 }
 for(const type of ['pointermove','pointerdown','keydown','touchstart','wheel','click'])document.addEventListener(type,activity,{capture:true,passive:false});
 window.addEventListener('resize',()=>{if(wasActive)controller.tick();});
 document.addEventListener('visibilitychange',()=>{if(wasActive&&!document.hidden)controller.tick();});
 window.addEventListener('storage',event=>{if(event.key!==key)return;try{settings=api.normalize(JSON.parse(event.newValue||'null'));controller.configure(settings);updateControls();}catch{}});
 window.addEventListener('pagehide',cleanup);
 sync();
})();
