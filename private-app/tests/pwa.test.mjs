import test from 'node:test';import assert from 'node:assert/strict';import request from 'supertest';import vm from 'node:vm';import {readFile} from 'node:fs/promises';import {createApp} from '../server/app.mjs';
test('installation assets are public but expose no workspace or authentication bypass',async()=>{
 const app=createApp({config:{origin:'http://localhost',production:false}});
 const manifest=(await request(app).get('/manifest.webmanifest').expect(200)).body;
 // Supertest may return a string for the web manifest MIME type.
 const response=await request(app).get('/manifest.webmanifest');const data=Object.keys(manifest||{}).length?manifest:JSON.parse(response.text);
 assert.equal(data.display,'standalone');assert.equal(data.scope,'/');assert.equal(data.id,'/');
 for(const size of [180,192,512]){const icon=await request(app).get('/app-icon-'+size+'.png').expect(200).expect('Content-Type',/image\/png/);assert.equal(icon.body.readUInt32BE(16),size);assert.equal(icon.body.readUInt32BE(20),size);}
 await request(app).get('/sw.js').expect(200).expect('Service-Worker-Allowed','/').expect('Cache-Control','no-cache');
 await request(app).get('/offline.html').expect(200).expect(/Let’s reconnect/);
 await request(app).get('/api/bootstrap').expect(503);
});
test('service worker caches only a public notice, never private pages, files or API responses',async()=>{
 const handlers={},writes=[],claims=[],cached={offline:true};let fail=false;
 const scope={location:{origin:'https://app.invalid'},addEventListener:(name,fn)=>handlers[name]=fn,skipWaiting:async()=>{},clients:{claim:async()=>claims.push(true)}};
 const ctx=vm.createContext({self:scope,URL,Request,Response,fetch:async()=>{if(fail)throw Error('offline');return {private:true};},caches:{open:async()=>({add:async req=>writes.push(req.url)}),keys:async()=>['unrelated-app','fortor-offline-v0','fortor-offline-v1'],delete:async key=>writes.push('delete:'+key),match:async()=>cached}});
 // Request requires an absolute URL in Node; browser service workers resolve relative URLs.
 ctx.Request=class extends Request{constructor(url,options){super(new URL(url,scope.location.origin),options);}};
 vm.runInContext(await readFile(new URL('../public/sw.js',import.meta.url),'utf8'),ctx);
 let wait;handlers.install({waitUntil:p=>wait=p});await wait;handlers.activate({waitUntil:p=>wait=p});await wait;
 assert.deepEqual(writes,['https://app.invalid/offline.html','delete:fortor-offline-v0']);assert.equal(claims.length,1);
 let response;
 const send=(pathname,mode='navigate',method='GET')=>{response=undefined;handlers.fetch({request:{url:'https://app.invalid'+pathname,mode,method},respondWith:p=>response=p});return response;};
 assert.equal((await send('/')).private,true);assert.equal(writes.length,2);
 for(const path of ['/api/bootstrap','/api/send/file/download','/api/auth/callback/google','/private-data'])assert.equal(send(path),undefined);
 assert.equal(send('/','cors','POST'),undefined);fail=true;assert.equal(await send('/'),cached);
});
