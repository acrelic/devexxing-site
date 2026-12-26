import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomBytes} from 'node:crypto'
import {createStudio} from '../server.js'
test('A3CFCN end to end',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'studio-test-'))
 let server,url
 async function start(){
  server=createStudio(dir)
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  url='http://127.0.0.1:'+server.address().port
 }
 async function stop(){await new Promise(ok=>server.close(ok))}
 await start()
 t.after(async()=>{if(server.listening)await stop();rmSync(dir,{recursive:true,force:true})})
 const client=()=>{
  let cookie=''
  return async (op,data,expected=200,id='',origin=url)=>{
   const headers={cookie,origin,'x-studio':'A3CFCN','content-type':'application/json'}
   const result=await fetch(url+'/api/studio?op='+op+'&id='+id,{method:data?'POST':'GET',body:data?JSON.stringify(data):undefined,headers})
   if(result.headers.has('set-cookie')){
    const next=result.headers.get('set-cookie')
    assert.match(next,/HttpOnly/)
    cookie=next.split(';')[0]
   }
   assert.equal(result.status,expected,op+' status '+result.status)
   if(op==='preview'&&expected===200)return (await result.arrayBuffer()).byteLength
   return result.json()
  }
 }
 for(const p of ['/','/app','/app/']){
  const html=await (await fetch(url+p)).text()
  assert.match(html,/Roblox Thumbnail Studio/)
  assert.match(html,/id="generate"/)
  assert.doesNotMatch(html,/Inspiration|id="(?:examples|shuffle)"/)
  assert.doesNotMatch(html,/NO SLOP|DEVEXXING|audio\.js|ChatGPT/)
 }
 for(const p of ['/server.js','/studio/schema.sql','/data/studio.sqlite','/main.js','/api/games','/music.mp3','/audio.js','/embed.gif'])assert.equal((await fetch(url+p)).status,404)
 const js=await (await fetch(url+'/studio.js')).text()
 assert.doesNotMatch(js,/#examples|#shuffle|choose an example/)
 new Function(js)
 const manifest=JSON.parse(js.match(/const M=(\{[^\n]+\});/)[1])
 for(const p of Object.values(manifest))assert.equal((await fetch(url+p)).status,200,p)
 const a=client(),b=client(),pw=randomBytes(18).toString('base64')
 const artist={handle:'artist',password:pw}
 assert.ok((await a('me')).guest)
 await a('register',artist,403,'','https://other.invalid')
 await a('register',{...artist,password:'short'},400)
 await a('register',artist)
 assert.equal((await a('me')).account.plan,'free')
 await b('register',artist,409)
 await b('register',{handle:'other',password:pw})
 await a('checkout',{version:1,key:'creator',cadence:'year',id:'purchase001',amount:0})
 const count=await a('checkout',{version:2,key:'p100',cadence:'once',id:'purchase002'})
 assert.equal(count.account.bonus,100)
 assert.equal(count.account.receipts[1].amount,9600)
 assert.equal((await b('me')).account.receipts.length,0)
 const p={id:'scene125',seed:42,title:'Scene',prompt:'hello',full:'brief',look:'Vibrant',ratio:'16:9',kind:'Local remix',base:'ref50',logo:'',caption:'',selected:null,x:.5,y:.5,zoom:1,flip:false,light:90,strength:50,tint:'#ffffff',fx:'Glow',textColor:'#ffffff',textX:.5,textY:.3,textSize:12,logoX:.5,logoY:.5,logoScale:.5,layerShadow:true,fit:'Fill',preview:'data:image/webp;base64,UkI=',favor:false}
 const x=await a('save',p)
 await a('favorite',{id:p.id,revision:x.revision,favor:true})
 assert.equal((await a('open',null,200,p.id)).favor,true)
 assert.equal(await a('preview',null,200,p.id),2)
 assert.equal((await b('list')).items.length,0)
 await b('open',null,404,p.id)
 await b('preview',null,404,p.id)
 await b('remove',{id:p.id,revision:x.revision},409)
 await a('logout',{})
 await a('list',null,401)
 await a('login',{handle:'artist',password:pw+'wrong'},401)
 await a('login',artist)
 await stop();await start()
 assert.equal((await a('me')).account.bonus,100)
 assert.equal((await a('list')).items.length,1)
 const y=await a('save',{...p,title:'Refined',revision:x.revision})
 await a('save',{...p,revision:x.revision},409)
 await a('remove',{id:p.id,revision:y.revision})
 assert.equal((await a('list')).items.length,0)
})
