import {randomBytes,sign} from 'node:crypto'
import {setTimeout as delay} from 'node:timers/promises'
import {signedBytes} from './pc-gateway.mjs'

// The PC initiates every connection. It can only perform the Studio actions
// recognized by the local app. A job never controls the request URL.
export function pcClient(app,key,base='https://devexxing.xyz',notify=()=>{}){
 if(base!=='https://devexxing.xyz'&&!/^http:\/\/127\.0\.0\.1:\d+$/.test(base))throw Error('Invalid Studio origin')
 const controller=new AbortController(),pending=new Set()
 const url=base+'/api/pc'
 async function post(fields,body=Buffer.alloc(0)){
  const meta=Buffer.from(JSON.stringify({...fields,time:Date.now(),nonce:randomBytes(16).toString('hex')})).toString('base64url')
  const proof=sign(null,signedBytes(meta,body),key).toString('base64url')
  const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(24000)])
  const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/octet-stream',
    'X-PC-Meta':meta,'X-PC-Proof':proof},body,signal,redirect:'error',cache:'no-store'})
  if(!r.ok){await r.body?.cancel();throw Error('HTTP '+r.status)}
  return r
 }
 async function dispatch(task){
  if(!task||typeof task.id!=='string'||!/^[a-f0-9]{32}$/.test(task.id))throw Error('Invalid task')
  let reply
  try{reply=await app.performStudioAction(task)}
  catch{reply={status:503,content:Buffer.from('{"error":"Studio could not process this request. Please try again."}')}}
  const {status,content,cookie}=reply
  if(task.op==='generate'&&status===202)notify('Thumbnail request accepted.')
  const chunkSize=480000
  for(let offset=0;offset<Math.max(1,content.length);offset+=chunkSize){
   const chunk=content.subarray(offset,offset+chunkSize)
   const end=offset+chunk.length===content.length
   const r=await post({action:'reply',id:task.id,status,offset,end,cookie:end?cookie:undefined},chunk)
   await r.body?.cancel()
  }
 }
 let online=false
 async function receive(){
  let retry=1000,connected=false
  while(!controller.signal.aborted){
   try{
    if(pending.size>=10)await Promise.race(pending)
    if(controller.signal.aborted)break
    const r=await post({action:'next',available:await app.studioAvailable()})
    if(!online)notify('Connected to Studio.')
    online=true
    connected=true
    retry=1000
    if(r.status===204)continue
    if(!r.headers.get('content-type')?.startsWith('application/json'))throw Error('Invalid reply')
    const task=await r.json()
    const active=dispatch(task).catch(()=>{if(!controller.signal.aborted)notify('A response could not be delivered.')}).finally(()=>pending.delete(active))
    pending.add(active)
   }catch(e){
    if(controller.signal.aborted)break
    if(connected||retry===1000)notify('Reconnecting to Studio'+(/^HTTP \d{3}$/.test(e.message)?' ('+e.message+')':'')+'.')
    online=false
    connected=false
    await delay(retry,undefined,{signal:controller.signal}).catch(()=>{})
    retry=Math.min(15000,retry*2)
   }
  }
 }
 async function run(){
  // Stagger receive slots so renewing a long poll does not leave a gap.
  await Promise.all([0,3000,6000].map(async ms=>{
   if(ms)await delay(ms,undefined,{signal:controller.signal}).catch(()=>{})
   if(!controller.signal.aborted)await receive()
  }))
  await Promise.allSettled([...pending])
 }
 return {run,stop:()=>controller.abort()}
}
