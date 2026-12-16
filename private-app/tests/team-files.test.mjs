import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {PGlite} from '@electric-sql/pglite';import request from 'supertest';import {repository} from '../server/repository.mjs';import {teamFileService} from '../server/team-files.mjs';import {createApp} from '../server/app.mjs';import {csrfToken} from '../server/security.mjs';
test('Team PDFs stream privately with scoped roles, safe preview, validation and immediate revocation',async()=>{
 const db=new PGlite();try{
 for(const f of ['001-private-workspace.sql','005-team-files.sql'])await db.exec(await readFile(new URL('../db/'+f,import.meta.url),'utf8'));
 for(const id of ['owner','editor','viewer','outsider'])await db.query('insert into public."user"(id,name,email,"emailVerified") values($1,$1,$2,true)',[id,id+'@example.invalid']);await db.query("select fortor.bind_owner('owner')");
 const pool={connect:async()=>({query:(s,a)=>db.query(s,a),release(){}})},repo=repository(pool);
 const work=id=>({id,title:id,due:'2026-12-20',status:'ยังไม่เริ่ม'});await repo.createTeam('owner',{id:'team-a',name:'A',tasks:[work('work'),work('other')],notes:[],links:[]});await repo.createTeam('owner',{id:'team-b',name:'B',tasks:[work('work')],notes:[],links:[]});await db.query("insert into fortor.members(team_id,user_id,role) values('team-a','editor','editor'),('team-a','viewer','viewer')");
 let next=0,actor='editor',credentials=[],uploads=0;const stored=new Map();
 const files=teamFileService({repo,getGoogleCredentials:async id=>{credentials.push(id);return {accessToken:'private-drive-token'};},fetchImpl:async(url,options)=>{
  assert.equal(options.headers.Authorization,'Bearer private-drive-token');
  if(url.includes('generateIds'))return Response.json({ids:['drive-'+(++next)]});
  if(options.method==='POST'){const meta=JSON.parse(options.body);assert.equal(meta.mimeType,'application/pdf');return new Response('',{headers:{location:'https://www.googleapis.com/upload/drive/'+meta.id}});}
  if(options.method==='PUT'){const chunks=[];for await(const chunk of options.body)chunks.push(chunk);stored.set(url.split('/').pop(),Buffer.concat(chunks));uploads++;return Response.json({id:'done'});}
  const match=/\/files\/([^?]+)/.exec(url),data=stored.get(match?.[1]);if(!data)return new Response('{}',{status:404});
  if(url.includes('fields=id,size'))return Response.json({id:match[1],size:String(data.length)});
  if(options.headers.Range)return new Response(data.subarray(0,5),{status:206,headers:{'content-range':'bytes 0-4/'+data.length,'content-length':'5','accept-ranges':'bytes'}});
  return new Response(data,{headers:{'content-length':String(data.length),'accept-ranges':'bytes'}});
 }});
 const config={origin:'http://localhost',production:false,authSecret:'a'.repeat(64)},app=createApp({config,repo:{...repo,checkSession:async()=>true},teamFiles:files,authentication:{getSession:async()=>actor?{user:{id:actor,emailVerified:true},session:{id:'session'}}:null}});
 const base='/api/teams/team-a/work/work/pdfs',post=(url)=>request(app).post(url).set('Origin',config.origin).set('X-CSRF-Token',csrfToken(config.authSecret,'session'));
 actor=null;await request(app).get(base).expect(401);actor='outsider';await request(app).get(base).expect(404);actor='viewer';await post(base).send({filename:'brief.pdf',size:9}).expect(403);actor='editor';await request(app).post(base).set('Origin',config.origin).send({filename:'brief.pdf',size:9}).expect(403);
 for(const input of [{filename:'x.html',size:10},{filename:'x.pdf',size:20971521},{filename:'x.pdf',size:0}])await post(base).send(input).expect(400);
 const body=Buffer.from('%PDF-1.4\nteam-only brief\n%%EOF'),start=await post(base).send({filename:'Brief.pdf',size:body.length}).expect(201),id=start.body.item.id;
 assert(!JSON.stringify(start.body).includes('drive-'));await post(base+'/'+id).set('Content-Type','application/octet-stream').send(body).expect(200);assert.equal(uploads,1);
 // Retrying an already completed upload does not create a duplicate.
 await post(base+'/'+id).set('Content-Type','application/octet-stream').send(body).expect(200);assert.equal(uploads,1);
 const listed=await request(app).get(base).expect(200);assert.equal(listed.body.files.length,1);assert.equal(listed.body.files[0].filename,'Brief.pdf');assert(!JSON.stringify(listed.body).includes('private-drive-token'));assert(!JSON.stringify(listed.body).includes('drive-'));
 actor='viewer';const preview=await request(app).get(base+'/'+id+'?preview=1').expect(200);assert.match(preview.headers['content-type'],/application\/pdf/);assert.match(preview.headers['content-disposition'],/^inline/);assert.match(preview.headers['content-security-policy'],/sandbox/);assert.match(preview.headers['cache-control'],/no-store/);
 const download=await request(app).get(base+'/'+id).expect(200);assert.match(download.headers['content-disposition'],/^attachment/);await request(app).get(base+'/'+id).set('Range','bytes=0-4').expect(206);await request(app).get(base+'/'+id).set('Range','not-a-range').expect(416);
 await request(app).get('/api/teams/team-a/work/other/pdfs/'+id).expect(404);await request(app).get('/api/teams/team-b/work/work/pdfs/'+id).expect(404);
 await request(app).delete(base+'/'+id).set('Origin',config.origin).set('X-CSRF-Token',csrfToken(config.authSecret,'session')).expect(403);
 assert(credentials.every(id=>id==='owner'));
 // Invalid PDF content is rejected server-side even when client validation is bypassed.
 actor='editor';const bad=await post(base).send({filename:'bad.pdf',size:9}).expect(201);await post(base+'/'+bad.body.item.id).set('Content-Type','application/octet-stream').send(Buffer.from('NOT A PDF')).expect(400);assert.equal((await files.list('editor','team-a','work')).length,1);
 await db.query("delete from fortor.members where team_id='team-a' and user_id='viewer'");actor='viewer';await request(app).get(base+'/'+id).expect(404);
 actor='editor';await files.remove(actor,'team-a','work',id);await request(app).get(base+'/'+id).expect(404);assert.deepEqual(await files.list(actor,'team-a','work'),[]);
 actor='owner';await db.query("insert into fortor.members(team_id,user_id,role) values('team-a','viewer','viewer')");const blocked=await repo.asUser('viewer',d=>d.query("update fortor.team_files set ready=true where id=$1 returning id",[bad.body.item.id]));assert.equal(blocked.rows.length,0);
 // RLS blocks direct viewer writes and forged ownership independently of HTTP checks.
 await assert.rejects(repo.asUser('outsider',d=>d.query("insert into fortor.team_files(id,team_id,task_id,user_id,uploaded_by,filename,size,drive_id) values('forged','team-a','work','owner','outsider','x.pdf',5,'forged')")),/row-level security/);
 const before=await repo.getTeam('owner','team-a');assert(before.version>1);assert.equal((await repo.getTeam('editor','team-a')).data.tasks.length,2);
 }finally{await db.close();}
});
