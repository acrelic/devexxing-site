import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {offers,license,plusMonths} from '../storefront/web-license.mjs'
import {webStudio} from '../storefront/web-studio.mjs'

test('USD prices, monthly allowances and end-of-month boundaries',()=>{
 assert.deepEqual(offers.map(x=>[x.cents,x.limit,x.months]),[[0,3,0],[1599,100,1],[15588,100,12],[7499,500,1],[77988,500,12]])
 for(const x of offers.slice(1))assert.ok(x.limit*6*x.months<x.cents/2)
 const jan=Date.UTC(2028,0,31,15,20)
 assert.equal(plusMonths(jan,1),Date.UTC(2028,1,29,15,20))
 assert.equal(plusMonths(jan,2),Date.UTC(2028,2,31,15,20))
 assert.equal(plusMonths(Date.UTC(2028,1,29),12),Date.UTC(2029,1,28))
})
test('Studio requires sign-in and private setup',async t=>{
 const db=new DatabaseSync(':memory:')
 t.after(()=>db.close())
 db.exec("CREATE TABLE users(id TEXT PRIMARY KEY);INSERT INTO users VALUES('one')")
 const serve=webStudio(db,'.',{budget:0,render:()=>assert.fail()})
 const user={userId:'one',handle:'artist'}
 const state=await (await serve(null,'status',{})).json()
 assert.equal(state.available,false)
 assert.equal((await serve(null,'code',{})).status,401)
 const data=await (await serve(user,'code',{})).json()
 assert.match(data.device,/^A3C16-/)
 assert.equal(data.privatePem,undefined)
 assert.equal((await serve(user,'activate',{key:'bogus'})).status,400)
 assert.equal((await serve(user,'generate',{})).status,403)
 assert.equal((await serve(user,'style',{index:1})).status,403)
})
const folder=process.env.TEST_A3_DATA
test('Owner-issued plans, account binding, date boundaries and metering with a simulated provider',{skip:!folder},async t=>{
 const a=JSON.parse(readFileSync(join(folder,'identity.json')))
 const keys=JSON.parse(readFileSync(join(folder,'keys.json')))
 for(const offer of offers){
  const k=keys[offer.key],p=license(k,a.device)
  assert.ok(p&&p.item===offer)
  assert.ok(!license(k,a.device+'z'))
  const first=plusMonths(p.issued,1)
  assert.equal(license(k,a.device,first-1).period,0)
  assert.equal(license(k,a.device,first).period,1)
  if(offer.months){
   assert.equal(license(k,a.device,p.until-1).expired,false)
   assert.equal(license(k,a.device,p.until).expired,true)
  }else assert.equal(license(k,a.device,first).limit,1)
 }
 assert.ok(!license(keys.Pro,a.device))
 const db=new DatabaseSync(':memory:')
 t.after(()=>db.close())
 db.exec("CREATE TABLE users(id TEXT PRIMARY KEY);INSERT INTO users VALUES('one'),('two')")
 const user={userId:'one',handle:'artist'}
 const pack=process.env.TEST_A3_PACK
 let failed=false,requests=0,body
 const render=async b=>{
  requests++;body=b
  if(failed)throw Error('Offline')
  return {data:[{b64_json:readFileSync(new URL('../public/avatar.png',import.meta.url)).toString('base64')}],usage:{input_tokens_details:{image_tokens:2000,text_tokens:1000},output_tokens:1078}}
 }
 const handle=webStudio(db,folder,{budget:50,pack,render})
 db.prepare('INSERT INTO web_profiles(owner,device,private_pem) VALUES(?,?,?)').run('one',a.device,a.privatePem)
 const send=(op,data={})=>handle(user,op,data)
 const status=async()=>await (await send('status')).json()
 const activate=key=>send('activate',{key:keys[key]})
 const other={userId:'two',handle:'bob'}
 await handle(other,'code',{})
 assert.equal((await handle(other,'activate',{key:keys['Web Pro Y']})).status,400)
 assert.equal((await activate('Web Free')).status,200)
 const draft={idea:'Bacon jumps for a giant egg',caption:'',style:'Original',ratio:'16:9',variation:0}
 const requestId='a'.repeat(32)
 const submit=(more={},id=requestId)=>send('generate',{requestId:id,draft:{...draft,...more}})
 assert.equal((await submit({ratio:'1:1'})).status,400)
 assert.equal((await activate('Web Pro Y')).status,200)
 assert.equal((await submit({style:'unavailable'})).status,400)
 assert.equal((await submit()).status,202)
 assert.equal((await submit()).status,409)
 assert.equal(requests,1)
 assert.equal(body.size,'1536x864')
 assert.equal(body.quality,'high')
 assert.ok(body.images.length>=2)
 const result=await (await send('result',{id:requestId})).json()
 assert.ok(result.png&&result.width&&result.height)
 assert.equal(result.plan.remaining,99)
 assert.equal((await handle(other,'result',{id:requestId})).status,404)
 assert.equal((await send('detach')).status,200)
 assert.equal((await activate('Web Pro Y')).status,200)
 assert.equal((await status()).plan.remaining,99)
 const capped=webStudio(db,folder,{budget:0.06,pack,render})
 const id='b'.repeat(32)
 assert.equal((await capped(user,'generate',{requestId:id,draft})).status,429)
 failed=true
 assert.equal((await submit({},id)).status,202)
 assert.equal((await send('result',{id})).status,502)
 assert.equal((await status()).plan.remaining,99)
 db.exec('UPDATE web_credits SET used=100 WHERE used=1')
 assert.equal((await submit({},'c'.repeat(32))).status,409)
 assert.equal(requests,2)
})
