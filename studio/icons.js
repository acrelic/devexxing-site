const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)], esc=v=>String(v??'').replace(/[<>"'&]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icons={
 wand:'m3 17 10-10 4 4L6 22 2 18z M10 10l4 4 M5 2v5 M2.5 4.5h5 M19 15v6 M16 18h6 M19 1v6 M16 4h6',
 grid:'M4 3h5q1 0 1 1v5q0 1-1 1H4q-1 0-1-1V4q0-1 1-1Zm11 0h5q1 0 1 1v5q0 1-1 1h-5q-1 0-1-1V4q0-1 1-1ZM4 14h5q1 0 1 1v5q0 1-1 1H4q-1 0-1-1v-5q0-1 1-1Zm11 0h5q1 0 1 1v5q0 1-1 1h-5q-1 0-1-1v-5q0-1 1-1Z',
 mute:'M3 9h4l5-4v14l-5-4H3z M16 10l5 5 M16 15l5-5',
 volume:'M3 9h4l5-4v14l-5-4H3z M16 8q4 4 0 8 M19 5q6 7 0 14',
 settings:'M9.3 4 10 2h4l.7 2 2.4 1.4 2.2-.3 2 3.5-1.6 1.7v3.4l1.6 1.7-2 3.5-2.2-.3-2.4 1.4-.7 2h-4l-.7-2-2.4-1.4-2.2.3-2-3.5 1.6-1.7v-3.4L2.7 8.6l2-3.5 2.2.3Z M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Z',
 down:'m6 9 6 6 6-6',close:'m6 6 12 12M6 18 18 6',plus:'M4 12h16M12 4v16',check:'m4 12 5 5L20 6',
 image:'M20 12v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h8 M3 17l5-5 5 5 2-2 5 4 M16 6h6M19 3v6 M10 8a1 1 0 1 1-2 0 1 1 0 1 1 2 0Z',
 palette:'M12 2a10 10 0 0 0 0 20c4 0 1-3 1-5s1-2 4-2c7 0 6-13-5-13Z M7 11h.2M10 7h.2 M15 7h.2 M18 11h.2',
 landscape:'M4 5h16q1.5 0 1.5 2v10q0 2-1.5 2H4q-1.5 0-1.5-2V7q0-2 1.5-2Z', square:'M6 3.5h12q2.5 0 2.5 2.5v12q0 2.5-2.5 2.5H6q-2.5 0-2.5-2.5V6q0-2.5 2.5-2.5Z',
 wide:'M2 7h20v10H2z',portrait:'M6 3h12v18H6z',
 stars:'M10 3c1.2 6.6 2 7.7 8 9-6 1.1-7 2-8 9-1.2-7-2.2-7.9-8-9 5.8-1.3 6.8-2.4 8-9Z M19 1v6 M16 4h6 M19 17v5 M16.5 19.5h5',
 bolt:'M8 16c0-2-4-3-4-7a8 7.5 0 1 1 16 0c0 4-4 5-4 7ZM9 19h6m-5 3h4',
 shuffle:'M3 6h2c5 0 7 12 12 12h4m-3 3 3-3-3-3 M3 18h2q2 0 4-3 M15 7q1-1 3-1h3m-3-3 3 3-3 3',
 arrow:'M6 18 18 6M6 6h12v12',right:'M4 12h16m-7-7 7 7-7 7',back:'M20 12H4m7-7-7 7 7 7',
 device:'M4 16V5q0-1 1-1h14q1 0 1 1v11M2 17h20l-1 3H3z',
 heart:'M12 21C9 19 2 14 2 8a5.5 5.5 0 0 1 10-2 5.5 5.5 0 0 1 10 2c0 6-7 11-10 13Z',
 search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5',
 save:'M4 15v5h16v-5 M12 3v12M7 10l5 5 5-5',
 copy:'M9 9h12v12H9zM15 5V3H3v12h2',
 trash:'M3 6h18M9 6V3h6v3m-10 0 1 15h12l1-15m-9 4v7m4-7v7',
 refresh:'M20 4v6h-6 M20 10A8.3 8.3 0 1 0 19 16',
 list:'M4 6h16M4 12h16M4 18h10',
 sliders:'M3 7h4M11 7h10M3 17h11m4 0h3M7 5h4v4H7zm7 10h4v4h-4Z',
 edit:'M3 21l1-5L17 3q1-1 2 0l2 2q1 1 0 2L8 20zM14 6l4 4',
 moon:'M21 13A9 9 0 1 1 11 3a8 8 0 0 0 10 10Z',user:'M3 21a9 8 0 0 1 18 0 M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0'
}
function ico(n,s=19){return '<svg class="icon '+n+'" viewBox="0 0 24 24" width="'+s+'" height="'+s+'" aria-hidden="true"><path d="'+icons[n]+'"/></svg>'}
function decorate(s=document){s.querySelectorAll('[data-i]').forEach(x=>{x.insertAdjacentHTML('afterbegin',ico(x.dataset.i));x.removeAttribute('data-i')})}
function act(id,fn){$(id).onclick=fn}
const wait=t=>new Promise(r=>setTimeout(r,t)); const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
const styleIcon=(n,s=18)=>ico(n,s)+ico('down',13);
