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
 let sparks=[]
 document.addEventListener('pointerdown',e=>{
  if(!settings.motion||!e.target.closest('button'))return
  for(let i=0;i<12;i++){
   let ang=i*.524
   sparks.push([e.clientX,e.clientY,Math.cos(ang)*(36+Math.random()*56),Math.sin(ang)*(28+Math.random()*42),clock])
  }
 })
 let c=$('#dust'),g=c.getContext('2d'),pan=$('#panorama'),w,h,dpr,px=0,py=0,mx=0,my=0,tick=-1,clock=0
 let motes=Array.from({length:94},(_,i)=>({x:Math.random(),y:Math.random(),r:Math.random()**2*2+.55,v:.004+.013*Math.random(),a:Math.random()*6}))
 function size(){w=innerWidth;h=innerHeight;dpr=Math.min(devicePixelRatio,1.5);c.width=w*dpr;c.height=h*dpr;g.setTransform(dpr,0,0,dpr,0,0)}
 size();addEventListener('resize',size)
 document.addEventListener('pointermove',e=>{mx=(e.clientX/w-.5);my=(e.clientY/h-.5)})
 function paint(t){
  requestAnimationFrame(paint)
  if((!settings.motion&&tick>0)||t-tick<28)return
  clock+=Math.min(.07,(t-tick)*.001);tick=t
  px+=(mx-px)*.061;py+=(my-py)*.061
  pan.style.transform='translate3d('+(-px*11+Math.sin(clock*.33)*2.1)+'px,'+(-py*7+Math.sin(clock*.57)*2)+'px,0) scale('+(1.007+.005*Math.cos(clock*.26))+')'
  g.clearRect(0,0,w,h)
  sparks=sparks.filter(([x,y,u,v,born])=>{
   const t=(clock-born)*1.46
   if(t>1)return false
   let f=1-(1-t)**3
   g.save();g.translate(x+u*f,y+v*f-t*19)
   g.fillStyle='rgba(255,255,215,'+(1-t)+')';g.shadowBlur=6;g.shadowColor='#fbf6af';g.rotate(t*1.14)
   g.beginPath();for(let j=0;j<8;j++){let l=(j%2?1.2:5.8)*(1-t);g.lineTo(l*Math.cos(j*.7854),l*Math.sin(j*.7854))}g.fill();g.restore()
   return true
  })
  motes.forEach(({x,y,r,v,a},i)=>{
   let xx=x*w+Math.sin(a+clock*.45)*19+px*r*9,yy=((y+1-clock*v%1)%1)*h+py*r*8
   let amp=(.57+.42*Math.cos(clock*1.35+9*a))*(yy<h*.65?.73:1)
   g.fillStyle='rgba(255,255,219,'+amp+')'
   g.beginPath();g.arc(xx,yy,r,0,7);g.fill()
   if(r>1.45){let glow=g.createRadialGradient(xx,yy,0,xx,yy,r*5.2);glow.addColorStop(0,'rgba(255,253,196,'+amp*.63+')');glow.addColorStop(1,'#fffa9100');g.fillStyle=glow;g.fillRect(xx-6*r,yy-6*r,12*r,12*r)}
   if(i%11===2){g.strokeStyle='rgba(255,255,255,'+amp*.84+')';g.beginPath();g.moveTo(xx,yy-7);g.lineTo(xx,yy+7);g.moveTo(xx-5,yy);g.lineTo(xx+5,yy);g.stroke()}
  })
 }
 document.body.classList.toggle('still',!settings.motion);requestAnimationFrame(paint)
}
function soar(r,target){
 if(!settings.motion)return
 let bird=document.createElement('img'),t=target.getBoundingClientRect()
 bird.src=target.src;Object.assign(bird.style,{position:'fixed',width:t.width+'px',height:t.height+'px',top:t.top+'px',left:t.left+'px',objectFit:'cover',borderRadius:'9px',boxShadow:'0 8px 18px #044a9338',pointerEvents:'none',zIndex:12})
 document.body.append(bird);let dx=r.left-t.left+(r.width-t.width)*.5,dy=r.top-t.top+(r.height-t.height)*.5
 bird.animate([{transform:'translate('+dx+'px,'+dy+'px) scale('+r.width/t.width+')',opacity:.88},{transform:'translate('+(.51*dx-26)+'px,'+(.35*dy)+'px) scale(1.7) rotate(-8deg)',offset:.46},{transform:'none'}],{duration:630,easing:'cubic-bezier(.27,.75,.22,1)'}).onfinish=()=>bird.remove()
}
function revealCanvas(){
 const mat=$('.mat'),glow=document.createElement('div')
 glow.className='transitionGlow';mat.append(glow)
 let el=$('#canvas')
 el.animate([{transform:'scale(1.17) rotate(3deg)',filter:'blur(8px) brightness(170%)'},{transform:'none',filter:'none'}],{duration:970,easing:'cubic-bezier(.16,.76,.22,1)'})
 glow.animate([{transform:'translateX(-90%)',opacity:1},{transform:'translateX(90%)',opacity:0}],{duration:1080,easing:'ease-out'}).onfinish=()=>glow.remove()
}
