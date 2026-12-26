import {randomBytes,createHash} from 'node:crypto'
import {z} from 'zod'
const key=()=>randomBytes(32).toString('base64url')
const digest=s=>createHash('sha256').update(s).digest('base64url')
const grantScope='thumbnail.create'
const callback='https://chatgpt.com/connector_platform_oauth_redirect'
const json=(data,status=200)=>Response.json(data,{status})
const err=(code,status=400)=>json({error:code},status)
const scope=[{type:'oauth2',scopes:[grantScope]}]
const enumStyles=['Vibrant','Cinematic','Dreamy','Neon','Low poly']
const enumFormats=['16:9','1:1','3:1','4:5']
const input=z.object({idea:z.string().trim().min(2).max(1800),style:z.enum(enumStyles).default('Vibrant'),ratio:z.enum(enumFormats).default('16:9')}).strict()
const tool={
 name:'compose_thumbnail',title:'Compose a Roblox thumbnail',
 description:'Create a single custom art brief for the requested Roblox scene. Use it with image generation in this chat. Only the idea, look and aspect ratio are sent to A3CFCN.',
 inputSchema:{type:'object',properties:{idea:{type:'string',minLength:2,maxLength:1800},style:{type:'string',enum:enumStyles},ratio:{type:'string',enum:enumFormats}},required:['idea'],additionalProperties:false},
 annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false,idempotentHint:true},securitySchemes:scope,_meta:{securitySchemes:scope}
}
function compose({idea,style,ratio},presets){
 const n=createHash('sha256').update(idea).digest()
 const subjects=[
  [/climb|ladder|parkour wall/i,0], [/dunk|basketball|\bhoop/i,5],
  [/drift|\bcars?\b|porsche|driv(e|ing)|vehicle/i,3], [/evolu|upgrade|versus|noob to pro/i,7],
  [/\beggs?\b|hatch/i,8], [/horror|creepy|elevator|ghost|haunt/i,6],
  [/battle|fight|punch|\bhit|sword/i,2], [/run|chas|escap|jump|speed/i,1],
  [/cash|money|richest|trade|treasure/i,9]
 ]
 const pose=subjects.find(([pattern])=>pattern.test(idea))?.[1]??4
 const camera=ratio==='1:1'?presets.angles[0]:ratio==='3:1'?presets.wide:ratio==='4:5'?presets.portrait:null
 return [ratio+' Roblox artwork, '+style+'.',presets.core,/\bbacon\b/i.test(idea)?presets.bacon:null,
  presets.lighting[enumStyles.indexOf(style)%presets.lighting.length],
  camera||presets.angles[1+n[0]%(presets.angles.length-1)],presets.poses[pose]||presets.poses[4],
  presets.finish[n[1]%presets.finish.length]].filter(Boolean).join(' ')
}
export function connection(db,config,billing,limit){
 const origin=config.origin,resource=origin+'/mcp',meta=origin+'/.well-known/oauth-protected-resource'
 const invalid=()=>err('invalid_grant')
 db.exec('CREATE TABLE IF NOT EXISTS grants(code TEXT PRIMARY KEY,owner TEXT NOT NULL,client TEXT NOT NULL,challenge TEXT NOT NULL,expires INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS links(owner TEXT PRIMARY KEY,client TEXT NOT NULL,access TEXT UNIQUE,expires INTEGER,refresh TEXT UNIQUE,refresh_until INTEGER)')
 // A single public client profile is permitted. No arbitrary redirect URLs are registered.
 const client='a3cfcn-chatgpt'
 const disconnect=owner=>{
  db.prepare('DELETE FROM links WHERE owner=?').run(owner)
  db.prepare('DELETE FROM grants WHERE owner=?').run(owner)
 }
 function metadata(path){
  if(path==='/.well-known/oauth-protected-resource'||path==='/.well-known/oauth-protected-resource/mcp')return json({resource,authorization_servers:[origin],bearer_methods_supported:['header'],scopes_supported:[grantScope]})
  if(path==='/.well-known/oauth-authorization-server')return json({
   issuer:origin,registration_endpoint:origin+'/oauth/register',authorization_endpoint:origin+'/oauth/authorize',
   token_endpoint:origin+'/oauth/token',revocation_endpoint:origin+'/oauth/revoke',response_types_supported:['code'],
   token_endpoint_auth_methods_supported:['none'],grant_types_supported:['authorization_code','refresh_token'],
   authorization_response_iss_parameter_supported:true,code_challenge_methods_supported:['S256'],scopes_supported:[grantScope]
  })
  return err('not_found',404)
 }
 function register(o){
  if(o?.redirect_uris?.length!==1||o.redirect_uris[0]!==callback)return err('invalid_redirect_uri')
  return json({client_id:client,client_name:'ChatGPT',redirect_uris:[callback],token_endpoint_auth_method:'none',grant_types:['authorization_code','refresh_token'],response_types:['code'],scope:grantScope},201)
 }
 function authorize(owner,args,approved){
  const u=new URLSearchParams(args),p=Object.fromEntries(u)
  if(u.size!==Object.keys(p).length||p.client_id!==client||p.redirect_uri!==callback||p.response_type!=='code'||p.code_challenge_method!=='S256'||!/^[\w-]{43}$/.test(p.code_challenge||'')||!p.state||p.state.length>1024||p.resource!==resource||p.scope&&p.scope!==grantScope)return err('Invalid connection request.')
  const redirect=new URL(callback)
  redirect.searchParams.set('iss',origin);redirect.searchParams.set('state',p.state)
  if(approved===true){
   const code=key()
   db.prepare('DELETE FROM grants WHERE owner=? OR expires<?').run(owner,Date.now())
   db.prepare('INSERT INTO grants VALUES(?,?,?,?,?)').run(digest(code),owner,client,p.code_challenge,Date.now()+90000)
   redirect.searchParams.set('code',code)
  }else redirect.searchParams.set('error','access_denied')
  return json({url:redirect.href})
 }
 async function exchange(p){
  if(p.client_id!==client||p.resource&&p.resource!==resource||p.scope&&p.scope!==grantScope)return invalid()
  let owner
  if(p.grant_type==='authorization_code'){
   if(p.redirect_uri!==callback||!/^[A-Za-z0-9._~-]{43,128}$/.test(p.code_verifier||''))return invalid()
   const row=db.prepare('DELETE FROM grants WHERE code=? AND client=? AND challenge=? AND expires>? RETURNING owner').get(digest(p.code||''),client,digest(p.code_verifier),Date.now())
   owner=row?.owner
  }else if(p.grant_type==='refresh_token'){
   const row=db.prepare('DELETE FROM links WHERE refresh=? AND client=? AND refresh_until>? RETURNING owner').get(digest(p.refresh_token||''),client,Date.now())
   owner=row?.owner
  }else return err('unsupported_grant_type')
  if(!owner||!await billing.entitled(owner))return invalid()
  const access=key(),refresh=key()
  db.prepare('INSERT OR REPLACE INTO links VALUES(?,?,?,?,?,?)').run(owner,client,digest(access),Date.now()+900000,digest(refresh),Date.now()+30*86400000)
  return json({access_token:access,refresh_token:refresh,expires_in:900,token_type:'Bearer',scope:grantScope})
 }
 function revoke(p){
  const id=digest(p.token||'')
  db.prepare('DELETE FROM links WHERE access=? OR refresh=?').run(id,id)
  return json({})
 }
 async function mcp(body,bearer){
  if(!body||body.jsonrpc!=='2.0'||typeof body.method!=='string')return err('invalid_request')
  const {id,method,params}=body
  const result=r=>json({jsonrpc:'2.0',id,result:r})
  const error=(code,message)=>json({jsonrpc:'2.0',id:id??null,error:{code,message}})
  if(id===undefined)return new Response(null,{status:202})
  if(method==='initialize')return result({protocolVersion:['2025-11-25','2025-06-18','2025-03-26'].includes(params?.protocolVersion)?params.protocolVersion:'2025-06-18',capabilities:{tools:{}},serverInfo:{name:'a3cfcn',version:'1.0.0'}})
  if(method==='ping')return result({})
  if(method==='tools/list')return result({tools:[tool]})
  if(method!=='tools/call')return error(-32601,'Unknown method')
  if(params?.name!==tool.name)return error(-32602,'Unknown tool')
  const token=/^Bearer ([\w-]{43})$/i.exec(bearer||'')?.[1]
  const link=token&&db.prepare('SELECT owner FROM links WHERE access=? AND expires>?').get(digest(token),Date.now())
  const fail=text=>({isError:true,content:[{type:'text',text}]})
  if(!link)return result({...fail('Connect your A3CFCN account.'),_meta:{'mcp/www_authenticate':['Bearer resource_metadata="'+meta+'", scope="'+grantScope+'", error="invalid_token", error_description="Reconnect your A3CFCN membership"']}})
  if(limit('render:'+link.owner,25))return result(fail('Try again in one minute.'))
  if(!await billing.entitled(link.owner))return result(fail('An active A3CFCN membership is required.'))
  const check=input.safeParse(params.arguments)
  if(!check.success)return error(-32602,'Provide a scene, supported style and aspect ratio.')
  return result({content:[{type:'text',text:compose(check.data,config.recipes)}]})
 }
 return {metadata,register,authorize,exchange,revoke,mcp,disconnect}
}
