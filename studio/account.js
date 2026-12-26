function avatarGrid(key){
 return `<div class="faces" role="group" aria-label="Profile picture">${avatars.map((avatar,i)=>`<button aria-label="Picture ${i+1}" data-avatar="${avatar}" aria-pressed="${avatar===key}"><img src="${M[avatar]}" alt=""></button>`).join('')}</div>`
}
function bindFaces(){
 $$('[data-avatar]').forEach(x=>x.onclick=()=>{$$('[data-avatar]').forEach(a=>a.setAttribute('aria-pressed',a===x));if($('#currentFace'))$('#currentFace').src=M[x.dataset.avatar]})
}
function person(){
 return `<div class="identityLine"><img id="currentFace" alt="" src="${M[member.avatar]}"><div><b>${esc(member.name)}</b><small>${esc(identity.handle?'@'+identity.handle:'Guest on this browser')}</small></div></div>`
}
function accountPanel(tab='profile'){
 if(!member)return signInPanel()
 const plan=tier(member.plan)
 const tabs=[['profile','user','Profile'],['billing','card','Billing'],['receipts','bill','Receipts']]
 const views={
 profile:`${person()}<label for="display">Display name<input id="display" type="text" autocomplete="off" maxlength="28" value="${esc(member.name)}"></label>
 <div class="faceTitle">Profile picture</div>${avatarGrid(member.avatar)}
 <button class="primary fill" id="saveName">Save profile</button>
 <div class="stats"><span>${ico('grid',16)} ${projects.length} saved</span><span>${ico('crown',16)} ${plan.name} plan</span></div>
 <div class="accountLinks">${portable?'<button id="newAccount">Create account</button>':''}<button id="manage">Manage billing</button></div>`,
 billing:`<div class="membershipCard">
 <div class="eyebrow">${ico('crown',15)} Current plan</div>
 <div class="row"><h2>${plan.name}</h2><b>${member.end?money(amount(plan,member.cadence))+' / '+member.cadence:'$0'}</b></div>
 <p>${member.end?(member.cancel?'Switches to Free on ':'Preview renews on ')+dateLabel(member.end):'Unlimited remixes'}</p>
 <button id="changePlan">Change plan ${ico('right',15)}</button></div>
 <div class="creditBox"><div class="row"><span>${ico('gem',17)} Preview credits</span><b>${balance()}</b></div>
 <div class="creditLine"><span style="width:${100*plan.credits/(balance()||1)}%"></span><i style="width:${100*member.bonus/(balance()||1)}%"></i></div>
 <div class="row smallRow"><span>${plan.credits} monthly</span><span>${member.bonus} extra</span></div>
 <button class="primary fill" id="creditBuy">${ico('plus',16)} ${member.end?'Buy extra credits':'Explore plans'}</button></div>
 <div class="row method">${ico('wallet',18)}<div><b>Preview wallet</b><small>Test purchases only · No charges</small></div></div>
 ${member.end?`<button class="textAction" id="cancelPlan">${member.cancel?'Resume plan':'Cancel plan'}</button>`:''}`,
 receipts:`<h3>Purchase history</h3>
 ${member.receipts.length?`<div class="receiptList">${member.receipts.map((r,i)=>`<button data-receipt="${i}">${ico('bill')}<div><b>${esc(r.name)}</b><small>${dateLabel(r.date)} · ${planCadence(r.cadence)}</small></div><b>${money(r.amount)}</b>${ico('right',15)}</button>`).join('')}</div><p class="demoNote">All totals shown are previews. No payments were taken.</p>`:`<div class="noOrders">${ico('bill',38)}<h2>No purchases yet</h2><p class="hint">Your preview receipts will appear here.</p><button id="receiptPlans" class="primary">Browse plans</button></div>`}`
 }
 panel('My account',`<div class="accountShell"><aside>
 ${tabs.map(([k,icon,label])=>`<button data-tab="${k}" aria-pressed="${tab===k}">${ico(icon,17)}${label}</button>`).join('')}
 <button id="accountPrefs">${ico('settings',17)} Settings</button><div class="sideSpace"></div>
 ${portable?`<button id="switchAccount">${ico("user",17)} Sign in</button>`:`<button id="signOut">${ico("logout",17)} Sign out</button>`}
 </aside><section class="accountView">${views[tab]}</section></div>`,'account')
 $$('[data-tab]').forEach(el=>el.onclick=()=>accountPanel(el.dataset.tab))
 bindFaces();act('#accountPrefs',settingsPanel)
 go('#saveName',wrap(async()=>{await updateAccount('profile',{name:$('#display').value,avatar:$('[data-avatar][aria-pressed=true]').dataset.avatar});closeModal();toast('Profile saved')}))
 go('#manage',()=>accountPanel('billing'));go('#changePlan',()=>plansPanel(member.cadence))
 go('#creditBuy',()=>plansPanel(member.cadence,!!member.end))
 go('#cancelPlan',wrap(async()=>{if(!member.cancel)return cancelPanel();await updateAccount('resume');accountPanel('billing')}))
 go('#receiptPlans',()=>plansPanel());go('#newAccount',createAccount);go('#switchAccount',signInPanel)
 go('#signOut',wrap(async()=>{await request('logout',{});location.replace('/app')}))
 $$('[data-receipt]').forEach(el=>el.onclick=()=>receipt(member.receipts[+el.dataset.receipt]))
}
function createAccount(){authPanel(true)}
function signInPanel(){authPanel(false)}
function authPanel(join){
 const heading=join?'Create account':'Sign in'
 panel(heading,`<div class="noticeArt authArt"><img src="${M.valley}" alt=""><img src="${M.cloud}" alt="A3CFCN"></div>
 <form id="artistForm">
 <label>Username<input name="username" type="text" autocomplete="username" placeholder="Your artist name" minlength="3" maxlength="24" pattern="[a-zA-Z0-9_]{3,24}" title="3 to 24 letters, numbers or underscores" autocapitalize="off" spellcheck="false" required></label>
 <label>Password<input name="password" type="password" autocomplete="${join?'new-password':'current-password'}" placeholder="${join?'At least 12 characters':'Enter your password'}" minlength="12" maxlength="128" required></label>
 ${join?'<div class="faceTitle">Profile picture</div>'+avatarGrid(avatars[0]):''}
 <p class="hint">${join?'Save your password. There’s no email recovery. ':''}Your account has its own gallery. Guest work stays in this browser.</p>
 <button class="primary fill" id="authSubmit" type="submit">${heading} ${ico('right',17)}</button>
 </form>
 <button id="flipAuth" class="textAction">${join?'Already have an account? Sign in':'New here? Create account'}</button>
 <button id="stayGuest" class="textAction">Continue as guest</button>`,'authModal')
 bindFaces()
 $$('[data-avatar]').forEach(x=>x.type='button')
 act('#flipAuth',()=>authPanel(!join))
 act('#stayGuest',()=>closeModal())
 const form=$('#artistForm')
 form.onsubmit=async e=>{
  e.preventDefault();const button=$('#authSubmit');if(button.disabled)return
  button.disabled=true;button.textContent=join?'Creating account…':'Signing in…'
  try{
   const handle=form.elements.username.value.trim(),password=form.elements.password.value
   await request(join?'register':'login',{handle,password,avatar:join?$('[data-avatar][aria-pressed=true]').dataset.avatar:undefined})
   form.reset();location.replace('/app')
  }catch(err){
   button.disabled=false;button.textContent=heading
   if(form.isConnected)errorBox(err)
  }
 }
 form.elements.username.focus()
}

