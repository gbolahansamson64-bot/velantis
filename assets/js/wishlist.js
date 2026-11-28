/* =====================================================================
   WISHLIST PAGE (wishlist.js)
   Shows the watches the signed-in customer saved with the heart (shop page + home page). The saved list is the same per-account list those pages use
   (window.VelantisFavs, made by header.js): shop watches are saved as numbers (1, 2, 3...), home watches as "h1", "h2"...
   Not signed in = sent to login.html first and brought back here afterwards.

   WATCH DETAILS: this page does not have the shop page's data, so the details of every watch are listed in SHOP and HOME below
   (copied from shop.js / shop.html and from the home page cards in index.html). If you add or change a watch there, change it here too,
   or, when the backend is ready, replace catalog() with an API call that returns the saved watches.
   ===================================================================== */
(()=>{
 const $=id=>document.getElementById(id),CURRENCY='\u20a6',KEY='velantis_user',ADD_DELAY=900;
 const fmt=n=>CURRENCY+Math.round(+n||0).toLocaleString('en-US');
 const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const readUser=()=>{try{const u=JSON.parse(localStorage.getItem(KEY)||'null');return u&&typeof u==='object'&&(u.name||u.email)?u:null}catch(e){return null}};
 const user=readUser();
 if(!user){location.replace('login.html?redirect='+encodeURIComponent('/wishlist.html'));return}

 /* ----- who + sidebar (same as the orders page) ----- */
 const name=String(user.name||'').trim()||String(user.email||'').split('@')[0]||'Member';
 $('orHi').textContent='Hi, '+name;$('orMail').textContent=user.email||'';
 const av=$('orAv');av.textContent=name.charAt(0).toUpperCase();
 if(user.picture&&/^(https?:|data:image\/|\/)/.test(user.picture)){const im=new Image();im.alt='';im.onload=()=>av.appendChild(im);im.src=user.picture}
 $('orOut').addEventListener('click',async()=>{
  try{if(window.VelantisAuth&&window.VelantisAuth.signOut)await window.VelantisAuth.signOut()}catch(e){}
  try{localStorage.removeItem(KEY)}catch(e){}
  location.replace('login.html');
 });
 /* the footer is hidden on desktop, so "Help & Support" opens the live chat */
 const help=document.querySelector('.or-nav a[href="#footer"]');
 if(help)help.addEventListener('click',e=>{if(window.VelantisChat&&window.VelantisChat.open){e.preventDefault();window.VelantisChat.open()}});
 /* DESKTOP back button: the page the customer came from (same site only, never the sign in or this page), otherwise the home page */
 $('wlBk').addEventListener('click',e=>{
  e.preventDefault();
  if(window.VelantisNav)window.VelantisNav.back('index.html');else location.href='index.html'; /* the page before this one, from the shared trail in header.js */
 });
 /* PHONE + TABLET back arrow: same trail, so it goes to the page the customer really came from (usually the account page) and can never bounce between this page and the account page */
 const mb=document.querySelector('.or-back');
 if(mb&&window.VelantisNav){
  const to=window.VelantisNav.prev('login.html');mb.setAttribute('href',to);
  if(!/^login\.html/.test(to))mb.setAttribute('aria-label','Go back');
  mb.addEventListener('click',e=>{e.preventDefault();window.VelantisNav.back('login.html')});
 }

 /* ----- the watches ----- */
 /* SHOP: [id, name, price, strap, colour, badge, picture]  (same numbers as the PRODUCTS list in shop.js) */
 const SHOP=[[1,"Classic Steel",18000,"metal","silver","Bestseller","/products/classic-steel.webp"],[2,"Golden Elegance",22000,"metal","gold","New","/products/product-data2.webp"],[3,"Sport Pro",20000,"metal","black","","/products/product-data3.webp"],[4,"Azure Classic",17500,"metal","blue","","/products/product-data4.webp"],[5,"Minimalist Edge",15000,"leather","black","","/products/product-data5.webp"],[6,"Timeless Silver",19000,"metal","silver","","/products/product-data6.webp"],[7,"Noir Chrono",26500,"metal","black","New","/products/product-data7.webp"],[8,"Emerald Reserve",24000,"leather","green","","/products/product-data8.webp"],[9,"Riviera Gold",31000,"metal","gold","Bestseller","/products/product-data9.webp"],[10,"Tide Diver",21500,"silicone","blue","","/products/product-data10.webp"],[11,"Heritage Tan",16500,"leather","gold","","/products/product-data11.webp"],[12,"Slate Bold",28000,"metal","black","New","/products/product-data12.webp"],[13,"Arctic Minimal",14000,"leather","silver","","/products/product-data13.webp"],[14,"Pacific Sport",18500,"silicone","green","","/products/product-data14.webp"],[15,"Regent Blue",23500,"metal","blue","","/products/classic-steel.webp"],[16,"Sovereign Gold",38500,"metal","gold","Bestseller","/products/product-data2.webp"],[17,"Midnight Slim",12500,"leather","black","","/products/product-data3.webp"],[18,"Trail Runner",13500,"silicone","black","","/products/product-data4.webp"],[19,"Verde Classic",19500,"leather","green","","/products/product-data5.webp"],[20,"Atlas Steel",27500,"metal","silver","","/products/product-data6.webp"],[21,"Champagne Mist",25000,"metal","gold","New","/products/product-data7.webp"],[22,"Cobalt Edge",29500,"metal","blue","","/products/product-data8.webp"],[23,"Dune Chrono",33000,"leather","gold","","/products/product-data9.webp"],[24,"Pearl Classic",16000,"metal","silver","","/products/product-data10.webp"],[25,"Onyx Pro",41000,"metal","black","Bestseller","/products/product-data11.webp"],[26,"Seafoam Sport",15500,"silicone","green","","/products/product-data12.webp"],[27,"Royal Azure",34500,"leather","blue","","/products/product-data13.webp"],[28,"Ivory Minimal",11500,"leather","silver","","/products/product-data14.webp"],[29,"Obsidian Gold",44500,"metal","gold","New","/products/classic-steel.webp"],[30,"Forest Diver",22500,"silicone","green","","/products/product-data2.webp"]];
 /* HOME: [id, brand, model, details, price, picture, badge]  (the cards in "Iconic Timepieces" on the home page) */
 const HOME=[[1,"Rolex","Datejust 41","Oystersteel | Black Dial",12500,"/assets/images/millie-hero.webp","New"],[2,"Audemars Piguet","Royal Oak 41","Stainless Steel | Blue Dial",48000,"/assets/images/millie-hero.webp",""],[3,"Omega","Seamaster Diver 300M","Steel | Black Dial",6200,"/assets/images/rolex-datejust.webp",""],[4,"Patek Philippe","Calatrava 5227","White Gold | Silver Dial",34000,"/assets/images/carbon.webp",""],[5,"Breitling","Navitimer B01","Stainless Steel | Blue Dial",8950,"/assets/images/millie-hero.webp",""],[6,"TAG Heuer","Carrera Chronograph","Steel | Grey Dial",5400,"/assets/images/rolex-datejust.webp",""]];
 const LABEL={metal:'Metal',leather:'Leather',silicone:'Silicone',black:'Black',silver:'Silver',gold:'Gold',blue:'Blue',green:'Green'};
 const CATALOG={};
 SHOP.forEach(a=>{CATALOG[String(a[0])]={key:String(a[0]),cart:'s'+a[0],brand:'Velantis',model:a[1],desc:LABEL[a[3]]+' strap | '+LABEL[a[4]],price:a[2],img:a[6],badge:a[5]}});
 HOME.forEach(a=>{CATALOG['h'+a[0]]={key:'h'+a[0],cart:String(a[0]),brand:a[1],model:a[2],desc:a[3],price:a[4],img:a[5],badge:a[6]}});
 const saved=()=>window.VelantisFavs.read().map(String).filter(k=>CATALOG[k]).map(k=>CATALOG[k]);

 /* ----- draw ----- */
 const bar=$('wlBar'),grid=$('wlGrid'),empty=$('wlEmpty'),count=$('wlCount'),all=$('wlAll');
 const HEART='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-8-5-8-11a4.5 4.5 0 018-2.5A4.5 4.5 0 0120 9c0 6-8 11-8 11z"/></svg>';
 const CART='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 3h3l2.6 12.2a1 1 0 00.8.8h9.6a1 1 0 001-.8L21 7H6"/><circle cx="9" cy="20" r="1.4"/><circle cx="17" cy="20" r="1.4"/></svg>';
 const CHECK='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
 let adding=false;
 function render(){
  const list=saved();
  grid.innerHTML=list.map(p=>`<li><article class="wl-card" data-k="${esc(p.key)}">
   <div class="wl-pic${p.img?'':' nopic'}">${p.badge?`<span class="wl-tag">${esc(p.badge)}</span>`:''}<button type="button" class="wl-rm" data-a="rm" aria-label="Remove ${esc(p.brand+' '+p.model)} from wishlist">${HEART}</button>${p.img?`<img src="${esc(p.img)}" alt="${esc(p.brand+' '+p.model)}" loading="lazy" decoding="async" data-round>`:''}</div>
   <div class="wl-info"><span class="wl-brand">${esc(p.brand)}</span><h2 class="wl-name">${esc(p.model)}</h2><p class="wl-desc">${esc(p.desc)}</p><b class="wl-price">${fmt(p.price)}</b>
   <button type="button" class="wl-add" data-a="add" aria-label="Add ${esc(p.brand+' '+p.model)} to cart">${CART}<span>Add to cart</span></button></div>
  </article></li>`).join('');
  grid.hidden=!list.length;empty.hidden=!!list.length;all.hidden=!list.length;count.hidden=!list.length;bar.hidden=!list.length;
  count.textContent=list.length+(list.length===1?' saved watch':' saved watches');
 }
 grid.addEventListener('error',e=>{const im=e.target;if(im&&im.tagName==='IMG'){const pic=im.closest('.wl-pic');if(pic)pic.classList.add('nopic');im.remove()}},true);

 /* ----- add to cart: through the cart panel's own add() in header.js, same as the shop page ----- */
 const proxy=p=>{
  const d=document.createElement('div');
  d.dataset.id=p.cart;d.dataset.brand=p.brand;d.dataset.model=p.model;d.dataset.desc=p.desc;d.dataset.price=p.price;
  if(p.img)d.innerHTML='<img class="watch" src="'+esc(p.img)+'" alt="">';
  return d;
 };
 const addOne=(p,src)=>{if(window.Cart)window.Cart.add(proxy(p),src||null)};
 grid.addEventListener('click',e=>{
  const b=e.target.closest('button[data-a]');if(!b)return;
  const card=b.closest('.wl-card'),key=card.dataset.k,p=CATALOG[key];
  if(b.dataset.a==='rm'){
   window.VelantisFavs.write(window.VelantisFavs.read().filter(k=>String(k)!==key));
   card.classList.add('out');
   setTimeout(render,300);
   return;
  }
  if(b.dataset.a==='add'){
   if(adding)return;adding=true;
   const label=b.innerHTML,src=card.querySelector('.wl-pic img');
   grid.querySelectorAll('.wl-add').forEach(x=>x.disabled=true);
   b.innerHTML='<i class="spin" aria-hidden="true"></i><span>Adding\u2026</span>';
   setTimeout(()=>{
    addOne(p,src);adding=false;
    b.innerHTML=CHECK+'<span>Added</span>';b.classList.add('done');
    setTimeout(()=>{grid.querySelectorAll('.wl-add').forEach(x=>x.disabled=false);b.classList.remove('done');b.innerHTML=label},ADD_DELAY+600);
   },ADD_DELAY);
  }
 });
 /* ADD ALL: every saved watch goes in the cart (one each), then the cart opens */
 all.addEventListener('click',()=>{
  if(adding)return;const list=saved();if(!list.length)return;
  list.forEach(p=>addOne(p,null));
  setTimeout(()=>{if(window.Cart)window.Cart.open()},250);
 });

 /* ----- desktop cart button: the site header is hidden here, so this small button shows the cart count and opens the cart ----- */
 const cartN=$('wlCartN');
 const cartCount=()=>{try{return window.VelantisCart.read().reduce((s,i)=>s+(+i.q||0),0)}catch(e){return 0}};
 const paintCart=()=>{const badge=$('cartCount'),n=badge?parseInt(badge.textContent,10)||0:cartCount();cartN.textContent=n;cartN.hidden=!n};
 $('wlCart').addEventListener('click',()=>{if(window.Cart)window.Cart.open()});
 const badge=$('cartCount');if(badge&&window.MutationObserver)new MutationObserver(paintCart).observe(badge,{childList:true,characterData:true,subtree:true});
 paintCart();

 /* ----- stay current: another tab saved / removed a watch or switched account, or the Back button restored an old page ----- */
 window.addEventListener('storage',e=>{
  if(e.key==='velantis_user'){location.reload();return}
  if(!e.key||e.key.indexOf(window.VelantisFavs.BASE)===0)render();
  paintCart();
 });
 window.addEventListener('pageshow',e=>{if(e.persisted){render();paintCart()}});
 render();
})();