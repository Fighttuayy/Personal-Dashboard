import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
import {normalizeWorkspace,personalCalendarEntries,reminderInstant} from '../server/workspace-data.mjs';
import {personalData,calendarEvent,calendarReminderEvent} from '../server/security.mjs';
import {calendarService} from '../server/calendar.mjs';
const event={id:'appointment',title:'Personal appointment',date:'2026-12-03',time:'14:30',duration:90,location:'Private place',notes:'Private note',reminder:{time:'09:00',minutes:30}};
test('personal plans persist independently from work, normalize identically, and validate times',()=>{
 const raw={tasks:[],events:[event]},saved=personalData(raw);
 assert.equal(saved.tasks.length,0);assert.equal(saved.events[0].reminder.time,'14:30');
 const ctx=vm.createContext({});vm.runInContext(fs.readFileSync(new URL('../public/data.js',import.meta.url),'utf8'),ctx);
 assert.deepEqual(JSON.parse(JSON.stringify(vm.runInContext('normalizeWorkspace('+JSON.stringify(raw)+')',ctx))).events,saved.events);
 assert.deepEqual(normalizeWorkspace({tasks:[]}).events,[]);
 for(const bad of [{time:'25:00'},{date:'2026-02-31'},{duration:999},{title:' '}])assert.throws(()=>normalizeWorkspace({tasks:[],events:[{...event,...bad}]}));
 assert.equal(personalCalendarEntries([{...event,completed:true}]).length,0);assert.equal(personalCalendarEntries([{...event,archived:true}]).length,0);
 assert.equal(personalCalendarEntries([{...event,completed:true}],true).length,1);
});
test('timed and all-day plans sync with private summaries and exact alert times',()=>{
 const entry=personalCalendarEntries(personalData({tasks:[],events:[event]}).events)[0];
 const timed=calendarEvent(entry);assert.equal(timed.start.dateTime,'2026-12-03T14:30:00+07:00');assert.equal(timed.end.dateTime,'2026-12-03T09:00:00.000Z');assert.equal(timed.summary,'Personal event');assert(!JSON.stringify(timed).includes('Private'));assert.equal(timed.reminders.overrides[0].minutes,30);
 assert.notEqual(timed.id,calendarEvent({...entry,kind:undefined}).id);
 assert.equal(calendarReminderEvent(entry),null);
 const noAlarm=calendarEvent({...entry,reminder:undefined});assert.deepEqual(noAlarm.reminders.overrides,[]);
 const allDay={...entry,time:'',reminder:{time:'09:00',minutes:0}};assert.equal(calendarEvent(allDay).start.date,'2026-12-03');
 const alert=calendarReminderEvent(allDay);assert.equal(Date.parse(alert.start.dateTime),reminderInstant(allDay));assert.equal(alert.reminders.overrides[0].minutes,0);assert.equal(alert.summary,'Personal reminder');
});
test('calendar exports personal events and removes archived events and their all-day alarms',async()=>{
 const calls=[],entry=personalCalendarEntries([{...event,time:''}])[0],old=[calendarEvent(entry),calendarReminderEvent(entry)];
 const repo={calendarConnection:async()=>({enabled:true,calendar_id:'app',detail:'generic'}),bootstrap:async()=>({personal:{data:{tasks:[],events:[{...event,archived:true}]}}}),asUser:async(_,fn)=>fn({query:async()=>({rows:[]})})};
 await calendarService({repo,getGoogleCredentials:async()=>({accessToken:'test'}),fetchImpl:async(url,opts)=>{calls.push({url,...opts});return {ok:true,status:200,json:async()=>opts.method==='GET'?{items:old}:{}};}}).sync('owner');
 assert.equal(calls.filter(c=>c.method==='DELETE').length,2);
});
