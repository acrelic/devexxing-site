import {createPublicKey,generateKeyPair,randomBytes,verify,privateDecrypt,createHmac,createDecipheriv,timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'
import {readFileSync} from 'node:fs'

const publicBlob=Buffer.from('RUNTMSAAAAC+jwZ1NkUgcVX5+BtP3Rjjh6Yf/1VIhsTr67nqHN3/HuVZT4JG4Z2DC+NO6AFyikp3HoRvZSG5WCzPUFkkMYkq','base64')
const issuer=createPublicKey({format:'jwk',key:{kty:'EC',crv:'P-256',x:publicBlob.subarray(8,40).toString('base64url'),y:publicBlob.subarray(40).toString('base64url')}})
const keypair=promisify(generateKeyPair)
export const offers=[
 {name:'Free',key:'Web Free',months:0,limit:3,cents:0},
 {name:'Pro',key:'Web Pro M',months:1,limit:100,cents:1599},
 {name:'Pro',key:'Web Pro Y',months:12,limit:100,cents:15588},
 {name:'Enterprise',key:'Web Enterprise M',months:1,limit:500,cents:7499},
 {name:'Enterprise',key:'Web Enterprise Y',months:12,limit:500,cents:77988}
]
export async function identity(){
 const {publicKey,privateKey}=await keypair('rsa',{modulusLength:2048,publicExponent:65537})
 const serial=randomBytes(8).toString('hex').slice(0,15).toUpperCase().match(/.{5}/g).join('-')
 return {device:'A3C16-'+serial+'.R1.'+publicKey.export({format:'jwk'}).n,privatePem:privateKey.export({format:'pem',type:'pkcs8'})}
}
export function plusMonths(start,count){
 const d=new Date(start),day=d.getUTCDate()
 d.setUTCDate(1)
 d.setUTCMonth(d.getUTCMonth()+count)
 const end=new Date(d)
 end.setUTCMonth(d.getUTCMonth()+1,0)
 d.setUTCDate(Math.min(day,end.getUTCDate()))
 return d.getTime()
}
export function license(raw,device,now=Date.now()){
 if(typeof raw!=='string'||raw.length>540)return
 const p=raw.replace(/\s/g,'').split('.')
 if(p.length!==4||p[0]!=='A3R'||p[2].length!==342||p[3].length!==86)return
 const parts=p.slice(1).map(s=>Buffer.from(s,'base64url'))
 if(parts.some((b,i)=>b.toString('base64url')!==p[i+1])||parts[0].length<33||parts[0].length>56)return
 const [b,wrapped,signature]=parts
 const data=Buffer.from('A3CFCN_REFERENCE_1.'+device+'.'+p[1]+'.'+p[2])
 if(!verify('sha256',data,{key:issuer,dsaEncoding:'ieee-p1363'},signature))return
 const item=offers.find(v=>v.key===b.subarray(32).toString())
 if(!item||b.readInt32LE(24)!==item.limit)return
 const issued=Number((b.readBigInt64LE(16)-621355968000000000n)/10000n)
 const until=item.months?plusMonths(issued,item.months):0
 if(!Number.isSafeInteger(issued)||issued>now+300000||issued<0||b.readInt32LE(28)!==(until?(until-issued)/86400000:0))return
 const start=new Date(issued),today=new Date(now)
 let period=Math.max(0,12*(today.getUTCFullYear()-start.getUTCFullYear())+today.getUTCMonth()-start.getUTCMonth())
 if(period&&plusMonths(issued,period)>now)period--
 const expired=!!until&&now>=until
 const next=plusMonths(issued,period+1)
 return {item,issued,until,period,expired,wrapped,id:b.subarray(0,16).toString('hex'),limit:!item.months&&period>0?1:item.limit,next:expired?until:next}
}
const cache=new Map()
export function collection(current,pem,path){
 if(!current||current.expired)throw Error('Inactive license')
 if(cache.has(path))return cache.get(path)
 const keys=privateDecrypt({key:pem,oaepHash:'sha256'},current.wrapped)
 try{
  const file=readFileSync(path)
  const body=file.subarray(0,-32)
  if(keys.length!==64||!timingSafeEqual(createHmac('sha256',keys.subarray(32)).update(body).digest(),file.subarray(-32)))throw Error('Invalid collection')
  const aes=createDecipheriv('aes-256-cbc',keys.subarray(0,32),body.subarray(0,16))
  const raw=Buffer.concat([aes.update(body.subarray(16)),aes.final()])
  const assets=new Map()
  const n=raw.readUInt32LE(0)
  let pos=4
  if(n>250)throw Error('Too many files')
  for(let i=0;i<n;i++){
   const len=raw[pos++]
   if(!len||len>=128)throw Error('Invalid file name')
   const key=raw.subarray(pos,pos+len).toString()
   pos+=len
   const size=raw.readUInt32LE(pos)
   pos+=4
   if(size>3000000||pos+size>raw.length)throw Error('Invalid file size')
   assets.set(key,raw.subarray(pos,pos+size))
   pos+=size
  }
  const rules=JSON.parse(assets.get('rules').toString('utf8').replace(/^\uFEFF/,''))
  if(pos!==raw.length||rules.styles.length!==20)throw Error('Invalid references')
  const value={rules,assets}
  cache.set(path,value)
  return value
 }finally{keys.fill(0)}
}

