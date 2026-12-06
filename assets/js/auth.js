/* =====================================================================
   SIGN IN / CREATE ACCOUNT (auth.js) - used only by login.html
   The sign in / sign up form used to live inside header.js. It is its own page now.

   What it does: switches between the Sign In and Create Account tabs (login.html#signup opens the second one),
   shows / hides the password, checks the fields, and sends people back to the page they came from (?redirect=...).

   IMPORTANT - there is no server yet. Until you connect one, a successful sign in / sign up only saves
   {name, email} under "velantis_user" in this browser (no password is stored). That is the key the live chat reads
   to know who is signed in. To connect your real backend, set window.VelantisAuth BEFORE this script loads:

       window.VelantisAuth={
         signIn:  async ({email,password})      => ({name,email}),   // throw new Error('message') to show an error
         signUp:  async ({name,email,password}) => ({name,email}),
         google:  async ()                      => ({name,email}),
         forgot:  async (email)                 => {},
         signOut: async ()                      => {}                // optional, runs before "Log Out" clears the browser
       };

   ACCOUNT PAGE: once someone is signed in, this same page shows their account (welcome name, Total Orders, Wishlist, Rewards Points,
   My Orders, My Wishlist, Help & Support, Log Out) instead of the sign in form. After a successful sign in / sign up everyone is sent to the home page
   (unless a ?redirect= page was asked for, then they go there) and a short welcome message shows: "Welcome back" for sign in, "Welcome to Velantis" for a new account. Your backend can return extra numbers:
   {name,email,orders:3,points:120}. The Wishlist number is counted from that customer's own saved watches (see VelantisFavs in header.js).

   PROFILE PHOTO: on the account page a customer can add, move / zoom / rotate, change or remove their own photo ("Add photo" / "Remove" buttons, or tap the round picture).
   Until you have a server the cropped photo (a small 360x360 JPEG) is kept in this browser under "velantis_avatar:<email>". Order shown on the account page:
   1) the photo they uploaded, 2) u.picture from your backend / Google, 3) their Gravatar, 4) the letter circle. "Remove" deletes only their uploaded photo, so the default comes back.
   To also save it on your server, add these to window.VelantisAuth (optional): savePhoto: async (dataUrl,user)=>{...}, removePhoto: async (user)=>{...}  (throw new Error('message') to stop and show an error).
   ===================================================================== */
