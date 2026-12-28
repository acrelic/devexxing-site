import {createHash} from 'node:crypto'
import {existsSync} from 'node:fs'
import {join} from 'node:path'
import {identity,offers,license,collection} from './web-license.mjs'

const reply=(status,data)=>Response.json(data,{status})
const error=(message,status=400)=>reply(status,{error:message})
const hash=s=>createHash('sha256').update(s).digest('hex')
const reserve=60000 // USD microdollars per credit, an estimate, never a provider-side hard limit
const sizes={'16:9':'1536x864','1:1':'1024x1024','3:1':'1440x480','4:5':'896x1120'}
const paused='Web generation is paused. Please wait for the owner to confirm availability before paying.'
const isPNG=b=>b?.length>24&&b.readUInt32BE(0)===0x89504e47&&b.readUInt32BE(4)===0x0d0a1a0a&&b.toString('ascii',12,16)==='IHDR'
const dimensions=b=>({width:b.readUInt32BE(16),height:b.readUInt32BE(20)})
function scene({rules:r,assets},p,d,reference){
 if(!d||typeof d.idea!=='string'||d.idea.trim().length<3||d.idea.length>1600||
    typeof d.caption!=='string'||d.caption.length>60||typeof d.ratio!=='string'||!Object.hasOwn(sizes,d.ratio)||
    !Number.isInteger(d.variation)||d.variation<0||d.variation>3||(!p.item.months&&d.ratio!=='16:9'))return
 const look=r.styles.find(l=>l.name===d.style)
 if(!look)return
 const matches=r.scene.filter(row=>row[0]==='default'||new RegExp('\\b(?:'+row[1]+')\\b','i').test(d.idea))
 const m=matches.find(x=>Object.hasOwn(look.choose||{},x[0]))
 const keys=m?look.choose[m[0]]:look.base
 const images=keys.map(k=>({image_url:'data:image/webp;base64,'+assets.get('i'+k).toString('base64')}))
 if(reference){
  if(typeof reference!=='string'||reference.length>4800000||!/^data:image\/png;base64,[a-zA-Z0-9+/]+=*$/.test(reference))return
  const b=Buffer.from(reference.slice(22),'base64')
  if(!isPNG(b)||dimensions(b).width>1024||dimensions(b).height>1024)return
  images.push({image_url:reference})
 }
 const prompt=[
  'Make a finished '+d.ratio+' Roblox '+(d.ratio==='1:1'?'game icon':d.ratio==='3:1'?'banner':'thumbnail')+'.',
  r.role+' Image 2: '+look.second+(keys.length===3?' Image 3: '+look.last:''),
  reference?'The last image is the requested subject. Preserve its identity, clothing and framing except for requested changes.':'',
  'SCENE\n'+JSON.stringify(d.idea),'COMPOSITION\n'+r.framing[Object.keys(sizes).indexOf(d.ratio)]+' '+r.angles[d.variation]+' '+matches[0][2],
  'CHARACTER & LIGHT\n'+look.art,'FINISH\n'+r.common,d.caption?r.words+'\n'+JSON.stringify(d.caption):r.blank
 ].join('\n\n')
 return {model:'gpt-image-2.6-flare',quality:p.item.months?(d.ratio==='16:9'?'high':'medium'):'low',size:p.item.months?sizes[d.ratio]:'1280x720',n:1,store:false,images,prompt,output_format:'png'}
}
async function render(body){
 const res=await fetch('https://api.openai.com/v1/images/edits',{method:'POST',headers:{Authorization:'Bearer '+process.env.OPENAI_API_KEY,'Content-Type':'application/json'},body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(210000)})
 if(!res.ok)throw Error('Generation failed')
 return res.json()
}
export function webStudio(db,dataDir,config={}){
 const pack=config.pack||join(dataDir,'private','collection.bin')
 const max=Math.floor(Number(config.budget??process.env.A3CFCN_WEB_LIMIT_USD)*1e6)
 const monthSpend=()=>{
  const now=new Date(),start=Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),1)
  return db.prepare('SELECT coalesce(sum(cost),0) AS cost FROM web_credits WHERE at>=?').get(start).cost
 }
 const available=()=>!!(Number.isSafeInteger(max)&&max>=reserve&&(config.render||process.env.OPENAI_API_KEY)&&existsSync(pack))
 const jobs=new Map(),preparing=new Map()
 db.exec('CREATE TABLE IF NOT EXISTS web_profiles(owner TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,device TEXT UNIQUE,private_pem TEXT,activation TEXT,trial TEXT);'+
  'CREATE TABLE IF NOT EXISTS web_credits(id TEXT PRIMARY KEY,owner TEXT NOT NULL,window TEXT NOT NULL,at INTEGER NOT NULL,used INTEGER NOT NULL,cost INTEGER NOT NULL);'+
  'CREATE INDEX IF NOT EXISTS web_meter ON web_credits(window,at);CREATE INDEX IF NOT EXISTS web_spend ON web_credits(at)')
 const row=id=>db.prepare('SELECT * FROM web_profiles WHERE owner=?').get(id)
 const window=p=>p.id+'-'+p.period
 const stats=p=>db.prepare('SELECT coalesce(sum(used),0) AS used,coalesce(sum(cost),0) AS spent FROM web_credits WHERE window=?').get(window(p))
 const info=p=>{
  if(!p)return null
  const {used}=stats(p)
  return {id:p.id.slice(0,8).toUpperCase(),name:p.item.name,limit:p.limit,used,remaining:Math.max(0,p.limit-used),expired:p.expired,status:(p.expired?'Expired':p.next===p.until?'Ends ':'Resets ')+(p.expired?'':new Date(p.next).toISOString().slice(0,10)),expires:p.until?new Date(p.until).toISOString():''}
 }
 function status(user){
  const u=user&&row(user.userId),p=u&&license(u.activation,u.device)
  return {offers,available:available()&&monthSpend()+reserve<=max,user:user?.handle||'',device:u?.device||'',plan:info(p),active:!!(p&&!p.expired)}
 }
 async function create(id){
  if(row(id))return
  if(preparing.has(id))return preparing.get(id)
  if(preparing.size>=3)throw Error('Busy')
  const work=identity().then(a=>db.prepare('INSERT OR IGNORE INTO web_profiles(owner,device,private_pem) VALUES(?,?,?)').run(id,a.device,a.privatePem)).finally(()=>preparing.delete(id))
  preparing.set(id,work)
  await work
 }
 async function generate(job,body){
  try{
   const result=await (config.render||render)(body)
   const png=Buffer.from(result.data[0].b64_json,'base64')
   if(!isPNG(png)||png.length>24000000)throw Error('Invalid image')
   const dims=dimensions(png)
   if(!dims.width||!dims.height||dims.width*dims.height>10000000)throw Error('Invalid dimensions')
   const u=result.usage,parts=u?.input_tokens_details
   const cost=(parts?.image_tokens??u?.input_tokens)*8+(parts?.text_tokens??0)*5+u?.output_tokens*30
   db.prepare('UPDATE web_credits SET cost=? WHERE id=?').run(Number.isSafeInteger(cost)&&cost>0?cost:reserve,job.id)
   job.result={png:result.data[0].b64_json,...dims}
  }catch{
   // Restore the customer credit but keep a reserve for an ambiguous upstream failure.
   db.prepare('UPDATE web_credits SET used=0 WHERE id=?').run(job.id)
   job.failed=true
  }finally{
   job.done=true
   setTimeout(()=>{if(jobs.get(job.owner)===job)jobs.delete(job.owner)},300000).unref()
  }
 }
 return async function handle(user,op,body){
  if(op==='status')return reply(200,status(user))
  if(!user)return error('Sign in first.',401)
  const id=user.userId
  if(op==='code'){await create(id);return reply(200,status(user))}
  const u=row(id)
  if(!u)return error('Get your account code first.')
  const job=jobs.get(id)
  if(op==='result'){
   if(!job||body.id!==job.id)return error('This job is no longer available.',404)
   if(!job.done)return reply(200,{pending:true})
   if(job.failed)return error('Generation failed. Your credit was restored. Check availability before retrying.',502)
   return reply(200,{...job.result,plan:status(user).plan})
  }
  if(op==='activate'){
   if(job&&!job.done)return error('Wait for your current artwork to finish.')
   const key=body?.key
   const plan=license(key,u.device)
   if(!plan||plan.expired)return error('Use a valid, unexpired web key issued for this account.')
   if(!plan.item.months&&u.trial&&u.trial!==plan.id)return error('This account has already received a free key.')
   if(existsSync(pack))collection(plan,u.private_pem,pack)
   db.prepare('UPDATE web_profiles SET activation=?,trial=coalesce(trial,?) WHERE owner=?').run(key.replace(/\s/g,''),plan.item.months?null:plan.id,id)
   return reply(200,status(user))
  }
  const p=license(u.activation,u.device)
  if(!p||p.expired)return error('Activate a current plan first.',403)
  if(op==='detach'){
   if(job&&!job.done)return error('Wait for your current artwork to finish.')
   db.prepare('UPDATE web_profiles SET activation=NULL WHERE owner=?').run(id)
   return reply(200,status(user))
  }
  if(!available())return error(paused,503)
  const art=collection(p,u.private_pem,pack)
  if(op==='style'&&Number.isInteger(body.index)&&body.index>=0&&body.index<20)return new Response(art.assets.get('p'+body.index),{headers:{'Content-Type':'image/webp'}})
  if(op!=='generate')return error('Unknown action.',404)
  if(job&&!job.done)return error('One request is already running.',409)
  if(jobs.size>=16&&!job)return error('Studio is busy. Try again shortly.',429)
  if(typeof body.requestId!=='string'||!/^[a-f0-9]{32}$/.test(body.requestId))return error('Refresh Studio and retry.')
  const request=scene(art,p,body.draft,body.reference)
  if(!request)return error('Check the scene, style, format and reference.')
  const next={id:body.requestId,owner:id,done:false}
  db.exec('BEGIN IMMEDIATE')
  let committed=false
  try{
   const {used,spent}=stats(p)
   const total=monthSpend()
   if(used>=p.limit)return error('No credits left this month.',409)
   if(total+reserve>max||spent+reserve>p.limit*reserve)return error('The generation budget is paused. Contact the owner. No credit was used.',429)
   const inserted=db.prepare('INSERT OR IGNORE INTO web_credits VALUES(?,?,?,?,1,?)').run(next.id,id,window(p),Date.now(),reserve)
   if(!inserted.changes)return error('This request has already been submitted.',409)
   db.exec('COMMIT');committed=true
  }finally{if(!committed)db.exec('ROLLBACK')}
  jobs.set(id,next)
  void generate(next,{...request,safety_identifier:hash(id)})
  return reply(202,{id:next.id})
 }
}

