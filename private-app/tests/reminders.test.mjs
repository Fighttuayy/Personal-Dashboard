import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {normalizeWorkspace,taskCalendarEntries,reminderInstant,personalCalendarEntries} from '../server/workspace-data.mjs';
import {calendarEvent} from '../server/security.mjs';
import {calendarService} from '../server/calendar.mjs';
const task={id:'test',name:'Private project',category:'freelance',due:'2026-12-04',status:'กำลังทำ',amount:0,paid:0,notes:'secret',reminder:{time:'09:00',minutes:1440},milestones:[{id:'update',name:'First draft',due:'2026-12-02',reminder:{time:'15:30',minutes:30}},{id:'silent',name:'No alarm',due:'2026-12-03'}]};
test('reminders persist identically on browser/server and milestone alerts do not inherit',()=>{
 const saved=normalizeWorkspace({tasks:[task]});
 const ctx=vm.createContext({});vm.runInContext(fs.readFileSync(new URL('../public/data.js',import.meta.url),'utf8'),ctx);
 assert.deepEqual(JSON.parse(JSON.stringify(vm.runInContext('normalizeWorkspace('+JSON.stringify(saved)+')',ctx))),JSON.parse(JSON.stringify(saved)));
 const entries=taskCalendarEntries(saved.tasks[0]);assert.equal(entries[2].reminder,undefined);
 assert.equal(new Date(reminderInstant(entries[0])).toISOString(),'2026-12-03T02:00:00.000Z');
 assert.equal(new Date(reminderInstant(entries[1])).toISOString(),'2026-12-02T08:00:00.000Z');
 for(const reminder of [{time:'25:00',minutes:0},{time:'09:00',minutes:-1},{time:'09:00',minutes:40321},'bad'])assert.throws(()=>normalizeWorkspace({tasks:[{...task,reminder}]}),/reminder/);
});
test('calendar events preserve privacy and iCalendar exports include exact timed alarms',()=>{
 const event=calendarEvent(task);assert.equal(event.summary,'Work deadline');assert.equal(event.start.dateTime,'2026-12-04T09:00:00+07:00');assert.deepEqual(event.reminders,{useDefault:false,overrides:[{method:'popup',minutes:1440}]});assert(!JSON.stringify(event).includes('secret'));
 assert.equal(calendarEvent({...task,reminder:undefined}).start.date,'2026-12-04');
 const ctx=vm.createContext({TextEncoder,taskCalendarEntries,personalCalendarEntries,reminderInstant,iso:d=>d.toISOString().slice(0,10),statusLabels:{},$:()=>({}),setTimeout,URL,Blob});
 vm.runInContext(fs.readFileSync(new URL('../public/apple-calendar.js',import.meta.url),'utf8'),ctx);
 const ics=vm.runInContext('buildAppleCalendar('+JSON.stringify([task])+',{})',ctx);
 assert(ics.includes('DTSTART:20261204T020000Z'));assert(ics.includes('TRIGGER;VALUE=DATE-TIME:20261203T020000Z'));assert.equal((ics.match(/BEGIN:VALARM/g)||[]).length,2);
});
test('changing or disabling an alert patches the existing event and does not duplicate it',async()=>{
 const calls=[],previous=calendarEvent({...task,reminder:undefined});
 const repo={calendarConnection:async()=>({enabled:true,calendar_id:'app',detail:'generic'}),bootstrap:async()=>({personal:{data:{tasks:[{...task,milestones:[]}]}}}),asUser:async(_,fn)=>fn({query:async()=>({rows:[]})})};
 const service=calendarService({repo,getGoogleCredentials:async()=>({accessToken:'test'}),fetchImpl:async(url,opts)=>{calls.push(opts);return {ok:true,status:200,json:async()=>opts.method==='GET'?{items:[previous]}:{}};}});
 await service.sync('owner');assert.equal(calls.filter(x=>x.method==='PATCH').length,1);assert.equal(calls.filter(x=>x.method==='POST').length,0);
});