(()=>{
 const $=id=>document.getElementById(id);
 const tabs=$('auTabs');if(!tabs)return;
 const KEY='velantis_user';
 const panes={in:$('paneIn'),up:$('paneUp')};
 const tabBtns=[...tabs.querySelectorAll('.au-tab')];
 const msg=$('auMsg');
 const COPY={in:['Welcome back','Sign in to your VELANTIS account'],up:['Join us','Create your VELANTIS account']};

 /* ---------- storage + redirect ---------- */
 const save=u=>{try{localStorage.setItem(KEY,JSON.stringify(u))}catch(e){}};
 const goBack=()=>{ /* only same-site relative paths, never another website */
  let to='';
  try{
   const r=new URLSearchParams(location.search).get('redirect');
   if(r&&/^\/(?!\/)/.test(r)&&!/[\\\r\n]/.test(r))to=r;
  }catch(e){}
  if(to){location.href=to;return}
  location.href='index.html'; /* everyone (phone, tablet, desktop) lands on the home page, where the welcome message shows */
 };
 /* Leaves a one-time note for header.js, which shows the welcome message on the page they land on (see WELCOME MESSAGE in header.js) */
 const flagWelcome=(u,isNew)=>{try{sessionStorage.setItem('velantis_welcome',JSON.stringify({name:String((u&&u.name)||'').trim()||nameFrom(String((u&&u.email)||'')),isNew:!!isNew}))}catch(e){}
  /* Also tell the live chat there is a welcome message waiting, so its button shows the 1 notification */
  try{localStorage.setItem('vlc_pending_welcome','1')}catch(e){}
  try{window.VelantisChat&&window.VelantisChat.refresh&&window.VelantisChat.refresh()}catch(e){}};

 /* ---------- previous button ----------
    Goes back to the page the visitor came from: the ?redirect= page if there is one (the live chat adds it),
    otherwise the page they were on before (same site only), otherwise the home page. */
 const prevs=[$('auPrev'),$('acPrev')].filter(Boolean);
 if(prevs.length){
  let ref='';
  try{const u=new URL(document.referrer);if(document.referrer&&u.origin===location.origin&&!/\/login(\.html)?$/.test(u.pathname))ref=u.pathname+u.search+u.hash}catch(e){}
  let red='';
  try{const r=new URLSearchParams(location.search).get('redirect');if(r&&/^\/(?!\/)/.test(r)&&!/[\\\r\n]/.test(r))red=r}catch(e){}
  const NAV=window.VelantisNav; /* shared page trail from header.js: every back button uses the same list, so they never loop */
  prevs.forEach(prev=>{
   prev.setAttribute('href',red||(NAV?NAV.prev('index.html'):ref)||'index.html');
   prev.addEventListener('click',e=>{
    if(red)return; /* a page was asked for (?redirect=): normal link */
    if(NAV){e.preventDefault();NAV.back('index.html');return}
    if(!ref||history.length<2)return; /* old fallback: normal link to home */
    e.preventDefault();history.back();
   });
  });
 }

 /* ---------- messages ---------- */
 function say(text,error){
  if(!text){msg.hidden=true;msg.textContent='';return}
  msg.textContent=text;msg.classList.toggle('is-error',!!error);msg.hidden=false;
 }
 const clearBad=()=>document.querySelectorAll('.au-in.is-bad').forEach(l=>l.classList.remove('is-bad'));

 /* ---------- KEYBOARD: never opens by itself on phones / tablets ----------
    softFocus() is used instead of .focus() whenever the PAGE (not the customer) moves to a field: switching tab, opening Forgot password, a failed check.
    On a touch screen it does nothing, so the keyboard only comes up when the customer taps inside a field. On a computer it focuses the field as before. */
 /* "touch" is true on any phone / tablet, however the browser reports its screen (coarse pointer, no hover, or a small touch screen) */
 const touch={get matches(){try{return matchMedia('(pointer:coarse)').matches||matchMedia('(hover:none)').matches||(navigator.maxTouchPoints>0&&innerWidth<=960)}catch(e){return false}}};
 const softFocus=el=>{if(el&&!touch.matches)el.focus({preventScroll:true})};
 /* ---------- tabs ---------- */
 function setTab(k,focus){
  tabs.dataset.tab=k;
  tabBtns.forEach(b=>{const on=b.dataset.tab===k;b.setAttribute('aria-selected',on);b.tabIndex=on?0:-1});
  Object.keys(panes).forEach(p=>panes[p].hidden=p!==k);
  $('auTitle').textContent=COPY[k][0];$('auSub').textContent=COPY[k][1];
  document.title=(k==='in'?'Sign In':'Create Account')+' | Velantis';
  say('');clearBad();
  try{history.replaceState(null,'',location.pathname+location.search+(k==='up'?'#signup':''))}catch(e){}
  if(focus)softFocus(panes[k].querySelector('input'));
  else if(touch.matches){const a=document.activeElement;if(a&&a.matches&&a.matches('input,textarea'))a.blur()} /* phones: never leave a box focused (= keyboard open) after the page changed under the customer */
  if(focus&&touch.matches){const a=document.activeElement;if(a&&a.matches&&a.matches('input,textarea'))a.blur()}
 }
 tabBtns.forEach(b=>b.addEventListener('click',()=>setTab(b.dataset.tab,true)));
 document.querySelectorAll('[data-go]').forEach(b=>b.addEventListener('click',()=>setTab(b.dataset.go,true)));
 tabs.addEventListener('keydown',e=>{
  if(e.key!=='ArrowRight'&&e.key!=='ArrowLeft')return;
  e.preventDefault();const k=tabs.dataset.tab==='in'?'up':'in';setTab(k,false);tabBtns.find(b=>b.dataset.tab===k).focus();
 });

 /* ---------- show / hide password ---------- */
 document.querySelectorAll('.au-eye').forEach(b=>b.addEventListener('click',()=>{
  const i=b.parentElement.querySelector('input'),show=i.type==='password';
  i.type=show?'text':'password';b.classList.toggle('on',show);b.setAttribute('aria-pressed',show);b.setAttribute('aria-label',show?'Hide password':'Show password');
 }));
 /* the eye keeps the focus where it is: if the customer is typing the keyboard stays, and if not, tapping the eye does not open the keyboard */
 document.querySelectorAll('.au-eye').forEach(b=>b.addEventListener('mousedown',e=>e.preventDefault()));

 /* ---------- helpers ---------- */
 const API=()=>window.VelantisAuth||{};
 const okEmail=v=>/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
 const nameFrom=email=>{const n=email.split('@')[0].replace(/[._-]+/g,' ').trim();return n?n.replace(/\b\w/g,c=>c.toUpperCase()):'Member'};
 function bad(input,text){
  input.closest('.au-in').classList.add('is-bad');say(text,true);
  if(touch.matches)input.scrollIntoView({block:'center',behavior:'smooth'});else input.focus({preventScroll:true}); /* phones: show the field, but do not open the keyboard */
 }
 /* remembers the name typed on the sign up form, per email, so signing in later shows that same name (not one made from the email address) */
 const NAMES='velantis_names';
 const nameBook=()=>{try{return JSON.parse(localStorage.getItem(NAMES)||'{}')||{}}catch(e){return{}}};
 const rememberName=(email,name)=>{try{const b=nameBook();b[String(email).toLowerCase()]=String(name).trim();localStorage.setItem(NAMES,JSON.stringify(b))}catch(e){}};
 const savedName=email=>nameBook()[String(email).toLowerCase()]||'';
 async function run(form,fn,isNew){
  const btn=form.querySelector('.au-go');btn.disabled=true;say('');
  try{const user=await fn();if(user){save(user);flagWelcome(user,isNew);goBack()}}
  catch(err){say((err&&err.message)||'Something went wrong. Please try again.',true)}
  finally{btn.disabled=false}
 }
 document.addEventListener('input',e=>{const l=e.target.closest&&e.target.closest('.au-in');if(l)l.classList.remove('is-bad')});

 /* ---------- sign in ---------- */
 panes.in.addEventListener('submit',e=>{
  e.preventDefault();clearBad();
  const email=$('inEmail'),pass=$('inPass'),v=email.value.trim();
  if(!okEmail(v))return bad(email,'Please enter a valid email address.');
  if(!pass.value)return bad(pass,'Please enter your password.');
  run(panes.in,async()=>{
   const u=API().signIn?await API().signIn({email:v,password:pass.value}):{email:v}; /* demo: replace with your real sign in */
   if(!u)return u;
   const mine=savedName(v); /* the name they typed when they created the account */
   if(mine&&(!u.name||u.name===nameFrom(v)))u.name=mine;
   if(!u.name)u.name=nameFrom(v);
   return u;
  });
 });

 /* ---------- create account ---------- */
 /* ---------- PASSWORD RULES (sign up form) ----------
    The password needs: 8+ characters, an uppercase letter, a lowercase letter, a number and a symbol. Every rule gets a tick while the customer types,
    and the strength bar fills as more rules are met. The same check runs again on submit. To change a rule, edit RULES below and the matching <li data-r> in login.html. */
 const RULES={len:v=>v.length>=8,up:v=>/[A-Z]/.test(v),low:v=>/[a-z]/.test(v),num:v=>/\d/.test(v),sym:v=>/[^A-Za-z0-9\s]/.test(v)};
 const LEVELS=['','Weak','Fair','Good','Strong'];
 const pwMet=v=>Object.keys(RULES).filter(k=>RULES[k](v));
 const pwOk=v=>pwMet(v).length===Object.keys(RULES).length;
 (()=>{
  const inp=$('upPass'),box=$('upRules');if(!inp||!box)return;
  const items=[...box.querySelectorAll('li[data-r]')],segs=[...box.querySelectorAll('.au-meter i')],lvl=box.querySelector('.au-lvl');
  function paint(){
   const v=inp.value,met=pwMet(v);
   items.forEach(li=>li.classList.toggle('ok',met.includes(li.dataset.r)));
   const level=!v?0:met.length>=5?4:met.length===4?3:met.length>=2?2:1;
   segs.forEach((s,i)=>{s.className=i<level?'on l'+level:''});
   if(lvl){lvl.textContent=LEVELS[level];lvl.className='au-lvl l'+level}
   box.classList.toggle('done',met.length===5);
  }
  inp.addEventListener('focus',()=>{box.hidden=false;paint()});
  inp.addEventListener('input',()=>{box.hidden=false;paint()});
  inp._showRules=()=>{box.hidden=false;paint()};
  paint();
 })();
 panes.up.addEventListener('submit',e=>{
  e.preventDefault();clearBad();
  const name=$('upName'),email=$('upEmail'),pass=$('upPass'),v=email.value.trim();
  if(name.value.trim().length<2)return bad(name,'Please enter your full name.');
  if(!okEmail(v))return bad(email,'Please enter a valid email address.');
  if(!pwOk(pass.value)){if(pass._showRules)pass._showRules();return bad(pass,'Your password must meet every requirement in the list below.')}
  run(panes.up,async()=>{
   const u=API().signUp?await API().signUp({name:name.value.trim(),email:v,password:pass.value}):{name:name.value.trim(),email:v}; /* demo: replace with your real sign up */
   if(u&&!u.name)u.name=name.value.trim();
   if(u)rememberName(v,u.name);
   return u;
  },true); /* true = brand new account, so the welcome message says "Welcome to Velantis" */
 });

 /* ---------- Google + forgot password ---------- */
 $('auGoogle').addEventListener('click',async()=>{
  if(!API().google){say('Google sign-in is not connected yet. Please use your email for now.');return}
  try{const u=await API().google();if(u){save(u);flagWelcome(u,u.isNew);goBack()}}catch(err){say((err&&err.message)||'Google sign-in did not complete.',true)}
 });
 /* ---------- FORGOT PASSWORD (its own view inside the same card) ----------
    "Forgot password?" opens it: the tabs, Google button and forms are hidden (auth.css, .is-forgot) and the email form + "check your email" screen show instead.
    The email is sent with window.VelantisAuth.forgot(email) (see the top of this file). Until a server is connected this demo goes straight to the
    "check your email" screen. login.html#forgot opens this view directly. The round back button, Escape and "Back to sign in" all return to Sign In. */
 const card=$('auCard'),pF=$('paneForgot'),fpEmail=$('fpEmail'),fpForm=$('fpForm'),fpDone=$('fpDone'),fpBadge=$('fpBadge'),fpSend=$('fpSend');
 const FP_COPY=['Forgot password?','Enter the email linked to your VELANTIS account and we will send you a link to reset your password.'];
 let fpClock=0;
 function fpStop(){clearInterval(fpClock);fpClock=0;$('fpResend').disabled=false;$('fpTimer').textContent=''}
 function fpStart(){ /* 30 second wait before "Resend email" works again */
  fpStop();let n=30;$('fpResend').disabled=true;$('fpTimer').textContent=' in 0:30';
  fpClock=setInterval(()=>{n--;if(n<=0){fpStop();return}$('fpTimer').textContent=' in 0:'+String(n).padStart(2,'0')},1000);
 }
 function fpStep(sent){ /* false = type your email, true = "check your email" */
  fpForm.hidden=sent;fpDone.hidden=!sent;fpBadge.classList.toggle('is-sent',sent);
  $('auTitle').textContent=sent?'Check your email':FP_COPY[0];
  $('auSub').textContent=sent?'If that email has an account, a reset link is on its way to:':FP_COPY[1];
  document.title=(sent?'Check Your Email':'Forgot Password')+' | Velantis';
 }
 function openForgot(focus){
  const typed=$('inEmail').value.trim();
  card.classList.add('is-forgot');pF.hidden=false;say('');clearBad();fpStop();fpStep(false);
  if(typed)fpEmail.value=typed; /* the email already typed on the sign in form is carried over */
  try{history.replaceState(null,'',location.pathname+location.search+'#forgot')}catch(e){}
  if(focus)softFocus(fpEmail);
 }
 function closeForgot(){
  if(!card.classList.contains('is-forgot'))return;
  card.classList.remove('is-forgot');pF.hidden=true;fpStop();
  setTab('in',true); /* puts the Sign In title, tab, page title and focus back */
 }
 async function sendReset(v,again){
  fpSend.disabled=true;say('');
  try{
   if(API().forgot)await API().forgot(v); /* demo: with no server this simply moves on. Connect window.VelantisAuth.forgot to really send it */
   $('fpAddr').textContent=v;fpStep(true);fpStart();
   if(again)say('Reset link sent again.');
  }catch(err){say((err&&err.message)||'Could not send the reset link. Please try again.',true)}
  finally{fpSend.disabled=false}
 }
 $('auForgot').addEventListener('click',e=>{e.preventDefault();openForgot(true)});
 pF.addEventListener('submit',e=>{
  e.preventDefault();clearBad();
  const v=fpEmail.value.trim();
  if(!okEmail(v))return bad(fpEmail,'Please enter a valid email address.');
  sendReset(v,false);
 });
 $('fpBack').addEventListener('click',closeForgot);
 $('fpToSignIn').addEventListener('click',closeForgot);
 $('fpResend').addEventListener('click',()=>{const v=$('fpAddr').textContent;if(v)sendReset(v,true)});
 $('fpChange').addEventListener('click',()=>{fpStop();say('');fpStep(false);if(!touch.matches){fpEmail.focus({preventScroll:true});fpEmail.select()}});
 /* the round back button: while this view is open it returns to Sign In instead of leaving the page (capture phase = runs before the page-back code above) */
 if($('auPrev'))$('auPrev').addEventListener('click',e=>{if(card.classList.contains('is-forgot')){e.preventDefault();e.stopImmediatePropagation();closeForgot()}},true);
 document.addEventListener('keydown',e=>{if(e.key==='Escape')closeForgot()});

 /* ---------- ACCOUNT PAGE (signed in) ---------- */
 const readUser=()=>{try{const u=JSON.parse(localStorage.getItem(KEY)||'null');return u&&typeof u==='object'&&(u.name||u.email)?u:null}catch(e){return null}};
 const favCount=()=>{try{return window.VelantisFavs?window.VelantisFavs.read().length:0}catch(e){return 0}}; /* this signed-in customer's own saved watches */
 const whole=v=>{v=Number(v);return isFinite(v)&&v>0?Math.floor(v):0};
 /* UPLOADED PHOTO storage: one small JPEG (data address) per customer, in this browser */
 const PHOTO='velantis_avatar:';
 const photoKey=u=>PHOTO+String((u&&(u.email||u.name))||'').trim().toLowerCase();
 const getPhoto=u=>{try{const v=localStorage.getItem(photoKey(u));return v&&/^data:image\/(jpeg|png|webp);base64,/.test(v)?v:''}catch(e){return''}};
 /* PROFILE PICTURE: shows the customer's own photo in the round avatar. Order: 1) u.picture (your backend / Google sign-in can return
    {picture:'https://...'}), 2) their Gravatar (the public photo tied to an email address; only the email's hash is sent), 3) the letter circle
    that was already there. If there is no photo, or it fails to load, the letter circle simply stays. */
 const sha256=async t=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t)))].map(x=>x.toString(16).padStart(2,'0')).join('');
 async function loadAvatar(u){
  const av=document.querySelector('.ac-av');if(!av)return;
  const email=String(u.email||'').trim().toLowerCase(),pic=typeof u.picture==='string'&&/^https:\/\//.test(u.picture)?u.picture:'';
  const mine=getPhoto(u); /* the photo they uploaded themselves always comes first */
  const stamp=email+'|'+pic+'|'+(mine?mine.length+':'+mine.slice(-40):'');if(av.dataset.pic===stamp)return; /* already handled for this person */
  av.dataset.pic=stamp;const old=av.querySelector('.ac-pic');if(old)old.remove();
  const urls=[];if(mine)urls.push(mine);if(pic)urls.push(pic);
  if(email&&window.crypto&&crypto.subtle){try{urls.push('https://gravatar.com/avatar/'+await sha256(email)+'?s=240&d=404')}catch(e){}}
  const next=()=>{
   const url=urls.shift();if(!url||av.dataset.pic!==stamp)return;
   const img=new Image();
   img.onload=()=>{if(av.dataset.pic!==stamp)return;img.className='ac-pic';img.alt='';img.style.cssText='position:absolute;inset:0;width:100%;height:100%;border-radius:50%;object-fit:cover';av.insertBefore(img,av.querySelector('.ac-dot'))};
   img.onerror=next; /* no photo here: try the next source, otherwise keep the letter circle */
   img.src=url;
  };
  next();
 }
 /* Total Orders: the number of orders saved for this customer by checkout.js (the same list orders.html shows); falls back to u.orders from your backend */
 function orderCount(u){
  try{const l=JSON.parse(localStorage.getItem('velantis_orders:'+String(u.email||u.name||'').trim().toLowerCase())||'null');if(Array.isArray(l))return l.length}catch(e){}
  return u.orders;
 }

 /* ---------- PHONE NUMBER: one per customer, in this browser. checkout.js reads the same key and fills the phone box with it ---------- */
 const PHONE='velantis_phone:';
 const phoneKey=u=>PHONE+String((u&&(u.email||u.name))||'').trim().toLowerCase();
 const getPhone=u=>{try{return String(localStorage.getItem(phoneKey(u))||'')}catch(e){return''}};
 const phoneOk=v=>{const n=v.replace(/\D/g,'');return /^[+\d\s().-]+$/.test(v)&&n.length>=10&&n.length<=14};
 function drawPhone(u){
  const p=getPhone(u),val=$('acPhoneVal'),btn=$('acPhoneBtn');if(!val||!btn)return;
  val.textContent=p||'Add your number once and checkout fills it in for you.';
  btn.textContent=p?'Edit':'Add';$('acPhoneRm').hidden=!p;
 }
 (()=>{
  const form=$('acPhoneForm'),btn=$('acPhoneBtn'),inp=$('acPhoneIn'),err=$('acPhoneErr'),ok=$('acPhoneOk');if(!form||!btn||!inp)return;
  let t=0;
  const toast=m=>{clearTimeout(t);ok.textContent=m;ok.hidden=false;t=setTimeout(()=>{ok.hidden=true},3500)};
  const open=()=>{const u=readUser();if(!u)return;inp.value=getPhone(u);err.hidden=true;inp.closest('.au-in').classList.remove('is-bad');form.hidden=false;btn.setAttribute('aria-expanded','true');ok.hidden=true}; /* the keyboard must NOT open by itself: it only opens when the customer taps inside the number box */
  const close=()=>{form.hidden=true;btn.setAttribute('aria-expanded','false');btn.focus()};
  btn.addEventListener('click',()=>form.hidden?open():close());
  $('acPhoneCancel').addEventListener('click',close);
  inp.addEventListener('input',()=>{err.hidden=true;inp.closest('.au-in').classList.remove('is-bad')});
  form.addEventListener('keydown',e=>{if(e.key==='Escape'&&!form.hidden){e.stopPropagation();close()}});
  form.addEventListener('submit',e=>{
   e.preventDefault();const u=readUser();if(!u)return;
   const v=inp.value.trim().replace(/\s+/g,' ');
   if(!phoneOk(v)){err.textContent=v?'Please enter a valid phone number (10 to 14 digits).':'Please enter your phone number.';err.hidden=false;inp.closest('.au-in').classList.add('is-bad');inp.focus();return}
   try{localStorage.setItem(phoneKey(u),v)}catch(x){err.textContent='Your browser could not save the number (storage is full or blocked).';err.hidden=false;return}
   drawPhone(u);close();toast('Phone number saved. Checkout will use it from now on.');
  });
  $('acPhoneRm').addEventListener('click',()=>{const u=readUser();if(!u)return;try{localStorage.removeItem(phoneKey(u))}catch(x){}drawPhone(u);close();toast('Phone number removed.')});
 })();
 function render(){
  const card=$('auCard'),view=$('acView');if(!card||!view)return;
  const u=readUser();
  card.hidden=!!u;view.hidden=!u;
  const main=card.closest('main');if(main)main.classList.toggle('is-account',!!u);
  if(!u)return;
  const n=String(u.name||'').trim()||nameFrom(String(u.email||''));
  $('acName').textContent=n;$('acInit').textContent=n.charAt(0).toUpperCase();loadAvatar(u);
  $('acOrders').textContent=whole(orderCount(u));$('acFavs').textContent=favCount();$('acPts').textContent=whole(u.points);
  const has=!!getPhoto(u);$('acPhotoDel').hidden=!has;$('acPhotoTxt').textContent=has?'Change photo':'Add photo';
  drawPhone(u);
  document.title='My Account | Velantis';
 }
 /* ---------- PROFILE PHOTO: pick, edit (move / zoom / rotate), save, remove ---------- */
 const pFile=$('avFile'),pMsg=$('acPhotoMsg'),modal=$('avModal'),stage=$('avStage'),cv=$('avCanvas'),zoomEl=$('avZoom'),eErr=$('avErr'),saveBtn=$('avSave');
 const OUT=360; /* saved picture size in pixels */
 const photoChanged=()=>{try{window.dispatchEvent(new Event('velantis:photo'))}catch(e){}}; /* tells header.js (bottom nav + desktop header) to refresh its picture */
 const MAX_MB=15;
 let img=null,rot=0,zoom=1,fx=0,fy=0,opener=null,noteT=0,drag=null; /* fx / fy = how far the picture is moved, as a share of the crop box */
 function note(t,err){
  clearTimeout(noteT);
  if(!t){pMsg.hidden=true;pMsg.textContent='';return}
  pMsg.textContent=t;pMsg.classList.toggle('is-error',!!err);pMsg.hidden=false;
  if(!err)noteT=setTimeout(()=>note(''),4500);
 }
 const dims=()=>rot%2?[img.naturalHeight,img.naturalWidth]:[img.naturalWidth,img.naturalHeight];
 function clamp(){ /* the picture must always fill the whole round crop, so it can never be dragged off to show empty space */
  if(!img)return;
  const[iw,ih]=dims(),sc=Math.max(1/iw,1/ih)*zoom,mx=Math.max(0,(iw*sc-1)/2),my=Math.max(0,(ih*sc-1)/2);
  fx=Math.min(mx,Math.max(-mx,fx));fy=Math.min(my,Math.max(-my,fy));
 }
 function paint(c){
  const S=c.width,x=c.getContext('2d');
  x.fillStyle='#fff';x.fillRect(0,0,S,S);
  if(!img)return;
  const[iw,ih]=dims(),sc=Math.max(S/iw,S/ih)*zoom;
  x.save();x.translate(S/2+fx*S,S/2+fy*S);x.rotate(rot*Math.PI/2);x.scale(sc,sc);
  x.drawImage(img,-img.naturalWidth/2,-img.naturalHeight/2);x.restore();
 }
 const redraw=()=>{clamp();paint(cv)};
 const focusables=()=>[...modal.querySelectorAll('button,input,[tabindex="0"]')].filter(el=>!el.disabled&&!el.hidden);
 function openEditor(){
  opener=document.activeElement;
  rot=0;zoom=1;fx=0;fy=0;zoomEl.value=1;eErr.hidden=true;eErr.textContent='';saveBtn.disabled=false;
  modal.hidden=false;document.documentElement.classList.add('av-lock');
  redraw();saveBtn.focus({preventScroll:true});
 }
 function closeEditor(){
  modal.hidden=true;document.documentElement.classList.remove('av-lock');
  img=null;drag=null;stage.classList.remove('is-drag');
  if(opener&&opener.focus&&document.contains(opener))opener.focus({preventScroll:true});
 }
 function pick(file){
  note('');if(!file)return;
  if(!/^image\/(jpeg|png|webp|gif)$/.test(file.type)){note('Please choose a JPG, PNG or WebP picture.',true);return}
  if(file.size>MAX_MB*1024*1024){note('That picture is too big. Please choose one under '+MAX_MB+' MB.',true);return}
  const url=URL.createObjectURL(file),im=new Image();
  im.onload=()=>{URL.revokeObjectURL(url);img=im;openEditor()};
  im.onerror=()=>{URL.revokeObjectURL(url);note('That file could not be opened as a picture. Please try another one.',true)};
  im.src=url;
 }
 const choose=()=>{pFile.click()};
 $('acPhotoBtn').addEventListener('click',choose);
 $('acAv').addEventListener('click',choose); /* tapping the round picture does the same (the buttons are the keyboard / screen reader way) */
 pFile.addEventListener('change',()=>{const f=pFile.files&&pFile.files[0];pFile.value='';pick(f)}); /* value reset lets the same file be picked again */

 /* move: drag with finger / mouse, or the arrow keys when the preview is focused */
 stage.addEventListener('pointerdown',e=>{
  if(!img||(e.pointerType==='mouse'&&e.button))return;
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,fx,fy};
  try{stage.setPointerCapture(e.pointerId)}catch(x){}
  stage.classList.add('is-drag');
 });
 stage.addEventListener('pointermove',e=>{
  if(!drag||e.pointerId!==drag.id)return;
  const w=stage.clientWidth||1;fx=drag.fx+(e.clientX-drag.x)/w;fy=drag.fy+(e.clientY-drag.y)/w;redraw();
 });
 const endDrag=e=>{if(drag&&e.pointerId===drag.id){drag=null;stage.classList.remove('is-drag')}};
 stage.addEventListener('pointerup',endDrag);stage.addEventListener('pointercancel',endDrag);
 stage.addEventListener('keydown',e=>{
  const d={ArrowLeft:[.03,0],ArrowRight:[-.03,0],ArrowUp:[0,.03],ArrowDown:[0,-.03]}[e.key];
  if(!d||!img)return;e.preventDefault();fx+=d[0];fy+=d[1];redraw();
 });
 /* zoom: slider or mouse wheel */
 const setZoom=z=>{zoom=Math.min(3,Math.max(1,z));zoomEl.value=zoom;redraw()};
 zoomEl.addEventListener('input',()=>setZoom(+zoomEl.value));
 stage.addEventListener('wheel',e=>{if(!img)return;e.preventDefault();setZoom(zoom-e.deltaY*.0015)},{passive:false});
 $('avRot').addEventListener('click',()=>{if(!img)return;rot=(rot+1)%4;fx=0;fy=0;redraw()});

 /* close: Cancel, Esc, or a tap on the dark area. Tab stays inside the window while it is open. */
 $('avCancel').addEventListener('click',closeEditor);
 modal.addEventListener('mousedown',e=>{if(e.target===modal)closeEditor()});
 modal.addEventListener('keydown',e=>{
  if(e.key==='Escape'){e.preventDefault();closeEditor();return}
  if(e.key!=='Tab')return;
  const f=focusables();if(!f.length)return;
  const first=f[0],last=f[f.length-1];
  if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}
  else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
 });

 /* save: crop to a small square JPEG, keep it for this customer (and send it to your server if savePhoto is set) */
 saveBtn.addEventListener('click',async()=>{
  const u=readUser();if(!u||!img)return;
  eErr.hidden=true;saveBtn.disabled=true;
  const out=document.createElement('canvas');out.width=out.height=OUT;paint(out);
  try{
   const data=out.toDataURL('image/jpeg',.88);
   if(API().savePhoto)await API().savePhoto(data,u);
   try{localStorage.setItem(photoKey(u),data)}
   catch(x){throw new Error('Your browser could not store the photo (storage is full or blocked).')}
  }catch(err){eErr.textContent=(err&&err.message)||'The photo could not be saved. Please try again.';eErr.hidden=false;saveBtn.disabled=false;return}
  closeEditor();render();photoChanged();note('Your profile photo has been updated.');
 });

 /* remove: deletes only the uploaded photo, so the default picture (Gravatar / letter circle) is back straight away */
 $('acPhotoDel').addEventListener('click',async()=>{
  const u=readUser();if(!u)return;
  try{if(API().removePhoto)await API().removePhoto(u)}catch(err){note((err&&err.message)||'The photo could not be removed. Please try again.',true);return}
  try{localStorage.removeItem(photoKey(u))}catch(e){}
  render();photoChanged();note('Photo removed. Your default picture is back.');
 });

 $('acOut').addEventListener('click',async()=>{
  try{if(API().signOut)await API().signOut()}catch(e){}
  try{localStorage.removeItem(KEY)}catch(e){}
  location.replace(location.pathname+location.search); /* reload: back to the sign in form, header updated too */
 });
 window.addEventListener('storage',e=>{if(!e.key||e.key===KEY||e.key.indexOf(PHOTO)===0||e.key.indexOf(PHONE)===0||(window.VelantisFavs&&e.key.indexOf(window.VelantisFavs.BASE)===0))render()});
 window.addEventListener('pageshow',render);

 /* login.html#signup opens the Create Account tab, login.html#forgot opens Forgot password */
 setTab(location.hash==='#signup'?'up':'in',false);
 if(location.hash==='#forgot')openForgot(false); /* login.html#forgot opens the Forgot password view */
 render();
})();

