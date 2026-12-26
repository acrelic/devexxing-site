Object.assign(icons,{
 crown:'M3 6l5 4 4-7 4 7 5-4-2 12H5L3 6zm3 15h12',
 gem:'M3 8l4-5h10l4 5-9 13L3 8zm0 0h18M10 3L8 8l4 13 4-13-2-5',
 card:'M4 4h16q2 0 2 2v12q0 2-2 2H4q-2 0-2-2V6q0-2 2-2zm-2 5h20M6 15h4',
 user:'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21a8 7 0 0 1 16 0',
 bill:'M5 3l2 1 2-1 3 1 3-1 2 1 2-1v18l-3-1-4 1-4-1-3 1zM9 9h6m-6 4h6',
 logout:'M10 4H4v16h6m-1-8h12m-5-5 5 5-5 5',
 wallet:'M20 8V5a1 1 0 0 0-1-1H6a3 3 0 0 0-3 3v11a2 2 0 0 0 2 2h15V8H5m15 4h-5a2 2 0 0 0 0 4h5',
 shield:'M12 2 4 5v6c0 5 4 9 8 11 4-2 8-6 8-11V5l-8-3zm-4 9 3 3 5-5'
})
const money=c=>'$'+(c/100).toLocaleString('en-US',{maximumFractionDigits:2})
const dateLabel=ts=>new Date(ts).toLocaleDateString('en-US',{day:'numeric',month:'short',year:'numeric'})
const go=(q,fn)=>{if($(q))act(q,fn)}
function errorBox(e){
 let box=$('#panelError')
 if(!box){box=document.createElement('p');box.id='panelError';box.role='alert';body.append(box)}
 box.textContent=e.message||String(e);box.scrollIntoView({block:'nearest'})
}
function wrap(fn){return async e=>{
 const b=e.currentTarget;b.disabled=true
 try{await fn(e)}catch(err){errorBox(err)}finally{b.disabled=false}
}}
function panel(title,content,variant=''){
 openModal(title,content,'pview '+variant)
 if(settings.motion)body.animate([{opacity:.3,transform:'translateY(12px)'},{opacity:1,transform:'none'}],{duration:340,easing:'cubic-bezier(.15,.83,.26,1)'})
}
const linkBack=(id,text)=>`<button class="backBtn" id="${id}">${ico('back',16)} ${text}</button>`
const planCadence=c=>c==='once'?'One-time':c==='year'?'Yearly':'Monthly'
function plansPanel(cadence='month',isPack=false){
 const items=isPack?packs:tiers
 panel(isPack?'Credit packs':'Choose your plan',`
 <div class="plansHead">
 <div class="eyebrow">${ico('stars',15)} A3CFCN Studio</div>
 <h2>${isPack?'Top up your credits':'Choose your plan'}</h2>
 ${isPack?`<p>One-time packs for Creator and Studio. Extra credits stay in your balance.</p>`:
 `<div class="billingSwitch ${cadence==='year'?'year':''}" role="group" aria-label="Billing period">
 <button id="monthly" aria-pressed="${cadence==='month'}">Monthly</button><button id="yearly" aria-pressed="${cadence==='year'}">Yearly <small>Save 20%</small></button></div>`}</div>
 <div class="priceGrid">${items.map((p,i)=>{
 const active=!isPack&&member?.plan===p.key&&(p.key==='free'||member.cadence===cadence)
 const top=!isPack&&i===1,year=cadence==='year'&&!isPack
 const label=isPack?'Buy credits':active?'Manage plan':!member?'Get started':!i?'Switch to Free':('Choose '+p.name)
 return `<article class="tier t${i} ${top?'featured':''} ${active?'current':''}" style="--i:${i}">
 <div class="tierArt"><img alt="" src="${M[p.art]}"><div class="tierEmblem">${ico(isPack?'gem':['image','stars','crown'][i],24)}</div>
 ${active?'<span>Current plan</span>':top?'<span>Recommended</span>':i===2?'<span>Best value</span>':''}</div>
 <div class="tierBody"><h3>${esc(p.name)}</h3>
 <div class="amt"><b>${money(year?p.price*.8:p.price)}</b> ${isPack?'USD':'/ month'}</div>
 <p class="cycle">${isPack?'One-time purchase':!i?'Free forever':year?money(amount(p,'year'))+' billed yearly':'Billed monthly'}</p>
 <button class="buyBtn ${top?'primary':''}" data-buy="${p.key}">${label} ${ico(active?'settings':'right',16)}</button>
 ${isPack?`<p class="packValue">${(p.price/p.credits).toFixed(1)}¢ per preview credit</p>`:`<ul>${p.perks.map(perk=>`<li>${ico('check',15)}${esc(perk)}</li>`).join('')}</ul>`}
 </div></article>`
 }).join('')}</div>
 <div class="planFoot"><button id="packSwitch">${ico(isPack?'back':'gem',17)}${isPack?'See all plans':'Buy extra credits'}</button>
 <button id="billingLink">${ico('card',17)}${member?'Billing & receipts':'Sign in'}</button></div>
 <p class="demoNote">Preview pricing in USD. No real charges. Credits are for testing and don't generate AI images.</p>`,'prices')
 const redraw=c=>{if(c===cadence)return;plansPanel(c);$(c==='month'?'#monthly':'#yearly').focus({preventScroll:true})}
 go('#monthly',()=>redraw('month'));go('#yearly',()=>redraw('year'))
 act('#packSwitch',()=>plansPanel(cadence,!isPack));act('#billingLink',()=>accountPanel('billing'))
 $$('[data-buy]').forEach(b=>b.onclick=()=>{
  const key=b.dataset.buy
  if(!member)return signInPanel()
  if(key===member.plan&&(key==='free'||member.cadence===cadence))return accountPanel('billing')
  if(key==='free')return cancelPanel()
  if(isPack&&member.plan==='free'){plansPanel(cadence);errorBox('Choose Creator or Studio before adding credits.');return}
  checkout(key,isPack?'once':cadence)
 })
}
function checkout(key,cadence){
 const item=quote(member,key,cadence),once=cadence==='once',product=once?packs.find(i=>i.key===key):tier(key)
 const total=money(item.amount),id=crypto.randomUUID()
 const back=()=>plansPanel(once?'month':cadence,once)
 panel('Checkout',`${linkBack('returnPlans',once?'Credit packs':'Plans')}
 <div class="orderGrid">
 <div class="orderDetails"><h3>Order summary</h3>
 <div class="orderProduct"><img alt="" src="${M[product.art]}"><div><b>${esc(item.name)}</b><small>${planCadence(cadence)}${once?' purchase':' plan'}</small></div></div>
 <div class="row"><span>${item.credits} credits${once?'':' / month'}</span><b>${cadence==='year'?money(product.price*12):total}</b></div>
 ${cadence==='year'?`<div class="row discount"><span>Annual savings</span><b>−${money(product.price*12-item.amount)}</b></div>`:''}
 <div class="row total"><span>Preview total</span><b>${total} USD</b></div>
 <p class="hint">${once?'Extra credits are added to your current balance.':'Replaces your current preview plan immediately. Your extra credits stay with you.'}</p>
 </div>
 <div class="payDetails"><h3>Payment</h3>
 <div class="identityLine"><img src="${M[member.avatar]}" alt=""><div><b>${esc(member.name)}</b><small>${esc(identity.handle?'@'+identity.handle:'Guest on this browser')}</small></div></div>
 <div class="wallet">${ico('wallet',22)}<div><b>Preview wallet</b><small>No card required</small></div>${ico('check',17)}</div>
 <div class="row"><b>Due today</b><b>$0.00</b></div>
 <button class="primary fill" id="confirmBuy">${ico('shield',18)} Confirm preview purchase</button>
 <p class="demoNote">This is a test checkout. No money will be taken.</p>
 </div></div>`,'checkout')
 act('#returnPlans',back)
 act('#confirmBuy',wrap(async e=>{
  e.currentTarget.textContent='Confirming…'
  try{await updateAccount('checkout',{key,cadence,id});if($('#confirmBuy'))successScreen(item,id)}
  catch(e){if($('#confirmBuy'))$('#confirmBuy').textContent='Try again';throw e}
 }))
}
function successScreen(item,id){
 panel('Purchase complete',`<div class="successHero"><img alt="" src="${M.valley}"><span>${ico('check',38)}</span></div>
 <div class="successCopy"><h2>${item.cadence==='once'?item.credits+' credits added':item.name+' is active'}</h2>
 <p>You have <b>${balance()} preview credits</b>. No payment was taken.</p>
 <button class="primary fill" id="startCreating">Create a thumbnail ${ico('right',17)}</button>
 <button class="textAction" id="seeReceipt">View receipt</button></div>`,'success')
 act('#startCreating',()=>{closeModal();switchTab(false);idea.focus()})
 act('#seeReceipt',()=>receipt(member.receipts.find(r=>r.id===id)))
}
function receipt(r){
 panel('Receipt',`${linkBack('returnBill','All receipts')}
 <div class="paper">
 <div class="eyebrow">${ico('bill')} Preview receipt</div>
 <h2>${esc(r.name)}</h2><p class="hint">A3CFCN · #${esc(r.id.slice(0,8).toUpperCase())}</p>
 <div class="row"><span>Order date</span><b>${dateLabel(r.date)}</b></div>
 <div class="row"><span>Billing</span><b>${planCadence(r.cadence)}</b></div>
 <div class="row"><span>Preview total</span><b>${money(r.amount)} USD</b></div>
 <div class="row total"><span>Amount paid</span><b>$0.00</b></div></div>
 <p class="demoNote">Test purchase only. This is not a tax invoice.</p>
 <button class="primary fill" id="downloadReceipt">${ico('save')} Save receipt</button>`)
 act('#returnBill',()=>accountPanel('receipts'))
 act('#downloadReceipt',()=>{
  let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([$('.paper').innerText+'\nTest purchase only. No funds collected.'],{type:'text/plain'}))
  a.download='A3CFCN-Preview-'+r.id.slice(0,8)+'.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),6000)
 })
}
function cancelPanel(){
 panel('Switch to Free',`<div class="noticeArt"><img alt="" src="${M['0071']}"></div>
 <h2>${member.cancel?'Your switch is scheduled':'Keep your creations'}</h2>
 <p class="hint">Your ${tier(member.plan).name} preview stays active through ${dateLabel(member.end)}. Then you’ll move to Free. Your gallery and extra credits stay with you.</p>
 <button id="stay" class="primary fill">Keep ${tier(member.plan).name}</button><button class="textAction" id="doCancel">${member.cancel?'Back to billing':'Schedule switch to Free'}</button>`)
 act('#stay',wrap(async()=>{if(member.cancel)await updateAccount('resume');accountPanel('billing')}))
 act('#doCancel',wrap(async()=>{if(!member.cancel)await updateAccount('cancel');accountPanel('billing')}))
}
