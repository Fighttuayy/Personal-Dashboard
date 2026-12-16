// Display-only state machine. No workspace records or authentication data are stored here.
(function(root){
 const defaults=Object.freeze({version:1,night:true,textBrightness:65,borderBrightness:15,oled:true,idleMinutes:5,blackoutMinutes:30});
 const delays=[0,1,2,5,10,15,30,60,120];
 function normalize(value){
  const v=value&&typeof value==='object'&&!Array.isArray(value)&&value.version===1?value:{};
  const number=(key,min,max)=>typeof v[key]==='number'&&Number.isFinite(v[key])?Math.round(Math.max(min,Math.min(max,v[key]))):defaults[key];
  return {version:1,night:typeof v.night==='boolean'?v.night:defaults.night,textBrightness:number('textBrightness',10,100),borderBrightness:number('borderBrightness',0,60),oled:typeof v.oled==='boolean'?v.oled:defaults.oled,idleMinutes:delays.includes(v.idleMinutes)?v.idleMinutes:defaults.idleMinutes,blackoutMinutes:delays.includes(v.blackoutMinutes)?v.blackoutMinutes:defaults.blackoutMinutes};
 }
 const shifts=[[0,0],[3,1],[-2,3],[1,-3],[-3,-1],[2,3],[3,-2],[-2,-3],[0,2]];
 const anchors=[[.5,.5],[.08,.12],[.9,.82],[.12,.85],[.88,.1],[.35,.7],[.7,.35]];
 function create({settings,now=()=>performance.now(),onChange=()=>{}}={}){
  let config=normalize(settings),active=false,started=0,lastActivity=0,manual=null;
  function snapshot(){
   const time=now(),elapsed=Math.max(0,time-lastActivity),phase=Math.floor(Math.max(0,time-started)/60000);
   const mode=!active?'inactive':manual||(config.blackoutMinutes&&elapsed>=config.blackoutMinutes*60000?'blackout':config.idleMinutes&&elapsed>=config.idleMinutes*60000?'idle':'dashboard');
   return {active,mode,elapsed,settings:{...config},shift:active&&config.oled?shifts[phase%shifts.length]:[0,0],anchor:active&&config.oled?anchors[phase%anchors.length]:anchors[0]};
  }
  const emit=()=>{const value=snapshot();onChange(value);return value;};
  return {snapshot,tick:emit,setActive(value){if(active!==Boolean(value)){active=Boolean(value);started=lastActivity=now();manual=null;}return emit();},activity(){const previous=snapshot().mode;if(active){lastActivity=now();manual=null;}return previous==='dashboard'?snapshot():emit();},configure(value){config=normalize({...config,...value,version:1});return emit();},preview(mode){if(active&&['idle','blackout'].includes(mode))manual=mode;return emit();}};
 }
 function priority(tasks=[]){return tasks.filter(t=>t&&t.status!=='เสร็จแล้ว'&&/^\d{4}-\d{2}-\d{2}$/.test(t.due||'')).slice().sort((a,b)=>a.due.localeCompare(b.due)||String(a.id).localeCompare(String(b.id))).slice(0,2).map(t=>({name:String(t.name||'Untitled task'),due:t.due}));}
 root.fullscreenProtection={defaults,normalize,create,priority};
})(globalThis);