/* ---------- KEYBOARD vs BOTTOM NAV (phones + tablets) ----------
   The bottom nav (Home, Shop, Account) must NEVER move because of the phone keyboard: it is not pushed up above it, not hidden, and it does not
   jump back when the keyboard closes. The keyboard just opens over it and closes again, and the nav stays exactly where it was.
   How: the moment a typing box gets focus (before the screen shrinks) the nav is pinned to the pixel position it already has. When the screen
   is back to full height after the keyboard is gone, the normal "stick to the bottom" rule is given back, which is the same position, so nothing visibly moves.
   header.js and auth.js (login page, which only loads header.js for signed-in people) both carry this block; the data-kbnav flag makes only one of them run. */
(()=>{
 if(document.documentElement.hasAttribute('data-kbnav'))return;
 document.documentElement.setAttribute('data-kbnav','');
 const vv=window.visualViewport,mq=matchMedia('(max-width:960px)');
 const isField=el=>!!(el&&el.matches&&el.matches('textarea,select,[contenteditable="true"],input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=reset]):not([type=range]):not([type=file]):not([type=color]):not([type=image])'));
 const size=()=>Math.min(window.innerHeight,vv?vv.height:1e9);
 let base=0,pinned=false,shrunk=false,t,safety;
 /* full = the screen height while the keyboard is closed. It is remembered all the time, so even if the keyboard has already started opening
    (the screen is already shorter and the nav already sits above it) the nav is still pinned to its real place at the bottom, not where it was pushed to. */
 let full=Math.max(window.innerHeight,vv?vv.height:0);
 const track=()=>{if(!pinned&&!isField(document.activeElement))full=Math.max(window.innerHeight,vv?vv.height:0)};
 const pin=()=>{
  const n=document.querySelector('.mnav');if(!n||pinned)return;
  const r=n.getBoundingClientRect();if(!r.height)return;
  const already=size()<full-120; /* the keyboard got here before the focus event did */
  n.style.top=(already?full-r.height:r.top)+'px';n.style.bottom='auto';
  pinned=true;shrunk=already;base=full;
 };
 const release=()=>{
  clearTimeout(safety);
  const n=document.querySelector('.mnav');
  if(n&&pinned){n.style.top='';n.style.bottom=''}
  pinned=false;shrunk=false;full=Math.max(window.innerHeight,vv?vv.height:0);
 };
 const onField=e=>{
  if(!isField(e.target)||!mq.matches)return;
  clearTimeout(t);clearTimeout(safety);pin();
 };
 document.addEventListener('focusin',onField);
 document.addEventListener('click',e=>{if(e.target===document.activeElement)onField(e)}); /* tapping a box that is still focused after the keyboard was closed */
 document.addEventListener('focusout',()=>{
  clearTimeout(t);
  t=setTimeout(()=>{
   if(!pinned||isField(document.activeElement))return;
   if(size()>=base-80)release();else{clearTimeout(safety);safety=setTimeout(release,1500)} /* keyboard still sliding down: wait until the screen is full height again */
  },150);
 });
 const check=()=>{
  if(!pinned)return;
  const cur=size();
  if(cur<base-120)shrunk=true;
  else if(shrunk&&cur>=base-80)release(); /* screen is full height again (keyboard closed, even with the phone's own button) */
 };
 window.addEventListener('resize',()=>{track();check()});if(vv)vv.addEventListener('resize',()=>{track();check()});
 window.addEventListener('orientationchange',release);
 window.addEventListener('pageshow',release);
})();