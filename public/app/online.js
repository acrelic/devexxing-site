'use strict'
let account,annual=false,selectedOffer=null,signUp=false,attachment=null
const dollars=n=>'$'+(n/100).toFixed(2)
async function webAPI(op,values={},auth=false){
 const r=await fetch((auth?'/api/studio':'/api/web')+'?op='+op,{method:'POST',headers:{'Content-Type':'application/json','X-Studio':'A3CFCN'},body:JSON.stringify(values),cache:'no-store',credentials:'same-origin'})
 if(r.ok&&op==='style')return r.blob()
 const result=await r.json()
 if(!r.ok)throw Error(result.error||'Please sign in again.')
 return result
}
function resetHeader(){
 $('#tabs').hidden=$('#tools').hidden=$('#quota').hidden=true
 $('#label').hidden=false
 $('#label').textContent='THUMBNAIL STUDIO'
 $('#status').lastChild.textContent=account.user||'Studio for web'
}
function plans(){
 resetHeader();view('plans')
 $('#already').textContent=account.active&&account.available?'Open my studio':account.user?'Manage my key':'Sign in or activate a key'
 $('#availability').textContent=account.offline?'Studio is offline right now. Please try again later and wait to pay.':account.available?'Pay the owner directly and receive your personal key.':'Generation is paused. Please wait to pay until it resumes.'
 if(account.offline)$('#already').textContent='Check again'
 showOffers(annual)
}
function showOffers(year){
 annual=year
 $('#monthly').setAttribute('aria-pressed',String(!year))
 $('#yearly').setAttribute('aria-pressed',String(year))
 $('#billingPeriod').setAttribute('aria-checked',String(year))
 const paths=['M5 5h4M7 3v4m9-3 1.8 5L22 11l-4.2 2L16 18l-2-5-4-2 4-2zM5 15v6m-3-3h6','M14 2 3 14h7l-1 8 12-13h-8z','M3 21V4h10v17M13 10h8v11M7 8h2m-2 4h2m-2 4h2m8-2h1m-1 3h1M2 21h20']
 const container=$('#offers')
 container.replaceChildren()
 const rows=account.offers.filter(o=>!o.months||o.months===(year?12:1))
 rows.forEach((v,i)=>{
  const box=document.createElement('article')
  box.className='offer '+['white','blue','green'][i]
  const monthly=i?v.cents/v.months:0,allocation=v.limit*6
  const details=[['Basic quality','16:9 thumbnails','By approval, one trial per account'],['HD thumbnails','All four aspect ratios','20 art styles'],['HD thumbnails','All four aspect ratios','5× the Pro credits']][i]
  box.innerHTML=(i===1?'<span class="ribbon">FOR CREATORS</span>':'')+'<span class="badgeArt"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[i]+'"/></svg></span>'+
   '<h3>'+v.name+'</h3><span class="for">'+['Try Studio','For developers','For studios'][i]+'</span>'+
   '<div class="rate"><strong class="amount">'+(i?dollars(monthly):'$0')+'</strong>'+(i?'/month':'forever')+'</div>'+
   '<span class="paidAt">'+(i?dollars(v.cents)+' upfront '+(year?'per year':'per month'):'No payment required')+'</span>'+
   '<strong class="credits">'+(i?v.limit+' credits / month':'3 free credits')+'</strong>'+
   '<span class="splitPrice">'+(i?dollars(monthly-allocation)+' plan + '+dollars(allocation)+' generation / mo':'Then 1 credit each month')+'</span>'+
   '<ul>'+details.map(x=>'<li>'+x+'</li>').join('')+'</ul><button>'+(i?'Choose '+v.name:'Request free access')+'</button>'
  box.querySelector('button').onclick=()=>enterWeb(v)
  box.querySelector('button').disabled=!!account.offline
  container.append(box)
 })
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)container.animate?.([{opacity:0.6,transform:'translateY(4px)'},{opacity:1,transform:'none'}],{duration:280,easing:'ease-out'})
}
function enterWeb(offer){
 selectedOffer=offer
 if(!account.user)joinWeb(!!offer)
 else if(account.active&&!offer)openWeb()
 else redeem()
}
function joinWeb(register){
 signUp=register;resetHeader();view('join')
 $('#joinTitle').textContent=register?'Create account':'Welcome back'
 $('#joinHint').textContent=(selectedOffer?selectedOffer.name+' · '+dollars(selectedOffer.cents)+' upfront. ':'')+'Your web key is linked to your Studio account. Use the same login on Mac and Windows.'
 $('#joinSubmit').textContent=register?'Create account':'Sign in'
 $('#switchAccount').textContent=register?'Already registered? Sign in':'Create a new account'
 $('#pass').autocomplete=register?'new-password':'current-password'
 $('#authError').textContent=''
}
function copyRequest(){
 const v=selectedOffer
 return 'A3CFCN web · '+(v?v.name+' '+(v.months===12?'yearly':v.months===1?'monthly':'trial')+' · '+dollars(v.cents):'Activation')+'\nAccount code\n'+account.device
}
async function redeem(){
 resetHeader();view('redeem')
 const v=selectedOffer
 $('#backEditor').hidden=!account.active||!account.available
 $('#webKey').value='';$('#manualCopy').hidden=true;$('#redeemError').textContent=''
 $('#redeemTitle').textContent=v?v.name+' access':'Activate Studio'
 $('#receipt').textContent=account.available?(v?.cents?'Pay '+dollars(v.cents)+' once, directly to the owner. '+v.limit+' credits each month for '+v.months+(v.months===1?' month.':' months.'):'Web keys are issued manually.'):'Setup is in progress. Don’t send money until web generation is live.'
 $('#purchaseTitle').textContent='Discord · devexxing'
 $('#purchaseHelp').textContent='Copy your request and send it to the owner. Never share your password or activation key.'
 $('#webID').textContent='Preparing account code…';$('#copyOrder').disabled=$('#submitKey').disabled=true
 try{
  if(!account.device)account=await webAPI('code')
  $('#webID').textContent=account.device.slice(0,23)
  $('#copyOrder').disabled=$('#submitKey').disabled=false
 }catch(e){$('#redeemError').textContent=e.message}
}
function accountPanel(){
 dialog('<h2>Your web plan</h2><p id="webUser"></p><div class="note" id="webBalance"></div><button class="main" data-p="plans">Compare plans</button><button class="soft full" data-p="key">Switch or renew key</button><button class="text center" data-p="logout">Sign out</button>')
 $('#webUser').textContent=account.user+' · '+state.plan.name
 $('#webBalance').textContent=state.plan.remaining+' of '+state.plan.limit+' credits left · '+state.plan.status+' UTC. Gallery files are saved in this browser only.'
}
function openWeb(){
 selectedOffer=null
 if(!account.active||!account.available){redeem();return}
 clearMedia()
 ready({active:true,configured:true,plan:account.plan,device:account.device.slice(0,23)})
 checking=false;conn='ready'
 $('#connected').textContent=account.user
 $('#status').lastChild.textContent='Web studio'
 $('#creator .foot').textContent='1 credit per image · Your idea and references go to OpenAI'
 $('#working .smallnote').textContent='Keep this tab open. Your image will be saved in this browser.'
 $('#cancel').hidden=true
 $('#ratios button').hidden=false
 $$('#ratios button').forEach(b=>b.disabled=account.plan.name==='Free'&&b.dataset.value!=='16:9')
 if(account.plan.name==='Free'){draft.ratio='16:9';update()}
 $$('#styles .styleart').forEach((el,i)=>picture('style',i,el))
}
async function startWeb(){
 try{
  account=await webAPI('status')
  $('#monthly').onclick=()=>showOffers(false)
  $('#yearly').onclick=()=>showOffers(true)
  $('#billingPeriod').onclick=()=>showOffers(!annual)
  $('#already').onclick=()=>account.offline?location.reload():enterWeb(null)
  $('#switchAccount').onclick=()=>joinWeb(!signUp)
  $('#accountForm').onsubmit=async e=>{
   e.preventDefault();$('#joinSubmit').disabled=true
   try{
    await webAPI(signUp?'register':'login',{handle:$('#handle').value,password:$('#pass').value},true)
    $('#pass').value=''
    account=await webAPI('status')
    if(account.active&&!selectedOffer)openWeb()
    else await redeem()
   }catch(e){$('#authError').textContent=e.message}
   finally{$('#joinSubmit').disabled=false}
  }
  $('#copyOrder').onclick=async()=>{
   try{await navigator.clipboard.writeText(copyRequest());toast('Request copied. Send it to devexxing on Discord.')}
   catch{$('#manualCopy').hidden=false;$('#manualCopy').value=copyRequest();$('#manualCopy').select()}
  }
  $('#submitKey').onclick=async()=>{
   $('#submitKey').disabled=true;$('#redeemError').textContent=''
   try{
    account=await webAPI('activate',{key:$('#webKey').value.trim()})
    $('#webKey').value=''
    if(account.available)openWeb()
    else $('#redeemError').textContent='Key verified. Web generation is still offline.'
   }catch(e){$('#redeemError').textContent=e.message}
   finally{$('#submitKey').disabled=false}
  }
  $('#backEditor').onclick=()=>account.available?openWeb():plans()
  document.addEventListener('click',async e=>{
   const a=e.target.closest('[data-p]')?.dataset.p
   if(a==='plans')plans()
   if(a==='key'){selectedOffer=null;redeem()}
   if(a==='logout'){
    try{await webAPI('logout',{},true);location.replace('/app')}catch{toast('Couldn’t sign out. Try again.')}
   }
  })
  const win=document.createElement('a')
  win.href='/app/windows';win.id='oldWin';win.textContent='Windows connector'
  $('footer div').prepend(win)
  if(account.offline)plans()
  else if(location.search==='?login'&&!account.user)joinWeb(false)
  else if(location.pathname==='/plans')plans()
  else if(account.active&&account.available)openWeb()
  else if(account.user)redeem()
  else plans()
 }catch(e){$('#loadHelp').textContent='Couldn’t load Studio. Refresh to try again.'}
}
