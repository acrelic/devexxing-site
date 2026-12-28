import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes,createHash} from 'node:crypto'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {once} from 'node:events'
import Stripe from 'stripe'
import {createStudio} from '../server.js'

const origin='https://devexxing.xyz'
const redirect_uri='https://chatgpt.com/connector_platform_oauth_redirect'
const resource=origin+'/mcp'
const random=()=>randomBytes(32).toString('base64url')
async function fixture(t,enabled=true){
 const dir=mkdtempSync(join(tmpdir(),'a3cfcn-check-'))
 const price={id:'price_example',currency:'eur',unit_amount:1000,active:true,tax_behavior:'inclusive',recurring:{interval:'month',interval_count:1}}
 const state={artist:null,checkout:null,creates:0,subscriptions:[],tax:'active',regions:[{}]}
 const webhook=random()
 const stripe={
  webhooks:new Stripe('example').webhooks,
  customers:{create:async({metadata})=>{state.artist=metadata.artist;return {id:'cus_1'}}},
  prices:{retrieve:async()=>price},
  tax:{settings:{retrieve:async()=>({status:state.tax})},registrations:{list:async()=>({data:state.regions})}},
  subscriptions:{list:async()=>({data:state.subscriptions})},
  checkout:{sessions:{
   create:async (options,{idempotencyKey})=>{
    state.checkout=options;state.creates++
    assert.ok(idempotencyKey)
    return {id:'cs_1',url:'https://checkout.stripe.com/example'}
   },
   retrieve:async()=>({status:'open',customer:'cus_1',automatic_tax:{enabled:true},url:'https://checkout.stripe.com/example'})
  }},
  billingPortal:{sessions:{create:async data=>({url:'https://billing.stripe.com/'+data.customer})}}
 }
 const recipes={lighting:['LIGHT','CINEMA'],angles:['ICON','WIDE'],poses:['LADDER','SPRINT'],finish:['FINISH']}
 const app=createStudio(dir,{origin,enabled,price:price.id,webhook,stripe,recipes})
 app.listen(0,'127.0.0.1')
 await once(app,'listening')
 t.after(async()=>{await new Promise(resolve=>app.close(resolve));rmSync(dir,{recursive:true,force:true})})
 const base='http://127.0.0.1:'+app.address().port
 let cookie=''
 const send=(path,body,headers={})=>fetch(base+path,{method:body===undefined?'GET':'POST',headers:{origin:base,cookie,...headers},body})
 const post=(path,obj,headers={})=>send(path,JSON.stringify(obj),{'content-type':'application/json',...headers})
 const api=(op,obj={})=>post('/api/studio?op='+op,obj,{'x-studio':'A3CFCN'})
 const me=()=>send('/api/studio?op=me').then(r=>r.json())
 async function login(){
  const data={handle:'artist',password:random()}
  const r=await api('register',data)
  assert.equal(r.status,200)
  cookie=r.headers.get('set-cookie').split(';')[0]
  assert.match(r.headers.get('set-cookie'),/HttpOnly/)
  assert.equal((await me()).handle,data.handle)
 }
 async function publish(type='invoice.paid'){
  const payload=JSON.stringify({id:'evt_1',type,data:{object:{customer:'cus_1'}}})
  const signature=stripe.webhooks.generateTestHeaderString({payload,secret:webhook})
  return send('/stripe/webhook',payload,{'stripe-signature':signature})
 }
 async function paid(){
  await login()
  assert.equal((await api('checkout')).status,200)
  const sub={id:'sub_1',customer:'cus_1',metadata:state.checkout.subscription_data.metadata,status:'active',latest_invoice:{status:'paid',amount_paid:1000,currency:'eur'},items:{data:[{price,quantity:1,current_period_end:Math.floor(Date.now()/1000)+86400}]}}
  state.subscriptions=[sub]
  assert.equal((await publish()).status,200)
  return sub
 }
 async function call(access){
  const res=await post('/mcp',{jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'compose_thumbnail',arguments:{idea:'Ladder climb',style:'Cinematic',ratio:'16:9'}}},access?{authorization:'Bearer '+access}:{})
  return (await res.json()).result
 }
 const grant=form=>send('/oauth/token',new URLSearchParams(form),{'content-type':'application/x-www-form-urlencoded'})
 async function connect(){
  const {client_id}=await (await post('/oauth/register',{redirect_uris:[redirect_uri]})).json()
  const code_verifier=random()
  const code_challenge=createHash('sha256').update(code_verifier).digest('base64url')
  const params=String(new URLSearchParams({response_type:'code',client_id,redirect_uri,resource,state:'art',code_challenge,code_challenge_method:'S256',scope:'thumbnail.create'}))
  const approval=await (await api('connect',{allow:true,params})).json()
  const target=new URL(approval.url)
  assert.equal(target.origin+target.pathname,redirect_uri)
  assert.equal(target.searchParams.get('state'),'art')
  const form={client_id,redirect_uri,resource,code:target.searchParams.get('code'),code_verifier,grant_type:'authorization_code'}
  assert.equal((await grant({...form,code_verifier:random()})).status,400)
  const pair=await (await grant(form)).json()
  assert.ok(pair.access_token && pair.refresh_token)
  assert.equal((await grant(form)).status,400)
  return {...pair,client_id}
 }
 return {state,send,post,api,me,login,paid,publish,call,grant,connect,price}
}
test('Studio serves the Windows connector separately from membership and plugin downloads',async t=>{
 const f=await fixture(t,false)
 const home=await f.send('/')
 assert.doesNotMatch(home.headers.get('content-security-policy'),/49352/)
 for(const path of ['/app','/app/','/app/index.html','/plans','/app/windows']){
  const res=await f.send(path)
  assert.equal(res.status,200)
  const csp=res.headers.get('content-security-policy')
  if(path==='/app/windows')assert.match(csp,/connect-src http:\/\/127\.0\.0\.1:49352;/)
  else{assert.match(csp,/connect-src 'self';/);assert.doesNotMatch(csp,/49352/)}
  assert.equal(res.headers.get('x-frame-options'),'DENY')
  const html=await res.text()
  assert.match(html,/id="pairCode"/)
  assert.match(html,/id="offers"/)
  assert.match(html,/id="webKey"/)
  assert.match(html,/href="\/app\/A3CFCN-Connector.zip"/)
  assert.match(html,/href="\/app\/studio.css"/)
  assert.match(html,/src="\/app\/studio.js"/)
  assert.doesNotMatch(html,/class="shot"|netlify\.app/i)
 }
 const css=await (await f.send('/app/studio.css')).text()
 assert.match(css,/@font-face/)
 assert.match(css,/url\(\/media\/valley.webp\)/)
 const js=await (await f.send('/app/studio.js')).text()
 assert.match(js,/127\.0\.0\.1:49352/)
 assert.doesNotMatch(js,/chrome\.webview/)
 const zip=await f.send('/app/A3CFCN-Connector.zip')
 assert.equal(zip.headers.get('content-type'),'application/zip')
 assert.equal(zip.headers.get('content-disposition'),'attachment; filename="A3CFCN-Connector.zip"')
 const data=Buffer.from(await zip.arrayBuffer())
 assert.equal(data.readUInt32LE(0),0x04034b50)
 assert.equal(data.length,Number(zip.headers.get('content-length')))
 assert.ok(data.includes(Buffer.from('A3CFCN-Connector.exe')))
 for(const name of ['issuer.vault','A3CFCN-Keys.exe','server.js','Connector.cs']){
  assert.equal(data.includes(Buffer.from(name)),false)
  assert.equal((await f.send('/app/'+name)).status,404)
 }
})
test('Web keys are separate from subscriptions and the server protects private resources',async t=>{
 const f=await fixture(t,false)
 const api=(op,obj={},headers={})=>f.post('/api/web?op='+op,obj,{'x-studio':'A3CFCN',...headers})
 const state=await (await api('status')).json()
 assert.equal(state.offers.length,5)
 assert.equal(state.available,false)
 assert.equal((await api('code')).status,401)
 await f.login()
 assert.equal((await api('code',{}, {origin:'https://example.org'})).status,403)
 assert.equal((await api('status',{}, {'x-studio':''})).status,403)
 const profile=await (await api('code')).json()
 assert.equal(profile.user,'artist')
 assert.equal(profile.device.length,369)
 assert.equal(profile.plan,null)
 assert.equal((await api('activate',{key:'invalid',paid:true})).status,400)
 assert.equal((await api('generate',{paid:true,plan:'Pro'})).status,403)
 assert.equal(f.state.creates,0)
 for(const p of ['/.env.local','/data/private/collection.bin','/app/collection.bin','/storefront/web-license.mjs','/app/issuer.vault']){
  assert.equal((await f.send(p)).status,404)
 }
})
test('Public gallery is the selected set in order. Closed sales never grant access.',async t=>{
 const f=await fixture(t,false)
 const html=await (await f.send('/')).text()
 const paths=[...html.matchAll(/src="(\/work\/art-(\d+)\.webp)"/g)]
 assert.deepEqual(paths.map(x=>+x[2]),[2,3,4,16,17,27,28,32,39,41,42,43,44,48,49,50,51,52])
 assert.match(html,/href="\/app">Open Studio/)
 assert.match(html,/href="\/plans">Plans/)
 assert.match(await (await f.send('/showcase.js')).text(),/\u20ac10 <small>\/ month/)
 for(const [,path] of paths){
  const r=await f.send(path)
  assert.equal(r.headers.get('content-type'),'image/webp')
  assert.equal(Buffer.from(await r.arrayBuffer()).toString('ascii',8,12),'WEBP')
 }
 assert.equal((await f.send('/plugin.zip')).status,401)
 assert.equal((await f.send('/storefront/A3CFCN.zip')).status,404)
 assert.equal((await f.send('/storefront/portfolio.json')).status,404)
 assert.equal((await f.call()).isError,true)
 assert.equal((await f.me()).enabled,false)
 await f.login()
 assert.equal((await f.api('checkout')).status,409)
 assert.equal((await f.send('/plugin.zip')).status,403)
 assert.equal((await f.api('connect',{allow:true,params:''})).status,403)
 assert.equal((await f.post('/api/studio?op=checkout',{})).status,403)
 assert.equal(f.state.creates,0)
})
test('Checkout requires tax readiness, fixes price on the server and reuses an open session',async t=>{
 const f=await fixture(t)
 await f.login()
 f.state.tax='pending'
 assert.equal((await f.api('checkout')).status,409)
 f.state.tax='active';f.state.regions=[]
 assert.equal((await f.api('checkout')).status,409)
 f.state.regions=[{}];f.price.tax_behavior='exclusive'
 assert.equal((await f.api('checkout')).status,409)
 f.price.tax_behavior='inclusive'
 const r=await Promise.all([f.api('checkout',{price:'other'}),f.api('checkout')])
 assert.deepEqual(r.map(x=>x.status),[200,200])
 assert.equal(f.state.creates,1)
 assert.deepEqual(f.state.checkout.line_items,[{quantity:1,price:f.price.id}])
 assert.equal(f.state.checkout.automatic_tax.enabled,true)
 assert.equal(f.state.checkout.mode,'subscription')
 assert.equal(f.state.checkout.client_reference_id,f.state.artist)
 assert.equal((await f.send('/?checkout=complete')).status,200)
 assert.equal((await f.me()).active,false)
 assert.equal((await f.send('/stripe/webhook','{}',{'stripe-signature':'invalid'})).status,400)
 assert.equal((await f.send('/plugin.zip')).status,403)
})
test('Only a matching paid subscription grants a license. Ending the period revokes the link.',async t=>{
 const f=await fixture(t)
 const sub=await f.paid()
 const user=await f.me()
 assert.equal(user.active,true)
 assert.match(user.license,/^[0-9A-F]{8}$/)
 await f.publish()
 assert.equal((await f.me()).license,user.license)
 assert.equal((await f.api('checkout')).status,409)
 assert.equal((await (await f.api('portal')).json()).url,'https://billing.stripe.com/cus_1')
 assert.equal((await f.send('/plugin.zip')).status,200)
 sub.cancel_at_period_end=true
 await f.publish('customer.subscription.updated')
 assert.equal((await f.me()).ending,true)
 const link=await f.connect()
 sub.status='canceled'
 await f.publish('customer.subscription.deleted')
 assert.equal((await f.me()).active,false)
 assert.equal((await f.me()).linked,false)
 assert.equal((await f.call(link.access_token)).isError,true)
 assert.equal((await f.send('/plugin.zip')).status,403)
 sub.status='active';sub.latest_invoice.amount_paid=999
 await f.publish()
 assert.equal((await f.me()).active,false)
 sub.latest_invoice.amount_paid=1000;sub.metadata.artist='unrelated'
 await f.publish()
 assert.equal((await f.me()).active,false)
})
test('Copied connector cannot call the paid tool. Only one connection and one refresh token stay valid.',async t=>{
 const f=await fixture(t)
 await f.paid()
 assert.equal((await f.post('/oauth/register',{redirect_uris:['https://example.com/']})).status,400)
 const first=await f.connect()
 const r=await f.call(first.access_token)
 assert.match(r.content[0].text,/CINEMA.*WIDE.*LADDER.*FINISH/)
 const second=await f.connect()
 assert.equal((await f.call(first.access_token)).isError,true)
 const data={grant_type:'refresh_token',client_id:second.client_id,refresh_token:second.refresh_token,resource}
 const next=await (await f.grant(data)).json()
 assert.equal((await f.grant(data)).status,400)
 assert.equal((await f.call(second.access_token)).isError,true)
 assert.match((await f.call(next.access_token)).content[0].text,/LADDER/)
 await f.api('disconnect')
 assert.equal((await f.call(next.access_token)).isError,true)
 assert.equal((await f.grant({...data,refresh_token:next.refresh_token})).status,400)
})
