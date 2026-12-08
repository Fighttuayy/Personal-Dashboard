import test from 'node:test';import assert from 'node:assert/strict';import {EventEmitter} from 'node:events';import pg from 'pg';import {createDatabasePool} from '../server/database.mjs';
test('a broken idle PostgreSQL connection is removed without crashing, then replaced on the next query',async()=>{
 const clients=[],logs=[];
 class SimulatedClient extends EventEmitter{
  constructor(){super();this.id=clients.length+1;this._queryable=true;this._ending=false;clients.push(this);}
  connect(callback){queueMicrotask(()=>callback(null));}
  query(_text,values,callback){if(typeof values==='function')callback=values;queueMicrotask(()=>callback(null,{rows:[{connection:this.id}]}));}
  end(){this._ending=true;this.emit('end');}
  ref(){}unref(){}
 }
 class TestPool extends pg.Pool{constructor(options){super({...options,Client:SimulatedClient});}}
 const pool=createDatabasePool('postgres://private-credential@example.invalid/db',{Pool:TestPool,logger:{warn:(...args)=>logs.push(args)}});
 try{
  assert.equal((await pool.query('select 1')).rows[0].connection,1);assert.equal(pool.idleCount,1);
  const error=Object.assign(Error('Private query / secret connection string'),{code:'ECONNABORTED',client:{password:'PRIVATE_PASSWORD'}});
  assert.doesNotThrow(()=>clients[0].emit('error',error));assert.equal(pool.totalCount,0);assert.equal(logs.length,1);assert.equal(logs[0][1].code,'ECONNABORTED');assert(!JSON.stringify(logs).includes('PRIVATE_PASSWORD'));assert(!JSON.stringify(logs).includes('Private query'));assert(!JSON.stringify(logs).includes('private-credential'));
  assert.equal((await pool.query('select 1')).rows[0].connection,2);assert.equal(pool.idleCount,1);
  assert.doesNotThrow(()=>clients[1].emit('error',Object.assign(Error('sensitive error'),{code:'UNEXPECTED_SECRET_VALUE'})));assert.equal(logs[1][1].code,'DB_CONNECTION_ERROR');assert(!JSON.stringify(logs).includes('UNEXPECTED_SECRET_VALUE'));
  assert.equal((await pool.query('select 1')).rows[0].connection,3);
 }finally{await pool.end();}
});
