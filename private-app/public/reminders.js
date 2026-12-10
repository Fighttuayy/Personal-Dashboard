function setReminderFields(container,value){
 container.innerHTML='<label>Alert<select class="reminder-advance"><option value="off">Off</option><option value="0">At the scheduled time</option><option value="30">30 minutes before</option><option value="60">1 hour before</option><option value="1440">1 day before</option><option value="2880">2 days before</option><option value="10080">1 week before</option></select></label><label>Time on this date<input class="reminder-time" type="time" value="09:00"></label>';
 container.dataset.original=JSON.stringify(value||null);
 const select=container.querySelector('select'),time=container.querySelector('input');
 select.value=value?String(value.minutes):'off';time.value=value?.time||'09:00';
 const update=()=>{time.disabled=select.value==='off';time.required=!time.disabled;};select.addEventListener('change',update);update();
}
function readReminderFields(container){
 const select=container.querySelector('select'),time=container.querySelector('input');
 if(select.value==='off')return null;
 const original=JSON.parse(container.dataset.original||'null');
 return {time:time.value,minutes:Number(select.value),...(original?.time===time.value&&original?.minutes===Number(select.value)&&original.acknowledgedAt?{acknowledgedAt:original.acknowledgedAt}:{})};
}
const reminderDialog=$('remindersDialog');
const reminderBanner=document.createElement('button');reminderBanner.type='button';reminderBanner.className='reminder-banner';reminderBanner.hidden=true;
document.querySelector('main>header').after(reminderBanner);
function reminderEntries(){return [...state.tasks.filter(t=>t.status!=='เสร็จแล้ว').flatMap(taskCalendarEntries),...personalCalendarEntries(state.events||[])].filter(t=>t.reminder&&!t.reminder.acknowledgedAt).map(t=>({...t,alarmAt:reminderInstant(t)})).sort((a,b)=>a.alarmAt-b.alarmAt);}
function reminderDate(value){return new Intl.DateTimeFormat(undefined,{timeZone:'Asia/Bangkok',dateStyle:'medium',timeStyle:'short'}).format(new Date(value));}
function openReminders(){renderReminders();reminderDialog.showModal();}
$('openReminders').onclick=openReminders;reminderBanner.onclick=openReminders;
$('closeReminders').onclick=()=>reminderDialog.close();
$('reminderCalendar').onclick=()=>{reminderDialog.close();navigate('security');};
let lastReminderList='',lastAlarm='';
function renderReminders(){
 const owner=cloud.base.isOwner,entries=owner?reminderEntries():[],due=entries.filter(t=>t.alarmAt<=Date.now());
 $('openReminders').hidden=!owner;$('reminderCount').textContent=due.length?'· '+due.length:'';
 reminderBanner.hidden=!due.length;
 reminderBanner.textContent=due.length+' reminder'+(due.length===1?'':'s')+' ready · Review';
 const signature=JSON.stringify(entries.map(t=>[t.id,t.milestoneId,t.name,t.due,t.reminder,t.alarmAt<=Date.now()]));
 if(signature!==lastReminderList){
  lastReminderList=signature;
  $('remindersList').innerHTML=entries.map((t,i)=>'<article class="reminder-row"><div><strong>'+esc(t.name)+'</strong><p>'+esc(reminderDate(t.alarmAt))+' · '+(t.alarmAt<=Date.now()?'Ready':'Upcoming')+'</p></div><div><button type="button" class="team-secondary" data-reminder-open="'+i+'">'+(t.kind==='personal'?'Open event':'Open task')+'</button>'+(t.alarmAt<=Date.now()?'<button type="button" class="team-secondary" data-reminder-dismiss="'+i+'">Dismiss</button>':'')+'</div></article>').join('')||'<p class="empty">All clear. Add a reminder inside any task, event or milestone.</p>';
 }
 const alarm=due.map(t=>t.id+':'+(t.milestoneId||'')+':'+t.alarmAt).join('|');
 if(alarm&&alarm!==lastAlarm&&document.visibilityState==='visible')toast(due.length+' reminder'+(due.length===1?'':'s')+' ready');
 lastAlarm=alarm;
}
$('remindersList').onclick=event=>{
 const button=event.target.closest('button');if(!button)return;
 const entry=reminderEntries()[Number(button.dataset.reminderOpen??button.dataset.reminderDismiss)];if(!entry)return;
 if(button.hasAttribute('data-reminder-open')){reminderDialog.close();if(entry.seriesId)openClassOccurrence(entry.seriesId,entry.occurrenceDate);else if(entry.kind==='personal')openPersonalEvent(entry.id);else openEditor(entry.id);return;}
 if(entry.seriesId){dismissClassReminder(entry);save();renderReminders();return;}
 const task=entry.kind==='personal'?state.events.find(e=>e.id===entry.id):state.tasks.find(t=>t.id===entry.id),target=entry.milestoneId?task.milestones.find(m=>m.id===entry.milestoneId):task;
 target.reminder.acknowledgedAt=new Date().toISOString();save();renderReminders();
};
const renderBeforeReminders=render;render=function(){renderBeforeReminders();renderReminders();};
renderReminders();setInterval(renderReminders,15000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)renderReminders();});
