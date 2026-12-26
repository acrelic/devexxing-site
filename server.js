import http from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {createHash,randomBytes,randomUUID,scrypt,timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'
import {mkdirSync,readFileSync,readdirSync} from 'node:fs'
import {resolve,dirname,join} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {serve} from './studio/service.mjs'
import {membership,avatars} from './studio/catalog.mjs'

const root=dirname(fileURLToPath(import.meta.url))
const read=name=>readFileSync(join(root,name),'utf8').replace(/^\uFEFF/,'')
const hash=token=>createHash('sha256').update(token).digest('hex')
const derive=promisify(scrypt)
const sessionAge=30*24*3600
const json=(status,data)=>Response.json(data,{status})
const reject=(message,status=400)=>json(status,{error:message})
const rawCookie=req=>req.headers.cookie?.match(/(?:^|;\s*)artist=([0-9a-f]{64})(?:;|$)/)?.[1]||''
const nonce=()=>randomBytes(32).toString('hex')
const safeLogin=/^[a-z0-9_]{3,24}$/
const ttl=60000
const maxRequest=12*1024*1024
const readJson=async(req,limit)=>{
 let size=0,buf=[]
 for await (const chunk of req){size+=chunk.length;if(size>limit)throw Error('limit');buf.push(chunk)}
 return JSON.parse(Buffer.concat(buf).toString('utf8'))
}
function createAssets(){
 const assets=new Map()
 const add=(name,type,contents)=>assets.set(name,{type,contents})
 const code=['assets.js','catalog.mjs','icons.js','themes.js','engine.js','app.js','editor.js','animate.js','data.js','plans.js','account.js','start.js']
 const js=code.map(f=>read('studio/'+f)).join('\n;\n').replace(/^export /gm,'')
 add('/studio.js','text/javascript; charset=utf-8','(()=>{\n"use strict";\n'+js+'\n})();')
 add('/studio.css','text/css; charset=utf-8',['fonts.css','main.css','plans.css','login.css'].map(f=>read('studio/'+f)).join('\n'))
 const html=read('public/index.html')
 for(const route of ['/','/app','/app/','/index.html'])add(route,'text/html; charset=utf-8',html)
 for(const name of ['avatar.png','share.webp',...readdirSync(join(root,'public/media')).map(f=>'media/'+f)]){
  const type={png:'image/png',webp:'image/webp',wav:'audio/wav'}[name.split('.').pop()]
  if(type)add('/'+name,type,readFileSync(join(root,'public',name)))
 }
 return assets
}
function storage(db){
 db.exec(read('studio/schema.sql'))
 const DB={prepare(sql){const stmt=db.prepare(sql);return {bind(...args){return {first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args)}),run:()=>({meta:stmt.run(...args)})}}}}}
 const insert=db.prepare('INSERT INTO blobs (id, data, mime) VALUES(?,?,?)')
 const lookup=db.prepare('SELECT data,mime FROM blobs WHERE id=?')
 const remove=db.prepare('DELETE FROM blobs WHERE id=?')
 const BUCKET={
  async put(id,data,options){insert.run(id,data,options?.httpMetadata?.contentType||'application/json')},
  async get(id){const row=lookup.get(id);if(row)return {body:row.data,json:()=>JSON.parse(row.data),httpMetadata:{contentType:row.mime}}},
  async delete(ids){for(const id of ids)remove.run(id)}
 }
 return {DB,BUCKET}
}
export function createStudio(dataDir=process.env.DATA_DIR||join(root,'data')){
 mkdirSync(dataDir,{recursive:true,mode:0o700})
 const db=new DatabaseSync(join(dataDir,'studio.sqlite'))
 const env=storage(db),assets=createAssets()
 const limits=new Map()
 function limited(key,max){
  const now=Date.now()
  if(limits.size>5000)for(const [k,v] of limits)if(v.until<=now)limits.delete(k)
  if(limits.size>10000)return true
  let row=limits.get(key)
  if(!row||row.until<=now){row={count:0,until:now+ttl};limits.set(key,row)}
  return ++row.count>max
 }
 let active=0
 function session(req){
  const key=rawCookie(req);if(!key)return null
  return db.prepare('SELECT users.id AS userId,users.handle AS handle FROM sessions JOIN users ON sessions.owner=users.id WHERE sessions.key=? AND sessions.expiry>?').get(hash(key),Date.now())
 }
 async function authenticate(req,res,op,secure){
  const cookie=(value,age)=>res.setHeader('Set-Cookie','artist='+value+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+age+(secure?'; Secure':''))
  const clear=()=>db.prepare('DELETE FROM sessions WHERE key=?').run(hash(rawCookie(req)))
  if(op==='logout'){clear();cookie('',0);return json(200,{ok:true})}
  if(limited('client:'+req.socket.remoteAddress,40)||active>=4)return reject('Too many requests. Try again shortly.',429)
  let data
  try{data=await readJson(req,4096)}catch{return reject('Check your account details.')}
  const handle=typeof data?.handle==='string'?data.handle.trim().toLowerCase():''
  if(!safeLogin.test(handle))return reject('Use 3–24 letters, numbers or underscores for your username.')
  if(typeof data.password!=='string'||data.password.length<12||data.password.length>128)return reject('Use a password with 12–128 characters.')
  if(limited('handle:'+handle,10))return reject('Try again in a minute.',429)
  const registration=op==='register'
  const account=db.prepare('SELECT id,salt,digest FROM users WHERE handle=?').get(handle)
  const salt=registration||!account?nonce():account.salt
  if(active>=4)return reject('Try again shortly.',429)
  active++
  let digest
  try{digest=await derive(data.password,salt,64,{N:32768,r:8,p:3,maxmem:64*1024*1024})}finally{active--}
  let id=account?.id
  if(registration){
   const state=membership(handle,false)
   if(avatars.includes(data.avatar))state.avatar=data.avatar
   id=randomUUID()
   db.exec('BEGIN IMMEDIATE')
   try{
    if(!db.prepare('INSERT OR IGNORE INTO users (id,handle,salt,digest) VALUES(?,?,?,?)').run(id,handle,salt,digest).changes){
     db.exec('ROLLBACK');return reject('That username is taken. Sign in or choose another.',409)
    }
    db.prepare('INSERT INTO members(owner,state) VALUES(?,?)').run(id,JSON.stringify(state))
    db.exec('COMMIT')
   }catch(e){db.exec('ROLLBACK');throw e}
  }else if(!account||!timingSafeEqual(digest,account.digest))return reject('The username or password is incorrect.',401)
  const token=nonce()
  clear()
  db.prepare('DELETE FROM sessions WHERE expiry<=?').run(Date.now())
  db.prepare('INSERT INTO sessions(key,owner,expiry) VALUES (?,?,?)').run(hash(token),id,Date.now()+sessionAge*1000)
  cookie(token,sessionAge)
  return json(200,{ok:true})
 }
 async function api(req,res,url,origin){
  const op=url.searchParams.get('op'),post=req.method==='POST'
  if(post){
   if(req.headers.origin!==origin||req.headers['x-studio']!=='A3CFCN'||req.headers['content-type']!=='application/json')return reject('Refresh the studio and try again.',403)
   if(+req.headers['content-length']>maxRequest)return reject('Image too large.',413)
   if(['login','register','logout'].includes(op))return authenticate(req,res,op,origin.startsWith('https:'))
  }
  const who=session(req)
  if(!who)return !post&&op==='me'?json(200,{guest:true}):reject('Please sign in again.',401)
  if(limited(who.userId,post?100:350))return reject('Too many requests. Please wait a minute.',429)
  if(!['me','list','preview','open','profile','checkout','cancel','resume','favorite','remove','save'].includes(op))return reject('Unknown action.',404)
  const opts={method:req.method,headers:req.headers}
  if(post){opts.body=req;opts.duplex='half'}
  return serve(new Request(url,opts),env,who)
 }
 const app=http.createServer(async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Referrer-Policy','same-origin')
  res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; media-src 'self' data:; frame-ancestors 'none'; form-action 'self'; base-uri 'none'; object-src 'none'")
  res.setHeader('Cache-Control','private, no-store')
  try{
   if(!req.headers.host||!/^[a-z0-9.:[\]-]+$/i.test(req.headers.host))return res.writeHead(400).end()
   const local=/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(req.headers.host)
   const origin=process.env.PUBLIC_ORIGIN?new URL(process.env.PUBLIC_ORIGIN).origin:(local?'http://':'https://')+req.headers.host
   const url=new URL(req.url,origin)
   if(url.origin!==origin)return res.writeHead(400).end()
   const asset=assets.get(url.pathname)
   if(asset&&['GET','HEAD'].includes(req.method)){
    const headers={'Content-Type':asset.type,'Content-Length':Buffer.byteLength(asset.contents)}
    headers['Cache-Control']=asset.type.startsWith('text/')?'no-cache':'public, max-age=3600'
    res.writeHead(200,headers);return res.end(req.method==='HEAD'?undefined:asset.contents)
   }
   if(url.pathname!=='/api/studio')return res.writeHead(404).end('Not found')
   if(!['GET','POST'].includes(req.method))return res.writeHead(405).end()
   const reply=await api(req,res,url,origin)
   const content=Buffer.from(await reply.arrayBuffer())
   res.writeHead(reply.status,Object.fromEntries(reply.headers));res.end(content)
  }catch{if(!res.headersSent)res.writeHead(500,{'Content-Type':'application/json'});res.end('{"error":"Could not sync. Try again."}')}
 })
 app.on('close',()=>db.close())
 return app
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const port=Number(process.env.PORT||3000)
 createStudio().listen(port,process.env.HOST||'0.0.0.0',()=>console.log('A3CFCN ready on port '+port))
}
