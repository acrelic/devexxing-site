'use strict'
let galleryDB
function library(){
 if(!galleryDB)galleryDB=new Promise((resolve,reject)=>{
  const req=indexedDB.open('A3CFCN-web-'+account.user,1)
  req.onupgradeneeded=()=>req.result.createObjectStore('images',{keyPath:'id'})
  req.onsuccess=()=>resolve(req.result)
  req.onerror=()=>reject(Error('Allow storage to save artwork in this browser.'))
 })
 return galleryDB
}
async function dbOp(op,arg){
 const database=await library()
 return new Promise((resolve,reject)=>{
  const transaction=database.transaction('images',['put','delete'].includes(op)?'readwrite':'readonly')
  const store=transaction.objectStore('images')
  const req=op==='getAll'?store.getAll():store[op](arg)
  transaction.oncomplete=()=>resolve(req.result)
  transaction.onabort=transaction.onerror=()=>reject(Error('Your browser couldn’t save this image. Check local storage.'))
 })
}
async function drawPic(blob,ratio,zoom=1,limit=0){
 if(!blob||blob.size>25000000||!['image/png','image/jpeg','image/webp'].includes(blob.type))throw Error('Choose a PNG, JPEG or WebP under 24 MB.')
 const img=new Image(),url=URL.createObjectURL(blob)
 try{
  img.src=url;await img.decode()
  let w=img.naturalWidth,h=img.naturalHeight
  if(!w||!h||w*h>25000000)throw Error('Use an image below 25 megapixels.')
  if(ratio){
   const [x,y]=ratio.split(':').map(Number),scale=Math.floor(Math.min(w/x,h/y))
   if(scale){w=x*scale;h=y*scale}
  }
  const canvas=document.createElement('canvas'),factor=limit?Math.min(limit/Math.max(w,h),1):zoom
  if(w*h*factor*factor>32000000)throw Error('This image is too large for 2× export.')
  canvas.width=Math.max(1,Math.round(w*factor));canvas.height=Math.max(1,Math.round(h*factor))
  const g=canvas.getContext('2d');g.imageSmoothingQuality='high'
  g.drawImage(img,(img.naturalWidth-w)/2,(img.naturalHeight-h)/2,w,h,0,0,canvas.width,canvas.height)
  return await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve({blob:b,width:canvas.width,height:canvas.height}):reject(Error('Unable to resize this picture.')),'image/png'))
 }finally{URL.revokeObjectURL(url)}
}
const inlineImage=blob=>new Promise((resolve,reject)=>{
 const reader=new FileReader()
 reader.onerror=()=>reject(Error('Unable to read the selected file.'))
 reader.onload=()=>resolve(reader.result)
 reader.readAsDataURL(blob)
})
async function attach(blob,name){
 const {blob:small}=await drawPic(blob,null,1,880)
 attachment=await inlineImage(small)
 emit('ref',{name,thumb:attachment})
}
async function webMedia({kind,id,mode}){
 if(kind==='style')return webAPI('style',{index:Number(id)})
 const item=await dbOp('get',id)
 if(!item)throw Error('Choose an image from this browser.')
 if(kind==='thumb')return item.thumb
 if(kind!=='download'||mode==='full')return item.blob
 return (await drawPic(item.blob,item.imported?null:item.draft.ratio,mode==='large'?2:1)).blob
}
const newId=()=>crypto.randomUUID().replaceAll('-','')
async function storeWeb(image,idea,imported=false,id=newId()){
 const item={id,draft:idea,when:new Date().toISOString(),imported,width:image.width,height:image.height}
 try{
  const thumb=(await drawPic(image.blob,null,1,360)).blob
  await dbOp('put',{...item,blob:image.blob,thumb})
 }catch{
  const a=document.createElement('a');a.download='A3CFCN-'+id.slice(0,8)+'.png';a.href=URL.createObjectURL(image.blob)
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  throw Error('Browser storage is full. Check Downloads for your image before trying again.')
 }
 emit('result',item)
}
async function webAction(action,data){
 switch(action){
 case 'balance':case 'check':{
  account=await webAPI('status')
  if(!account.active){enterWeb(null);return}
  balance(account.plan);return
 }
 case 'pick':case 'import':{
  const input=document.createElement('input')
  input.type='file';input.accept='image/png,image/jpeg,image/webp'
  input.onchange=async()=>{
   try{
    const f=input.files[0];if(!f)return
    if(action==='pick')await attach(f,f.name)
    else await storeWeb(await drawPic(f),{idea:'Imported artwork',style:'Original',caption:'',variation:0,ratio:'16:9'},true)
   }catch(e){toast(e.message)}
  }
  input.click();return
 }
 case 'drop':attachment=null;emit('ref',null);return
 case 'use':return attach((await dbOp('get',data.id)).blob,'Your artwork')
 case 'save':return downloadPNG(data)
 case 'gallery':return gallery((await dbOp('getAll')).sort((a,b)=>b.when.localeCompare(a.when)))
 case 'get':return result(await dbOp('get',data.id))
 case 'remove':if(confirm('Remove this artwork from this browser?')){await dbOp('delete',data.id);await webAction('gallery')}return
 case 'generate':{
   const requestId=newId(),idea={...data.draft}
   await library()
   emit('progress','Matching visual references')
   const job=await webAPI('generate',{draft:idea,reference:attachment,requestId})
   emit('progress','Creating your artwork')
   for(let i=0;i<125;i++){
    await new Promise(done=>setTimeout(done,2000))
    let out
    try{out=await webAPI('result',{id:job.id})}
    catch(e){if(e instanceof TypeError&&i<120)continue;throw e}
    if(out.pending)continue
    emit('progress','Saving to your gallery')
    account.plan=out.plan
    balance(out.plan)
    const b=Uint8Array.from(atob(out.png),c=>c.charCodeAt(0))
    await storeWeb({blob:new Blob([b],{type:'image/png'}),width:out.width,height:out.height},idea,false,job.id)
    return
   }
   throw Error('Studio lost the connection. Check your balance before trying again.')
 }
 }
}
document.addEventListener('paste',e=>{
 if(!online||screen!=='creator'||busy||$('#modal').open)return
 const f=e.clipboardData?.files?.[0]
 if(f&&f.type.startsWith('image/')){e.preventDefault();attach(f,f.name||'Pasted image').catch(err=>toast(err.message))}
})
