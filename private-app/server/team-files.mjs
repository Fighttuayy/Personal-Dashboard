import {HttpError,recordId} from './security.mjs';
import {sendService} from './send.mjs';
const metadata=row=>({id:row.id,filename:row.filename,size:Number(row.size),createdAt:row.created_at});
export function teamFileService({repo,getGoogleCredentials,fetchImpl=fetch}){
 async function scoped(userId,teamId,taskId,write=false){
  recordId(teamId);recordId(taskId);
  const team=await repo.getTeam(userId,teamId);
  if(!team.data.tasks.some(task=>task.id===taskId))throw new HttpError(404,'Work not found.');
  if(write&&!['owner','editor'].includes(team.role))throw new HttpError(403,'This team is read-only.');
  const ownerId=await repo.asUser(userId,async db=>(await db.query('select owner_id from fortor.teams where id=$1',[teamId])).rows[0]?.owner_id);
  if(!ownerId)throw new HttpError(404,'Team not found.');
  const own=work=>repo.asUser(userId,work);
  const item=async(_actor,id)=>own(async db=>{const row=(await db.query('select * from fortor.team_files where id=$1 and team_id=$2 and task_id=$3 and archived_at is null',[recordId(id),teamId,taskId])).rows[0];if(!row)throw new HttpError(404,'PDF not found.');return row;});
  const store={item,
   create:async(_actor,data)=>own(async db=>{
    await db.query('select pg_advisory_xact_lock(hashtext($1))',[teamId+':pdf']);
    const count=Number((await db.query('select count(*) from fortor.team_files where team_id=$1 and task_id=$2 and archived_at is null',[teamId,taskId])).rows[0].count);
    if(count>=50)throw new HttpError(409,'This work has reached its 50 PDF limit.');
    return (await db.query('insert into fortor.team_files(id,team_id,task_id,user_id,uploaded_by,filename,size,drive_id) values($1,$2,$3,$4,$5,$6,$7,$8) returning *',[data.id,teamId,taskId,ownerId,userId,data.filename,data.size,data.driveId])).rows[0];
   }),
   ready:async(_actor,id)=>own(async db=>{const r=await db.query('update fortor.team_files set ready=true,upload_until=null where id=$1 and team_id=$2 and task_id=$3 and archived_at is null returning id',[id,teamId,taskId]);if(!r.rows.length)throw new HttpError(404,'Work or PDF is no longer available.');}),
   claim:async(_actor,id)=>own(async db=>(await db.query("update fortor.team_files set upload_until=now()+interval '15 minutes' where id=$1 and team_id=$2 and task_id=$3 and not ready and archived_at is null and (upload_until is null or upload_until<now()) returning id",[id,teamId,taskId])).rows.length>0),
   release:async(_actor,id)=>own(db=>db.query('update fortor.team_files set upload_until=null where id=$1 and team_id=$2 and task_id=$3 and not ready',[id,teamId,taskId]))
  };
  const service=sendService({store,getGoogleCredentials:()=>getGoogleCredentials(ownerId),fetchImpl,pdfOnly:true});
  return {service,store,own};
 }
 return {
  async list(userId,teamId,taskId){const {own}=await scoped(userId,teamId,taskId);return own(async db=>(await db.query('select id,filename,size,created_at from fortor.team_files where team_id=$1 and task_id=$2 and ready and archived_at is null order by created_at desc',[teamId,taskId])).rows.map(metadata));},
  async start(userId,teamId,taskId,data){const {service}=await scoped(userId,teamId,taskId,true);return service.startFile(userId,data);},
  async upload(userId,teamId,taskId,id,request){const {service}=await scoped(userId,teamId,taskId,true);return service.upload(userId,id,request);},
  async download(userId,teamId,taskId,id,request,response,preview=false){const {service}=await scoped(userId,teamId,taskId);return service.download({userId,id,request,response,inlinePdf:preview});},
  async remove(userId,teamId,taskId,id){const {own}=await scoped(userId,teamId,taskId,true);return own(async db=>{const r=await db.query('update fortor.team_files set archived_at=now() where id=$1 and team_id=$2 and task_id=$3 and archived_at is null returning id',[recordId(id),teamId,taskId]);if(!r.rows.length)throw new HttpError(404,'PDF not found.');});}
 };
}
