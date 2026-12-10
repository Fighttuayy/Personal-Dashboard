import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';import {PGlite} from '@electric-sql/pglite';import {teamData} from '../server/security.mjs';import {repository} from '../server/repository.mjs';
const work={id:'work',title:'Concert',due:'2026-12-20',status:'กำลังทำ',assignee:'Producer',description:'Deliver final videos',milestones:[{id:'first-draft',title:'First draft',due:'2026-12-15',done:false},{id:'final',title:'Final delivery',due:'2026-12-20',done:false}],notes:[{id:'brief',title:'Update',body:'Final audio https://example.com/audio'}],songs:[{id:'song-a',title:'Opening',assignee:'A',status:'กำลังทำ',stage:'Animation',due:'2026-12-18',notes:'Use v2 audio'},{id:'song-b',title:'Encore',assignee:'B',status:'เสร็จแล้ว'}],checklist:[{id:'check-a',title:'Check timecode',done:false,assignee:'A'}],links:[{id:'slides',title:'Pitch deck',url:'https://example.com/slides',type:'slides'},{id:'delivery',title:'Final files',url:'https://example.com/delivery',type:'delivery'}]};
const team={id:'production',name:'Production',description:'Shared only',tasks:[work],notes:[],links:[]};
test('team work normalizes on client and server and preserves legacy flat tasks',()=>{
 const safe=teamData(team,team.id),ctx=vm.createContext({URL});vm.runInContext(fs.readFileSync(new URL('../public/data.js',import.meta.url),'utf8'),ctx);
 const client=JSON.parse(JSON.stringify(vm.runInContext('normalizeWorkspace({tasks:[],teams:['+JSON.stringify(team)+']}).teams[0]',ctx)));
 delete client.updatedAt;delete safe.updatedAt;assert.deepEqual(client,safe);
 const flat=teamData({...team,tasks:[{id:'old',title:'Legacy',due:work.due,status:work.status,assignee:''}]},team.id).tasks[0];assert.deepEqual(flat.songs,[]);assert.deepEqual(flat.checklist,[]);assert.deepEqual(flat.links,[]);assert.deepEqual(flat.notes,[]);assert.deepEqual(flat.milestones,[]);assert.equal(safe.tasks[0].milestones[0].due,'2026-12-15');assert.equal(safe.tasks[0].notes[0].title,'Update');
 for(const extra of [{milestones:[{id:'bad',title:'Invalid',due:'2026-02-31'}]},{milestones:[work.milestones[0],work.milestones[0]]},{songs:[{...work.songs[0],due:'2026-02-31'}]},{songs:[work.songs[0],work.songs[0]]},{links:[{...work.links[0],url:'javascript:alert(1)'}]},{checklist:[{id:'x',title:''}]}])assert.throws(()=>teamData({...team,tasks:[{...work,...extra}]},team.id));
});
test('editors persist independent songs, viewers cannot write, and old tabs cannot erase work details',async()=>{
 const db=new PGlite();await db.exec(fs.readFileSync(new URL('../db/001-private-workspace.sql',import.meta.url),'utf8'));
 for(const id of ['owner','editor','viewer'])await db.query('insert into public."user"(id,name,email,"emailVerified") values($1,$1,$2,true)',[id,id+'@example.invalid']);await db.query("select fortor.bind_owner('owner')");
 const repo=repository({query:(s,a)=>db.query(s,a),connect:async()=>({query:(s,a)=>db.query(s,a),release(){}})});let row=await repo.createTeam('owner',team);
 await db.query("insert into fortor.members(team_id,user_id,role) values('production','editor','editor'),('production','viewer','viewer')");
 const changed=structuredClone(row.data);changed.tasks[0].songs[0].status='รอตรวจ';changed.tasks[0].checklist[0].done=true;changed.tasks[0].milestones[0].done=true;row=await repo.putTeam('editor',team.id,row.version,changed);
 assert.equal(row.data.tasks[0].songs[0].status,'รอตรวจ');assert.equal(row.data.tasks[0].songs[1].assignee,'B');assert.equal(row.data.tasks[0].checklist[0].done,true);assert.equal(row.data.tasks[0].milestones[0].done,true);
 await assert.rejects(repo.putTeam('viewer',team.id,row.version,changed),/read-only/);
 const legacy=structuredClone(changed);for(const field of ['songs','links','checklist','description','notes','milestones'])delete legacy.tasks[0][field];row=await repo.putTeam('editor',team.id,row.version,legacy);assert.equal(row.data.tasks[0].notes[0].body,work.notes[0].body);assert.equal(row.data.tasks[0].songs.length,2);assert.equal(row.data.tasks[0].checklist[0].done,true);
 assert.equal((await repo.getTeam('viewer',team.id)).data.tasks[0].links.length,2);
 assert.equal((await repo.bootstrap({id:'viewer'})).personal,null);await db.close();
});
test('team exports include per-work songs, checklist and links without private workspace values',()=>{
 const ctx=vm.createContext({URL,state:{teams:[{...team,tasks:[{...work,amount:999,privateSecret:'NEVER_EXPORT'}]}],tasks:[{name:'PERSONAL_SECRET'}],notes:[]},statuses:['ยังไม่เริ่ม','กำลังทำ','รอตรวจ','เสร็จแล้ว'],statusLabels:{'กำลังทำ':'In progress','เสร็จแล้ว':'Done'}});
 const source=fs.readFileSync(new URL('../public/teams.js',import.meta.url),'utf8');vm.runInContext(source.slice(0,source.indexOf('function teamExportHtml')),ctx);
 const payload=JSON.stringify(vm.runInContext('teamExportPayload("production")',ctx));assert(payload.includes('First draft'));assert(payload.includes('Final audio'));assert(payload.includes('Opening'));assert(payload.includes('Check timecode'));assert(payload.includes('delivery'));assert(!payload.includes('NEVER_EXPORT'));assert(!payload.includes('PERSONAL_SECRET'));assert(!payload.includes('999'));
});
