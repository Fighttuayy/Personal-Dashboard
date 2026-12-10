let editingPersonalEvent=null;
const personalEventDialog=document.createElement('dialog');personalEventDialog.id='personalEventEditor';
personalEventDialog.innerHTML='<form id="personalEventForm"><div class="modal-head"><h2 id="personalEventHeading">New event</h2><button type="button" class="icon-button" id="closePersonalEvent" aria-label="Close event">×</button></div><label>What’s the plan?<input id="eventTitle" required maxlength="150" placeholder="Appointment, errands, a day for yourself…"></label><div class="form-grid"><label>Date<input type="date" id="eventDate" required></label><label class="calendar-checkbox"><input type="checkbox" id="eventAllDay" checked>All day</label><label>Start time<input type="time" id="eventTime" value="09:00"></label><label>Duration<select id="eventDuration"><option value="15">15 minutes</option><option value="30">30 minutes</option><option value="60" selected>1 hour</option><option value="90">1½ hours</option><option value="120">2 hours</option><option value="180">3 hours</option><option value="240">4 hours</option><option value="480">8 hours</option></select></label></div><label>Place<input id="eventLocation" maxlength="250" placeholder="Where? (optional)"></label><fieldset class="task-schedule"><legend>Reminder</legend><div class="reminder-fields" id="eventReminder"></div><p class="form-note">Bangkok time (UTC+7). For a timed event, alerts follow the start time. All-day events can have a separate alert time. On the synced calendar, this appears as a timed reminder.</p></fieldset><label>Notes<textarea id="eventNotes" rows="3" maxlength="20000" placeholder="Anything to remember…"></textarea></label><label class="calendar-checkbox"><input type="checkbox" id="eventCompleted">Done</label><p class="form-note">Personal plans stay separate from tasks and income. Calendar sync follows your privacy setting; place and notes stay here.</p><div class="modal-footer"><button type="button" class="team-secondary" id="archivePersonalEvent">Archive</button><button type="submit" class="primary">Save event</button></div></form>';
document.body.append(personalEventDialog);
function updateEventTimeFields(){
 const allDay=$('eventAllDay').checked;$('eventTime').disabled=allDay;$('eventTime').required=!allDay;$('eventDuration').disabled=allDay;
 const time=$('eventReminder').querySelector('input');
 if(!allDay)time.value=$('eventTime').value;
 time.disabled=!allDay||$('eventReminder').querySelector('select').value==='off';
 if(typeof refreshSelects==='function')refreshSelects();
}
function openPersonalEvent(id,date){
 if(!cloud.base.isOwner)return;
 const event=state.events.find(e=>e.id===id);if(event?.recurrence){openClassSchedule(event.id);return;}editingPersonalEvent=event?.id||null;
 $('personalEventForm').reset();$('personalEventHeading').textContent=event?'Event details':'New event';
 $('eventTitle').value=event?.title||'';$('eventDate').value=event?.date||date||iso(new Date());
 $('eventAllDay').checked=!event?.time;$('eventTime').value=event?.time||'09:00';$('eventDuration').value=String(event?.duration||60);
 $('eventLocation').value=event?.location||'';$('eventNotes').value=event?.notes||'';$('eventCompleted').checked=Boolean(event?.completed);
 setReminderFields($('eventReminder'),event?.reminder);
 $('archivePersonalEvent').hidden=!event;$('archivePersonalEvent').textContent=event?.archived?'Restore event':'Archive';
 updateEventTimeFields();personalEventDialog.showModal();refreshSelects();
}
$('eventAllDay').onchange=updateEventTimeFields;$('eventTime').oninput=updateEventTimeFields;
$('eventReminder').addEventListener('change',updateEventTimeFields);
$('closePersonalEvent').onclick=()=>personalEventDialog.close();
$('addPersonalEvent').onclick=()=>openPersonalEvent(null,iso(new Date()));
document.addEventListener('click',event=>{
 const existing=event.target.closest('[data-personal-event]'),day=event.target.closest('[data-event-date]');
 if(existing)openPersonalEvent(existing.dataset.personalEvent);else if(day)openPersonalEvent(null,day.dataset.eventDate);
});
$('personalEventForm').onsubmit=event=>{
 event.preventDefault();const title=$('eventTitle').value.trim();if(!title){$('eventTitle').focus();return;}
 const previous=state.events.find(e=>e.id===editingPersonalEvent),time=$('eventAllDay').checked?'':$('eventTime').value;
 const reminder=readReminderFields($('eventReminder'));if(reminder&&time)reminder.time=time;
 const changed=previous&&(previous.date!==$('eventDate').value||previous.time!==time);
 if(changed&&reminder)delete reminder.acknowledgedAt;
 const item={id:editingPersonalEvent||crypto.randomUUID(),title,date:$('eventDate').value,time,duration:Number($('eventDuration').value),location:$('eventLocation').value.trim(),notes:$('eventNotes').value,completed:$('eventCompleted').checked,archived:previous?.archived||false,...(reminder?{reminder}:{})};
 if(previous)state.events=state.events.map(e=>e.id===item.id?item:e);else state.events.push(item);
 calendarDate=new Date(item.date+'T12:00:00');save();personalEventDialog.close();render();toast('Event saved');
};
$('archivePersonalEvent').onclick=()=>{
 const event=state.events.find(e=>e.id===editingPersonalEvent);if(!event)return;
 event.archived=!event.archived;save();personalEventDialog.close();render();toast(event.archived?'Event archived':'Event restored');
};
const renderCalendarBeforeEvents=renderCalendar;
renderCalendar=function(){renderCalendarBeforeEvents();
 let archive=$('archivedCalendarEvents');if(!archive){archive=document.createElement('details');archive.id='archivedCalendarEvents';$('calendarPanel').append(archive);}
 const archived=state.events.filter(e=>e.archived);archive.hidden=!archived.length;
 archive.innerHTML='<summary>Archived events · '+archived.length+'</summary>'+archived.map(e=>'<button type="button" class="team-secondary" data-personal-event="'+esc(e.id)+'">'+esc(e.title)+' · '+esc(dateLabel(e.date))+'</button>').join('');
};
