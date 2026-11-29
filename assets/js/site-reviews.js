/* =====================================================================
   SITE REVIEWS (site-reviews.js) - customers review the website, reviews show on the homepage
   Used on: index.html (homepage reviews section) and write-review.html (the page where a customer writes / edits / deletes their review).
   Customers reach write-review.html from "Write a Review" in the account menu (login.html on phones, the sidebar on orders.html / wishlist.html on desktop).

   APPROVAL: a new (or edited) review is saved as status "pending" and is NOT shown on the homepage. It only appears after you approve it in the admin
   dashboard (status "approved"), the same way product reviews work. The customer sees a message about this on write-review.html.
   For your dashboard, window.VelantisSiteReviews gives you: all() = every review with its status, setStatus(owner,'approved'|'pending') and remove(owner).
   With a real backend, window.VelantisReviews.save receives the review with status "pending" and load must return only the approved ones.

   HOMEPAGE (#rvTrack + #srAdd):
     - Approved reviews are added to the front of the reviews slider, newest first, in the same card design.
     - The "Add review" button: signed-in customers are taken to write-review.html to write it.
       Guests get a small message saying only registered customers can add reviews, with Sign In / Create Account buttons.
   REVIEW PAGE (#srForm): star rating, optional city and the review text. One review per customer: writing again edits it, Delete removes it.

   IMPORTANT - there is no server yet. Until you connect one, reviews are kept in this browser under "velantis_site_reviews"
   (same idea as the sign in in auth.js), so other visitors will not see them yet. To connect your real backend, set window.VelantisReviews
   BEFORE this script loads (every function is optional):

       window.VelantisReviews={
         load:   async ()       => [{owner,name,city,rating,text,ts}],   // APPROVED reviews only, shown on the homepage
         save:   async (review) => {},                                   // review = {owner,name,city,rating,text,ts,status:'pending'}; throw new Error('message') to show an error
         remove: async (owner)  => {}
       };

   The customer's round photo is their uploaded profile photo (velantis_avatar:<email>); with no photo the gold silhouette shows.
   All text is added as plain text, never as HTML.
   ===================================================================== */
