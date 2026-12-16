import {randomUUID} from 'node:crypto';
import {Transform,Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {HttpError,digest,secretToken} from './security.mjs';

export const MAX_SEND_FILE=100*1024*1024;
const drive='https://www.googleapis.com/drive/v3/files';
export const sendMetadata=row=>({
 id:row.id,kind:row.kind,title:row.title,body:row.body,filename:row.filename,
 size:Number(row.size),createdAt:row.created_at,shareExpiresAt:row.share_expires_at
});
function text(value,max,label){
 if(typeof value!=='string'||value.length>max)throw new HttpError(400,'Enter a valid '+label+'.');
 return value;
}
export function sendService({store,getGoogleCredentials,fetchImpl=fetch,pdfOnly=false}){
 async function credentials(userId){
  const result=await getGoogleCredentials(userId).catch(()=>null);
  if(!result?.accessToken)throw new HttpError(409,'Allow Google Drive access to send files.','drive_permission');
  return result.accessToken;
 }
 async function check(response){
  if(response.ok)return response;
  if(response.status===401||response.status===403){
   const detail=await response.json().catch(()=>null);
   const disabled=detail?.error?.details?.some(item=>item.reason==='SERVICE_DISABLED');
   throw new HttpError(409,disabled?'Google Drive API must be enabled for this app.':'Allow Google Drive access, then try again.','drive_permission');
  }
  if(response.status===429)throw new HttpError(429,'Google Drive is busy. Try again shortly.');
  throw new HttpError(502,'File storage is temporarily unavailable. Try again.','drive_unavailable');
 }
 const headers=token=>({Authorization:'Bearer '+token});
 return {
  list:async userId=>(await store.list(userId)).map(sendMetadata),
  async createText(userId,data){
   const body=text(data?.body,100000,'message');
   if(!body.trim())throw new HttpError(400,'Write a message first.');
   return sendMetadata(await store.create(userId,{id:randomUUID(),kind:'text',title:text(data.title||'',150,'title').trim(),body}));
  },
  async startFile(userId,data){
   const filename=text(data?.filename,240,'filename').replace(/[\x00-\x1f\x7f/\\]/g,'_').trim();
   if(pdfOnly&&(!/\.pdf$/i.test(filename)||!Number.isSafeInteger(data?.size)||data.size<5||data.size>20*1024*1024))throw new HttpError(400,'Choose a PDF up to 20 MB.');
   if(!filename||!Number.isSafeInteger(data?.size)||data.size<0||data.size>MAX_SEND_FILE)throw new HttpError(400,'Choose a file up to 100 MB.');
   const token=await credentials(userId);
   const result=await check(await fetchImpl(drive+'/generateIds?count=1&space=drive&type=files',{headers:headers(token),signal:AbortSignal.timeout(20000)}));
   const {ids}=await result.json();
   if(!ids?.[0])throw new HttpError(502,'Could not prepare the file upload.');
   return sendMetadata(await store.create(userId,{id:randomUUID(),kind:'file',filename,size:data.size,driveId:ids[0]}));
  },
  async upload(userId,id,request){
   let row=await store.item(userId,id);
   if(row.kind!=='file')throw new HttpError(400,'Choose a file upload.');
   if(row.ready){request.resume();return sendMetadata(row);}
   if(Number(request.headers['content-length'])!==Number(row.size))throw new HttpError(400,'The file size changed. Choose the file again.');
   if(!await store.claim(userId,id))throw new HttpError(409,'This file is already uploading. Wait before retrying.');
   try{
    const token=await credentials(userId);
    // Recover a completed Drive upload if the previous response or database write was interrupted.
    const existing=await fetchImpl(drive+'/'+encodeURIComponent(row.drive_id)+'?fields=id,size',{headers:headers(token),signal:AbortSignal.timeout(20000)});
    if(existing.ok){
     const file=await existing.json();
     if(Number(file.size)!==Number(row.size))throw new HttpError(409,'Stored file size does not match.');
     request.resume();
    }else{
     if(existing.status!==404)await check(existing);
     const init=await check(await fetchImpl('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,size',{
      method:'POST',headers:{...headers(token),'Content-Type':'application/json','X-Upload-Content-Type':pdfOnly?'application/pdf':'application/octet-stream','X-Upload-Content-Length':String(row.size)},
      body:JSON.stringify({id:row.drive_id,name:row.filename,...(pdfOnly?{mimeType:'application/pdf'}:{}),appProperties:{fortorSend:row.id}}),signal:AbortSignal.timeout(20000)
     }));
     const location=new URL(init.headers.get('location'));
     if(location.origin!=='https://www.googleapis.com'||!location.pathname.startsWith('/upload/drive/'))throw new HttpError(502,'Could not prepare a secure upload.');
     let bytes=0,prefix=Buffer.alloc(0),verified=!pdfOnly;
     const counter=new Transform({transform(chunk,_encoding,done){
      bytes+=chunk.length;
      if(bytes>Number(row.size))return done(new Error('File exceeds its declared size.'));
      if(!verified){prefix=Buffer.concat([prefix,chunk]);if(prefix.length<5)return done();if(prefix.subarray(0,5).toString('ascii')!=='%PDF-')return done(new HttpError(400,'This file is not a valid PDF.'));verified=true;const first=prefix;prefix=null;return done(null,first);}
      done(null,chunk);
     },flush(done){done(bytes===Number(row.size)&&verified?null:new Error('File upload was interrupted.'));}});
     const controller=new AbortController();
     const abort=()=>{controller.abort();counter.destroy();};
     request.once('aborted',abort);
     request.once('error',abort);
     request.pipe(counter);
     try{
      await check(await fetchImpl(location.href,{method:'PUT',headers:{...headers(token),'Content-Type':'application/octet-stream','Content-Length':String(row.size)},
       body:counter,duplex:'half',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(600000)])}));
     }finally{request.off('aborted',abort);request.off('error',abort);request.unpipe(counter);counter.destroy();}
    }
    await store.ready(userId,id);
    row=await store.item(userId,id);
    return sendMetadata(row);
   }finally{await store.release(userId,id);}
  },
  async share(userId,id,hours){
   if(![1,24,168].includes(hours))throw new HttpError(400,'Choose 1 hour, 1 day, or 7 days.');
   const token=secretToken();
   const result=await store.share(userId,id,digest(token),hours);
   return {token,expiresAt:result.share_expires_at};
  },
  revoke:(userId,id)=>store.share(userId,id,null,0),
  archive:(userId,id)=>store.archive(userId,id),
  shared:async token=>sendMetadata(await store.shared(token)),
  async download({userId,id,token,request,response,inlinePdf=false}){
   const row=token?await store.shared(token):await store.item(userId,id);
   if(row.kind!=='file'||!row.ready)throw new HttpError(404,'File not found.');
   const access=await credentials(row.user_id);
   const range=request.get('Range');
   if(range&&!/^bytes=\d*-\d*$/.test(range))throw new HttpError(416,'Invalid file range.');
   const controller=new AbortController();
   const abort=()=>controller.abort();
   response.once('close',abort);
   try{
    const result=await fetchImpl(drive+'/'+encodeURIComponent(row.drive_id)+'?alt=media',{
     headers:{...headers(access),...(range?{Range:range}:{})},signal:AbortSignal.any([controller.signal,AbortSignal.timeout(600000)])
    });
    if(result.status===416)throw new HttpError(416,'Invalid file range.');
    await check(result);
    response.status(result.status).attachment(row.filename).type(inlinePdf?'application/pdf':'application/octet-stream');
    if(inlinePdf){response.set('Content-Disposition',response.get('Content-Disposition').replace(/^attachment/, 'inline'));response.set('Content-Security-Policy',"sandbox; default-src 'none'");}
    response.set({'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'});
    for(const name of ['content-length','content-range','accept-ranges']){const value=result.headers.get(name);if(value)response.set(name,value);}
    await pipeline(Readable.fromWeb(result.body),response);
   }finally{response.off('close',abort);}
  }
 };
}
