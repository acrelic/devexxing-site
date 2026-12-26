let db,dbDone,member,identity={},version=0,lastError='',portable=true
const guestKey='studio.preview.account'
async function request(op,data,id){
 let r=await fetch('/api/studio?op='+op+(id?'&id='+encodeURIComponent(id):''),{
  cache:'no-store',...(data?{method:'POST',headers:{'Content-Type':'application/json','X-Studio':'A3CFCN'},body:JSON.stringify(data)}:{})
 })
 let result=await r.json().catch(()=>({error:'Please reload to sign in again.'}))
 if(!r.ok||result.error)throw Error(result.error||'Unable to sync.')
 return result
}
async function startGuest(){
 portable=true
 try{member=current(JSON.parse(localStorage.getItem(guestKey)||'null')||membership('Guest'))}catch{member=membership('Guest')}
 await new Promise(done=>{
  try{
   const o=indexedDB.open('A3CFCN_Guest',1)
   o.onerror=o.onblocked=()=>done()
   o.onupgradeneeded=()=>o.result.createObjectStore('studio',{keyPath:'id'})
   o.onsuccess=()=>{db=o.result;let r=db.transaction('studio').objectStore('studio').getAll();r.onsuccess=()=>{projects=r.result.sort((a,b)=>b.date-a.date);done()};r.onerror=()=>done()}
  }catch{done()}
 })
}
function localWrite(p,remove){
 return new Promise((ok,no)=>{
  if(!db)return no(Error('Storage blocked. Download a PNG to keep your work.'))
  let tx=db.transaction('studio','readwrite');tx.oncomplete=()=>ok(true)
  tx.onabort=tx.onerror=()=>no(Error('Storage full. Download your PNG.'))
  const st=tx.objectStore('studio');if(remove)st.delete(p.id);else st.put(p)
 })
}
function applyMembership(r){member=r.account;version=r.version}
function redrawMember(){
 const btn=$('#profile')
 btn.classList.toggle('visitor',portable)
 $('#avatar').src=member?M[member.avatar]:M.brand
 btn.title=portable?'Sign in':member.name+' · '+tier(member.plan).name+' · Account and billing'
 $('#storageHint').textContent=portable?'Guest creations stay in this browser. Sign in for a separate, synced gallery.':'Signed in as @'+identity.handle+' · '+projects.length+' of 100 creations'

 btn.setAttribute('aria-label',btn.title)
 $('#plans').title=member?tier(member.plan).name+' · '+balance()+' preview credits':'Plans'
 if(!$('#library').hidden)gallery()
}
async function bootStudio(){
 try{
  identity=await request('me')
  if(identity.guest)await startGuest()
  else{
   portable=false;applyMembership(identity)
   const data=await request('list')
   projects=data.items.map(x=>({...x,preview:previewUrl(x)}))
  }
 }catch(e){if(!member)await startGuest();toast('Could not connect. '+(portable?'Your guest work stays in this browser.':'Reload to sync your gallery.'))}
 redrawMember()
}

function previewUrl(p){return '/api/studio?op=preview&id='+encodeURIComponent(p.id)+'&v='+encodeURIComponent(p.revision)}
async function updateAccount(op,data={}){
 if(!member)throw Error('Sign in to continue.')
 if(portable){
  const next=updateMember(member,op,data)
  try{localStorage.setItem(guestKey,JSON.stringify(next))}catch{throw Error('Storage unavailable. Please allow browser storage.')}
  member=next
 }else applyMembership(await request(op,{...data,version}))
 redrawMember()
}
async function commit(p,remove=false){
 await dbDone
 try{
  if(!member)throw Error('Sign in to save changes.')
  if(portable)await localWrite({...p,unsaved:false},remove)
  else if(remove){if(p.revision)await request('remove',{id:p.id,revision:p.revision})}
  else Object.assign(p,await request('save',p))
  p.unsaved=false
  projects=projects.filter(i=>i.id!==p.id)
  if(!remove)projects.push(portable?{...p}:{...p,base:null,logo:null,preview:previewUrl(p)})
  projects.sort((a,b)=>b.date-a.date);redrawMember()
  return true
 }catch(e){lastError=e.message;p.unsaved=true;return false}
}
async function favorite(p){
 try{
  const x=projects.find(i=>i.id===p.id);if(!x)throw Error('Save your creation first.')
  const favor=!p.favor
  if(portable)await localWrite({...x,favor},false)
  else await request('favorite',{id:p.id,revision:p.revision,favor})
  p.favor=x.favor=favor;return true
 }catch(e){lastError=e.message;return false}
}
function balance(){return tier(member.plan).credits+member.bonus}
