import {current,updateMember} from './catalog.mjs';
import {z} from 'zod';
const scene=z.enum(['ref50','ref91','ref42','ref57','ref0','ref68','ref30','0551','ref77','ref34','ref59','ref36','0249','0368','0071','valley']);
const image=z.string().max(8000000).regex(/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/);
const unit=z.number().min(0).max(1),hex=z.string().regex(/^#[0-9a-f]{6}$/i),identifier=z.string().regex(/^[A-Za-z0-9-]{6,56}$/);
const project=z.object({
 id:identifier,revision:z.string().uuid().optional(),seed:z.number().int().positive().max(2147483647),title:z.string().max(100),
 prompt:z.string().max(2000),full:z.string().max(5000),kind:z.literal('Local remix'),ratio:z.enum(['1:1','4:5','3:1','16:9']),
 base:z.union([scene,image]),logo:z.union([z.literal(''),image]),selected:scene.nullish(),
 look:z.enum(['Dreamy','Original','Cinematic','Vibrant','Neon']),favor:z.boolean(),caption:z.string().max(100),
 x:unit,y:unit,zoom:z.number().min(1).max(3),flip:z.boolean(),light:z.number().min(55).max(150),strength:z.number().min(0).max(100),
 tint:hex,fx:z.enum(['None','Stars','Glow','Rush']),textColor:hex,textX:unit,textY:unit,textSize:z.number().min(4).max(46),
 logoX:unit,logoY:unit,logoScale:z.number().min(.05).max(1.75),layerShadow:z.boolean(),fit:z.enum(['Fill','Fit']),
 preview:z.string().max(950000).regex(/^data:image\/(?:webp|png);base64,[A-Za-z0-9+/]+=*$/)
});
const nocache={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const response=(body,status=200)=>Response.json(body,{status,headers:nocache});
const fail=(msg,code=400)=>response({error:msg},code);
const conflict=()=>fail('Changed in another tab. Reload before trying again.',409);
const notFound=()=>fail('Creation unavailable.',404);
const removeBlob=async(b,r)=>{if(r)await b.delete(['work/'+r,'thumb/'+r]).catch(()=>{})};
const maxBody=12*1024*1024;
async function bodyOf(req){
 if(+req.headers.get('content-length')>maxBody)throw Error();
 const reader=req.body.getReader(),decoder=new TextDecoder();
 let size=0,text='';
 while(true){
  const part=await reader.read();if(part.done)break;
  size+=part.value.byteLength;if(size>maxBody){await reader.cancel();throw Error()}
  text+=decoder.decode(part.value,{stream:true});
 }
 const data=JSON.parse(text+decoder.decode());
 if(!data||typeof data!=='object'||Array.isArray(data))throw Error();
 return data;
}
export async function serve(req,env,user){
 const db=env.DB,bucket=env.BUCKET;
 const u=new URL(req.url),op=u.searchParams.get('op'),read=req.method==='GET';
 if(!user?.userId)return fail('Sign in to continue.',401);
 const owner=user.userId,sql=(query,...args)=>db.prepare(query).bind(...args);
 try{
  if(read&&op==='me'){
   const r=await sql('SELECT state, version FROM members WHERE owner=?',owner).first();
   return response({account:r?current(JSON.parse(r.state)):null,version:r?.version||0,handle:user.handle});
  }
  if(read&&op==='list'){
   const result=await sql('SELECT id,title,prompt,look,ratio,date,favor,revision FROM projects WHERE owner=? ORDER BY date DESC LIMIT 100',owner).all();
   return response({items:result.results.map(x=>({...x,favor:!!x.favor}))});
  }
  if(read&&(op==='preview'||op==='open')){
   const id=u.searchParams.get('id');if(!identifier.safeParse(id).success)return notFound();
   const r=await sql('SELECT revision,favor,date FROM projects WHERE owner=? AND id=?',owner,id).first();
   if(!r)return notFound();
   const obj=await bucket.get((op==='open'?'work/':'thumb/')+r.revision);
   if(!obj)return notFound();
   if(op==='preview')return new Response(obj.body,{headers:{...nocache,'Content-Type':obj.httpMetadata?.contentType||'image/webp','Cross-Origin-Resource-Policy':'same-origin'}});
   return response({...await obj.json(),...r,favor:!!r.favor});
  }
  if(req.method!=='POST'||req.headers.get('origin')!==u.origin||req.headers.get('x-studio')!=='A3CFCN'||req.headers.get('content-type')!=='application/json')return fail('Invalid request.',403);
  let data;
  try{data=await bodyOf(req)}catch{return fail('Choose smaller images and try again.',413)}

  if(['profile','checkout','cancel','resume'].includes(op)){
   const r=await sql('SELECT state,version FROM members WHERE owner=?',owner).first();
   if(!r||r.version!==data.version)return conflict();
   let updated;
   try{updated=updateMember(JSON.parse(r.state),op,data)}catch(e){return fail(e.message)}
   const changed=await sql('UPDATE members SET state=?,version=version+1 WHERE owner=? AND version=?',JSON.stringify(updated),owner,r.version).run();
   return changed.meta.changes?response({account:updated,version:r.version+1}):conflict();
  }
  if(!identifier.safeParse(data.id).success)return fail('Invalid project.');
  if(op==='favorite'||op==='remove'){
   if(!z.string().uuid().safeParse(data.revision).success)return conflict();
   const result=op==='remove'?await sql('DELETE FROM projects WHERE owner=? AND id=? AND revision=?',owner,data.id,data.revision).run():
    await sql('UPDATE projects SET favor=? WHERE owner=? AND id=? AND revision=?',data.favor===true?1:0,owner,data.id,data.revision).run();
   if(!result.meta.changes)return conflict();
   if(op==='remove')await removeBlob(bucket,data.revision);
   return response({ok:true});
  }
  if(op!=='save')return notFound();
  const valid=project.safeParse(data);if(!valid.success)return fail('Check your project or reduce the image size.');
  const {preview,revision:old,...p}=valid.data,revision=crypto.randomUUID(),date=Date.now();
  const [type,encoded]=preview.split(',');
  const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
  const args=[p.title,p.prompt,p.look,p.ratio,date,+p.favor,revision,owner,p.id];
  try{
   await bucket.put('work/'+revision,JSON.stringify(p));
   await bucket.put('thumb/'+revision,bytes,{httpMetadata:{contentType:type.includes('webp')?'image/webp':'image/png'}});
  }catch{await removeBlob(bucket,revision);return fail('Could not upload this creation. Retry saving.',503)}
  const cmd=old?sql('UPDATE projects SET title=?,prompt=?,look=?,ratio=?,date=?,favor=?,revision=? WHERE owner=? AND id=? AND revision=?',...args,old):
   sql('INSERT OR IGNORE INTO projects (title,prompt,look,ratio,date,favor,revision,owner,id) SELECT ?,?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM projects WHERE owner=?)<100',...args,owner);
  let wrote;try{wrote=await cmd.run()}catch{await removeBlob(bucket,revision);throw Error('Write failed.')}
  if(!wrote.meta.changes){await removeBlob(bucket,revision);return old?conflict():fail('Gallery full or already saved. Check My creations.',409)}
  await removeBlob(bucket,old);
  return response({revision,date});
 }catch{return fail('Studio could not sync. Try again shortly.',503)}
}
