import Stripe from 'stripe'
import {randomUUID,randomBytes} from 'node:crypto'

export function commerce(db,config){
 const {stripe,webhook,recipes}=config
 const configured=!!(stripe && webhook && recipes && config.price)
 const enabled=!!(configured && config.enabled)
 const modeOK=obj=>config.live===undefined||obj?.livemode===config.live
 const matchesPrice=p=>p?.id===config.price&&modeOK(p)&&p.unit_amount===1000&&p.currency==='eur'&&p.tax_behavior==='inclusive'&&p.recurring?.interval==='month'&&p.recurring?.interval_count===1
 const row=async id=>await db.one('SELECT * FROM paid_accounts WHERE owner=?',id)
 const inFlight=new Map()
 async function serial(id,fn){
  const next=(inFlight.get(id)||Promise.resolve()).catch(()=>{}).then(fn)
  inFlight.set(id,next)
  try{return await next}finally{if(inFlight.get(id)===next)inFlight.delete(id)}
 }
 const valid=r=>!!(r?.license && r.paid_until>Date.now())
 const update=async id=>{
  const r=await row(id)
  if(!stripe||!r?.customer)return r
  // Only current Stripe state can grant access. Re-delivery order of events doesn't matter.
  const subs=await stripe.subscriptions.list({customer:r.customer,status:'all',limit:100,expand:['data.latest_invoice']})
  let found,interrupted=false
  for(const s of subs.data){
   const item=s.items?.data[0], price=item?.price, bill=s.latest_invoice
   if(!modeOK(s)||s.customer!==r.customer||s.metadata?.artist!==id||s.metadata?.product!=='a3cfcn-v1')continue
   if(['incomplete','unpaid','trialing','past_due','paused','active'].includes(s.status))interrupted=true
   if(s.status==='active'&&bill?.status==='paid'&&modeOK(bill)&&bill.amount_paid>=1000&&bill.currency==='eur'&&s.items.data.length===1&&item.quantity===1&&matchesPrice(price)&&item.current_period_end*1000>Date.now()){
    found=s;break
   }
  }
  if(!found || found.id!==r.sub){
   await db.change('DELETE FROM links WHERE owner=?',id)
   await db.change('DELETE FROM grants WHERE owner=?',id)
  }
  const key=found?(r.sub===found.id&&r.license||'A3-'+randomBytes(16).toString('hex').toUpperCase()):null
  await db.change('UPDATE paid_accounts SET sub=?,license=?,paid_until=?,checked=?,ending=? WHERE owner=?',
   found?.id||null,key,found?found.items.data[0].current_period_end*1000:0,Date.now(),Number(!!(found?.cancel_at_period_end||found?.cancel_at)),id)
  return {...await row(id),interrupted}
 }
 async function entitled(id,force=false){
  // Pausing sales must leave existing paid memberships and billing access intact.
  if(!configured)return null
  let r=await row(id)
  if(!r?.customer)return null
  if(force||Date.now()-r.checked>60000||r.license&&!valid(r))r=await serial(id,()=>update(id))
  return valid(r)?r:null
 }
 async function status(id,refresh){
  if(!id)return {enabled}
  const license=await entitled(id,refresh)
  const linked=!!await db.one('SELECT 1 FROM links WHERE owner=? AND refresh_until>?',id,Date.now())
  const r=await row(id)
  return {enabled,active:!!license,portal:!!(stripe&&r?.customer),linked,license:license?.license?.slice(-8),until:license?.paid_until,ending:!!license?.ending}
 }
 async function portal(id){
  const customer=(await row(id))?.customer
  if(!customer||!stripe)return {error:'Billing is unavailable for this account.'}
  const session=await stripe.billingPortal.sessions.create({customer,return_url:config.origin+'/?account=1'})
  return {url:session.url}
 }
 async function checkout(id){
  if(!enabled)return {error:'Subscriptions are not open yet.'}
  return serial(id,async()=>{
   await db.change('INSERT INTO paid_accounts(owner) VALUES(?) ON CONFLICT DO NOTHING',id)
   let r=await row(id)
   const price=await stripe.prices.retrieve(config.price,{expand:['product']})
   if(!price.active||!matchesPrice(price)||config.live&&(!price.product?.active||!price.product?.tax_code))return {error:'Membership price unavailable.'}
   const [tax,regions]=await Promise.all([stripe.tax.settings.retrieve(),stripe.tax.registrations.list({status:'active',limit:1})])
   if(tax.status!=='active'||!regions.data.length)return {error:'Checkout is waiting for tax setup.'}
   if(!r.customer){
    const customer=await stripe.customers.create({metadata:{artist:id}},{idempotencyKey:'artist-'+id})
    await db.change('UPDATE paid_accounts SET customer=? WHERE owner=?',customer.id,id)
   }
   r=await update(id)
   if(valid(r)||r.interrupted)return {error:'You already have a subscription or pending payment. Check billing.'}
   if(r.checkout_id){
    const last=await stripe.checkout.sessions.retrieve(r.checkout_id,{expand:['line_items']})
    const lines=last.line_items?.data
    if(last.status==='open'&&modeOK(last)&&last.url&&last.customer===r.customer&&last.automatic_tax?.enabled===true&&lines?.length===1&&lines[0].quantity===1&&lines[0].price?.id===config.price)return {url:last.url}
    if(last.status==='open')return {error:'Please wait for the pending session to expire.'}
    if(last.status==='complete'&&last.payment_status!=='paid'&&last.created*1000>Date.now()-3600000)return {error:'Payment is processing. Try again later.'}
   }
   const key=r.checkout_nonce||randomUUID()
   await db.change('UPDATE paid_accounts SET checkout_nonce=? WHERE owner=?',key,id)
   const result=await stripe.checkout.sessions.create({
    mode:'subscription',customer:r.customer,client_reference_id:id,adaptive_pricing:{enabled:false},
    integration_identifier:'a3cfcn_'+key.replaceAll('-','').slice(0,8).replace(/[0-9]/g,n=>String.fromCharCode(103+Number(n))),
    automatic_tax:{enabled:true},customer_update:{address:'auto'},billing_address_collection:'required',
    line_items:[{quantity:1,price:config.price}],
    subscription_data:{metadata:{artist:id,product:'a3cfcn-v1'}},
    success_url:config.origin+'/?checkout=complete',cancel_url:config.origin+'/?checkout=cancelled'
   },{idempotencyKey:key})
   if(!modeOK(result)||!result.url)return {error:'Checkout is unavailable.'}
   await db.change('UPDATE paid_accounts SET checkout_id=?,checkout_nonce=NULL WHERE owner=?',result.id,id)
   return {url:result.url}
  })
 }
 async function receive(buffer,signature){
  if(!webhook||!stripe)return 503
  let event
  try{event=stripe.webhooks.constructEvent(buffer,signature,webhook)}catch{return 400}
  if(!modeOK(event))return 400
  if(!/^(customer\.subscription\.|invoice\.|checkout\.session\.)/.test(event.type))return 200
  const customer=event.data.object.customer
  if(event.type.startsWith('checkout.session.')&&event.data.object.payment_status!=='paid')return 200
  if(typeof customer!=='string')return 200
  const r=await db.one('SELECT owner FROM paid_accounts WHERE customer=?',customer)
  if(r)await serial(r.owner,()=>update(r.owner))
  return 200
 }
 return {status,checkout,portal,receive,entitled,enabled}
}
export function fromEnvironment(env=process.env){
 let recipes
 try{
  const o=JSON.parse(env.A3CFCN_PRESETS||'null')
  if(['lighting','angles','poses','finish'].every(k=>Array.isArray(o?.[k])&&o[k].length>=3&&o[k].every(t=>typeof t==='string'&&t.length>10&&t.length<1000)))recipes=o
 }catch{}
 const site=new URL(env.PUBLIC_ORIGIN||'https://devexxing.xyz')
 const key=env.STRIPE_SECRET_KEY?.trim()||''
 const live=/^[rs]k_live_/.test(key)
 const publicSite=['devexxing.xyz','www.devexxing.xyz'].includes(site.hostname)
 const usable=live||(!publicSite&&/^[rs]k_test_/.test(key))
 const stripe=usable?new Stripe(key,{maxNetworkRetries:1,timeout:10000}):null
 const webhook=env.STRIPE_WEBHOOK_SECRET?.trim()
 return {stripe,live,databaseUrl:env.A3CFCN_DATABASE_URL,price:env.STRIPE_PRICE_ID?.trim(),webhook:webhook?.startsWith('whsec_')?webhook:null,recipes,
  origin:site.origin,enabled:env.A3CFCN_SALES==='on'&&site.protocol==='https:'}
}
