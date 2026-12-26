async function edit(record){
 if(!record.base){
  try{record=await request('open',null,record.id)}
  catch(e){toast(e.message);return}
 }
 const p={...record},base=await img(baseUrl(p))
 let overlay=p.logo?await img(p.logo):null
 dirty=!!p.unsaved
 openModal('Thumbnail editor',`<div class="workspace">
 <div class="workview">
  <div class="mat"><canvas id="canvas" aria-label="Thumbnail preview. Drag to move the selected layer."></canvas></div>
  <div class="footline"><button id="favorite" title="Toggle favorite" aria-label="Toggle favorite">${ico('heart')}</button><span id="format"></span><div class="spacer"></div><button id="zoomOut">${ico('device',17)} Small preview</button></div>
  <div class="promptRead"><div><b>${p.kind==='AI'?'Image AI':'Local remix'}${M[p.base]?' · '+esc(scenes.find(s=>s[0]===p.base)?.[1]):''}</b><button id="copy">${ico('copy',14)} Copy prompt</button></div><p>${esc(p.prompt)}</p></div>
  <div class="redo"><button id="reuse">${ico('back',15)} Edit prompt</button><button id="regen">${ico('refresh',15)} ${p.kind==='AI'?'Use as reference':'New variation'}</button></div>
 </div>
 <div class="adjust">
  <label>Project name<input id="name" type="text" maxlength="70"></label>
  <div class="pair"><label>Format<select id="fmt"></select></label><label>Style<select id="fxStyle"></select></label></div>
  <div class="pair"><label>Effects<select id="fx"></select></label><label>Glow color<input id="tint" type="color"></label></div>
  <div id="sliders"></div>
  <label>Headline<input id="title" type="text" placeholder="Add text to your design" maxlength="56"></label>
  <div id="textOptions" class="pair"><label>Text color<input type="color" id="textColor"></label><div id="tSize"></div></div>
  <div class="pair"><button id="overlay">${ico('image',16)} Add layer</button><input id="overlayFile" type="file" accept="image/png,image/webp,image/jpeg" hidden><button id="removeLayer">Remove layer</button><button id="mirror">Flip scene</button></div>
  <div id="lSize"></div>
  <div class="pair"><label>Drag to move<select id="layer"></select></label><label>Framing<select id="fit"></select></label></div>
 </div></div>
 <div class="actions"><button id="delete" title="Delete project" aria-label="Delete project">${ico('trash')}</button><div class="spacer"></div><button id="save">Save changes</button><button id="download" class="primary">${ico('save')} Download PNG</button></div>`,'editor')
 let c=$('#canvas'),frameReq
 function refresh(){
  $('#format').textContent=sizes.find(s=>s[0]===p.ratio).slice(3).join(' × ')+' px'
  $('#favorite').setAttribute('aria-pressed',String(p.favor))
  $('#textOptions').hidden=!p.caption;$('#removeLayer').hidden=!p.logo;$('#lSize').hidden=!p.logo;$('#mirror').hidden=!!p.logo
  $('#overlay').innerHTML=ico('image',16)+(p.logo?'Replace layer':'Add layer')
  $('#save').textContent=dirty?'Save changes':portable?'Saved':'Saved to cloud'
  $('#save').disabled=!dirty
  paint(c,p,base,overlay,true)
 }
 let saving=false,counter=0;function change(){counter++;dirty=true;cancelAnimationFrame(frameReq);frameReq=requestAnimationFrame(refresh)}
 function bind(s,k,after){let x=$(s);x.value=p[k];x.oninput=()=>{p[k]=x.value;after?.();change()}}
 function options(s,choices,v){$(s).innerHTML=choices.map(k=>'<option>'+esc(k)+'</option>').join('');$(s).value=v}
 function layers(current){options('#layer',['Scene',...(p.caption?['Headline']:[]),...(p.logo?['Layer']:[])],current||'Scene')}
 layers();options('#fxStyle',looks.slice(1).map(s=>s[0]),p.look);options('#fmt',sizes.map(s=>s[0]),p.ratio);options('#fx',['Glow','Stars','Rush','None'],p.fx);options('#fit',['Fill','Fit'],p.fit)
 bind('#name','title');bind('#title','caption',()=>layers(p.caption?'Headline':'Scene'));bind('#textColor','textColor');bind('#tint','tint');bind('#fx','fx',()=>{if(p.fx!=='None'&&!p.strength)setSlider('strength',80)})
 bind('#fmt','ratio');bind('#fit','fit')
 bind('#fxStyle','look',()=>{p.tint=effect[p.look][4];$('#tint').value=p.tint;setSlider('strength',p.look==='Original'?0:89);p.fx=p.look==='Original'?'None':p.look==='Neon'?'Rush':p.look==='Dreamy'?'Stars':'Glow';$('#fx').value=p.fx})
 function slider(label,prop,min,max,field='#sliders',mul=1){
  $(field).insertAdjacentHTML('beforeend','<label class="slider"><span>'+label+' <output></output></span><input id="'+prop+'" type="range" min="'+min+'" max="'+max+'"></label>')
  let x=$('#'+prop);x.value=Math.round(p[prop]*mul);x.previousElementSibling.querySelector('output').value=x.value+'%'
  x.oninput=()=>{p[prop]=+x.value/mul;x.previousElementSibling.querySelector('output').value=x.value+'%';change()}
 }
 function setSlider(id,v){$('#'+id).value=v;$('#'+id).oninput()}
 slider('Effect intensity','strength',0,100);slider('Brightness','light',55,150);slider('Zoom','zoom',100,290,'#sliders',100);slider('Text size','textSize',4,46,'#tSize');slider('Layer size','logoScale',5,175,'#lSize',100)
 act('#mirror',()=>{p.flip=!p.flip;change()})
 act('#overlay',()=>$('#overlayFile').click());$('#overlayFile').onchange=async e=>{try{let src=await asUrl(e.target.files[0]);overlay=await img(src);p.logo=src;layers('Layer');change()}catch(err){note(err.message)}}
 act('#removeLayer',()=>{p.logo='';overlay=null;layers();change()})
 let drag
 c.onpointerdown=e=>{c.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,a:{...p}}}
 c.onpointerup=c.onpointercancel=()=>drag=null
 c.onpointermove=e=>{
  if(!drag)return
  let r=c.getBoundingClientRect(),dx=(e.clientX-drag.x)/r.width,dy=(e.clientY-drag.y)/r.height,field=$('#layer').value
  if(field==='Scene'){
   let s=(p.fit==='Fill'?Math.max:Math.min)(r.width/base.width,r.height/base.height)*p.zoom
   let x=1-base.width*s/r.width,y=1-base.height*s/r.height
   p.x=clamp(drag.a.x+(Math.abs(x)<.01?0:dx/x),0,1);p.y=clamp(drag.a.y+(Math.abs(y)<.01?0:dy/y),0,1)
  }else{
   let k=field==='Layer'?'logo':'text';p[k+'X']=clamp(drag.a[k+'X']+dx,0,1);p[k+'Y']=clamp(drag.a[k+'Y']+dy,0,1)
  }
  change()
 }
 function note(msg){let el=$('#format');if(el)el.textContent=msg}
 act('#favorite',async()=>{if(!await favorite(record)){note(lastError);return}p.favor=record.favor;refresh();if(!$('#library').hidden)gallery()})
 act('#zoomOut',()=>{let mini=c.classList.toggle('small');$('#zoomOut').innerHTML=ico('device',17)+(mini?' Full preview':' Small preview')})
 act('#copy',async()=>{try{await navigator.clipboard.writeText(p.full);note('Prompt copied')}catch{window.prompt('Copy the prompt',p.full)}})
 async function save(){
  if(saving)return false
  saving=true;cancelAnimationFrame(frameReq);refresh();$('#save').disabled=true
  let sent=counter;let snapshot={...p},ok=await persist(snapshot,c);saving=false
  if(!$('#canvas')||$('#canvas')!==c)return ok
  if(ok){Object.assign(record,snapshot);p.revision=snapshot.revision;p.preview=snapshot.preview;p.date=snapshot.date;p.unsaved=false;dirty=counter!==sent}
  refresh()
  if(!ok){dirty=true;refresh();note(lastError)};return ok
 }
 act('#save',save)
 act('#download',async()=>{let final=document.createElement('canvas');await document.fonts.ready;paint(final,p,base,overlay);download(final,p.title);if(dirty)await save()})
 act('#delete',async()=>{if(!saving&&confirm('Delete this creation from your gallery?')){if(!await commit(p,true))return note(lastError);dirty=false;closeModal();gallery()}})
 function back(asReference){
  switchTab(false)
  idea.value=asReference?'':p.prompt
  if(asReference)reference(baseUrl(p),p.title)
  else if(p.selected)reference(M[p.selected],scenes.find(s=>s[0]===p.selected)[1],p.selected)
  else if(!M[p.base]&&p.kind!=='AI')reference(p.base,p.title)
  else reference(null)
  settings.style=p.look;settings.ratio=p.ratio;ai=false;drawOptions();fit();idea.focus()
 }
 act('#reuse',()=>{if(closeModal())back(false)})
 act('#regen',async()=>{
  if(p.kind==='AI'){if(closeModal())back(true);return}
  if(dirty&&!await save())return
  let s={...p,revision:undefined,seed:randSeed(),id:uid(),date:Date.now(),favor:false}
  let rng=random(s.seed);s.zoom=1.025+rng()*.187;s.x=.22+rng()*.56;s.y=.215+rng()*.57;s.light=88+Math.round(rng()*27);s.strength=63+Math.round(rng()*37)
  s.fx=['Rush','Stars','Glow'].filter(v=>v!==s.fx)[Math.floor(rng()*2)]
  s.tint=['#00baff','#ff8a17','#ac33ff','#ffee84'][Math.floor(rng()*4)]
  await newProject(s);await edit(s);if(settings.motion)revealCanvas()
 })
 refresh();if(p.unsaved)note(lastError)
}
function gallery(){
 let list=projects.filter(x=>(!likeOnly||x.favor)&&(x.title+' '+x.prompt).toLowerCase().includes($('#search').value.toLowerCase()))
 const area=$('#items')
 area.innerHTML=list.length?list.map((p,i)=>'<article><button class="project" data-id="'+i+'"><img alt="" loading="lazy" src="'+esc(p.preview)+'"><b>'+esc(p.title||'Untitled')+'</b><small>'+esc(p.ratio+' · '+p.look+' · '+new Date(p.date).toLocaleDateString())+'</small></button><button class="like" aria-label="Toggle favorite" aria-pressed="'+p.favor+'" data-like="'+i+'">'+ico('heart')+'</button></article>').join(''):'<div class="empty">'+ico(likeOnly?'heart':'grid',39)+'<h2>'+(projects.length?'No matches yet':'Your gallery is ready')+'</h2><p>'+(projects.length?'Try another search or switch off the favorites filter.':'Your saved thumbnails will appear here.')+'</p><button id="first" class="primary">'+ico('plus')+' Create thumbnail</button></div>'
 $$('.project').forEach(el=>el.onclick=()=>edit(list[el.dataset.id]))
 $$('.like').forEach(el=>el.onclick=async()=>{const p=list[el.dataset.like];if(!await favorite(p))toast(lastError);gallery()})
 if($('#first'))act('#first',()=>$('#new').click())
}
act('#favorites',()=>{likeOnly=!likeOnly;$('#favorites').setAttribute('aria-pressed',String(likeOnly));gallery()})
$('#search').oninput=gallery