function settingsPanel(){
 panel('Studio settings',`
 <button class="choice" id="profileLink">${ico('user')}<span>${member?esc(member.name):'Sign in'}<small>Account and billing</small></span>${ico('right')}</button>
 <button class="choice" id="plansLink">${ico('crown')}<span>Plans and credits<small>${member?tier(member.plan).name+' · '+balance()+' preview credits':'Explore plans'}</small></span>${ico('right')}</button>
 <div class="toggle"><div><b>Scene motion</b><p>Butterflies, light and camera movement</p></div><input id="motion" aria-label="Scene motion" type="checkbox" ${settings.motion?'checked':''}></div>
 <div class="toggle"><div><b>Meadow sounds</b><p>Nature ambience from the film</p></div><input id="ambience" aria-label="Meadow sounds" type="checkbox" ${voice?'checked':''}></div>
 <p class="hint">${portable?'Your gallery is stored in this browser. Download your favorite designs before clearing site data.':'Your signed-in gallery stores up to 100 editable thumbnails.'}</p>`)
 $('#motion').onchange=e=>{settings.motion=e.target.checked;document.body.classList.toggle('still',!settings.motion);pref()}
 $('#ambience').onchange=()=>$('#sound').click()
 act('#profileLink',()=>accountPanel());act('#plansLink',()=>plansPanel())
}
function modePanel(){
 panel('Generation mode',`<button class="choice yes" id="useRemix">${ico('device')}<span>Remix<small>Unlimited · No credits needed</small></span>${ico('check')}</button>
 <p class="hint">Describe a scene to match one of 16 artworks or upload your own. Put a headline in quotation marks to add it to your design.</p>
 <div class="choice">${ico('stars')}<span>Image AI<small>Not connected in this preview</small></span></div>
 <button class="primary fill" id="seePlans">Explore plans</button>`)
 act('#useRemix',()=>closeModal());act('#seePlans',()=>plansPanel())
}
