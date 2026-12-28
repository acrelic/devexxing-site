'use strict'
const $=q=>document.querySelector(q), $$=q=>[...document.querySelectorAll(q)]
const icons={
 link:'M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2',
 gear:'M10 3l1-2h2l1 2 3 1 2-1 2 3-1 2 1 2 2 1v3l-2 1-1 2 1 2-2 2-2-1-3 1-1 2h-2l-1-2-3-1-2 1-2-2 1-2-1-2-2-1v-3l2-1 1-2-1-2 2-3 2 1z M16 12a4 4 0 1 0-8 0 4 4 0 1 0 8 0',
 clock:'M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v5l3 2',
 brush:'M9 15l-1-3L19 2l3 3-10 11zM8 15c-6-2-3 5-6 6 6 2 10-2 6-6',
 key:'M21 7a6 6 0 0 1-8 6L5 21H2v-4l8-8a6 6 0 0 1 11-2M17 7h.1M7 13l3 3',
 copy:'M10 8h9q2 0 2 2v9q0 2-2 2h-9q-2 0-2-2v-9q0-2 2-2z M4 15H3V3h12v1',
 shield:'M12 2l9 4v5c0 5-4 8-9 11-5-3-9-6-9-11V6zM8 12l3 3 5-6',
 spark:'M10 4Q10 13 1 13q9 0 9 9 0-9 9-9-9 0-9-9zM19 1v6M16 4h6M19 18v4M17 20h4',
 chip:'M5 5h14v14H5zM9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3M10 10h4v4h-4z',
 out:'M13 3h8v8M21 3L10 14M10 5H4v15h15v-6',
 x:'M6 6l12 12M6 18L18 6',back:'M19 12H4M10 6l-6 6 6 6',
 repeat:'M20 5v6h-6M4 19v-6h6M20 11a8 8 0 0 0-15-3M4 13a8 8 0 0 0 15 3',
 save:'M12 3v12M7 10l5 5 5-5M4 16v5h16v-5',
 monitor:'M3 4h18v13H3zM12 17v4M7 21h10'
}
function draw(){for(const el of $$('[data-i]')){el.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" class="ico" viewBox="0 0 24 24"><path d="'+icons[el.dataset.i]+'"/></svg>');delete el.dataset.i}}
const host='http://127.0.0.1:49352/'
const online=location.pathname!=='/app/windows'
let session=''
try{session=sessionStorage.getItem('a3.tab')||''}catch{}
const pairInput=$('#pairCode'),pairButton=$('#pairNow')
let waitingForPC=false, nextPoll=0, sync=Promise.resolve(), liveEpoch=0
function rememberSession(value){
 session=value
 try{if(value)sessionStorage.setItem('a3.tab',value);else sessionStorage.removeItem('a3.tab')}catch{}
}
function pairStatus(text,wait=false){
 $('#pairError').textContent=text
 $('#pairError').classList.toggle('wait',wait)
 pairButton.disabled=pairInput.disabled=wait
}
function startPairing(why=''){
 clearTimeout(nextPoll);waitingForPC=false;liveEpoch++
 rememberSession('')
 finish()
 state={};conn='checking';current=null;liveId='';hasRef=false
 checking=false
 $('#refpic').removeAttribute('src');$('#heroimg').removeAttribute('src')
 $('#tiles').replaceChildren()
 $('#detail').replaceChildren()
 $$('#styles .styleart').forEach(el=>el.style.backgroundImage='none')
 for(const url of objectURLs)URL.revokeObjectURL(url)
 objectURLs.clear()
 $('#key').value='';pairInput.value=''
 $('#status').lastChild.textContent='Windows connector'
 $('#status').classList.remove('warn')
 $('#tools').hidden=$('#tabs').hidden=$('#quota').hidden=$('#exitWeb').hidden=true
 $('#label').hidden=false;$('#label').textContent='THUMBNAIL STUDIO'
 view('pair')
 pairStatus(why)
}
function failure(err){
 if(err.name==='AbortError'||err.name==='TimeoutError')return 'The connection timed out. Check the connector window and try again.'
 return 'Couldn’t reach the connector. Open it on this PC and allow local network access in your browser.'
}
async function request(path,data,ticket=session){
 if(online)return webMedia(data)
 const headers={'Content-Type':'application/json'}
 if(ticket)headers['X-Studio-Session']=ticket
 const resp=await fetch(host+path,{method:'POST',headers,body:JSON.stringify(data),credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(125000)})
 if(resp.status===401){throw Object.assign(new Error('Your connection ended. Enter the new pairing code.'),{lost:true})}
 if(!resp.ok){const e=await resp.json().catch(()=>({}));throw Object.assign(new Error(e.error||'Open the connector and try again.'),{handled:true})}
 return path==='media'?resp.blob():resp.json()
}
pairInput.addEventListener('input',()=>{
 let v=pairInput.value.replace(/\D/g,'').slice(0,8)
 pairInput.value=v.length>4?v.slice(0,4)+' '+v.slice(4):v
 pairStatus('')
})
pairInput.addEventListener('keydown',e=>{if(e.key==='Enter')pairButton.click()})
pairButton.onclick=async()=>{
 if(pairButton.disabled)return
 let code=pairInput.value.replace(/\s/g,'')
 if(!/^[0-9]{8}$/.test(code)){pairStatus('Enter the eight digits shown in your Windows connector.');pairInput.focus();return}
 pairStatus('Allow local network access if prompted, then confirm this site in the connector window.',true)
 const reminder=setTimeout(()=>pairStatus('Still waiting. Check for a Windows prompt. If nothing opens, use Chrome or Edge on this PC and allow local network access for this site.',true),9000)
 try{
   const r=await request('pair',{code},'')
   if(!/^[0-9a-f]{64}$/.test(r.session))throw Error()
   rememberSession(r.session);pairInput.value='';pairStatus('Opening Studio…',true)
   post('ready')
 }catch(e){
   pairStatus(e.handled||e.lost?e.message:'Pairing failed. Open this page in Chrome or Edge on the same PC. Allow local network access, then try a fresh code from the connector.')
 }finally{clearTimeout(reminder)}
}
$('#exitWeb').onclick=()=>{
 if(busy||login){toast('Cancel the current job before disconnecting.');return}
 if(!confirm('Disconnect this tab? Your gallery and plan will stay on this PC.'))return
 post('disconnect')
}
function emit(action,data){receive({data:{action,data}})}
function schedule(){
 clearTimeout(nextPoll)
 if(!session)return
 nextPoll=setTimeout(()=>post('poll'),waitingForPC||busy||login?500:25000)
}
function post(action,extras={}){
 if(online){webAction(action,extras).catch(e=>emit('error',e.message));return}
 if(action==='install'){window.open('https://developers.openai.com/codex/cli/','_blank','noopener,noreferrer');return}
 if(action==='save'){downloadPNG(extras);return}
 if(!session){startPairing();return}
 if(['pick','import','remove','accept','browse','login','renewal'].includes(action))toast('Check your Windows connector window')
 let stamp=liveEpoch
 const send=async()=>{
  if(stamp!==liveEpoch||!session)return
  clearTimeout(nextPoll)
  try{
   const packet=await request('call',{action,...extras})
   if(liveEpoch!==stamp)return
   if(packet.closed){startPairing('Disconnected. Use the new code to reconnect.');return}
   waitingForPC=!!packet.waiting
   let gotReady=false
   for(const event of packet.events||[]){
    if(event.action==='ready'){
     gotReady=true;$('#exitWeb').hidden=false
     pairStatus('');clearMedia()
    }
    emit(event.action,event.data)
   }
   if(action==='ready'&&!gotReady&&screen==='pair'&&!waitingForPC)pairStatus('Reconnecting to your previous session…',true)
   if(action==='poll'&&screen==='pair'&&!waitingForPC&&!gotReady)post('ready')
  }catch(e){
   if(stamp!==liveEpoch)return
   if(e.handled&&action!=='ready'){emit('error',e.message)}
   else if(e.handled&&action==='ready'){waitingForPC=true;pairStatus('Waiting for this PC to finish the previous action…',true)}
   else startPairing(e.lost?e.message:failure(e))
  }finally{if(stamp===liveEpoch)schedule()}
 }
 sync=sync.then(send,send)
}
const objectURLs=new Set(),pending=[]
let fetching=0
function clearMedia(){
 for(const url of objectURLs)URL.revokeObjectURL(url)
 objectURLs.clear();pending.length=0
}
function pump(){
 while(fetching<3&&pending.length){
   const f=pending.shift();fetching++
   f().finally(()=>{fetching--;pump()})
 }
}
function picture(kind,id,el){
 const stamp=liveEpoch,key=kind+id
 el.dataset.media=key
 pending.push(async()=>{
   if(stamp!==liveEpoch||!el.isConnected||el.dataset.media!==key||(!online&&!session))return
  try{
    const blob=await request('media',{kind,id:String(id)})
    if(stamp!==liveEpoch||!el.isConnected||el.dataset.media!==key)return
    let url=URL.createObjectURL(blob);objectURLs.add(url)
    if(kind==='style'){
     el.style.backgroundImage='url("'+url+'")'
     const t=$$('#allLooks .styleart')[id]
     if(t)t.style.backgroundImage=el.style.backgroundImage
    }else{
     if(objectURLs.has(el.src)){URL.revokeObjectURL(el.src);objectURLs.delete(el.src)}
     el.src=url
    }
  }catch(e){if(e.lost&&stamp===liveEpoch)startPairing(e.message);else if(kind==='art')toast('Couldn’t load the image. Try opening Gallery again.')}
 })
 queueMicrotask(pump)
}
async function downloadPNG({id,mode}){
 try{
  const blob=await request('media',{kind:'download',id,mode})
  const url=URL.createObjectURL(blob)
  const link=document.createElement('a')
  link.download='A3CFCN-'+id.slice(0,8)+(mode==='large'?'-2x':mode==='full'?'-full':'')+'.png'
  link.href=url;document.body.append(link);link.click();link.remove()
  setTimeout(()=>URL.revokeObjectURL(url),20000)
 }catch(e){if(e.lost)startPairing(e.message);else toast(e.handled?e.message:'Couldn’t export the image. Check the connector.')}
}
function beginStudio(){
 if(online){startWeb();return}
 if(session){
  view('pair');pairStatus('Reconnecting to this PC…',true);post('ready')
 }else startPairing()
}

let state={},draft={idea:'',style:'Original',ratio:'16:9',variation:0,caption:''},timer=0,previous=-1
function toast(s){
 clearTimeout(timer)
 const t=$('#toast')
 ;($('#modal').open?$('#modal'):document.body).append(t)
 t.textContent=s;t.hidden=false;timer=setTimeout(()=>{t.hidden=true},3800)
}
const looks=["Original","Bubbles","Cinematic","Low poly","Dreamy","NEW BACON","Studio V2","Showcase V4","B03","A01 Classic","A04 Comic","A05 Smirk","A07 Strength","A08 Aura","A09 Growth","A11 Impact","B03 Strain","BB01 Accuracy","BB02 Power","BB03 Portrait"],formats=['16:9','1:1','3:1','4:5']
const ideas=[
 'Bacon leaps for a last-second dunk as a giant defender smashes through the backboard, shards hanging in midair.',
 'Bacon climbs a vertical ladder into the clouds while a glowing shadow version of him grabs the rung below.',
 'A tiny dragon hatches in Bacon’s arms on a floating island. The mother dragon rises through the sunset behind them.',
 'The elevator doors are one hand apart. Bacon grabs a falling teammate as a white mask emerges behind them.',
 'Bacon drifts a silver supercar through a rain-soaked tunnel, the tires missing a rolling vault door by an inch.',
 'Two players struggle to tip an enormous golden honey jar into a hive as the queen bee catches them.',
 'Bacon rides a swordfish past a stranded pirate ship. A colossal sea creature rises in the turquoise wake.'
]
function update(){
 $('#count').textContent=$('#idea').value.length+' / 1600'
 $('#stylehint').textContent=['Bold ink','Electric aura','Dramatic light','Studio shapes','Soft sunlight'][looks.indexOf(draft.style)] || draft.style
 $$('.options button').forEach(b=>{const sel=b.dataset.value===draft[b.dataset.field];b.classList.toggle('selected',sel);b.setAttribute('aria-pressed',String(sel))})
}
function fill(d){
 draft=d;$('#idea').value=d.idea;$('#caption').value=d.caption;update()
}
let checking=true,backTo='creator',info={state:'checking',file:'',version:''}
const hint={checking:'Checking Codex',ready:'ChatGPT connected',unknown:'Check Codex',login:'Sign in',api:'Switch login',missing:'Get Codex',changed:'Review Codex',review:'Connect Codex',old:'Update Codex'}
const guide={
 checking:['Checking this PC','Looking for a local Windows installation of Codex CLI.', 'Looking for Codex CLI','Waiting for Codex','Checking…','check'],
 missing:['Install Codex CLI','Open the official guide, select Windows and install Codex CLI. Come back here and click Refresh.','Not found on this PC','Waiting for installation','Open installation guide','install'],
 review:['Connect your Codex CLI','Check the installation below. Choose Browse if you want to use another copy. Only approve an installation you trust.','Found on this PC','Checked after you approve','Use this installation','accept'],
 changed:['Review your installation','Codex has changed since you last connected. Confirm the new version if you updated it, or select another installation.','A new or updated file was found','Waiting for approval','Approve installation','accept'],
 unknown:['Check your connection','Studio couldn’t confirm your Codex login. Try signing in again or updating your Windows installation.','Check this installation','Login not confirmed','Sign in with ChatGPT','login'],
 old:['Update Codex CLI','This installation is missing commands Studio needs. Install the latest Windows release, then click Refresh.','Update required','Waiting for update','Open update guide','install'],
 login:['Sign in to Codex','Use your own ChatGPT account. Complete sign-in in your browser and come back here.','Installed','Sign-in required','Sign in with ChatGPT','login'],
 api:['Choose your account','Your CLI is configured for API billing. This version uses ChatGPT sign-in. Signing in here will also change your local Codex login.','Installed','API login detected','Switch to ChatGPT','login'],
 waiting:['Finish in your browser','Complete sign-in on the official OpenAI page. Studio will check the connection when you return.','Installed','Waiting for browser','Cancel sign-in','cancel'],
 ready:['Your studio is ready','Your local Codex CLI is signed in. Describe a game scene, choose a style and create your first thumbnail.','Installed','Signed in with ChatGPT','Open studio','next']
}
function setupBar(open){
 $('#label').hidden=state.active&&!open
 $('#tools').hidden=$('#tabs').hidden=!state.active||open
 $('#label').textContent=open?'STUDIO SETUP':'THUMBNAIL STUDIO'
}
function ready(o){
 state=o;balance(o.plan)
 $('#device').textContent=o.device;$('#key').value='';$('#keyError').textContent=''
 $('#lockTitle').textContent=o.status==='Expired'?'Renew your studio':'Unlock your studio'
 $('#status').lastChild.textContent=o.active?'Studio activated':o.status==='Expired'?'Renewal required':'Local activation'
 backTo='creator';checking=o.active;conn='checking'
 info={state:'checking',file:'',version:''}
 if(!o.active){
   finish();current=null;liveId='';hasRef=false;$('#tiles').replaceChildren()
   $('#heroimg').removeAttribute('src');$('#refpic').removeAttribute('src');$('#attached').hidden=true
   $('#addref').hidden=false;$('#countHint').hidden=false;$('#formtitle').textContent='New artwork'
   fill({idea:'',caption:'',variation:0,ratio:'16:9',style:'Original'})
   setupBar(false);view('unlock');return
 }
 const setup=!o.configured
 setupBar(setup);view(setup?'setup':'creator')
 if(setup)renderSetup()
 if(!setup&&o.plan&&o.plan.remaining===0)showPlan()
}
function runCheck(a){
 if(checking||login)return
 checking=true;renderSetup();post(a)
}
function showConnect(){
 if(online){accountPanel();return}
 if(screen!=='setup')backTo=screen==='failed'?'creator':screen
 setupBar(true);view('setup');$('#privacy').open=false
 renderSetup()
 if(!checking&&conn!=='review'&&conn!=='changed')runCheck('check')
}
function leaveSetup(){
 if(login)return
 setupBar(false);view(backTo)
 if(backTo==='creator')$('#idea').focus()
}
function receiveStatus(o){
 info=o;conn=o.state;checking=false;login=false
 $('#connected').textContent=hint[conn]
 $('[data-a="connection"]').classList.toggle('online',conn==='ready')
 $('#status').lastChild.textContent=conn==='ready'?'Activated   ·   Codex CLI':hint[conn]
 $('#status').classList.toggle('warn',conn!=='ready')
 if(screen==='setup')renderSetup()
}
function renderSetup(){
 const name=login?'waiting':checking?'checking':conn
 const [title,desc,installed,userState,label,act]=guide[name]
 $('#setupError').textContent=''
 $('#setupTitle').textContent=title
 $('#setupIntro').textContent=desc
 $('#installState').textContent=installed+(info.version&&name!=='checking'?'  ·  '+info.version:'')
 $('#loginState').textContent=userState
 $('#fileLine').hidden=!info.file||name==='checking'||name==='waiting'
 $('#pathView').textContent=info.file
 $('#installStep').classList.toggle('good',['ready','login','api','waiting'].includes(name))
 $('#accountStep').classList.toggle('good',name==='ready')
 $('#againLogin').hidden=name!=='ready'
 $('#unlink').hidden=!['ready','api','login','old','unknown','changed'].includes(name)
 $('#installStep button').disabled=login||checking
 const area=$('#setupActions');area.replaceChildren()
 const add=(parent,action,text,classes,icon)=>{
    const b=document.createElement('button');b.dataset.a=action;b.textContent=text;b.className=classes
    if(icon)b.dataset.i=icon
    parent.append(b);return b
 }
 add(area,act,label,login?'soft full':'main',({install:'out',accept:'link',next:'brush',login:'link',cancel:'x'})[act]).disabled=checking
 if(!login&&!checking){
  const row=document.createElement('div');row.className='row'
  add(row,'check','Refresh','text','repeat')
  if(name!=='ready')add(row,'later','Set up later','text')
  else add(row,'unlink','Forget installation','text')
  area.append(row)
 }
 draw()
}

Object.assign(icons,{
 image:'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2ZM3 17l5-5 4 4 4-5 5 5M13 8a1.5 1.5 0 1 0-3 0 1.5 1.5 0 1 0 3 0',
 grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 expand:'M3 9V3h6M15 3h6v6M3 15v6h6M15 21h6v-6',plus:'M4 12h16M12 4v16',down:'M6 9l6 6 6-6'
})
let current=null,screen='unlock',busy=false,conn='checking',elapsed,startAt=0,hasRef=false,login=false,liveId=''
function balance(p){
 state.plan=p
 const badge=$('#quota')
 badge.hidden=!p||p.expired
 if(!p||p.expired)return
 const none=p.remaining===0
 badge.title='View plan and change key'
 badge.classList.toggle('empty',none)
 badge.textContent=p.name+'   ·   '+p.remaining.toLocaleString()+' / '+p.limit.toLocaleString()+' left'
 $('#build span').textContent=none?'Enter a new plan key':'Generate thumbnail'
 $('#build').classList.toggle('empty',none)
 if($('#planName'))fillPlan(p)
}
function fillPlan(p){
 $('#planName').textContent=p.name
 $('#planLeft').textContent=p.remaining.toLocaleString()+' of '+p.limit.toLocaleString()+' left'
 $('#planBar').max=p.limit;$('#planBar').value=p.remaining
 $('#planBar').setAttribute('aria-label','Thumbnails remaining')
 $('#planDate').textContent=p.status+'   ·   Key #'+p.id
 $('#planInfo').textContent=p.remaining===0?'All thumbnails on this key have been used. You can still browse your gallery, import files and export images.':'Each new image, edit, regeneration or angle uses one credit when it reaches your gallery. Imports and exports are free.'
}
function showPlan(){
 if(online){accountPanel();return}
 if(!state.active||!state.plan||state.plan.expired)return
 dialog('<h2>Your plan</h2><section class="planBox"><div class="heading"><b id="planName"></b><strong id="planLeft"></strong></div><progress id="planBar" aria-label="Thumbnails used"></progress><small id="planDate"></small></section><p id="planInfo"></p><label>Device ID · Copy full code</label><div class="codebox"><code id="who"></code><button class="light" data-a="device">Copy</button></div><label for="renew">Switch or renew your plan</label><textarea id="renew" maxlength="512" rows="2" placeholder="Paste an A3R plan key"></textarea><p class="planHelp">Keep your previous key. You can switch back to use its remaining balance before it expires.</p><button data-a="renew" class="main">Apply key</button><button class="text center remove" data-a="renewal">Remove activation</button>')
 $('#who').textContent=state.device
 fillPlan(state.plan)
 if(!busy)post('balance')
}

function view(id){
 $('#modal').close();screen=id
 document.body.dataset.screen=id
 $$('.view').forEach(t=>t.hidden=t.id!==id)
 $('.card').scrollTop=0
 $$('nav button').forEach(b=>b.classList.toggle('selected',(b.dataset.a==='library')===(id==='gallery')))
}
function dialog(html,large=false){
 const m=$('#modal');document.body.append($('#toast'));$('#toast').hidden=true
 m.classList.toggle('large',large);$('#detail').innerHTML=html;draw()
 if(!m.open)m.showModal();m.scrollTop=0
}
function fresh(clear=true){
 if(clear){fill({idea:'',caption:'',variation:0,ratio:'16:9',style:'Original'});if(hasRef)post('drop')}
 view('creator')
}
function generate(v){
 if(busy||login)return
 if(!state.plan||state.plan.remaining<1){showPlan();return}
 const idea=$('#idea').value.trim()
 if(idea.length<3){view('creator');$('#idea').focus();return toast('Describe your scene first.')}
 if(conn!=='ready'){showConnect();return}
 draft={...draft,idea,caption:$('#caption').value.trim(),variation:v}
 busy=true;startAt=Date.now();$('#elapsed').textContent='0:00'
 $('#step').textContent='Preparing your scene';$('#cancel').disabled=false
 $('#making').textContent=draft.style+'   ·   '+draft.ratio
 view('working')
 $$('header button').forEach(b=>b.disabled=true)
 elapsed=setInterval(()=>{let s=Math.floor((Date.now()-startAt)/1000);$('#elapsed').textContent=Math.floor(s/60)+':'+String(s%60).padStart(2,'0')},500)
 post('generate',{draft})
}
function finish(){
 clearInterval(elapsed);busy=false;login=false
 $$('header button').forEach(b=>b.disabled=false)
}
function result(o){
 finish()
 current=o;fill({...o.draft})
 const [rw,rh]=draft.ratio.split(':').map(Number),factor=Math.floor(Math.min(o.width/rw,o.height/rh))
 const w=o.imported?o.width:rw*factor,h=o.imported?o.height:rh*factor
 $('#summary').textContent=o.imported?'Imported':draft.style+'   ·   '+draft.ratio
 $('#size').textContent=w+' × '+h+' px'
 $('#description').textContent=draft.idea
 $('#heroimg').removeAttribute('src');picture('art',o.id,$('#heroimg'))
 $('#enlarge').style.aspectRatio=w+'/'+h
 $('#enlarge').style.maxWidth='calc(43vh * '+(w/h)+')'
 $('#enlarge').title='View full image'
 $$('[data-a="again"],[data-a="variant"]').forEach(b=>b.hidden=o.imported)
 view('result')
}
function gallery(list){
 const tiles=$('#tiles');tiles.replaceChildren()
 $('#number').textContent=list.length?(list.length===1?'1 image':list.length+' images')+(online?' in this browser':' on this PC'):'Your finished artwork will appear here.'
 if(!list.length)tiles.innerHTML='<button data-a="create" class="main" data-i="plus">Create artwork</button>'
 for(const x of list){
  const b=document.createElement('button'),img=new Image(),line=document.createElement('strong'),meta=document.createElement('small')
  b.dataset.a='get';b.dataset.id=x.id;picture('thumb',x.id,img);img.loading='lazy';img.alt=''
  line.textContent=x.draft.idea;meta.textContent=(x.imported?'Import':x.draft.style+'  ·  '+x.draft.ratio)+'  ·  '+new Date(x.when).toLocaleDateString()
  b.append(img,line,meta);tiles.append(b)
 }
 draw();view('gallery')
}
function action(b){
 let a=b.dataset.a,id=current?.id
 if(busy&&a!=='cancel')return
 if(login&&a!=='cancel'&&a!=='close')return
 switch(a){
 case 'create':fresh(screen!=='creator'&&screen!=='failed');break
 case 'library':post('gallery');break
 case 'get':if(hasRef&&b.dataset.id!==liveId)post('drop');post('get',{id:b.dataset.id});break
 case 'idea':{let i;do{i=Math.floor(Math.random()*ideas.length)}while(i===previous);previous=i;$('#idea').value=ideas[i];update();break}
 case 'build':generate(0);break
 case 'again':generate(draft.variation);break
 case 'variant':generate((draft.variation+1)%4);break
 case 'revise':view('creator');$('#idea').focus();break
 case 'use':post('use',{id});fill({...current.draft,caption:'',idea:''});view('creator');$('#idea').focus();break
 case 'remove':post(a,{id});break
 case 'styles':{
   dialog('<h2>Choose your style</h2><p>Each style adds matching visual references to your scene.</p><div id="allLooks" class="options styles"></div>')
   looks.forEach((v,i)=>{
    const item=$$('#styles button')[i].cloneNode(true)
    item.hidden=false
    item.dataset.a='chooseLook'
    $('#allLooks').append(item)
   })
   $('#allLooks .selected')?.focus({preventScroll:true})
   break
 }
 case 'chooseLook':draft.style=b.dataset.value;$('#modal').close();update();break
 case 'select':draft[b.dataset.field]=b.dataset.value;update();break
 case 'connection':showConnect();break
 case 'check':case 'browse':case 'accept':case 'unlink': runCheck(a);break
 case 'login':login=true;renderSetup();post('login');break
 case 'next':leaveSetup();break
 case 'later':leaveSetup();break
 case 'renewal':post(a);break
 case 'cancel':b.disabled=true;post('cancel');break
 case 'activate':post('activate',{key:$('#key').value});break
 case 'close':if(login)post('cancel');$('#modal').close();break
 case 'more':dialog('<h2>Export PNG</h2><button class="soft full" data-a="save" data-mode="format">Current frame</button><button class="soft full" data-a="save" data-mode="full">Full image without cropping</button><button class="soft full" data-a="save" data-mode="large">2× size</button><p>2× uses local resizing and costs no additional generations.</p>');break
 case 'look':dialog('<img alt="Full artwork" id="largepic">',true);picture('art',id,$('#largepic'));break
 case 'save':$('#modal').close();post(a,{id,mode:b.dataset.mode});break
 case 'settings':case 'quota':showPlan();break
 case 'renew':post('activate',{key:$('#renew').value});break
 default:post(a)
 }
}
document.addEventListener('click',e=>{let b=e.target.closest('button[data-a]');if(b)action(b)})
$('#modal').addEventListener('cancel',()=>{if(login)post('cancel')})
$('#key').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();action($('[data-a="activate"]'))}}
$('#key').oninput=()=>$('#keyError').textContent='';$('#idea').oninput=update
$('#idea').onkeydown=e=>{
 if((e.metaKey||e.ctrlKey)&&e.key==='Enter'&&!e.isComposing&&!e.repeat){
  e.preventDefault()
  generate(0)
 }
}
$('#build').setAttribute('aria-keyshortcuts','Meta+Enter Control+Enter')
$('#build').title=/Mac/.test(navigator.platform)?'⌘ Return':'Ctrl + Enter'
for(const [list,id,field] of [[looks,'styles','style'],[formats,'ratios','ratio']])list.forEach((v,i)=>{
 const b=document.createElement('button');b.dataset.a='select';b.dataset.value=v;b.dataset.field=field
 b.innerHTML=(field==='style'?'<span class="styleart"></span>':'<i></i>')+(v==='Original'?'Original V1':v)
 $('#'+id).append(b)
})
for(let i=0;i<36;i++){let p=document.createElement('i');p.style.cssText='left:'+Math.random()*100+'%;top:'+Math.random()*115+'%;animation-delay:-'+Math.random()*8+'s';$('.glints').append(p)}
function receive(e){
 const {action:a,data:o}=e.data
 if(a==='ready'){
   $$('#styles .styleart').forEach((el,i)=>{if(o.active)picture('style',i,el);else el.style.backgroundImage='none'})
   ready(o);update()
 }
 if(a==='balance')balance(o)
 if(a==='toast')toast(o)
 if(a==='idle'){checking=false;if(screen==='setup')renderSetup()}
 if(a==='connection'){receiveStatus(o)}
 if(a==='progress'&&busy)$('#step').textContent=o
 if(a==='ref'){
  hasRef=!!o;$('#addref').hidden=hasRef;$('#attached').hidden=!hasRef;$('#refname').textContent=o?.name||''
  if(o)$('#refpic').src=o.thumb;else $('#refpic').removeAttribute('src')
  $('#countHint').hidden=hasRef
  $('#idea').placeholder=o?'Describe what to change and what to keep.':'Bacon jumps off a moving train just as a giant hand smashes through the bridge.'
  $('#formtitle').textContent=o?.name==='Your artwork'?'Edit artwork':'New artwork'
 }
 if(a==='result'){if(busy)liveId=o.id;result(o)}
 if(a==='gallery')gallery(o)
 if(a==='cancelled'){const was=busy;finish();$('#modal').close();if(was)view('creator');else if(screen==='setup')renderSetup();toast(was?'Generation stopped. Your idea is saved here.':'Sign-in cancelled')}
 if(a==='error'){
  const was=busy,auth=login;finish()
  checking=false
  if(screen==='setup'){renderSetup();$('#setupError').textContent=o;return}
  if(screen==='unlock'){$('#keyError').textContent=o;$('#key').focus();return}
  if(auth)$('#modal').close()
  if(was&&state.plan?.remaining===0){view('creator');showPlan()}else if(was){$('#reason').textContent=o;view('failed');post('check')}else toast(o)
 }
}
const refreshStyle=update
update=function(){
 refreshStyle()
 const n=looks.indexOf(draft.style)
 $$('#styles button').forEach((el,i)=>{el.hidden=i>3&&i!==(n>4?n:4)})
 $('#stylehint').textContent=n<5?$('#stylehint').textContent:'Reference matched'
}
draw();update();beginStudio()

