import {HttpError,recordId,digest} from './security.mjs';

const columns='id,kind,title,body,filename,size,created_at,share_expires_at';
export function sendRepository(pool,repo){
 const own=(userId,work)=>repo.asUser(userId,work);
 async function item(userId,id){
  return own(userId,async db=>{
   const row=(await db.query('select * from fortor.send_items where id=$1 and archived_at is null',[recordId(id)])).rows[0];
   if(!row)throw new HttpError(404,'Item not found.');
   return row;
  });
 }
 return {
  item,
  list:userId=>own(userId,async db=>(await db.query('select '+columns+' from fortor.send_items where ready and archived_at is null order by created_at desc limit 1000')).rows),
  create:(userId,data)=>own(userId,async db=>{
   await db.query('select pg_advisory_xact_lock(hashtext($1))',[userId+':send']);
   const count=Number((await db.query('select count(*) from fortor.send_items where archived_at is null')).rows[0].count);
   if(count>=1000)throw new HttpError(409,'Your Send inbox is full. Remove older items first.');
   return (await db.query('insert into fortor.send_items(id,user_id,kind,title,body,filename,size,drive_id,ready) values($1,$2,$3,$4,$5,$6,$7,$8,$9) returning '+columns,
    [data.id,userId,data.kind,data.title||'',data.body||'',data.filename||'',data.size||0,data.driveId||null,data.kind==='text'])).rows[0];
  }),
  ready:(userId,id)=>own(userId,db=>db.query('update fortor.send_items set ready=true,upload_until=null where id=$1',[id])),
  claim:(userId,id)=>own(userId,async db=>(await db.query("update fortor.send_items set upload_until=now()+interval '15 minutes' where id=$1 and not ready and archived_at is null and (upload_until is null or upload_until<now()) returning id",[id])).rows.length>0),
  release:(userId,id)=>own(userId,db=>db.query('update fortor.send_items set upload_until=null where id=$1 and not ready',[id])),
  share:(userId,id,hash,hours)=>own(userId,async db=>{
   const row=(await db.query("update fortor.send_items set share_hash=$2,share_expires_at=case when $2::text is null then null else now()+($3::int * interval '1 hour') end where id=$1 and ready and archived_at is null returning share_expires_at",[recordId(id),hash,hours])).rows[0];
   if(!row)throw new HttpError(404,'Item not found.');
   return row;
  }),
  archive:(userId,id)=>own(userId,db=>db.query('update fortor.send_items set archived_at=now(),share_hash=null,share_expires_at=null where id=$1',[recordId(id)])),
  async shared(token){
   if(typeof token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(token))throw new HttpError(404,'This link has expired or was revoked.');
   const db=await pool.connect();
   try{
    await db.query('begin');
    await db.query('set local role fortor_send_reader');
    await db.query("select set_config('fortor.send_hash',$1,true)",[digest(token)]);
    const row=(await db.query('select * from fortor.send_items')).rows[0];
    await db.query('commit');
    if(!row)throw new HttpError(404,'This link has expired or was revoked.');
    return row;
   }catch(error){await db.query('rollback');throw error;}finally{db.release();}
  }
 };
}
