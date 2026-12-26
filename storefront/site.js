'use strict'
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)]
const settings={motion:!matchMedia('(prefers-reduced-motion: reduce)').matches}
const panel=$('#panel'),detail=$('#body'),view=$('#viewer'),cards=$$('.shot'),onConnect=location.pathname==='/oauth/authorize'
const result=new URLSearchParams(location.search)
let member,frame=0,waiting=false,joining=false
const escapeHTML=t=>String(t).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
async function api(action,data){
 const r=await fetch('/api/studio?op='+action,data===undefined?{}:{method:'POST',headers:{'X-Studio':'A3CFCN','Content-Type':'application/json'},body:JSON.stringify(data)})
 const out=await r.json()
 if(!r.ok||out.error)throw Error(out.error||'Try again shortly.')
 return out
}
function show(title,contents,label='A3CFCN'){
 detail.innerHTML=`<p class="kicker">${label}</p><h2 id="heading">${title}</h2>${contents}`
 $('#notice').textContent=''
 if(!panel.open)panel.showModal()
 panel.scrollTop=0
}
function button(action,label,cls='primary'){
 return `<button type="button" class="${cls}" data-action="${action}">${label}</button>`
}
function form(signup){
 show(signup?'Create account':'Welcome back',`<p>${onConnect?'Sign in to A3CFCN to connect ChatGPT.':'Use your A3CFCN account to manage your plugin.'}</p>
 <form id="auth" data-mode="${signup?'register':'login'}">
 <label>Username<input name="handle" pattern="[a-zA-Z0-9_]{3,24}" placeholder="Artist name" autocomplete="username" required maxlength="24"></label>
 <label>Password<input type="password" name="password" autocomplete="${signup?'new-password':'current-password'}" placeholder="12 characters or more" required minlength="12" maxlength="128"></label>
 ${signup?'<p class="note">Use 3–24 letters, numbers or underscores for your username. Save your password in a safe place.</p>':''}
 <button class="primary">${signup?'Create account':'Sign in'}</button>
 </form>${signup?button('login','Already a member? Sign in','muted'):button('register','Create an account','secondary')}`)
 $('input[name=handle]').focus()
}
function access(){
 if(member?.active)return account()
 joining=!!member?.guest&&member.enabled
 const cta=member?.enabled?button(member.guest?'register':'checkout',member.guest?'Create account to subscribe':'Continue to Stripe →'):'<p class="secondary">Subscriptions opening soon</p>'
 show('Roblox Thumbnail Studio',`<p>Bring your game idea or screenshot to ChatGPT. A3CFCN helps frame the action, light the scene and design the thumbnail.</p>
 <div class="price">€10 <small>/ month</small></div>
 <p class="note">Tax included. Renews monthly until you cancel.</p>
 <ul><li>Thumbnail and game icon designs</li><li>Art direction for your characters and maps</li><li>One linked ChatGPT connection at a time</li></ul>
 <p class="note">Requires ChatGPT with plugin imports and image generation. Your ChatGPT image limits apply. You can cancel through Stripe.</p>
 ${cta}${member?.guest?button('login','Already joined? Sign in','muted'):button('account','My account','muted')}`,'A3CFCN membership')
}
function account(){
 if(!member||member.guest)return form(false)
 const manage=member.portal?button('portal','Manage billing','secondary'):''
 const logOut=button('logout','Sign out','muted')
 if(!member.active)return show('Hi, '+escapeHTML(member.handle),`<p>You have no active membership.</p>${button('access','View membership')+manage+logOut}`)
 const date=new Date(member.until).toLocaleDateString('en-GB',{dateStyle:'medium'})
 if(onConnect)return show('Connect ChatGPT?',`<p>Allow ChatGPT to send your thumbnail ideas and style choices to A3CFCN and get a custom art brief. Your account is <b>${escapeHTML(member.handle)}</b>.</p><p>Connecting replaces any previous ChatGPT link. You can disconnect from your A3CFCN account.</p>${button('allow','Allow connection')+button('deny','Cancel','secondary')+logOut}`)
 show('Your membership',`<p>License ending in <b>${escapeHTML(member.license)}</b> · ${member.ending?'Ends':'Renews'} ${date}</p><p>In ChatGPT on the web, go to Plugins → Add ZIP file. Import the plugin, then select A3CFCN and connect your account.</p>
 <a class="primary" href="/plugin.zip" download>Download plugin ↓</a>
 <p class="note">${member.linked?'ChatGPT connected.':'Waiting for a ChatGPT connection.'}</p>
 ${member.linked?button('disconnect','Disconnect ChatGPT','secondary'):''}${manage+logOut}`)
}
async function refresh(force=false){
 member=await api(force?'refresh':'me',force?{}:undefined)
 $('#account').textContent=member.guest?'Sign in':'My account'
 if(member.active)$('.buy').innerHTML='My membership →'
 else $('.buy').innerHTML=member.enabled?initialLabel:initialLabel.replace('Get the plugin','Membership')
}
const initialLabel=$('.buy').innerHTML
function paymentStatus(){
 if(!member||member.guest||member.active||!member.portal)return account()
 const actions=button('check-payment','Check payment status')+button('portal','Manage billing','secondary')
 show('Waiting for confirmation','<p>Stripe hasn’t confirmed a payment for this account yet. If you finished checkout, please check the status before paying again.</p>'+actions,'A3CFCN membership')
}
function preview(i){
 frame=(i+cards.length)%cards.length
 const src=cards[frame].querySelector('img')
 $('#large').src=src.src;$('#large').alt=src.alt
 $('#counter').textContent=String(frame+1).padStart(2,'0')+' / '+cards.length
 if(!view.open)view.showModal()
}
cards.forEach((card,i)=>card.onclick=()=>preview(i))
view.addEventListener('keydown',e=>{if(e.key==='ArrowRight')preview(frame+1);if(e.key==='ArrowLeft')preview(frame-1)})
for(const modal of [view,panel])modal.addEventListener('click',e=>{
 const rect=modal.getBoundingClientRect()
 if(e.target===modal&&(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom))modal.close()
})
const music=new Audio('/media/ambient.wav')
music.loop=true;music.volume=.32;music.preload='none'
$('#sound').onclick=async()=>{
 if(music.paused){try{await music.play()}catch{return}}else music.pause()
 const b=$('#sound')
 b.setAttribute('aria-pressed',String(!music.paused))
 b.title=music.paused?'Play meadow sounds':'Mute meadow sounds'
 b.setAttribute('aria-label',b.title)
 $('#waves').setAttribute('d',music.paused?'m16 9 6 6m0-6-6 6':'M15 8q4 4 0 8m4-11q6 7 0 14')
}
function fail(err){
 if(!panel.open)show('Try again','')
 $('#notice').textContent=err.message||'Try again soon.'
}
async function transact(fn){
 if(waiting)return
 waiting=true
 const controls=[...detail.querySelectorAll('button')]
 controls.forEach(b=>b.disabled=true)
 try{await fn()}catch(err){fail(err)}finally{waiting=false;controls.forEach(b=>b.disabled=false)}
}
document.addEventListener('submit',e=>{
 if(e.target.id!=='auth')return
 e.preventDefault()
 transact(async()=>{
  await api(e.target.dataset.mode,Object.fromEntries(new FormData(e.target)))
  await refresh()
  if(member.active||onConnect||(!joining&&e.target.dataset.mode==='login'))account()
  else access()
 })
})
document.addEventListener('click',e=>{
 const a=e.target.closest('[data-action]')?.dataset.action
 if(!a)return
 if(a==='close')return panel.close()
 if(a==='hide')return view.close()
 if(a==='next'||a==='prev')return preview(frame+(a==='next'?1:-1))
 transact(async()=>{
  if(!member)await refresh()
  if(a==='account'){joining=false;account()}
  if(a==='check-payment'){await refresh(true);paymentStatus()}
  if(a==='access')access()
  if(a==='login'||a==='register')form(a==='register')
  if(a==='logout'){await api('logout',{});await refresh();panel.close()}
  if(a==='disconnect'){await api('disconnect',{});await refresh();account()}
  if(a==='allow'||a==='deny'){
   const reply=await api('connect',{allow:a==='allow',params:location.search})
   const to=new URL(reply.url)
   if(to.origin!=='https://chatgpt.com')throw Error('Invalid callback.')
   location.assign(to.href)
  }
  if(a==='portal'||a==='checkout'){
   const reply=await api(a,{}),to=new URL(reply.url)
   if(!['https://checkout.stripe.com','https://billing.stripe.com'].includes(to.origin))throw Error('Invalid checkout link.')
   location.assign(to.href)
  }
 })
})
animateScene()
refresh(!onConnect&&(result.get('checkout')==='complete'||result.has('account'))).then(()=>{
 if(onConnect||result.has('account'))account()
 else if(result.get('checkout')==='complete')paymentStatus()
 else if(result.get('checkout')==='cancelled')access()
 if(!onConnect&&(result.has('checkout')||result.has('account')))history.replaceState(null,'','/')
}).catch(e=>{if(onConnect||result.has('checkout'))fail(e)})
