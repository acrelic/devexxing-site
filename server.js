import http from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {createHash,randomBytes,randomUUID,scrypt,timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'
import {mkdirSync,readFileSync} from 'node:fs'
import {resolve,dirname,join} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {commerce,fromEnvironment} from './storefront/billing.mjs'
import {connection} from './storefront/connect.mjs'
import {webStudio} from './storefront/web-studio.mjs'
import {actionPath,limitFor,createGateway} from './storefront/pc-gateway.mjs'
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
async function bytes(req,limit=16384){
 let length=0,parts=[]
 for await(const b of req){length+=b.length;if(length>limit)throw Error('Request too large');parts.push(b)}
 return Buffer.concat(parts)
}
const readJson=async(req,limit)=>JSON.parse((await bytes(req,limit)).toString())
function createAssets(){
 const assets=new Map()
 const add=(name,type,contents)=>assets.set(name,{type,contents})
 const gallery=JSON.parse(read('storefront/portfolio.json'))
 const tiles=gallery.map(({file,alt},i)=>{
  if(!/^art-\d\d\.webp$/.test(file)||/[<>&"]/.test(alt))throw Error('Invalid project')
  add('/work/'+file,'image/webp',readFileSync(join(root,'public/work',file)))
  return '<button class="shot" aria-label="View '+alt+'"><img alt="'+alt+'" src="/work/'+file+'" width="960" height="540" loading="'+(i<3?'eager':'lazy')+'"></button>'
 }).join('\n')
 const html=read('public/index.html').replace('<!--gallery-->',tiles)
 for(const route of ['/','/index.html','/oauth/authorize'])add(route,'text/html; charset=utf-8',html)
 const studio=read('public/app/index.html')
 for(const route of ['/app','/app/','/app/index.html','/plans','/app/windows'])add(route,'text/html; charset=utf-8',studio)
 add('/app/online.js','text/javascript; charset=utf-8',read('public/app/online.js'))
 add('/app/gallery.js','text/javascript; charset=utf-8',read('public/app/gallery.js'))
 add('/app/plans.css','text/css; charset=utf-8',read('public/app/plans.css'))
 add('/app/studio.css','text/css; charset=utf-8',['studio/fonts.css','storefront/flight.css','public/app/studio.css'].map(read).join('\n'))
 add('/app/studio.js','text/javascript; charset=utf-8',read('public/app/studio.js'))
 add('/app/NOTICES.txt','text/plain; charset=utf-8',read('public/app/NOTICES.txt'))
 add('/app/A3CFCN-Connector.zip','application/zip',readFileSync(join(root,'public/app/A3CFCN-Connector.zip')))
 add('/showcase.css','text/css; charset=utf-8',['studio/fonts.css','storefront/flight.css','storefront/site.css'].map(read).join('\n'))
 add('/showcase.js','text/javascript; charset=utf-8',read('studio/animate.js').split('function revealCanvas')[0]+'\n'+read('storefront/site.js'))
 for(const name of ['avatar.png','share.webp','media/wordmark.webp','media/valley.webp','media/ambient.wav']){
  const type={png:'image/png',webp:'image/webp',wav:'audio/wav'}[name.split('.').pop()]
  add('/'+name,type,readFileSync(join(root,'public',name)))
 }
 return assets
}
export function createStudio(dataDir=process.env.DATA_DIR||join(root,'data'),config=fromEnvironment()){
 mkdirSync(dataDir,{recursive:true,mode:0o700})
 const db=new DatabaseSync(join(dataDir,'studio.sqlite'))
 db.exec(read('studio/schema.sql'))
 const assets=createAssets()
 const gateway=config.gateway || (process.env.A3CFCN_PC_MODE==='relay'?createGateway():null)
 const web=gateway?null:webStudio(db,dataDir,config.web)
 const billing=commerce(db,config)
 const link=connection(db,config,billing,limited)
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
  if(!safeLogin.test(handle))return reject('Use 3-24 letters, numbers or underscores for your username.')
  if(typeof data.password!=='string'||data.password.length<12||data.password.length>128)return reject('Use a password with 12-128 characters.')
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
 async function route(req,res,url,origin){
  const path=url.pathname,post=req.method==='POST',get=req.method==='GET'
  if(gateway){
   if(path==='/api/pc')return gateway.pc(req,res,bytes)
   const op=url.searchParams.get('op')
   if(path==='/api/web'||(path==='/api/studio'&&actionPath(op)===path)){
    if(actionPath(op)!==path||(op==='me'?!get:!post))return reject('Not found',404)
    if(post&&(req.headers.origin!==origin||req.headers['x-studio']!=='A3CFCN'||req.headers['content-type']!=='application/json'))return reject('Reload and try again.',403)
    const token=rawCookie(req)
    if(limited('request:'+req.socket.remoteAddress,1200))return reject('Try again shortly.',429)
    if(!token&&['generate','result','style','activate','code','detach'].includes(op))return reject('Please sign in.',401)
    let body=''
    if(post){
     try{body=(await bytes(req,limitFor(op))).toString();JSON.parse(body)}catch{return reject('Check the request size.')}
    }
    return gateway.send(op,token,body)
   }
  }
  if(post&&path==='/api/web'){
   if(req.headers.origin!==origin||req.headers['x-studio']!=='A3CFCN'||req.headers['content-type']!=='application/json')return reject('Reload and try again.',403)
   const who=session(req),op=url.searchParams.get('op')
   if(!who&&op!=='status')return reject('Please sign in.',401)
   if(limited('web:'+(who?.userId||req.socket.remoteAddress),who?300:150))return reject('Try again shortly.',429)
   if(['code','activate','generate'].includes(op)&&limited(op+':'+who.userId,10))return reject('Try again shortly.',429)
   let body
   try{body=await readJson(req,op==='generate'?4900000:3000)}catch{return reject('Check the request size.')}
   if(!body||typeof body!=='object')return reject('Invalid request.')
   return web(who,op,body)
  }
  if(get&&path.startsWith('/.well-known/'))return link.metadata(path)
  if(post&&path==='/stripe/webhook'){
   const raw=await bytes(req,1024*1024)
   return new Response(null,{status:await billing.receive(raw,req.headers['stripe-signature'])})
  }
  if(post&&['/oauth/register','/oauth/token','/oauth/revoke','/mcp'].includes(path)){
   if(limited('external:'+req.socket.remoteAddress,500))return reject('Please try later.',429)
   const type=req.headers['content-type']?.split(';')[0]
   if(path==='/oauth/register'||path==='/mcp'){
    if(type!=='application/json')return reject('JSON required',415)
    let obj
    try{obj=await readJson(req,32768)}catch{return reject('Malformed JSON')}
    if(path==='/mcp')return link.mcp(obj,req.headers.authorization)
    return link.register(obj)
   }
   if(type!=='application/x-www-form-urlencoded')return reject('Invalid format',415)
   const form=new URLSearchParams((await bytes(req)).toString()),p=Object.fromEntries(form)
   if(form.size!==Object.keys(p).length)return reject('Duplicate parameter')
   return path==='/oauth/token'?link.exchange(p):link.revoke(p)
  }
  if(path==='/mcp')return new Response(null,{status:405,headers:{Allow:'POST'}})
  if(!['/api/studio','/plugin.zip'].includes(path))return reject('Not found',404)
  const op=url.searchParams.get('op')
  if(post){
   if(req.headers.origin!==origin||req.headers['x-studio']!=='A3CFCN'||req.headers['content-type']!=='application/json')return reject('Reload and try again.',403)
   if(+req.headers['content-length']>16384)return reject('Request too large',413)
   if(path==='/api/studio'&&['login','register','logout'].includes(op))return authenticate(req,res,op,origin.startsWith('https:'))
  }
  const who=session(req)
  if(!who)return get&&op==='me'&&path==='/api/studio'?json(200,{guest:true,enabled:billing.enabled}):reject('Sign in to continue.',401)
  const id=who.userId
  if(limited('member:'+id,60))return reject('Please wait a minute.',429)
  if(get&&path==='/plugin.zip'){
   if(!await billing.entitled(id))return reject('Membership required.',403)
   return new Response(readFileSync(join(root,'storefront/A3CFCN.zip')),{headers:{'Content-Type':'application/zip','Content-Disposition':'attachment; filename="A3CFCN.zip"'}})
  }
  if(path!=='/api/studio')return reject('Not found',404)
  if((get&&op==='me')||(post&&op==='refresh')){
   if(post&&limited('refresh:'+id,8))return reject('Wait a minute before refreshing.',429)
   return json(200,{handle:who.handle,...await billing.status(id,post)})
  }
  if(!post)return reject('Not found',404)
  if(op==='checkout'||op==='portal'){
   if(limited('billing:'+id,8))return reject('Please wait a minute.',429)
   const result=await billing[op](id)
   return json(result.error?409:200,result)
  }
  if(op==='disconnect'){link.disconnect(id);return json(200,{ok:true})}
  if(op==='connect'){
   const data=await readJson(req,16384)
   if(!await billing.entitled(id))return reject('Membership required.',403)
   if(typeof data?.params!=='string'||typeof data?.allow!=='boolean')return reject('Invalid request.')
   return link.authorize(id,data.params,data.allow)
  }
  return reject('Unknown action.',404)
 }
 const app=http.createServer(async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data:; media-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'; object-src 'none'")
  res.setHeader('Cache-Control','private, no-store')
  try{
   const host=req.headers.host
   if(!host||!/^[a-z0-9.:[\]-]+$/i.test(host))return res.writeHead(400).end()
   const local=/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host)
   const origin=local?'http://'+host:config.origin
   const url=new URL(req.url,origin)
   if(url.origin!==origin)return res.writeHead(400).end()
   const asset=assets.get(url.pathname)
   if(asset&&['GET','HEAD'].includes(req.method)){
    if(url.pathname==='/plans'||url.pathname==='/app'||url.pathname.startsWith('/app/')){
     res.setHeader('X-Frame-Options','DENY')
     res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=(), payment=()')
     res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self' data:; connect-src http://127.0.0.1:49352; frame-ancestors 'none'; form-action 'none'; base-uri 'none'; object-src 'none'")
     if(url.pathname!=='/app/windows')res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'; object-src 'none'")
    }
    if(asset.type==='application/zip')res.setHeader('Content-Disposition','attachment; filename="A3CFCN-Connector.zip"')
    res.writeHead(200,{'Content-Type':asset.type,'Content-Length':Buffer.byteLength(asset.contents),'Cache-Control':asset.type.startsWith('text/')||asset.type==='application/zip'?'no-cache':'public, max-age=3600'})
    return res.end(req.method==='HEAD'?undefined:asset.contents)
   }
   const reply=await route(req,res,url,origin)
   const content=Buffer.from(await reply.arrayBuffer())
   res.writeHead(reply.status,Object.fromEntries(reply.headers));res.end(content)
  }catch{if(!res.headersSent)res.writeHead(503,{'Content-Type':'application/json'});res.end('{"error":"Service unavailable. Try again shortly."}')}
 })
 if(!gateway)app.studioAvailable=async()=>!!(await (await web(null,'status',{})).json()).available
 if(!gateway)app.performStudioAction=async({op,token,body})=>{
  const path=actionPath(op)
  if(!path||typeof body!=='string'||Buffer.byteLength(body)>limitFor(op)||typeof token!=='string'||(token&&!/^[a-f0-9]{64}$/.test(token)))throw Error('Invalid Studio action')
  const origin='https://devexxing.xyz'
  const req={method:op==='me'?'GET':'POST',headers:{origin,'x-studio':'A3CFCN','content-type':'application/json',cookie:'artist='+token},
    socket:{remoteAddress:'studio'},async *[Symbol.asyncIterator](){yield Buffer.from(body)}}
  let cookie=''
  const res={setHeader(k,v){if(k.toLowerCase()==='set-cookie')cookie=v}}
  const r=await route(req,res,new URL(path+'?op='+op,origin),origin)
  return {status:r.status,cookie,content:Buffer.from(await r.arrayBuffer())}
 }
 app.on('close',()=>{gateway?.close();db.close()})
 return app
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const port=Number(process.env.PORT||3000)
 createStudio().listen(port,process.env.HOST||'0.0.0.0',()=>console.log('A3CFCN ready on port '+port))
}
