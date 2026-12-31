import {createPublicKey,randomBytes,verify} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {offers} from './web-license.mjs'

// Only these Studio actions can cross the boundary. No remote URLs, file paths,
// executable commands or browser-supplied headers are passed through.
const web=new Set(['status','code','activate','detach','style','generate','result'])
const account=new Set(['me','refresh','register','login','logout'])
export function actionPath(op){
 if(web.has(op))return '/api/web'
 if(account.has(op))return '/api/studio'
}
export const limitFor=op=>op==='generate'?4900000:account.has(op)?4096:3000
export const signedBytes=(meta,body)=>Buffer.concat([Buffer.from('A3CFCN-PC-v1\n'+meta+'\n'),body])
const fail=(status,error)=>Response.json({error},{status})
const empty=()=>new Response(null,{status:204})
function offline(op){
 if(op==='status')return Response.json({offline:true,offers,available:false,active:false,user:'',device:'',plan:null})
 if(op==='me')return Response.json({guest:true,enabled:false})
 return fail(503,'Studio is temporarily offline. Try again when the host reconnects.')
}

export function createGateway(key=createPublicKey({format:'jwk',key:JSON.parse(readFileSync(new URL('pc-public.json',import.meta.url)))})){
 const nonces=new Map(),jobs=new Map(),waiters=new Set()
 let last=0,held=0,ready
 function authorized(req,body){
  try{
   const enc=req.headers['x-pc-meta'],sig=req.headers['x-pc-proof']
   if(!enc||enc.length>1000||!sig||sig.length!==86)return
   const data=JSON.parse(Buffer.from(enc,'base64url'))
   const now=Date.now()
   if(!Number.isSafeInteger(data.time)||Math.abs(data.time-now)>60000||typeof data.nonce!=='string'||
     !/^[a-f0-9]{32}$/.test(data.nonce)||nonces.has(data.nonce))return
   if(!verify(null,signedBytes(enc,body),key,Buffer.from(sig,'base64url')))return
   for(const [id,until] of nonces){if(until>now)break;nonces.delete(id)}
   if(nonces.size>=30000)return
   nonces.set(data.nonce,now+121000)
   return data
  }catch{return}
 }
 function dispatch(){
  for(const entry of jobs.values()){
   if(!waiters.size)break
   if(entry.assigned)continue
   entry.assigned=true
   const wake=waiters.values().next().value
   wake(Response.json(entry.task))
   entry.task=null
  }
 }
 async function pc(req,res,bytes){
  if(req.method!=='POST'||req.headers.origin||req.headers['content-type']!=='application/octet-stream'||!req.headers['x-pc-proof'])return fail(403,'Host only.')
  let chunk
  try{chunk=await bytes(req,512000)}catch{return fail(413,'Too large.')}
  const m=authorized(req,chunk)
  if(!m)return fail(403,'Invalid host proof.')
  if(m.action==='next'&&!chunk.length){
   if(waiters.size>=6)return fail(429,'Too many connections.')
   last=Date.now()
   ready=typeof m.available==='boolean'?m.available:undefined
   return new Promise(resolve=>{
    const wake=r=>{clearTimeout(timer);waiters.delete(wake);res.off('close',abort);if(!res.destroyed)last=Date.now();resolve(r)}
    const abort=()=>wake(empty())
    const timer=setTimeout(abort,12000)
    res.once('close',abort)
    waiters.add(wake)
    dispatch()
   })
  }
  if(m.action!=='reply')return fail(400,'Unknown operation.')
  last=Date.now()
  const job=jobs.get(m.id)
  if(!job||!job.assigned)return fail(410,'Request ended.')
  if(m.offset!==job.length||!Number.isInteger(m.status)||m.status<200||m.status>599||
    job.length+chunk.length>33000000||held+chunk.length>64000000)return fail(409,'Invalid response.')
  held+=chunk.length
  job.length+=chunk.length
  job.chunks.push(chunk)
  if(m.end===true){
   const headers={'Content-Type':job.op==='style'&&m.status===200?'image/webp':'application/json'}
   if(['login','register','logout'].includes(job.op)&&typeof m.cookie==='string'&&
       /^artist=(?:[a-f0-9]{64})?; Path=\/; HttpOnly; SameSite=Lax; Max-Age=(?:2592000|0); Secure$/.test(m.cookie)){
    headers['Set-Cookie']=m.cookie
   }
   job.done(new Response(Buffer.concat(job.chunks),{status:m.status,headers}))
  }
  return empty()
 }
 function send(op,token,body){
  if(Date.now()-last>9000&&!waiters.size)return offline(op)
  // The host includes the current credit gate with every signed poll. Guest
  // visitors can see the plan page immediately even on slow home connections.
  if(!token&&op==='status'&&ready!==undefined)
   return Response.json({offers,available:ready,active:false,user:'',device:'',plan:null})
  if(!token&&op==='me')return Response.json({guest:true,enabled:false})
  const size=Buffer.byteLength(body)
  if(jobs.size>=64||held+size>48000000)return fail(503,'Studio is busy. Please retry.')
  const id=randomBytes(16).toString('hex')
  return new Promise(resolve=>{
   const job={op,task:{op,token,body,id},assigned:false,chunks:[],length:0}
   const timer=setTimeout(()=>job.done(offline(op)),op==='result'?55000:22000)
   job.done=r=>{clearTimeout(timer);if(jobs.delete(id)){held-=size+job.length;resolve(r)}}
   held+=size
   jobs.set(id,job)
   dispatch()
  })
 }
 return {pc,send,close(){
  for(const wake of waiters)wake(empty())
  for(const job of jobs.values())job.done(offline(job.op))
 }}
}
