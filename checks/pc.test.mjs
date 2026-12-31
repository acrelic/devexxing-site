import test from 'node:test'
import assert from 'node:assert/strict'
import {generateKeyPairSync,randomBytes,sign} from 'node:crypto'
import {once} from 'node:events'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {createStudio} from '../server.js'
import {pcClient} from '../storefront/pc-client.mjs'
import {createGateway,signedBytes} from '../storefront/pc-gateway.mjs'

test('PC service authenticates only signed messages and keeps account data across restarts',{timeout:30000},async t=>{
 const dir=mkdtempSync(join(tmpdir(),'a3-pc-'))
 const {privateKey,publicKey}=generateKeyPairSync('ed25519')
 const gateway=createGateway(publicKey)
 const front=createStudio(join(dir,'front'),{origin:'https://devexxing.xyz',gateway})
 front.listen(0,'127.0.0.1')
 await once(front,'listening')
 const base='http://127.0.0.1:'+front.address().port
 let client,service,run
 const finish=async()=>{client?.stop();await run;service?.close()}
 t.after(async()=>{
  await finish();gateway.close();front.closeAllConnections()
  await new Promise(resolve=>front.close(resolve))
  rmSync(dir,{recursive:true,force:true})
 })
 const password=randomBytes(16).toString('hex')
 let cookie=''
 const credentials={handle:'studio_test',password}
 const post=(path,obj={},origin=base)=>fetch(base+path,{method:'POST',headers:{origin,'content-type':'application/json','x-studio':'A3CFCN',cookie},body:JSON.stringify(obj)})
 const status=async()=>await (await post('/api/web?op=status')).json()
 assert.equal((await status()).offline,true)
 assert.equal((await post('/api/studio?op=register',credentials)).status,503)
 assert.equal((await post('/api/web?op=status',{},'https://example.com')).status,403)
 assert.equal((await post('/api/web?op=generate')).status,401)
 assert.equal((await post('/api/web?op=invalid')).status,404)
 assert.equal((await post('/api/pc')).status,403)
 const meta=Buffer.from(JSON.stringify({action:'reply',nonce:randomBytes(16).toString('hex'),time:Date.now()})).toString('base64url')
 const proof=sign(null,signedBytes(meta,Buffer.alloc(0)),privateKey).toString('base64url')
 const pcPost=async(body='')=>(await fetch(base+'/api/pc',{method:'POST',headers:{'content-type':'application/octet-stream','x-pc-meta':meta,'x-pc-proof':proof},body})).status
 assert.equal(await pcPost('changed'),403)
 assert.equal(await pcPost(),410)
 assert.equal(await pcPost(),403)
 const start=async()=>{
  service=createStudio(join(dir,'pc'),{origin:'https://devexxing.xyz',enabled:false})
  const action=service.performStudioAction
  service.performStudioAction=task=>task.op==='style'?{content:Buffer.alloc(1240000,8),status:200}:action(task)
  client=pcClient(service,privateKey,base)
  run=client.run()
  for(let i=0;i<30;i++){await delay(25);if(!(await status()).offline)return}
  assert.fail('PC did not connect')
 }
 await start()
 const register=await post('/api/studio?op=register',credentials)
 assert.equal(register.status,200)
 const raw=register.headers.get('set-cookie')
 assert.ok(raw?.includes('HttpOnly')&&raw.includes('Secure'))
 cookie=raw.split(';')[0]
 assert.equal((await status()).user,credentials.handle)
 const code=await (await post('/api/web?op=code')).json()
 assert.ok(code.device.startsWith('A3C16-'))
 const style=await post('/api/web?op=style',{index:1})
 assert.equal(style.headers.get('content-type'),'image/webp')
 assert.equal((await style.arrayBuffer()).byteLength,1240000)
 assert.equal((await post('/api/web?op=activate',{key:'bad'})).status,400)
 assert.equal((await post('/api/web?op=generate')).status,403)
 await finish()
 await start()
 assert.ok((await status()).device===code.device)
 assert.equal((await post('/api/studio?op=logout')).status,200)
 assert.equal((await status()).user,'')
 assert.equal((await post('/api/studio?op=login',credentials)).status,200)
})