(()=>{
 const USER='velantis_user',KEY='velantis_site_reviews',AV='velantis_avatar:',MIN=10,MAX=300;
 const $=id=>document.getElementById(id);
 const api=()=>window.VelantisReviews||{};
 const user=()=>{try{const u=JSON.parse(localStorage.getItem(USER)||'null');return u&&typeof u==='object'&&(u.name||u.email)?u:null}catch(e){return null}};
 const ownerOf=u=>String((u&&(u.email||u.name))||'').trim().toLowerCase();
 const nameFrom=e=>{const n=String(e||'').split('@')[0].replace(/[._-]+/g,' ').trim();return n?n.replace(/\b\w/g,c=>c.toUpperCase()):'Customer'};
 const shortName=u=>{const p=String((u&&u.name)||nameFrom(u&&u.email)).trim().split(/\s+/).filter(Boolean);return p.length>1?p[0]+' '+p[p.length-1].charAt(0).toUpperCase()+'.':(p[0]||'Customer')};
 const clean=(r,dflt)=>r&&typeof r==='object'&&r.owner&&typeof r.text==='string'&&r.text.trim()?{status:(r.status||dflt||'pending')==='approved'?'approved':'pending',owner:String(r.owner),name:String(r.name||'Customer').slice(0,40),city:String(r.city||'').slice(0,40),rating:Math.min(5,Math.max(1,Math.round(Number(r.rating))||5)),text:r.text.slice(0,MAX),ts:Number(r.ts)||0}:null;
 const local=()=>{try{const a=JSON.parse(localStorage.getItem(KEY)||'[]');return Array.isArray(a)?a.map(x=>clean(x)).filter(Boolean):[]}catch(e){return[]}};
 const keep=a=>{try{localStorage.setItem(KEY,JSON.stringify(a));return true}catch(e){return false}};
 const photoOf=owner=>{try{const v=localStorage.getItem(AV+owner);return v&&/^data:image\/(jpeg|png|webp);base64,/.test(v)?v:''}catch(e){return''}};
 const mine=owner=>local().find(r=>r.owner===owner)||null;
 const el=(t,c)=>{const e=document.createElement(t);if(c)e.className=c;return e};
 const reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion:reduce)').matches;
 const STAR='M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z';

 /* ---------- HOMEPAGE: customer cards in the slider ---------- */
 const track=$('rvTrack');
 function card(r){
  const a=el('article','rv-card rv-user'),top=el('div','rv-top'),av=el('div','rv-av');
  av.innerHTML='<svg class="rv-ph" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="9" r="4"/><path d="M4 21c0-4 4-6.5 8-6.5s8 2.5 8 6.5z"/></svg>';
  const p=photoOf(r.owner);if(p){const i=new Image();i.alt=r.name+', customer photo';i.decoding='async';i.src=p;av.appendChild(i)}
  const st=el('span','rv-stars');st.setAttribute('role','img');st.setAttribute('aria-label',r.rating+' out of 5 stars');
  for(let n=1;n<=5;n++)st.insertAdjacentHTML('beforeend','<svg viewBox="0 0 24 24" aria-hidden="true"'+(n>r.rating?' class="rv-off"':'')+'><use href="#star"/></svg>');
  top.append(av,st);
  const q=el('q');q.textContent=r.text;
  const b=el('b');b.textContent=r.name+(r.city?', '+r.city:'');
  a.append(top,q,b);return a;
 }
 function paint(list){
  if(!track)return;
  track.querySelectorAll('.rv-user').forEach(n=>n.remove());
  const cards=list.slice().sort((x,y)=>y.ts-x.ts).map(card);
  if(cards.length){track.prepend(...cards);track.scrollLeft=0}
  try{window.dispatchEvent(new Event('resize'))}catch(e){} /* lets the slider arrows re-check their start / end state */
 }
 async function showAll(){
  paint(local().filter(r=>r.status==='approved')); /* only approved reviews are public */
  if(typeof api().load==='function'){try{const a=await api().load();if(Array.isArray(a))paint(a.map(x=>clean(x,'approved')).filter(r=>r&&r.status==='approved'))}catch(e){}}
 }

 /* ---------- HOMEPAGE: "Add review" button + guest message ---------- */
 const addBtn=$('srAdd');
 let dlg=null,opener=null;
 function closeDlg(){if(!dlg)return;dlg.remove();dlg=null;document.documentElement.style.overflow='';if(opener&&opener.focus)opener.focus({preventScroll:true})}
 function guestDlg(){
  opener=document.activeElement;
  dlg=el('div','sr-dlg');
  const back='/index.html%23reviews';
  dlg.innerHTML='<div class="sr-dlg-card" role="dialog" aria-modal="true" aria-labelledby="srDlgT">'
   +'<button type="button" class="sr-x" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>'
   +'<span class="sr-lock" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8 10.5V8a4 4 0 018 0v2.5"/></svg></span>'
   +'<h3 id="srDlgT">Registered customers only</h3>'
   +'<p>Only registered customers can add a review. Sign in, or create a free account, to share your experience with other watch lovers.</p>'
   +'<div class="sr-dlg-act"><a class="sr-btn" href="login.html?redirect='+back+'">Sign In</a><a class="sr-btn sr-ghost" href="login.html?redirect='+back+'#signup">Create Account</a></div></div>';
  document.body.appendChild(dlg);document.documentElement.style.overflow='hidden';
  dlg.addEventListener('click',e=>{if(e.target===dlg||e.target.closest('.sr-x'))closeDlg()});
  const first=dlg.querySelector('.sr-btn');if(first)first.focus({preventScroll:true});
 }
 document.addEventListener('keydown',e=>{
  if(!dlg)return;
  if(e.key==='Escape'){closeDlg();return}
  if(e.key==='Tab'){const f=[...dlg.querySelectorAll('a,button')];if(!f.length)return;const i=f.indexOf(document.activeElement);
   if(e.shiftKey&&i<=0){e.preventDefault();f[f.length-1].focus()}else if(!e.shiftKey&&i===f.length-1){e.preventDefault();f[0].focus()}}
 });
 if(addBtn)addBtn.addEventListener('click',()=>{if(user())location.href='write-review.html';else guestDlg()});

 /* ---------- REVIEW PAGE: sidebar + back buttons (same behaviour as orders.js), signed-out visitors are sent to sign in first ---------- */
 if($('srPage')){
  const u=user();
  if(!u){location.replace('login.html?redirect='+encodeURIComponent('/write-review.html'));return}
  const n=String(u.name||'').trim()||String(u.email||'').split('@')[0]||'Member';
  const hi=$('orHi'),mail=$('orMail'),av=$('orAv'),out=$('orOut');
  if(hi)hi.textContent='Hi, '+n;if(mail)mail.textContent=u.email||'';
  if(av){av.textContent=n.charAt(0).toUpperCase();if(u.picture&&/^(https?:|data:image\/|\/)/.test(u.picture)){const im=new Image();im.alt='';im.onload=()=>av.appendChild(im);im.src=u.picture}}
  const bk=$('orBk');if(bk)bk.addEventListener('click',e=>{e.preventDefault();if(window.VelantisNav)window.VelantisNav.back('index.html');else location.href='index.html'});
  const mb=document.querySelector('.or-back');
  if(mb&&window.VelantisNav){const to=window.VelantisNav.prev('login.html');mb.setAttribute('href',to);if(!/^login\.html/.test(to))mb.setAttribute('aria-label','Go back');mb.addEventListener('click',e=>{e.preventDefault();window.VelantisNav.back('login.html')})}
  const help=document.querySelector('.or-nav a[href="#footer"]');
  if(help)help.addEventListener('click',e=>{if(window.VelantisChat&&window.VelantisChat.open){e.preventDefault();window.VelantisChat.open()}});
  if(out)out.addEventListener('click',async()=>{
   try{if(window.VelantisAuth&&window.VelantisAuth.signOut)await window.VelantisAuth.signOut()}catch(e){}
   try{localStorage.removeItem(USER)}catch(e){}
   location.replace('login.html');
  });
 }

 /* ---------- REVIEW PAGE: write / edit / delete my review ---------- */
 const form=$('srForm');
 if(form){
  const status=$('srStatus'),starsBox=$('srStars'),city=$('srCity'),text=$('srText'),count=$('srCount'),msg=$('srMsg'),save=$('srSave'),del=$('srDel'),view=$('srView');
  let rating=0,delT=0,msgT=0;
  const btns=[1,2,3,4,5].map(n=>{
   const b=el('button','sr-star');b.type='button';b.setAttribute('role','radio');b.setAttribute('aria-label',n+(n===1?' star':' stars'));
   b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+STAR+'"/></svg>';
   b.addEventListener('click',()=>setRating(n));starsBox.appendChild(b);return b;
  });
  function setRating(n){rating=n;btns.forEach((b,i)=>{b.classList.toggle('on',i<n);b.setAttribute('aria-checked',String(i+1===n));b.tabIndex=(n?i+1===n:i===0)?0:-1})}
  starsBox.addEventListener('keydown',e=>{
   const d={ArrowRight:1,ArrowUp:1,ArrowLeft:-1,ArrowDown:-1}[e.key];if(!d)return;
   e.preventDefault();const n=Math.min(5,Math.max(1,(rating||0)+d));setRating(n);btns[n-1].focus();
  });
  const say=(t,bad)=>{clearTimeout(msgT);msg.textContent=t;msg.classList.toggle('is-bad',!!bad);if(t&&!bad)msgT=setTimeout(()=>{msg.textContent=''},5000)};
  const tally=()=>{count.textContent=text.value.length+' / '+MAX};
  text.addEventListener('input',tally);
  function fill(){
   const u=user();if(!u)return;
   const r=mine(ownerOf(u));
   setRating(r?r.rating:0);city.value=r?r.city:'';text.value=r?r.text:'';tally();
   save.textContent=r?'Update review':'Post review';del.hidden=!r;view.hidden=!(r&&r.status==='approved');
   if(status){status.hidden=!r;if(r){const ok=r.status==='approved';status.className='sr-status '+(ok?'is-ok':'is-wait');
    status.textContent=ok?'Approved: your review is live on the homepage.':'Awaiting approval: your review will appear on the homepage once it has been approved.'}}
   del.textContent='Delete';clearTimeout(delT);
  }
  form.addEventListener('submit',async e=>{
   e.preventDefault();
   const u=user();if(!u){say('Please sign in to add a review.',true);return}
   const t=text.value.trim();
   if(!rating){say('Please choose a star rating.',true);return}
   if(t.length<MIN){say('Please write at least '+MIN+' characters about your experience.',true);text.focus();return}
   const r={owner:ownerOf(u),name:shortName(u),city:city.value.trim().slice(0,40),rating,text:t.slice(0,MAX),ts:Date.now(),status:'pending'}; /* always pending: you approve it in the admin dashboard */
   save.disabled=true;
   try{
    if(typeof api().save==='function')await api().save(r);
    const all=local().filter(x=>x.owner!==r.owner);all.push(r);
    if(!keep(all))throw new Error('Your browser could not save the review. Please try again.');
    fill();say('Thank you! Your review has been sent. It has to be approved before it appears on the homepage.');
   }catch(err){say(err&&err.message?err.message:'Could not save your review. Please try again.',true)}
   save.disabled=false;
  });
  del.addEventListener('click',async()=>{
   const u=user();if(!u)return;
   if(!del.dataset.sure){del.dataset.sure='1';del.textContent='Tap again to delete';delT=setTimeout(()=>{delete del.dataset.sure;del.textContent='Delete'},3500);return}
   delete del.dataset.sure;
   try{
    if(typeof api().remove==='function')await api().remove(ownerOf(u));
    keep(local().filter(x=>x.owner!==ownerOf(u)));fill();say('Your review was deleted.');
   }catch(err){say(err&&err.message?err.message:'Could not delete your review.',true)}
  });
  fill();
  window.addEventListener('storage',fill);
 }

 /* ---------- for the admin dashboard you will build later ---------- */
 window.VelantisSiteReviews={
  all:()=>local(),
  setStatus:(owner,st)=>{keep(local().map(r=>r.owner===owner?Object.assign({},r,{status:st==='approved'?'approved':'pending'}):r));showAll()},
  remove:owner=>{keep(local().filter(r=>r.owner!==owner));showAll()}
 };

 showAll();
 window.addEventListener('storage',e=>{if(e.key===KEY)showAll()});
})();