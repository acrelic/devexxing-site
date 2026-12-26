import {DatabaseSync} from 'node:sqlite'
import {mkdirSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import pg from 'pg'

const schema=readFileSync(new URL('../studio/schema.sql',import.meta.url),'utf8')+'\n'+`CREATE TABLE IF NOT EXISTS paid_accounts(owner TEXT PRIMARY KEY REFERENCES users(id),customer TEXT UNIQUE,sub TEXT UNIQUE,license TEXT UNIQUE,paid_until INTEGER DEFAULT 0,checked INTEGER DEFAULT 0,ending INTEGER DEFAULT 0,checkout_id TEXT,checkout_nonce TEXT);
CREATE TABLE IF NOT EXISTS grants(code TEXT PRIMARY KEY,owner TEXT NOT NULL,client TEXT NOT NULL,challenge TEXT NOT NULL,expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS links(owner TEXT PRIMARY KEY,client TEXT NOT NULL,access TEXT UNIQUE,expires INTEGER,refresh TEXT UNIQUE,refresh_until INTEGER);`

function localStore(dir){
 mkdirSync(dir,{recursive:true,mode:0o700})
 const db=new DatabaseSync(join(dir,'studio.sqlite'))
 db.exec(schema)
 const one=(sql,...args)=>db.prepare(sql).get(...args)
 const change=(sql,...args)=>db.prepare(sql).run(...args).changes
 const register=(id,handle,salt,digest,state)=>{
  db.exec('BEGIN IMMEDIATE')
  try{
   const created=change(insertUser,id,handle,salt,digest)
   if(created)change(insertMember,id,state)
   db.exec('COMMIT')
   return !!created
  }catch(e){db.exec('ROLLBACK');throw e}
 }
 return {one,change,register,close:()=>db.close()}
}

const insertUser='INSERT INTO users (id,handle,salt,digest) VALUES(?,?,?,?) ON CONFLICT DO NOTHING'
const insertMember='INSERT INTO members(owner,state) VALUES(?,?)'

// Only these static queries use ? placeholders. All values are bound separately.
function bind(sql){
 let i=0
 return sql.replace(/\?/g,()=>'$'+(++i))
}
export async function postgresStore(pool){
 const ddl=schema.replace(/^PRAGMA[^\n]*/gm,'').replace(/\bBLOB\b/g,'BYTEA').replace(/\bINTEGER\b/g,'BIGINT')
 await pool.query(ddl)
 const one=async(sql,...args)=>{
  const {rows}=await pool.query(bind(sql),args)
  const row=rows[0]
  if(row)for(const col of ['paid_until','checked','ending'])if(row[col]!=null)row[col]=Number(row[col])
  return row
 }
 const change=async(sql,...args)=>(await pool.query(bind(sql),args)).rowCount
 // Create both records atomically. Duplicate handles insert neither.
 const register=async(id,handle,salt,digest,state)=>{
  const sql='WITH added AS ('+bind(insertUser)+' RETURNING id) INSERT INTO members(owner,state) SELECT id,$5 FROM added RETURNING owner'
  const {rows}=await pool.query(sql,[id,handle,salt,digest,state])
  return rows.length===1
 }
 return {one,change,register,close:()=>pool.end()}
}

export async function openStore(dir,connectionString){
 if(!connectionString)return localStore(dir)
 // Never fall back to a blank local database on a connection failure.
 let url
 try{url=new URL(connectionString)}catch{throw Error('Invalid database URL')}
 if(!['postgresql:','postgres:'].includes(url.protocol))throw Error('PostgreSQL connection required')
 for(const name of ['ssl','sslcert','sslkey','sslrootcert','sslmode'])url.searchParams.delete(name)
 const pool=new pg.Pool({connectionString:url.href,ssl:{rejectUnauthorized:true},max:5,connectionTimeoutMillis:10000})
 pool.on('error',()=>console.error('Database connection interrupted'))
 try{return await postgresStore(pool)}
 catch{await pool.end();throw Error('Could not initialize membership storage')}
}
