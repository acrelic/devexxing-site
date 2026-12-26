import Stripe from 'stripe'
import {randomUUID,randomBytes} from 'node:crypto'

export function commerce(db,config){
 const {stripe,webhook,recipes}=config
 const enabled=!!(stripe && webhook && recipes && config.enabled && config.price)
 db.exec('CREATE TABLE IF NOT EXISTS paid_accounts(owner TEXT PRIMARY KEY REFERENCES users(id),customer TEXT UNIQUE,sub TEXT UNIQUE,license TEXT UNIQUE,paid_until INTEGER DEFAULT 0,checked INTEGER DEFAULT 0,ending INTEGER DEFAULT 0,checkout_id TEXT,checkout_nonce TEXT)')
 const row=id=>db.prepare('SELECT * FROM paid_accounts WHERE owner=?').get(id)
 const inFlight=new Map()
 async function serial(id,fn){
  const next=(inFlight.get(id)||Promise.resolve()).catch(()=>{}).then(fn)
  inFlight.set(id,next)
  try{return await next}finally{if(inFlight.get(id)===next)inFlight.delete(id)}
 }
 const valid=r=>!!(r?.license && r.paid_until>Date.now())
 const update=async id=>{
  const r=row(id)
  if(!stripe||!r?.customer)return r
  // Only current Stripe state can grant access. Re-delivery order of events doesn't matter.
  const subs=await stripe.subscriptions.list({customer:r.customer,status:'all',limit:100,expand:['data.latest_invoice']})
  let found,interrupted=false
  for(const s of subs.data){
   const item=s.items?.data[0], price=item?.price, bill=s.latest_invoice
   if(s.customer!==r.customer||s.metadata?.artist!==id||s.metadata?.product!=='a3cfcn-v1')continue
   if(['incomplete','unpaid','trialing','past_due','paused','active'].includes(s.status))interrupted=true
   if(s.status==='active'&&bill?.status==='paid'&&bill.amount_paid>=1000&&bill.currency==='eur'&&s.items.data.length===1&&item.quantity===1&&price?.id===config.price&&price.tax_behavior==='inclusive'&&price.unit_amount===1000&&price.currency==='eur'&&price.recurring?.interval==='month'&&price.recurring?.interval_count===1&&item.current_period_end*1000>Date.now()){
    found=s;break
   }
  }
  if(!found || found.id!==r.sub){
   db.prepare('DELETE FROM links WHERE owner=?').run(id)
   db.prepare('DELETE FROM grants WHERE owner=?').run(id)
  }
  const key=found?(r.sub===found.id&&r.license||'A3-'+randomBytes(16).toString('hex').toUpperCase()):null
  db.prepare('UPDATE paid_accounts SET sub=?,license=?,paid_until=?,checked=?,ending=? WHERE owner=?').run(
   found?.id||null,key,found?found.items.data[0].current_period_end*1000:0,Date.now(),Number(!!(found?.cancel_at_period_end||found?.cancel_at)),id)
  return {...row(id),interrupted}
 }
 async function entitled(id,force=false){
  if(!enabled)return null
  let r=row(id)
  if(!r?.customer)return null
  if(force||Date.now()-r.checked>60000||r.license&&!valid(r))r=await serial(id,()=>update(id))
  return valid(r)?r:null
 }
 async function status(id,refresh){
  if(!id)return {enabled}
  const license=await entitled(id,refresh)
  const linked=!!db.prepare('SELECT 1 FROM links WHERE owner=? AND refresh_until>?').get(id,Date.now())
  const r=row(id)
  return {enabled,active:!!license,portal:!!(stripe&&r?.customer),linked,license:license?.license?.slice(-8),until:license?.paid_until,ending:!!license?.ending}
 }
 async function portal(id){
  const customer=row(id)?.customer
  if(!customer||!stripe)return {error:'Billing is unavailable for this account.'}
  const session=await stripe.billingPortal.sessions.create({customer,return_url:config.origin+'/?account=1'})
  return {url:session.url}
 }
 async function checkout(id){
  if(!enabled)return {error:'Subscriptions are not open yet.'}
  return serial(id,async()=>{
   db.prepare('INSERT OR IGNORE INTO paid_accounts(owner) VALUES(?)').run(id)
   let r=row(id)
   if(!r.customer){
    const customer=await stripe.customers.create({metadata:{artist:id}},{idempotencyKey:'artist-'+id})
    db.prepare('UPDATE paid_accounts SET customer=? WHERE owner=?').run(customer.id,id)
   }
   r=await update(id)
   if(valid(r)||r.interrupted)return {error:'You already have a subscription or pending payment. Check billing.'}
   if(r.checkout_id){
    const last=await stripe.checkout.sessions.retrieve(r.checkout_id)
    if(last.status==='open'&&last.url&&last.customer===r.customer&&last.automatic_tax?.enabled===true)return {url:last.url}
    if(last.status==='open')return {error:'Please wait for the pending session to expire.'}
    if(last.status==='complete'&&last.payment_status!=='paid'&&last.created*1000>Date.now()-3600000)return {error:'Payment is processing. Try again later.'}
   }
   const price=await stripe.prices.retrieve(config.price)
   if(!price.active||price.currency!=='eur'||price.unit_amount!==1000||price.tax_behavior!=='inclusive'||price.recurring?.interval!=='month'||price.recurring.interval_count!==1) return {error:'Membership price unavailable.'}
   const [tax,regions]=await Promise.all([stripe.tax.settings.retrieve(),stripe.tax.registrations.list({status:'active',limit:1})])
   if(tax.status!=='active'||!regions.data.length)return {error:'Checkout is waiting for tax setup.'}
   const key=r.checkout_nonce||randomUUID()
   db.prepare('UPDATE paid_accounts SET checkout_nonce=? WHERE owner=?').run(key,id)
   const result=await stripe.checkout.sessions.create({
    mode:'subscription',customer:r.customer,client_reference_id:id,
    integration_identifier:'a3cfcn_'+key.replaceAll('-','').slice(0,8).replace(/[0-9]/g,n=>String.fromCharCode(103+Number(n))),
    automatic_tax:{enabled:true},customer_update:{address:'auto'},billing_address_collection:'required',
    line_items:[{quantity:1,price:config.price}],
    subscription_data:{metadata:{artist:id,product:'a3cfcn-v1'}},
    success_url:config.origin+'/?checkout=complete',cancel_url:config.origin+'/?checkout=cancelled'
   },{idempotencyKey:key})
   db.prepare('UPDATE paid_accounts SET checkout_id=?,checkout_nonce=NULL WHERE owner=?').run(result.id,id)
   return {url:result.url}
  })
 }
 async function receive(buffer,signature){
  if(!webhook||!stripe)return 503
  let event
  try{event=stripe.webhooks.constructEvent(buffer,signature,webhook)}catch{return 400}
  if(!/^(customer\.subscription\.|invoice\.|checkout\.session\.)/.test(event.type))return 200
  const customer=event.data.object.customer
  if(event.type.startsWith('checkout.session.')&&event.data.object.payment_status!=='paid')return 200
  if(typeof customer!=='string')return 200
  const r=db.prepare('SELECT owner FROM paid_accounts WHERE customer=?').get(customer)
  if(r)await serial(r.owner,()=>update(r.owner))
  return 200
 }
 return {status,checkout,portal,receive,entitled,enabled}
}
export function fromEnvironment(){
 let recipes
 try{
  const o=JSON.parse(process.env.A3CFCN_PRESETS||'null')
  if(['lighting','angles','poses','finish'].every(k=>Array.isArray(o?.[k])&&o[k].length>=3&&o[k].every(t=>typeof t==='string'&&t.length>10&&t.length<1000)))recipes=o
 }catch{}
 const stripe=process.env.STRIPE_SECRET_KEY?new Stripe(process.env.STRIPE_SECRET_KEY,{maxNetworkRetries:1,timeout:10000}):null
 const origin=new URL(process.env.PUBLIC_ORIGIN||'https://devexxing.xyz').origin
 return {stripe,price:process.env.STRIPE_PRICE_ID,webhook:process.env.STRIPE_WEBHOOK_SECRET,recipes,origin,enabled:process.env.A3CFCN_SALES==='on'&&origin.startsWith('https://')}
}