function animateScene(){
 const sv=`<svg viewBox="-8 0 118 105" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="wingInk" x1="0" y1="0.5" x2="1" y2="0"><stop stop-color="#081645"/><stop offset=".18" stop-color="#0e64d8"/><stop offset=".46" stop-color="#00eaff"/><stop offset=".78" stop-color="#258cff"/><stop offset="1" stop-color="#262358"/></linearGradient><radialGradient id="wingBlue"><stop stop-color="#68ffff"/><stop offset=".6" stop-color="#019eff"/><stop offset="1" stop-color="#162bbb"/></radialGradient></defs>
 <g fill="#071736" stroke="#071736" stroke-width="1.8"><path d="M1 53Q11 20 69 8C103 1 101 13 96 24Q87 44 58 55Q76 70 68 85Q60 97 55 94Q52 99 42 95Q37 100 30 95Q23 95 17 89Q9 89 1 62Z"/>
 <path fill="url(#wingBlue)" d="M3 58Q41 51 58 62Q69 78 54 86Q48 90 43 86Q31 92 20 83Q6 78 3 58Z"/>
 <path fill="url(#wingInk)" d="M3 57Q15 23 72 13Q89 11 83 21Q69 57 3 57Z"/>
 <path d="M3 58Q26 32 78 16M3 58Q47 52 79 31M3 58Q46 56 68 69M3 58Q26 60 59 85M3 58Q19 67 34 92M3 58Q24 38 53 34L70 20" fill="none" stroke="#09235f" stroke-width="1.55"/>
 <g fill="ivory" stroke="none"><ellipse cx="92" cy="14" rx="3" ry="3"/><circle cx="87" cy="26" r="2"/><circle cx="81" cy="35" r="1.6"/><circle cx="72" cy="42" r="2.1"/><circle cx="67" cy="77" r="1.8"/><circle cx="58" cy="88" r="1.95"/><circle cx="45" cy="92" r="1.85"/><circle cx="31" cy="92" r="2.3"/><circle cx="20" cy="88" r="1.5"/></g></g></svg>`
 $$('.flight').forEach((el,i)=>{
  let wing=sv.replaceAll('wingBlue','blue'+i).replaceAll('wingInk','ink'+i)
  el.innerHTML='<div class="fly"><div class="butter">'+wing+wing.replaceAll('blue'+i,'other'+i).replaceAll('ink'+i,'purple'+i)+'<div></div></div></div>'
 })
}
window.addEventListener('DOMContentLoaded',animateScene)
