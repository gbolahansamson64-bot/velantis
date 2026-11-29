/* =====================================================================
   CHECKOUT CHOICE (checkout-choice.js)
   The small window that opens when a guest (someone not signed in) presses "Checkout" in the cart:
       - Checkout as Customer: goes to sign in / create account, then straight back to the checkout page. The guest's cart is carried over to their account.
       - Continue as Guest: no account, goes to the checkout page in guest mode (the page tells them they are checking out as a guest).
   header.js loads this file only when a guest presses Checkout, and checkout.html loads it too (for the sign in links of the guest notice).
   window.VelantisCheckoutChoice.open()          opens the window (onClose runs if they close it without choosing)
   window.VelantisCheckoutChoice.signIn(create)  sends the visitor to sign in (create=true opens the Create Account tab), carrying the cart over
   window.VelantisCheckoutChoice.isGuestOk()     true once this visitor chose "Continue as Guest" (kept for this browser tab, cleared after the order is paid)
   ===================================================================== */
(()=>{
 if(window.VelantisCheckoutChoice)return;
 const FLAG='velantis_guest_ok',CARRY='velantis_cart_carry',CART='velantis_cart';
 const ss={get:k=>{try{return sessionStorage.getItem(k)}catch(e){return null}},set:(k,v)=>{try{sessionStorage.setItem(k,v)}catch(e){}},del:k=>{try{sessionStorage.removeItem(k)}catch(e){}}};
 const isGuestOk=()=>ss.get(FLAG)==='1';
 /* the guest cart is kept under "velantis_cart"; a signed-in customer has their own cart, so the guest's watches are carried over (checkout.js adds them to the account cart after sign in) */
 const carry=()=>{try{const c=localStorage.getItem(CART);if(c&&JSON.parse(c).length)ss.set(CARRY,c)}catch(e){}};
 const onCheckout=()=>/(^|\/)checkout(\.html)?\/?$/.test(location.pathname)||document.body.dataset.page==='checkout';
 function signIn(create){
  carry();
  location.href='login.html?redirect='+encodeURIComponent('/checkout.html')+(create?'#signup':'');
 }
 let box=null,opener=null,onClose=null,locked='';
 const IC={
  user:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/></svg>',
  bag:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.4 8.6h13.2l1.1 10.9a1.4 1.4 0 01-1.4 1.5H5.7a1.4 1.4 0 01-1.4-1.5z"/><path d="M9 8.6V7.2a3 3 0 016 0v1.4"/></svg>',
  tick:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  x:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>'
 };
 function css(){
  if(document.getElementById('vccStyle'))return;
  const s=document.createElement('style');s.id='vccStyle';
  s.textContent=`
.vcc-open #velantis-livechat-btn{display:none!important}
.vcc{position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(20,12,6,.55);animation:vccF .22s ease;font-family:var(--sans,'Jost',system-ui,sans-serif)}
.vcc-card{position:relative;box-sizing:border-box;width:min(460px,100%);max-height:calc(100dvh - 36px);overflow:auto;padding:30px 22px 22px;border-radius:24px;background:#faf8f3;border:1px solid rgba(214,176,116,.7);box-shadow:0 24px 60px rgba(28,16,11,.38);color:#2b1d10;animation:vccR .3s cubic-bezier(.2,.8,.2,1)}
.vcc-x{position:absolute;top:12px;right:12px;display:grid;place-items:center;width:36px;height:36px;border:0;border-radius:50%;background:none;color:#4b3f33;cursor:pointer}
.vcc-x:hover{background:#f1e7d3}
.vcc-x svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round}
.vcc h2{margin:0;padding-right:30px;font:600 clamp(26px,6.4vw,32px)/1.08 var(--serif,'Cormorant Garamond',Georgia,serif);color:#1c1a17}
.vcc-sub{margin:6px 0 18px;font-size:14px;line-height:1.5;color:#6f6252}
.vcc-opt{position:relative;box-sizing:border-box;padding:18px 18px 16px;border-radius:18px;border:1px solid #e3d6bd;background:#fff}
.vcc-opt+.vcc-opt{margin-top:12px}
.vcc-main{background:#1c100b;border-color:#d6b074;color:#f6ead2}
.vcc-row{display:flex;align-items:center;gap:12px}
.vcc-ic{flex:none;display:grid;place-items:center;width:42px;height:42px;border-radius:50%;background:#f3e6cb;color:#1c100b}
.vcc-main .vcc-ic{background:#d6b074}
.vcc-ic svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
.vcc-opt h3{margin:0;font:600 17px/1.2 var(--sans,'Jost',system-ui,sans-serif);letter-spacing:.01em}
.vcc-tag{margin-left:auto;padding:4px 10px;border-radius:999px;background:#d6b074;color:#1c100b;font-size:10.5px;font-weight:600;letter-spacing:.1em;text-transform:uppercase}
.vcc-list{margin:12px 0 14px;padding:0;list-style:none;display:grid;gap:7px;font-size:13.5px;line-height:1.4}
.vcc-list li{display:flex;gap:9px;align-items:flex-start}
.vcc-list svg{flex:none;width:16px;height:16px;margin-top:2px;fill:none;stroke:#d6b074;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
.vcc-p{margin:10px 0 14px;font-size:13.5px;line-height:1.5;color:#6f6252}
.vcc-b{display:flex;align-items:center;justify-content:center;width:100%;height:48px;border-radius:999px;border:1px solid #1c100b;background:#1c100b;color:#f6ead2;font:500 12px/1 var(--sans,'Jost',system-ui,sans-serif);letter-spacing:.14em;text-transform:uppercase;cursor:pointer;transition:background .2s,transform .2s}
.vcc-b:hover{transform:translateY(-1px)}
.vcc-main .vcc-b{background:#d6b074;border-color:#d6b074;color:#1c100b}
.vcc-main .vcc-b:hover{background:#e3c186}
.vcc-ghost{background:transparent;color:#1c100b;border-color:#c9a870}
.vcc-ghost:hover{background:#f6ecd9}
.vcc-b:focus-visible,.vcc-link:focus-visible,.vcc-x:focus-visible{outline:2px solid #a88655;outline-offset:3px}
.vcc-new{margin:12px 0 0;text-align:center;font-size:13px;color:rgba(246,234,210,.75)}
.vcc-link{padding:0;border:0;background:none;color:#e3c186;font:inherit;text-decoration:underline;text-underline-offset:3px;cursor:pointer}
@media(max-width:560px){.vcc{align-items:flex-end;padding:0}.vcc-card{width:100%;border-radius:22px 22px 0 0;padding:20px 16px calc(16px + env(safe-area-inset-bottom,0px));animation:vccU .3s cubic-bezier(.2,.8,.2,1)}
.vcc-x{top:8px;right:8px;width:32px;height:32px}.vcc-x svg{width:16px;height:16px}
.vcc h2{font-size:22px;padding-right:26px}.vcc-sub{margin:4px 0 12px;font-size:12.5px}
.vcc-opt{padding:13px 14px 12px;border-radius:15px}.vcc-opt+.vcc-opt{margin-top:9px}
.vcc-row{gap:10px}.vcc-ic{width:34px;height:34px}.vcc-ic svg{width:18px;height:18px}
.vcc-opt h3{font-size:15px}.vcc-tag{padding:3px 8px;font-size:9px}
.vcc-list{margin:9px 0 11px;gap:5px;font-size:12.5px}.vcc-list svg{width:14px;height:14px;margin-top:2px}
.vcc-p{margin:8px 0 11px;font-size:12.5px;line-height:1.45}
.vcc-b{height:42px;font-size:11px;letter-spacing:.12em}.vcc-new{margin-top:9px;font-size:12px}}
@keyframes vccF{from{opacity:0}to{opacity:1}}@keyframes vccR{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}@keyframes vccU{from{transform:translateY(100%)}to{transform:none}}
@media(prefers-reduced-motion:reduce){.vcc,.vcc-card{animation:none}.vcc-b{transition:none}}`;
  document.head.appendChild(s);
 }
 function close(chose){
  if(!box)return;
  document.removeEventListener('keydown',key,true);
  box.remove();box=null;document.documentElement.style.overflow=locked;document.documentElement.classList.remove('vcc-open');
  const cb=onClose;onClose=null;
  if(!chose&&cb)cb();
  if(opener&&opener.focus&&document.contains(opener))opener.focus({preventScroll:true});
 }
 function key(e){
  if(!box)return;
  if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();close(false);return}
  if(e.key==='Tab'){
   const f=[...box.querySelectorAll('button')];if(!f.length)return;
   const i=f.indexOf(document.activeElement);
   if(e.shiftKey&&i<=0){e.preventDefault();f[f.length-1].focus()}else if(!e.shiftKey&&i===f.length-1){e.preventDefault();f[0].focus()}
  }
 }
 function open(opts){
  if(box)return;
  css();opener=document.activeElement;onClose=opts&&opts.onClose||null;
  box=document.createElement('div');box.className='vcc';
  box.innerHTML='<div class="vcc-card" role="dialog" aria-modal="true" aria-labelledby="vccT">'
   +'<button type="button" class="vcc-x" aria-label="Close">'+IC.x+'</button>'
   +'<h2 id="vccT">How would you like to checkout?</h2>'
   +'<p class="vcc-sub">Choose an option to continue with your order.</p>'
   +'<section class="vcc-opt vcc-main"><div class="vcc-row"><span class="vcc-ic">'+IC.user+'</span><h3>Checkout as Customer</h3><span class="vcc-tag">Recommended</span></div>'
   +'<ul class="vcc-list"><li>'+IC.tick+'Track every order in My Orders</li><li>'+IC.tick+'Faster checkout with your saved details</li><li>'+IC.tick+'Your cart comes with you</li></ul>'
   +'<button type="button" class="vcc-b" data-a="in">Sign In to Checkout</button>'
   +'<p class="vcc-new">New to VELANTIS? <button type="button" class="vcc-link" data-a="up">Create an account</button></p></section>'
   +'<section class="vcc-opt"><div class="vcc-row"><span class="vcc-ic">'+IC.bag+'</span><h3>Continue as Guest</h3></div>'
   +'<p class="vcc-p">No account needed. Just add your delivery details and pay. Guest orders can\u2019t be tracked from an account.</p>'
   +'<button type="button" class="vcc-b vcc-ghost" data-a="guest">Continue as Guest</button></section></div>';
  locked=document.documentElement.style.overflow;document.documentElement.style.overflow='hidden';document.documentElement.classList.add('vcc-open'); /* hides the live chat button while this window is open, so it cannot cover the text */
  document.body.appendChild(box);
  document.addEventListener('keydown',key,true);
  box.addEventListener('click',e=>{
   if(e.target===box||e.target.closest('.vcc-x')){close(false);return}
   const b=e.target.closest('[data-a]');if(!b)return;
   const a=b.dataset.a;
   if(a==='in'||a==='up'){signIn(a==='up');return}
   ss.set(FLAG,'1');close(true);
   if(!onCheckout())location.href='checkout.html';
   else try{window.dispatchEvent(new Event('velantis:guest'))}catch(err){}
  });
  box.querySelector('.vcc-b').focus({preventScroll:true});
 }
 window.VelantisCheckoutChoice={open,signIn,isGuestOk,FLAG,CARRY};
})();