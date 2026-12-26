const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8)
const randSeed=()=>Math.floor(Math.random()*2147483640)+1
function random(s){return ()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296)}
async function img(src){let i=new Image();i.src=src;await i.decode();return i}
const effect={
 Original:[100,100,100,0,'#000000'],Vibrant:[113,148,103,0,'#ffb22b'],Cinematic:[126,89,94,-8,'#ff933b'],Dreamy:[94,118,108,3,'#ffdfa1'],Neon:[123,152,102,12,'#8e35fe']}
function styleFor(str){
 return /horror|gritty|moody|spooky|cinematic|dark|realistic|night/.test(str)?'Cinematic':/neon|electric|lightning|aura|laser|cosmic/.test(str)?'Neon':/dream|ethereal|peaceful|heaven|soft|fairy|golden|angel|meadow/.test(str)?'Dreamy':/colorful|vibrant|bright|glossy/.test(str)?'Vibrant':null
}
function layout({prompt,look,seed,ratio,art,kind,full,src,title,id,selected}){
 let str=prompt.toLowerCase(),l=kind==='AI'?'Original':look==='Auto'?(styleFor(str)||art[4]):look,rng=random(seed)
 let txt=kind==='AI'?'':prompt.match(/["“]([^"”]{1,60})["”]/)?.[1]||prompt.match(/(?:text|title|caption|headline)\s*[:=]\s*([^\n.]{1,50})/i)?.[1]||''
 let warm=/orange|fire|sunset|lava|warm/.test(str),cool=/cold|ice|blue|aqua|freez/.test(str)
 return {id:id||uid(),seed,date:Date.now(),prompt,full,ratio,title:title||art[1],kind,look:l,base:src||art[0],favor:false,logo:'',caption:txt,
 x:.5,y:.5,zoom:l==='Original'?1:/close.?up|zoom/.test(str)?1.21:1.003+rng()*.052,flip:/mirror|flip horizontal/.test(str),
 light:/bright|sunny/.test(str)?109:/night|dark/.test(str)?87:100,strength:l==='Original'?0:78+Math.round(rng()*17),tint:warm?'#ff8b23':cool?'#00ceff':/pink/.test(str)?'#ff64a8':/red/.test(str)?'#ff3550':effect[l][4],
 fx:l==='Original'?'None':/speed|runner|race|dash|action/.test(str)||l==='Neon'?'Rush':l==='Dreamy'||/glow|magic|spark|fairy/.test(str)?'Stars':'Glow',
 textColor:/yellow|gold/.test(str)?'#ffdc32':'#ffffff',textX:.5,textY:/top|above/.test(str)?.155:/center/.test(str)?.5:.83,textSize:15,
 logoX:.22,logoY:.5,logoScale:.4,layerShadow:true,selected,fit:'Fill'}
}
function gradient(g,x,y,r,color,alpha){
 let v=g.createRadialGradient(x,y,0,x,y,r);v.addColorStop(0,color);v.addColorStop(1,color+'00');g.fillStyle=v;g.globalAlpha=alpha;g.fillRect(x-r,y-r,2*r,2*r);g.globalAlpha=1
}
function paint(c,p,base,overlay,small=false){
 const [,,,ww,hh]=sizes.find(s=>s[0]===p.ratio)
 const w=small?Math.min(ww,900):ww,h=Math.round(w*hh/ww)
 if(c.width!==w||c.height!==h){c.width=w;c.height=h}
 const g=c.getContext('2d',{alpha:false}),r=Math.min(w,h),rng=random(p.seed),a=p.strength/100,look=effect[p.look]
 g.save();g.fillStyle='#061a31';g.fillRect(0,0,w,h)
 function place(fit,zoom,x,y){
  let s=(fit==='Fill'?Math.max:Math.min)(w/base.width,h/base.height)*zoom
  let W=base.width*s,H=base.height*s
  g.save();if(p.flip){g.translate(w,0);g.scale(-1,1)}
  g.drawImage(base,(w-W)*(p.flip?1-x:x),(h-H)*y,W,H);g.restore()
 }
 g.imageSmoothingQuality='high'
 if(p.fit==='Fit'){g.filter='blur('+r*.045+'px) brightness(65%)';place('Fill',1.33,.5,.5)}
 let filter='contrast('+(100+(look[0]-100)*a)+'%) saturate('+(100+(look[1]-100)*a)+'%) brightness('+(p.light+(look[2]-100)*a)+'%) hue-rotate('+look[3]*a+'deg)'
 g.filter=filter;place(p.fit,p.zoom,p.x,p.y);g.filter='none'
 let dir=rng()>.5?1:0,sx=w*(dir?.92:.08),sy=h*(.04+rng()*.5)
 if(a>0){
  g.globalCompositeOperation='screen'
  if(p.fx!=='None'){gradient(g,sx,sy,r*(.5+rng()*.455),p.tint,.46*a);gradient(g,w-sx,h-sy,r*.61,p.look==='Neon'?'#208cff':p.tint,.22*a)}
  if(p.look==='Dreamy'){g.save();g.filter='blur('+r*.018+'px)';g.globalAlpha=.21*a;g.drawImage(c,0,0);g.restore()}
  if(p.fx==='Rush'){
   g.save();g.translate(w*p.x,h*p.y)
   for(let i=0;i<130;i++){
    let angle=rng()*Math.PI*2;g.save();g.rotate(angle);let m=Math.min(w*.51/Math.abs(Math.cos(angle)),h*.51/Math.abs(Math.sin(angle)))
    g.globalAlpha=(.07+.44*rng())*a;g.fillStyle=i%3?'#fff':p.tint;g.beginPath();g.moveTo(m*(.54+.43*rng()),0);g.lineTo(m*1.41,-r*.015*rng());g.lineTo(m*1.41,r*.02*rng());g.fill();g.restore()
   }g.restore()
  }
  if(p.fx==='Stars'){
   for(let i=0;i<110;i++){
    let x=w*rng(),y=h*rng(),s=(1+Math.pow(rng(),4)*9)*r/1000;gradient(g,x,y,s*5,p.tint,a*.45);g.save();g.translate(x,y);g.rotate(rng()*.46);g.fillStyle='white';g.globalAlpha=a*(.31+rng()*.68);g.beginPath()
    for(let n=0;n<8;n++){let l=n%2?s*.35:s*2.35;g.lineTo(l*Math.cos(n*.7854),l*Math.sin(n*.7854))}g.fill();g.restore()
   }
  }
  g.globalCompositeOperation='source-over'
  let v=g.createRadialGradient(.5*w,.46*h,r*.27,w*.5,h*.5,Math.hypot(w,h)*.51)
  v.addColorStop(0,'rgba(6,12,43,0)');v.addColorStop(1,'rgba(6,12,43,'+a*(p.look==='Cinematic'?.64:.3)+')');g.fillStyle=v;g.fillRect(0,0,w,h)
 }
 if(p.logo&&overlay){let m=Math.min(w/overlay.width,h/overlay.height)*p.logoScale,W=overlay.width*m,H=overlay.height*m;g.save();g.translate(p.logoX*w,p.logoY*h)
 if(p.layerShadow){g.shadowColor='#081222b3';g.shadowBlur=.021*r;g.shadowOffsetY=.013*r}g.drawImage(overlay,-W/2,-H/2,W,H);g.restore()}
 if(p.caption.trim()){
  let line=p.caption.trim().split('\n').slice(0,3),size=p.textSize*r/100
  g.save();g.translate(w*p.textX,h*p.textY)
  g.font='900 '+size+'px Nunito,Arial';g.lineJoin='round';g.textAlign='center';g.textBaseline='middle'
  let factor=Math.min(1,w*.92/Math.max(...line.map(t=>g.measureText(t).width)))
  g.scale(factor,factor);g.fillStyle=p.textColor;g.strokeStyle='#09162e';g.lineWidth=size*.135
  line.forEach((v,i)=>{let y=(i-(line.length-1)/2)*size;g.shadowColor='rgba(0,5,11,.5)';g.shadowOffsetY=.048*size*factor;g.shadowBlur=.04*size*factor;g.strokeText(v,0,y);g.shadowColor='transparent';g.fillText(v,0,y)})
  g.restore()
 }
 g.restore()
}
const baseUrl=p=>M[p.base]||p.base
function thumb(c){
 let x=document.createElement('canvas');x.width=460;x.height=Math.round(460*c.height/c.width);x.getContext('2d').drawImage(c,0,0,x.width,x.height);return x.toDataURL('image/webp',.86)
}
async function persist(p,c){
 p.preview=thumb(c);p.date=Date.now();let saved=await commit(p)
 if(!$('#library').hidden)gallery()
 return saved
}
async function newProject(p){const c=document.createElement('canvas');paint(c,p,await img(baseUrl(p)),p.logo?await img(p.logo):null,true);return persist(p,c)}
async function generate(){
 if(abort)return
 let raw=idea.value.trim()
 if(!raw&&!source){idea.focus();toast('Describe a scene, choose an example or add a screenshot.');return}
 await dbDone; if(!member){accountPanel();return}
 let text=raw||'Transform this screenshot into a polished Roblox thumbnail.',look=settings.style,ratio=settings.ratio
 let f=(text===enhanced&&enhanced)?original:text
 const art=choose(f,chosen,look),full=enhanced===raw&&raw?raw:brief(text,look,ratio,!!source)
 let src=source&&!chosen?source:null,kind='Local remix'
 const token=new AbortController();abort=token
 $('.busy').hidden=false;$('#busyText').textContent=ai?'Generating your artwork…':'Composing your scene…'
 try{
  await wait(settings.motion?680:65)
  if(token.signal.aborted)return
  let p=layout({prompt:f,look,ratio,src,seed:randSeed(),art,full,kind,title:src?(raw.slice(0,62)||'Screenshot remix'):art[1],selected:chosen})
  await newProject(p);if(!token.signal.aborted){await edit(p);if(settings.motion)revealCanvas()}
 }catch(e){if(!token.signal.aborted)toast(e.message||'Unable to create the image.')}
 finally{if(token===abort){abort=null;$('.busy').hidden=true}}
}
act('#generate',generate);act('#cancel',()=>{abort?.abort();abort=null;$('.busy').hidden=true})
function download(c,name){
 c.toBlob(b=>{if(!b)return toast('PNG export failed.');let u=URL.createObjectURL(b),a=document.createElement('a');a.href=u;a.download='A3CFCN-'+(name||'thumbnail').replace(/[^a-zA-Z0-9-_]+/g,'-').slice(0,54)+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(u),15000)},'image/png')
}
