// Preview-only catalog. All amounts are illustrative USD cents. No payment processor or live entitlements.
export const avatars=['brand','ref107','ref50','0249','ref91','0368','ref42'];
export const tiers=[
 {key:'free',name:'Free',price:0,credits:0,art:'0071',perks:['Unlimited scene remixes','Full editor & PNG exports','Your private gallery']},
 {key:'creator',name:'Creator',price:1000,credits:100,art:'0551',perks:['100 credits each month','Everything in Free','Extra credit packs']},
 {key:'studio',name:'Studio',price:2500,credits:300,art:'0368',perks:['300 credits each month','Everything in Creator','Best price per credit']}
];
export const packs=[
 {key:'p25',name:'25 credits',credits:25,price:300,art:'0071'},
 {key:'p100',name:'100 credits',credits:100,price:1000,art:'0551'},
 {key:'p250',name:'250 credits',credits:250,price:2200,art:'0368'}
];
export const tier=key=>tiers.find(t=>t.key===key);
export const amount=(t,cadence)=>cadence==='year'?t.price*96/10:t.price;
export function advance(ts,n){
 const d=new Date(ts),day=d.getUTCDate();
 d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+n);
 d.setUTCDate(Math.min(day,new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate()));
 return +d;
}
export function membership(name='Artist',auto=false,now=Date.now()){
 return {name:name.trim().slice(0,28)||'Artist',avatar:avatars[0],since:now,plan:auto?'studio':'free',
  cadence:'month',start:now,end:auto?advance(now,1):0,cancel:false,bonus:0,receipts:[],demo:true};
}
export function current(a,now=Date.now()){
 if(a.end && a.end<=now){
  if(a.cancel)return {...a,plan:'free',start:now,end:0,cadence:'month',cancel:false};
  const step=a.cadence==='month'?1:12;
  let end=a.end;
  while(end<=now)end=advance(end,step);
  return {...a,end};
 }
 return a;
}
export function quote(a,key,cadence){
 const pack=packs.find(p=>p.key===key),item=pack||tier(key);
 if(!item||!['year','month','once'].includes(cadence))throw Error('Choose a valid plan.');
 if(pack){
  if(cadence!=='once'||a.plan==='free')throw Error('Choose a paid preview plan first.');
  if(a.bonus+item.credits>99999)throw Error('Credit preview limit reached.');
 }else{
  if(cadence==='once'||!item.price)throw Error('Manage your plan from Billing.');
  if(a.plan===key&&a.cadence===cadence)throw Error('You already have this plan.');
 }
 return {key,amount:amount(item,cadence),name:item.name,cadence,credits:item.credits};
}
export function updateMember(input,op,data,now=Date.now()){
 const a=current({...input},now);
 if(op==='profile'){
  if(typeof data.name!=='string'||!data.name.trim()||data.name.trim().length>28||!avatars.includes(data.avatar))throw Error('Choose a name and a profile picture.');
  a.name=data.name.trim();a.avatar=data.avatar;
 }else if(op==='cancel'||op==='resume'){
  if(!a.end)throw Error('This account is on Free.');
  a.cancel=op==='cancel';
 }else if(op==='checkout'){
  if(typeof data.id!=='string'||!/^[a-zA-Z0-9-]{8,50}$/.test(data.id))throw Error('Please reopen checkout.');
  if(a.receipts.some(r=>r.id===data.id))return a;
  const item=quote(a,data.key,data.cadence);
  if(item.cadence==='once')a.bonus+=item.credits;
  else Object.assign(a,{plan:item.key,start:now,cadence:item.cadence,end:advance(now,item.cadence==='year'?12:1),cancel:false});
  a.receipts=[{...item,id:data.id,date:now},...a.receipts].slice(0,60);
 }else throw Error('Unknown action.');
 return a;
}
