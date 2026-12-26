let ai=false,voice=false,source=null,chosen=null,likeOnly=false,settings,toastTimer,anchor,projects=[],hoverPop=false,abort,original='',enhanced='',dirty=false
try{settings=JSON.parse(localStorage.getItem('meadowPrefs'))}catch{}
settings={name:'Artist',motion:!matchMedia('(prefers-reduced-motion: reduce)').matches,ratio:'16:9',style:'Auto',...settings}
function pref(){try{localStorage.setItem('meadowPrefs',JSON.stringify(settings))}catch{}}
function toast(text){let node=$('#toast');node.textContent=text;node.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>node.hidden=true,3100)}
const pop=$('#pop'),modal=$('#modal'),idea=$('#idea'),body=$('#dialogBody')
function hidePop(){pop.hidden=true;anchor?.classList.remove('on');anchor=null}
function popup(btn,title,rows,fn){
 let same=anchor===btn;hidePop();if(same)return
 anchor=btn;btn.classList.add('on')
 pop.innerHTML='<h3>'+esc(title)+'</h3>'+rows.map(([icon,name,line,active],i)=>'<button data-row="'+i+'" role="menuitemradio" aria-checked="'+!!active+'">'+icon+'<span>'+esc(name)+(line?'<small>'+esc(line)+'</small>':'')+'</span>'+(active?ico('check',16):'')+'</button>').join('')
 pop.hidden=false;pop.style.maxHeight=(innerHeight-32)+'px'
 let r=btn.getBoundingClientRect(),h=pop.offsetHeight
 pop.style.top=clamp(r.bottom+h+15<innerHeight?r.bottom+9:r.top-h-8,10,innerHeight-h-10)+'px';pop.style.left=clamp(r.left,10,innerWidth-pop.offsetWidth-10)+'px'
 pop.querySelectorAll('button').forEach(x=>x.onclick=()=>{hidePop();fn(Number(x.dataset.row))})
}
document.addEventListener('pointerdown',e=>{if(!pop.contains(e.target)&&!anchor?.contains(e.target))hidePop()})
window.addEventListener('scroll',hidePop,{passive:true})
function openModal(title,content,variant=''){
 hidePop();modal.className=variant
 body.innerHTML='<div class="topline"><h2 id="modalHeading">'+esc(title)+'</h2><button class="x" id="dismiss" aria-label="Close">'+ico('close',21)+'</button></div>'+content
 if(!modal.open)modal.showModal();modal.scrollTop=0
 document.body.classList.add('open')
 act('#dismiss',closeModal)
}
function closeModal(){if(dirty&&!confirm('Discard unsaved edits?'))return false;dirty=false;modal.close();document.body.classList.remove('open');return true}
modal.oncancel=e=>{e.preventDefault();closeModal()}
modal.onclick=e=>{if(e.target===modal)closeModal()}
function matchScene(){
 let v=idea.value.trim()
 let row=$('#matching')
 row.hidden=!!source||ai||!v
 if(!row.hidden){
  let s=choose(v===enhanced?original:v,null,settings.style)
  if(row.dataset.id!==s[0]){
   row.dataset.id=s[0]
   $('#matched').innerHTML='<img src="'+M[s[0]]+'" alt=""><span>Local scene</span> '+esc(s[1])
  }
 }
}
function browse(){
 openModal('Choose artwork','<div class="picker">'+scenes.map(([id,label],i)=>'<button data-idx="'+i+'"><img src="'+M[id]+'" alt=""><b>'+esc(label)+'</b></button>').join('')+'</div>','pickerModal')
 $$('.picker button').forEach(el=>el.onclick=()=>{
  const s=scenes[el.dataset.idx];closeModal()
  reference(M[s[0]],s[1],s[0]);fit();idea.focus()
 })
}
act('#matched',browse);act('#browse',browse)
function drawOptions(){
 matchScene()
 $('#style').innerHTML=ico('palette')+'<span>'+(settings.style==='Auto'?'Style':esc(settings.style))+'</span>'+ico('down',13)
 $('#ratio').innerHTML=ico(sizes.find(x=>x[0]===settings.ratio)[1])+'<span>'+settings.ratio+'</span>'+ico('down',13)
 $('#engine').innerHTML=ico(ai?'stars':'device',15)+('Remix')+ico('down',12)
 $('#refHint').textContent='Source for remix'
 $('#enhance').title=(idea.value===enhanced&&enhanced)?'Undo enhancement':'Enhance prompt'
}
act('#style',()=>popup($('#style'),'Visual style',looks.map(([n,image,line])=>['<img src="'+M[image]+'" alt="">',n,line,n===settings.style]),i=>{settings.style=looks[i][0];pref();drawOptions()}))
act('#ratio',()=>popup($('#ratio'),'Canvas size',sizes.map(([n,icon,line,x,y])=>[ico(icon),n+'  ·  '+line,x+' × '+y+' px',n===settings.ratio]),i=>{settings.ratio=sizes[i][0];pref();drawOptions()}))
let examples=[0,2,3,1]
function samples(){
 const node=$('#examples')
 node.innerHTML=examples.map((i,j)=>{let [id,title]=scenes[i];return '<button class="sample" aria-label="Try '+esc(title)+'" title="Use this prompt" data-s="'+i+'"><img alt="" draggable="false" src="'+M[id]+'"><em>'+esc(title)+'</em><span>'+ico('arrow',15)+'</span></button>'}).join('')
 node.querySelectorAll('.sample').forEach((el,i)=>{
  if(settings.motion)el.animate([{opacity:.42,translate:'0 21px',scale:.94},{opacity:1,translate:'0 0',scale:1}],{duration:560,easing:'cubic-bezier(.16,.76,.35,1)',delay:i*51,fill:'backwards'})
  el.onpointermove=e=>{const r=el.getBoundingClientRect();el.style.setProperty('--ry',((e.clientX-r.left)/r.width-.5)*12+'deg');el.style.setProperty('--rx',(.5-(e.clientY-r.top)/r.height)*12+'deg')}
  el.onclick=()=>{let start=el.getBoundingClientRect();sample(scenes[+el.dataset.s]);soar(start,$('#attached img'))}
 })
}
function fit(){idea.style.height='68px';idea.style.height=Math.min(160,Math.max(68,idea.scrollHeight))+'px'}
function reference(src,title,id=null){
 chosen=src?id:null;source=src;$('#attached').hidden=!src
 if(src){$('#attached img').src=src;$('#refTitle').textContent=title}else $('#attached img').removeAttribute('src')
 $('#add span').textContent=src?'Replace':'Add image';matchScene()
}
function sample(scene){reference(M[scene[0]],scene[1],scene[0]);idea.value=scene[3];settings.style=scene[4];drawOptions();fit();idea.focus();idea.scrollTop=0;$('.composer').scrollIntoView({block:'nearest',behavior:settings.motion?'smooth':'instant'})}
function shuffle(){let pool=scenes.map((_,i)=>i).filter(i=>!examples.includes(i));examples=Array.from({length:4},()=>pool.splice(Math.floor(Math.random()*pool.length),1)[0]);samples()}
act('#shuffle',shuffle)
act('#detach',()=>{reference(null);matchScene()})
act('#add',()=>$('#upload').click())
async function asUrl(file){
 if(!file||!/^image\/(png|jpeg|webp|avif)$/i.test(file.type)||file.size>24*1024*1024)throw Error('Choose a PNG, JPEG, AVIF or WebP under 24 MB.')
 const bitmap=await createImageBitmap(file)
 const c=document.createElement('canvas'),s=Math.min(1,2560/Math.max(bitmap.width,bitmap.height))
 c.width=Math.max(1,Math.round(bitmap.width*s));c.height=Math.max(1,Math.round(bitmap.height*s));c.getContext('2d').drawImage(bitmap,0,0,c.width,c.height);bitmap.close()
 return c.toDataURL('image/webp',.97)
}
async function attach(f){if(!f)return;try{const url=await asUrl(f);switchTab(false);reference(url,f.name);idea.focus()}catch(e){toast(e.message)}}
$('#upload').onchange=e=>{attach(e.target.files[0]);e.target.value=''}
document.addEventListener('paste',e=>{if(e.clipboardData.files[0]&&!modal.open){e.preventDefault();attach(e.clipboardData.files[0])}})
document.ondragover=e=>{if(e.dataTransfer.types.includes('Files')){e.preventDefault();if(!modal.open)$('.composer').classList.add('dropping')}}
document.ondragleave=e=>{if(!e.relatedTarget)$('.composer').classList.remove('dropping')}
document.ondrop=e=>{e.preventDefault();$('.composer').classList.remove('dropping');if(!modal.open)attach(e.dataTransfer.files[0])}
idea.oninput=()=>{fit();drawOptions()}
idea.onkeydown=e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();generate()}}
act('#enhance',()=>{
 if(!idea.value.trim()){sample(scenes[examples[Math.floor(Math.random()*4)]]);return}
 if(idea.value===enhanced){idea.value=original;enhanced=''}else{original=idea.value;enhanced=brief(original,settings.style,settings.ratio,!!source).slice(0,1600);idea.value=enhanced}
 drawOptions();fit();idea.scrollTop=0;idea.focus()
})
function rail(){let b=$('header nav .selected'),n=$('header nav');n.style.setProperty('--tab',b.offsetWidth+'px');n.style.setProperty('--left',b.offsetLeft+'px')}
function switchTab(lib){
 hidePop();$('#create').hidden=lib;$('#library').hidden=!lib
 $('#createTab').classList.toggle('selected',!lib);$('#galleryTab').classList.toggle('selected',lib)
 $('#createTab').setAttribute('aria-pressed',!lib);$('#galleryTab').setAttribute('aria-pressed',lib)
 document.body.classList.toggle('viewLib',lib);rail()
 if(lib)gallery();else matchScene()
 window.scrollTo(0,0)
}
act('#brand',e=>{e.preventDefault();switchTab(false)})
act('#createTab',()=>switchTab(false));act('#galleryTab',()=>switchTab(true))
act('#new',()=>{switchTab(false);reference(null);idea.value='';fit();drawOptions();idea.focus()})
function soundOff(){const a=track;a.pause();voice=false;$('#sound').innerHTML=ico('mute');$('#sound').classList.remove('active');$('#sound').title='Play meadow sounds';$('#sound').setAttribute('aria-label',$('#sound').title)}
let track
act('#sound',async()=>{
 if(!track){track=new Audio(M.ambient);track.loop=true;track.volume=.38}
 if(voice)return soundOff()
 try{await track.play();voice=true;$('#sound').innerHTML=ico('volume');$('#sound').classList.add('active');$('#sound').title='Mute meadow sounds';$('#sound').setAttribute('aria-label',$('#sound').title)}
 catch{toast('Playback is unavailable in this browser.')}
})
function init(){
 $('#panorama').src=M.valley;$('#cloud').src=M.cloud;$('#avatar').src=M.brand
 decorate();drawOptions();samples();rail();document.fonts.ready.then(rail);addEventListener('resize',()=>{rail();hidePop()})
}
window.addEventListener('keydown',e=>{if(e.key==='Escape'){hidePop();if(abort)$('#cancel').click()}})
