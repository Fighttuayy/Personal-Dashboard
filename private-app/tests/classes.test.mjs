import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {normalizeWorkspace,personalCalendarEntries,classOccurrences,reminderInstant,taskCalendarEntries} from '../server/workspace-data.mjs';
import {calendarEvent,personalData} from '../server/security.mjs';
import {calendarService} from '../server/calendar.mjs';
const subject={id:'course-a',title:'Design studio',date:'2027-01-04',time:'09:00',duration:150,location:'Private room',notes:'Private notes',color:'#3b82f6',reminder:{time:'09:00',minutes:30},recurrence:{until:'2027-02-01',weekdays:[1],excludedDates:['2027-01-11'],exceptions:[{id:'2027-01-18',date:'2027-01-20',time:'13:30',duration:90,location:'Room B'}]}};
const saved=()=>normalizeWorkspace({tasks:[],events:[subject]}).events[0];
test('weekly classes have inclusive term dates, skipped holidays and isolated moves with stable IDs',()=>{
 const s=saved(),entries=personalCalendarEntries([s]);
 assert.deepEqual(entries.map(e=>e.date),['2027-01-04','2027-01-20','2027-01-25','2027-02-01']);
 assert.equal(entries[1].occurrenceDate,'2027-01-18');assert.equal(entries[1].time,'13:30');assert.equal(entries[1].duration,90);
 assert.equal(entries[2].time,'09:00');assert.equal(entries[2].location,'Private room');
 const base=personalCalendarEntries([{...s,recurrence:{...s.recurrence,exceptions:[]}}]).find(e=>e.date==='2027-01-18');
 assert.equal(base.id,entries[1].id);assert.equal(calendarEvent(base).id,calendarEvent(entries[1]).id);
 assert.equal(new Date(reminderInstant(entries[1])).toISOString(),'2027-01-20T06:00:00.000Z');
 s.recurrence.exceptions.push({id:'2027-01-25',date:'2027-01-25',time:'09:00',duration:150,location:'',cancelled:true});
 assert.equal(personalCalendarEntries([s]).length,3);assert.equal(classOccurrences(s,true).filter(e=>e.skipped).length,2);
 s.recurrence.exceptions.push({id:'2027-02-01',date:'2027-02-01',time:'09:00',duration:150,location:'',completed:true});
 assert.equal(personalCalendarEntries([s]).length,2);assert.equal(personalCalendarEntries([s],true).length,3);
 assert.equal(personalCalendarEntries([{...s,archived:true}]).length,0);
});
test('class normalization matches browser, protects bounds and rejects corrupt schedules',()=>{
 const ctx=vm.createContext({});vm.runInContext(fs.readFileSync(new URL('../public/data.js',import.meta.url),'utf8'),ctx);
 const normalized=personalData({tasks:[],events:[subject]});
 assert.deepEqual(JSON.parse(JSON.stringify(vm.runInContext('normalizeWorkspace('+JSON.stringify(normalized)+').events',ctx))),normalized.events);
 for(const recurrence of [{...subject.recurrence,until:'2026-12-31'},{...subject.recurrence,until:'2030-01-01'},{...subject.recurrence,weekdays:[]},{...subject.recurrence,weekdays:[7]},{...subject.recurrence,excludedDates:['2027-02-31']},{...subject.recurrence,exceptions:[{id:'2027-01-18',date:'bad'}]}])assert.throws(()=>normalizeWorkspace({tasks:[],events:[{...subject,recurrence}]}));
 for(const change of [{color:'red; bad'},{duration:0},{duration:9999},{time:''}])assert.throws(()=>normalizeWorkspace({tasks:[],events:[{...subject,...change}]}));
 const leap=normalizeWorkspace({tasks:[],events:[{...subject,date:'2028-02-01',recurrence:{until:'2028-02-29',weekdays:[2]}}]}).events[0];
 assert.equal(classOccurrences(leap).at(-1).date,'2028-02-29');
 assert.deepEqual(normalizeWorkspace({tasks:[],events:[]}).events,[]);
});
test('sync patches only the moved class, removes skipped dates, preserves private details and other weeks',async()=>{
 const s=saved(),regular={...s,recurrence:{...s.recurrence,excludedDates:[],exceptions:[]}},previous=personalCalendarEntries([regular]).map(e=>calendarEvent(e,'titles')),calls=[];
 const repo={calendarConnection:async()=>({enabled:true,calendar_id:'app',detail:'titles'}),bootstrap:async()=>({personal:{data:{tasks:[],events:[s]}}}),asUser:async(_,fn)=>fn({query:async()=>({rows:[]})})};
 await calendarService({repo,getGoogleCredentials:async()=>({accessToken:'test'}),fetchImpl:async(url,opts)=>{calls.push({url,...opts});return {ok:true,status:200,json:async()=>opts.method==='GET'?{items:previous}:{}};}}).sync('owner');
 assert.equal(calls.filter(c=>c.method==='PATCH').length,1);assert.equal(calls.filter(c=>c.method==='DELETE').length,1);assert.equal(calls.filter(c=>c.method==='POST').length,0);
 assert.equal(JSON.parse(calls.find(c=>c.method==='PATCH').body).start.dateTime,'2027-01-20T13:30:00+07:00');
 assert(!JSON.stringify(calls).includes('Private room'));assert(!JSON.stringify(calls).includes('Private notes'));
});
test('iCalendar exports only actual class occurrences, correct times, alarms and stable identifiers',()=>{
 const ctx=vm.createContext({TextEncoder,taskCalendarEntries,personalCalendarEntries,reminderInstant,iso:d=>d.toISOString().slice(0,10),statusLabels:{},$:()=>({}),setTimeout,URL,Blob});vm.runInContext(fs.readFileSync(new URL('../public/apple-calendar.js',import.meta.url),'utf8'),ctx);
 const ics=vm.runInContext('buildAppleCalendar([],{},new Date("2027-01-01T00:00:00Z"),'+JSON.stringify([saved()])+')',ctx);
 assert.equal((ics.match(/BEGIN:VEVENT/g)||[]).length,4);assert(ics.includes('DTSTART:20270120T063000Z'));assert(ics.includes('TRIGGER;VALUE=DATE-TIME:20270120T060000Z'));assert(!ics.includes('DTSTART:20270111'));assert(ics.includes('Type: Class'));assert(!ics.includes('Private room'));assert(!ics.includes('Private notes'));
});
