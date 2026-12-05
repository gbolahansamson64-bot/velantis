/* =====================================================================
   CHECKOUT (checkout.html)
   Reads the cart (VelantisCart, made by header.js), shows the order summary, checks the form and "pays".
   TO GO LIVE: put the real Flutterwave / Paystack call inside pay() where marked. It must call finish(gateway) once payment succeeds.
   Quick tuning: CURRENCY = money symbol. The delivery fee is NOT set here: it comes from the admin dashboard (Settings > Shipping), one fee for each state the owner added.
   A state with no fee yet cannot be paid for: checkout shows "Contact us for the delivery fee", which opens the live chat with that question already typed.
   SHIPPING_URL below is where the shop reads the fees from once the backend is live.
   ===================================================================== */
/* The cart storage normally comes from header.js. Checkout has no site header, so the same cart reader/writer is defined here (header.js uses the same one when it is present). */
window.VelantisCart=window.VelantisCart||(()=>{
 const BASE='velantis_cart';
 const who=()=>{try{const u=JSON.parse(localStorage.getItem('velantis_user')||'null');return u&&typeof u==='object'?String(u.email||u.name||'').trim().toLowerCase():''}catch(e){return''}};
 const key=()=>{const id=who();return id?BASE+':'+id:BASE};
 const read=()=>{try{const c=JSON.parse(localStorage.getItem(key())||'[]');return Array.isArray(c)?c.filter(i=>i&&i.id!=null&&i.b&&i.q>0&&i.p>=0):[]}catch(e){return[]}};
 const write=l=>{try{localStorage.setItem(key(),JSON.stringify(l))}catch(e){}};
 return{BASE,key,read,write};
})();
/* A guest who chose "Checkout as Customer" and signed in: add the watches they had as a guest to their account cart (once), then empty the guest cart. */
(()=>{
 try{
  const raw=sessionStorage.getItem('velantis_cart_carry');if(!raw)return;
  const u=JSON.parse(localStorage.getItem('velantis_user')||'null');if(!(u&&typeof u==='object'&&(u.name||u.email)))return; /* still a guest: keep it for later */
  sessionStorage.removeItem('velantis_cart_carry');
  const add=JSON.parse(raw),cur=window.VelantisCart.read();
  if(Array.isArray(add))add.forEach(i=>{if(!i||i.id==null||!(i.q>0))return;const m=cur.find(x=>x.id===i.id&&x.d===i.d&&x.m===i.m);if(m)m.q+=i.q;else cur.push(i)});
  window.VelantisCart.write(cur);localStorage.removeItem('velantis_cart'); /* the guest cart has moved to the account */
 }catch(e){}
})();
(()=>{
 const $=id=>document.getElementById(id),CURRENCY='₦',DRAFT='velantis_checkout';/* saved details are kept per signed-in account: DRAFT+':'+email */
 /* DELIVERY FEE (set in the admin dashboard, never typed here).
    Live: set SHIPPING_URL to the public endpoint (GET /api/shipping, no login, see admin/README.md) -> { freeOver, stateFees:[{state,fee}] }.
    Until then the fees saved in the admin dashboard's sample data are read from the browser (SHIP_DEMO, same site) - delete that line when the backend is live.
    Fee = the customer's state fee (0 when freeOver is reached). A state that is not in stateFees has no fee yet. The server must work the fee out again from the state on every order. */
 const SHIPPING_URL='',SHIP_DEMO='velantis_admin_demo_settings_v1';
 const normS=v=>{const t=String(v||'').trim().toLowerCase();return t==='abuja'||t==='fct'?'fct abuja':t};
 const wholeN=v=>{v=Number(v);return isFinite(v)&&v>=0?Math.round(v):0};
 const shipClean=o=>{o=o&&typeof o==='object'?o:{};return{freeOver:wholeN(o.freeOver),stateFees:(Array.isArray(o.stateFees)?o.stateFees:[]).filter(r=>r&&typeof r.state==='string').map(r=>({k:normS(r.state),fee:wholeN(r.fee)}))}};
 const shipDemo=()=>{try{const x=JSON.parse(localStorage.getItem(SHIP_DEMO)||'null');return x&&x.shipping?shipClean(x.shipping):null}catch(e){return null}};
 let ship=(!SHIPPING_URL&&shipDemo())||shipClean({}),fee=0,mode='pick',curSt='';/* fee = what this order pays for delivery. mode: 'pick' = no state chosen yet, 'ok' = the state has a fee, 'ask' = the state has no fee yet. curSt = the chosen state */
 /* the states (same list as the State field below) */
 const STATES=['Abia','Adamawa','Akwa Ibom','Anambra','Bauchi','Bayelsa','Benue','Borno','Cross River','Delta','Ebonyi','Edo','Ekiti','Enugu','FCT Abuja','Gombe','Imo','Jigawa','Kaduna','Kano','Katsina','Kebbi','Kogi','Kwara','Lagos','Nasarawa','Niger','Ogun','Ondo','Osun','Oyo','Plateau','Rivers','Sokoto','Taraba','Yobe','Zamfara'];
 const canonState=v=>{const t=String(v||'').trim().toLowerCase();if(!t)return'';const x=STATES.find(s=>s.toLowerCase()===t);if(x)return x;if(t==='abuja'||t==='fct')return'FCT Abuja';return''};
 const fmt=n=>CURRENCY+Math.round(n).toLocaleString('en-US');
 const cart=()=>window.VelantisCart?window.VelantisCart.read():[];
 const get=k=>{try{return JSON.parse(localStorage.getItem(k)||'null')||{}}catch(e){return{}}};
 let items=cart(),sub=0,total=0,paying=false,completed=false;const form=$('ckForm');
 const calc=()=>{
  sub=items.reduce((s,i)=>s+i.p*i.q,0);
  const el=$('ckState');curSt=el?canonState(el.value):'';
  const own=curSt&&ship.stateFees.find(r=>r.k===normS(curSt));
  mode=!curSt?'pick':own?'ok':'ask'; /* a state that is not in the owner's list has no delivery fee yet */
  fee=mode==='ok'?(ship.freeOver>0&&sub>=ship.freeOver?0:own.fee):0; /* big enough order: free delivery to the listed states */
  total=sub+fee;
 };calc();

 /* BACK TO CART: the cart is a slide-out panel on the shop/home pages, so go back to the page the customer came from (or the shop) and open it there (header.js reads this flag) */
 const toCart=()=>{
  try{sessionStorage.setItem('velantis_open_cart','1')}catch(e){}
  let to='shop.html';
  /* the page the customer was on before checkout: the last page of the shared trail (header.js keeps it) */
  try{const tr=JSON.parse(sessionStorage.getItem('velantis_trail')||'[]'),last=tr.length?String(tr[tr.length-1].u||''):'';if(/^(index|shop)\.html(\?.*)?$/.test(last))to=last}catch(e){}
  location.href=to;
 };
 $('ckBackCart').addEventListener('click',toCart);
 $('ckStepCart').addEventListener('click',toCart);
 $('ckBack').addEventListener('click',()=>{location.href='shop.html'}); /* "Return to Shop" goes back to the shop page */

 if(!items.length){$('ckGrid').hidden=true;$('ckSteps').hidden=true;$('ckEmpty').hidden=false;return}

 /* order summary: paint() draws it from the current cart, and runs again whenever the cart changes (see LIVE CART below) */
 const box=$('ckItems');
 function paint(){
  box.textContent='';
  items.forEach(i=>{
   const row=document.createElement('div');row.className='ck-item';
   let im;if(i.img){im=document.createElement('img');im.src=i.img;im.alt=i.b+' '+i.m;im.loading='lazy'}else{im=document.createElement('span');im.className='ck-ph'}
   const t=document.createElement('div'),b=document.createElement('b'),q=document.createElement('small'),p=document.createElement('strong');
   b.textContent=(i.b+' '+i.m).trim();q.textContent='Qty: '+i.q;p.textContent=fmt(i.p*i.q);
   t.append(b,q);row.append(im,t,p);box.append(row);
  });
  $('ckSub').textContent=fmt(sub);$('ckShip').textContent=mode==='ok'?(fee?fmt(fee):'Free'):mode==='ask'?'Not set yet':'Select state';$('ckTotal').textContent=fmt(total);
  $('ckShip').classList.toggle('ck-free',mode==='ok'&&!fee); /* "Free" is shown in green */
  const si=$('ckShip').parentNode.querySelector('svg');if(si)si.setAttribute('aria-label',mode==='ok'?(fee?'Delivery fee for your state':'Free delivery'):mode==='ask'?'No delivery fee is set for your state yet':'Choose your state to see the delivery fee');
  const ak=$('ckShipAsk');if(ak){ak.hidden=mode!=='ask';$('ckAskState').textContent=curSt}
  if(!paying){$('ckPay').disabled=mode==='ask';$('ckPayTxt').textContent=mode==='ask'?'Delivery fee needed':'Pay Now '+fmt(total)}
 }
 paint();
 /* a state with no fee yet: the link opens the live chat with the question already typed in the message box (the customer just presses send) */
 $('ckAskBtn').addEventListener('click',()=>{
  if(!curSt)return;
  const text='Hello, I would like to order from '+curSt+', but there is no delivery fee set for '+curSt+' yet. Please what is the delivery fee to '+curSt+'?';
  if(window.VelantisChat&&window.VelantisChat.open)window.VelantisChat.open({text});else location.href='contact.html';
 });

 /* prefill: last checkout details first, then the signed-in account */
 const u=get('velantis_user');
 /* GUEST vs CUSTOMER: signed-in customers and guests do not get the same checkout.
    Guest: a "checking out as a guest" notice, nothing saved or pre-filled, the order is NOT added to My Orders. Customer: "Signed in as ..." strip, saved details, order added to My Orders. */
 const guest=!(u&&(u.email||u.name)),CH=window.VelantisCheckoutChoice,who=$('ckWho');
 function whoStrip(){
  if(!who)return;
  who.hidden=false;who.className='ck-who '+(guest?'is-guest':'is-user');who.textContent='';
  const ic=document.createElement('span');ic.className='ck-who-ic';ic.setAttribute('aria-hidden','true');
  ic.innerHTML=guest?'<svg viewBox="0 0 24 24"><path d="M5.4 8.6h13.2l1.1 10.9a1.4 1.4 0 01-1.4 1.5H5.7a1.4 1.4 0 01-1.4-1.5z"/><path d="M9 8.6V7.2a3 3 0 016 0v1.4"/></svg>':'<svg viewBox="0 0 24 24"><path d="M12 2.5l8 3v6c0 5-3.4 8.6-8 10-4.6-1.4-8-5-8-10v-6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/></svg>';
  const t=document.createElement('div'),b=document.createElement('b'),p=document.createElement('p');
  if(guest){
   b.textContent='Checking out as a guest';
   p.textContent='No account needed. This order will not appear in My Orders and your details are not saved. Want to track it?';
   const a=document.createElement('button');a.type='button';a.className='ck-who-a';a.textContent='Sign in';
   const o=document.createElement('button');o.type='button';o.className='ck-who-a';o.textContent='Create an account';
   a.addEventListener('click',()=>CH&&CH.signIn(false));o.addEventListener('click',()=>CH&&CH.signIn(true));
   p.append(' ',a,' or ',o,'.');
  }else{
   const nm=String(u.name||'').trim()||String(u.email||'').split('@')[0]||'Customer';
   b.textContent='Signed in as '+nm;
   p.textContent='Your saved details are filled in and this order will be added to My Orders.';
  }
  t.append(b,p);who.append(ic,t);
  const ttl=$('ckTtl');if(ttl)ttl.textContent=guest?'Guest Checkout':'Checkout';
  const bs=$('ckBillSub');if(bs&&guest){const h=document.getElementById('hBill');if(h)h.textContent='Guest Details';bs.textContent='We will send your receipt and order number to this email'}
 }
 whoStrip();
 /* a guest who got here without choosing (for example by typing the address) is asked first; closing the window sends them back to the cart */
 if(guest&&CH&&!CH.isGuestOk())CH.open({onClose:toCart});
 /* saved checkout details belong to ONE account (same idea as the cart and the orders). Visitors who are not signed in get nothing saved and nothing pre-filled,
    so one person's name, phone and address never show up for the next person on the same device. The old shared save is deleted. */
 const acct=String(u.email||u.name||'').trim().toLowerCase(),DKEY=acct?DRAFT+':'+acct:'';
 try{localStorage.removeItem(DRAFT)}catch(e){}
 const d=DKEY?get(DKEY):{};
 const acctPhone=(()=>{try{return acct?localStorage.getItem('velantis_phone:'+acct)||'':''}catch(e){return''}})(); /* the number saved on the account page wins over the last order's draft */
 const set=(id,v)=>{if(v)$(id).value=v};
 set('ckName',d.name||u.name);set('ckEmail',d.email||u.email);set('ckPhone',acctPhone||d.phone);set('ckState',d.state);set('ckCity',d.city);set('ckAddress',d.address);
 calc();paint(); /* the saved state decides the delivery fee */


 /* STATE FIELD: type to search, then tap a suggestion (e.g. "la" shows Lagos). Tapping the empty box shows the whole list. Only a state from the list is accepted. */
 (()=>{
  const inp=$('ckState'),list=$('ckStateList');if(!inp||!list)return;
  let items=[],cur=-1;
  const find=q=>{const t=q.trim().toLowerCase();if(!t)return STATES.slice();return STATES.filter(s=>s.toLowerCase().startsWith(t)).concat(STATES.filter(s=>!s.toLowerCase().startsWith(t)&&s.toLowerCase().includes(t)))};
  const hi=n=>{cur=n;[...list.children].forEach((li,k)=>{const on=k===n;li.classList.toggle('on',on);li.setAttribute('aria-selected',on?'true':'false');if(on){inp.setAttribute('aria-activedescendant',li.id);li.scrollIntoView({block:'nearest'})}});if(n<0)inp.removeAttribute('aria-activedescendant')};
  const close=()=>{list.hidden=true;inp.setAttribute('aria-expanded','false');inp.removeAttribute('aria-activedescendant');list.parentNode.classList.remove('ck-up');cur=-1};
  const place=()=>{const vv=window.visualViewport,vh=vv?vv.height:innerHeight,r=inp.getBoundingClientRect(),below=vh-r.bottom,need=Math.min(list.offsetHeight,240)+16;list.parentNode.classList.toggle('ck-up',below<need&&r.top>below)}; /* little room below (phone keyboard): open upwards */
  const open=(all)=>{
   const q=inp.value,exact=canonState(q);
   items=find(all&&exact&&exact.toLowerCase()===q.trim().toLowerCase()?'':q); /* tapping a box that already holds a state shows the whole list; while typing, the list always stays filtered */
   list.innerHTML=items.length?items.map((s,k)=>'<li role="option" id="ckSt'+k+'" aria-selected="false" data-v="'+s+'">'+s+'</li>').join(''):'<li class="none" role="presentation">No state found</li>';
   list.hidden=false;inp.setAttribute('aria-expanded','true');place();
   hi(items.length&&q.trim()?0:-1);
  };
  const pick=s=>{inp.value=s;close();inp.dispatchEvent(new Event('input',{bubbles:true}))};
  inp.addEventListener('focus',()=>open(true));
  inp.addEventListener('click',()=>{if(list.hidden)open(true)});
  inp.addEventListener('input',()=>open(false));
  inp.addEventListener('keydown',e=>{
   if(e.key==='ArrowDown'){e.preventDefault();if(list.hidden)open(true);else if(items.length)hi(Math.min(cur+1,items.length-1))}
   else if(e.key==='ArrowUp'){e.preventDefault();if(items.length)hi(Math.max(cur-1,0))}
   else if(e.key==='Enter'){if(!list.hidden&&cur>-1){e.preventDefault();pick(items[cur])}}
   else if(e.key==='Escape'){if(!list.hidden){e.preventDefault();close()}}
   else if(e.key==='Tab')close();
  });
  list.addEventListener('mousedown',e=>e.preventDefault()); /* keep the box focused so the keyboard does not flicker */
  list.addEventListener('click',e=>{const li=e.target.closest('li[data-v]');if(li){e.preventDefault();pick(li.dataset.v);inp.blur()}});
  inp.addEventListener('blur',()=>{close();const s=canonState(inp.value);if(s)inp.value=s}); /* runs before the check below, so "lagos " becomes "Lagos" */
  document.addEventListener('pointerdown',e=>{if(!list.hidden&&!inp.parentNode.contains(e.target))close()});
 })();

 /* the delivery fee follows the chosen state (the field's own script above has already tidied "lagos " into "Lagos" by the time blur reaches here) */
 ['input','change','blur'].forEach(ev=>$('ckState').addEventListener(ev,()=>{if(paying||completed)return;calc();paint()}));
 /* live: read the fees from the backend (when SHIPPING_URL is set) */
 if(SHIPPING_URL&&window.fetch)fetch(SHIPPING_URL,{headers:{Accept:'application/json'}}).then(r=>{if(!r.ok)throw 0;return r.json()}).then(j=>{ship=shipClean(j);if(!paying&&!completed){calc();paint()}},()=>{});

 /* checks */
 const rules={
  ckName:v=>v.trim().length>=2||'Please enter your full name.',
  ckEmail:v=>/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim())||'Please enter a valid email address.',
  ckPhone:v=>{const n=v.replace(/\D/g,'');return(n.length>=10&&n.length<=14)||'Please enter a valid phone number.'},
  ckState:v=>{const s=canonState(v);if(!s)return v.trim()?'Please choose your state from the list.':'Please select your state.';$('ckState').value=s;return true},
  ckCity:v=>v.trim().length>=2||'Please enter your city or area.',
  ckAddress:v=>v.trim().length>=6||'Please enter your full delivery address.'
 };
 const mark=(id,msg)=>{const f=$(id).closest('.ck-f');f.classList.toggle('bad',msg!==true);f.querySelector('.ck-err').textContent=msg===true?'':msg};
 Object.keys(rules).forEach(id=>{
  const el=$(id);
  el.addEventListener('blur',()=>{if(el.value||el.closest('.ck-f').classList.contains('bad'))mark(id,rules[id](el.value))});
  el.addEventListener('input',()=>{if(el.closest('.ck-f').classList.contains('bad'))mark(id,rules[id](el.value))});
 });

 /* success: save the order, empty the cart, show the confirmation */
 function finish(gateway){
  completed=true; /* the cart is about to be emptied on purpose: do not treat that as "cart emptied" */
  /* the order is also added to the customer's order list (shown on orders.html): one list per signed-in account, like the cart */
  const who=String(u.email||u.name||'').trim().toLowerCase(),okey=who?'velantis_orders:'+who:'velantis_guest_orders'; /* guest orders are kept apart and never show in My Orders (your dashboard can read velantis_guest_orders) */
  let list=[];try{list=JSON.parse(localStorage.getItem(okey)||'[]');if(!Array.isArray(list))list=[]}catch(e){list=[]}
  const now=new Date(),pad=(n,l)=>String(n).padStart(l||2,'0');
  const ref='VL-'+now.getFullYear()+pad(now.getMonth()+1)+pad(now.getDate())+'-'+pad(list.length+1,3); /* e.g. VL-20261127-001 (a backend should issue the real number) */
  const f={name:$('ckName').value.trim(),email:$('ckEmail').value.trim(),phone:$('ckPhone').value.trim(),state:$('ckState').value,city:$('ckCity').value.trim(),address:$('ckAddress').value.trim(),note:$('ckNote').value.trim()};
  try{if(acct&&f.phone)localStorage.setItem('velantis_phone:'+acct,f.phone)}catch(e){} /* keeps the account's saved number in step with the one just used */
  try{if(DKEY){localStorage.setItem(DKEY,JSON.stringify(f));localStorage.setItem('velantis_last_order:'+acct,JSON.stringify({ref,gateway,total,items,details:f,date:new Date().toISOString()}))}list.push({ref,date:now.toISOString(),status:'processing',gateway,sub,shipping:fee,total,items,details:f});localStorage.setItem(okey,JSON.stringify(list))}catch(e){}
  if(window.VelantisCart)window.VelantisCart.write([]);
  try{sessionStorage.removeItem('velantis_guest_ok')}catch(e){} /* the next checkout asks again */
  const gn=$('ckGuestNote'),ol=$('ckOrdersLink');if(gn)gn.hidden=!guest;if(ol)ol.hidden=guest;
  const cc=$('cartCount');if(cc)cc.textContent='0'; /* the bag badge in the header */
  $('ckGrid').hidden=true;$('ckDone').hidden=false;$('ckBackCart').hidden=true; /* the cart is empty now, nothing to go back to */
  $('ckDoneName').textContent=f.name.split(' ')[0];$('ckRef').textContent=ref;$('ckDoneMail').textContent=f.email;
  const li=$('ckSteps').querySelectorAll('li');
  li.forEach((l,k)=>{l.classList.remove('cur');l.removeAttribute('aria-current');if(k<3)l.classList.add('done');if(k===3)l.classList.add('cur')});
  li.forEach(l=>{const dot=l.querySelector('.ck-dot');if(l.classList.contains('done')&&dot.tagName==='SPAN')dot.innerHTML='<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'});
  scrollTo({top:0,behavior:'smooth'});
 }

 /* PAY: demo only. Replace the setTimeout with the real gateway (amount = total, customer email = $('ckEmail').value, reference = unique id). */
 function pay(gateway){
  paying=true; /* if the gateway fails, set paying=false again so the page keeps following the cart */
  const btn=$('ckPay');btn.disabled=true;btn.classList.add('load');$('ckPayTxt').textContent='Processing…';
  setTimeout(()=>finish(gateway),1400);
 }
 /* LIVE CART: the cart icon in the header opens the same cart panel on this page. Whenever a watch is removed, or its quantity changes, there (or in another tab),
    the order summary and the Pay button total update straight away, and when the cart becomes empty the checkout page closes and takes the customer to the shop. */
 function sync(){
  if(paying||completed)return;
  items=cart();
  if(!items.length){if(window.Cart&&window.Cart.close)window.Cart.close();location.replace('shop.html');return}
  calc();paint();
 }
 if(window.VelantisCart){
  const w=window.VelantisCart.write; /* header.js saves the cart through this, so listen here */
  window.VelantisCart.write=function(){const r=w.apply(this,arguments);setTimeout(sync,0);return r};
 }
 window.addEventListener('storage',e=>{if(e.key===SHIP_DEMO&&!SHIPPING_URL&&!paying&&!completed){const n=shipDemo();if(n){ship=n;calc();paint()}} /* the admin saved new delivery fees in another tab */
  if(e.key==='velantis_user'&&!paying&&!completed){location.reload();return}if(!e.key||e.key.indexOf('velantis_cart')===0)sync()});
 window.addEventListener('pageshow',e=>{if(e.persisted&&!paying&&!completed)location.reload()}); /* Back button restored an old page: reload so it shows the current account's details */
 form.addEventListener('submit',e=>{
  e.preventDefault();$('ckFail').classList.remove('on');
  let first=null;
  Object.keys(rules).forEach(id=>{const r=rules[id]($(id).value);mark(id,r);if(r!==true&&!first)first=$(id)});
  if(first){first.focus({preventScroll:true});first.scrollIntoView({block:'center',behavior:'smooth'});return}
  if(mode!=='ok'){const a=$('ckShipAsk');if(a&&!a.hidden)a.scrollIntoView({block:'center',behavior:'smooth'});return} /* no delivery fee for this state yet */
  pay(form.gateway.value);
 });
})();