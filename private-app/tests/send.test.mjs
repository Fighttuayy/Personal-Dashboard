import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Readable} from 'node:stream';
import {PGlite} from '@electric-sql/pglite';
import {repository} from '../server/repository.mjs';
import {sendRepository} from '../server/send-repository.mjs';
import {sendService} from '../server/send.mjs';
import {digest,secretToken} from '../server/security.mjs';
import {csrfToken} from '../server/security.mjs';
import request from 'supertest';
import {createApp} from '../server/app.mjs';

test('Send API requires owner login and CSRF, while public links require a valid token',async()=>{
 const config={origin:'http://localhost',production:false,authSecret:'a'.repeat(64)};
 const build=(signed=true,isOwner=true)=>createApp({
  config,authentication:{getSession:async()=>signed?{user:{id:'owner',emailVerified:true},session:{id:'session'}}:null},
  repo:{checkSession:async()=>true,isOwner:async()=>isOwner},
  send:{
   list:async()=>[],createText:async()=>({id:'message'}),
   shared:async token=>{if(token!=='valid-link')throw Object.assign(Error('Link unavailable'),{status:404});return {body:'Only the shared message'};}
  }
 });
 await request(build(false)).get('/api/send').expect(401);
 await request(build(true,false)).get('/api/send').expect(403);
 await request(build()).post('/api/send/text').set('Origin',config.origin).send({body:'Hello'}).expect(403);
 await request(build()).post('/api/send/text').set('Origin',config.origin).set('X-CSRF-Token',csrfToken(config.authSecret,'session')).send({body:'Hello'}).expect(201);
 await request(build(false)).post('/api/send/shared').set('Origin',config.origin).send({token:'bad'}).expect(404);
 const result=await request(build(false)).post('/api/send/shared').set('Origin',config.origin).send({token:'valid-link'}).expect(200);
 assert.deepEqual(result.body,{item:{body:'Only the shared message'}});
 await request(build(false)).get('/receive').expect(200);
});

test('Send isolates private items and scopes expiring, revocable links to one item',async()=>{
 const db=new PGlite();
 try{
  for(const file of ['001-private-workspace.sql','004-send.sql'])await db.exec(await readFile(new URL('../db/'+file,import.meta.url),'utf8'));
  for(const id of ['owner','outsider'])await db.query('insert into public."user"(id,name,email,"emailVerified") values($1,$1,$2,true)',[id,id+'@example.com']);
  await db.query("select fortor.bind_owner('owner')");
  const pool={connect:async()=>({query:(sql,args)=>db.query(sql,args),release(){}}),query:(sql,args)=>db.query(sql,args)};
  const store=sendRepository(pool,repository(pool));
  await store.create('owner',{id:'private',kind:'text',body:'Secret'});
  await store.create('owner',{id:'shared',kind:'text',body:'Hello'});
  assert.equal((await store.list('owner')).length,2);
  assert.equal((await store.list('outsider')).length,0);
  await assert.rejects(store.create('outsider',{id:'bad',kind:'text',body:'No'}));
  await assert.rejects(store.item('outsider','private'),/not found/);
  const first=secretToken(),next=secretToken();
  await assert.rejects(store.shared(first),/expired/);
  await store.share('owner','shared',digest(first),1);
  assert.equal((await store.shared(first)).id,'shared');
  const reader=await pool.connect();
  await reader.query('begin');
  await reader.query('set local role fortor_send_reader');
  await assert.rejects(reader.query('select * from fortor.personal'),/permission denied/);
  await reader.query('rollback');
  await store.share('owner','shared',digest(next),1);
  await assert.rejects(store.shared(first),/expired/);
  assert.equal((await store.shared(next)).body,'Hello');
  await db.query("update fortor.send_items set share_expires_at=now()-interval '1 second' where id='shared'");
  await assert.rejects(store.shared(next),/expired/);
  await store.share('owner','shared',digest(next),1);
  await store.archive('owner','shared');
  await assert.rejects(store.shared(next),/expired/);
  assert.equal((await store.list('owner')).length,1);
 }finally{await db.close();}
});

test('Streaming uploads recover completed Drive files without duplicates and hide credentials',async()=>{
 let row={id:'file',user_id:'owner',kind:'file',filename:'demo.txt',size:5,drive_id:'drive-file',ready:false,body:'',title:''};
 let remoteExists=false,uploaded='',claimed=false,calls=0;
 const store={
  item:async()=>({...row}),
  claim:async()=>{if(claimed)return false;claimed=true;return true;},
  release:async()=>{claimed=false;},
  ready:async()=>{row.ready=true;}
 };
 const service=sendService({store,getGoogleCredentials:async()=>({accessToken:'private-credential'}),fetchImpl:async(url,options)=>{
  calls++;
  if(url.includes('?fields=id,size'))return new Response(remoteExists?JSON.stringify({id:'drive-file',size:'5'}):'{}',{status:remoteExists?200:404});
  if(options.method==='POST')return new Response('',{status:200,headers:{location:'https://www.googleapis.com/upload/drive/v3/files?upload_id=private'}});
  if(options.method==='PUT'){
   for await(const chunk of options.body)uploaded+=chunk.toString();
   remoteExists=true;
   return new Response(JSON.stringify({id:'drive-file'}),{status:200});
  }
  throw Error('Unexpected request');
 }});
 const request=()=>{const stream=Readable.from([Buffer.from('hello')]);stream.headers={'content-length':'5'};return stream;};
 const result=await service.upload('owner','file',request());
 assert.equal(uploaded,'hello');
 assert(!JSON.stringify(result).includes('private-credential'));
 assert(!JSON.stringify(result).includes('drive-file'));
 // Simulate an interrupted database commit after Drive stored the file.
 row.ready=false;calls=0;
 await service.upload('owner','file',request());
 assert.equal(calls,1);
 assert.equal(row.ready,true);
 assert.equal(claimed,false);
 const invalid=request();invalid.headers['content-length']='6';row.ready=false;
 await assert.rejects(service.upload('owner','file',invalid),/size changed/);
});
