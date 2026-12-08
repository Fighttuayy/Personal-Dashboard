import pg from 'pg';
const connectionCodes=new Set(['ECONNABORTED','ECONNRESET','ECONNREFUSED','ETIMEDOUT','EPIPE','57P01','57P02','57P03','08000','08003','08006']);
export function createDatabasePool(connectionString,{Pool=pg.Pool,logger=console}={}){
 const pool=new Pool({connectionString,max:10,connectionTimeoutMillis:10000,idleTimeoutMillis:30000});
 // pg removes this failed idle client itself. A listener prevents EventEmitter
 // from turning a temporary socket failure into an uncaught process error.
 // Do not retry writes or log the error/client: they can contain credentials.
 pool.on('error',error=>{
  const code=connectionCodes.has(error?.code)?error.code:'DB_CONNECTION_ERROR';
  logger.warn('Database idle connection closed; the pool will reconnect on the next request.',{code});
 });
 return pool;
}
