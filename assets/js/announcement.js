/* =====================================================================
   ANNOUNCEMENT BAR (announcement.js)
   A thin light bar at the very top of every page with a message that scrolls across in a loop (marquee).
   The message is set right here in ANNOUNCEMENT below until the backend is live.
   The admin dashboard (Marketing page) then supplies it: set ANNOUNCEMENT_URL below to the public endpoint
   (GET /api/announcement, see admin/README.md) and the bar is filled from it. If the request fails, ANNOUNCEMENT below is used.

   Fields: active, text, link, linkText, bg (a #hex colour; '' = the gold look), position ('top' or 'bottom'), speed ('slow' | 'normal' | 'fast').
   To change it now: edit the text below. Set active:false to hide the bar.
   It styles itself (no CSS file to edit) and moves the header down by its own height.
   Loaded for every page by header.js.
   ===================================================================== */
(function(){
 if(window.VelantisAnnouncement)return;

 const ANNOUNCEMENT={
  active:true,
  text:'Welcome to Velantis \u2014 timeless luxury watches, delivered across Nigeria',
  link:'',            /* optional, e.g. '/shop.html' - leave '' for no link */
  linkText:'Shop now',
  bg:'',              /* background colour as #hex, e.g. '#000000'. '' keeps the gold look. The text turns light or dark by itself so it stays readable */
  position:'top',     /* 'top' (slides away on scroll) or 'bottom' (stays on screen) */
  speed:'normal'      /* 'slow' | 'normal' | 'fast' */
 };

 const ANNOUNCEMENT_URL='';  /* when the backend is live set this to '/api/announcement' (public, no login) so the bar follows the admin Marketing page */
 const SPEED=55;      /* marquee speed in pixels per second when d.speed is not set (lower = slower) */
 const SPEEDS={slow:35,normal:55,fast:80};
 const DISMISS='velantis_announcement_closed'; /* remembers the message the visitor closed while they browse (this tab only); a reload / refresh brings the bar back */
 const HIDE_AT=40;    /* px scrolled before the bar slides away and the header returns to the top */
 let bar=null,track=null,cur=null,rt=0;

 const safeLink=h=>{h=String(h||'').trim();return /^(https?:\/\/|\/|#|mailto:|tel:)/i.test(h)?h:''};
 const closed=()=>{try{return sessionStorage.getItem(DISMISS)}catch(e){return null}};
 const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const hexOf=v=>{v=String(v||'').trim().replace(/^#/,'');if(/^[0-9a-f]{3}$/i.test(v))v=v.replace(/./g,c=>c+c);return /^[0-9a-f]{6}$/i.test(v)?'#'+v.toLowerCase():''};
 /* light or dark text, whichever reads better on the chosen background (WCAG contrast) */
 const fgFor=c=>{const n=parseInt(c.slice(1),16),l=v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)},L=.2126*l(n>>16&255)+.7152*l(n>>8&255)+.0722*l(n&255);return 1.05/(L+.05)>=(L+.05)/.0603?'#ffffff':'#1c1a17'};
 const atBottom=()=>!!cur&&cur.position==='bottom';

 function addStyle(){
  if(document.getElementById('annStyle'))return;
  const st=document.createElement('style');st.id='annStyle';
  st.textContent=
  '.ann{position:fixed;inset:0 0 auto;z-index:101;display:flex;align-items:center;height:44px;background:var(--ann-bg,linear-gradient(90deg,#b98b43,#d9b46a 50%,#b98b43));color:var(--ann-fg,#2b1d0a);border-bottom:1px solid color-mix(in srgb,currentColor 18%,transparent);font:400 15px/1 var(--sans,"Jost",system-ui,sans-serif);letter-spacing:.06em;transition:transform .35s ease}'+
  '.ann[hidden]{display:none}'+
  '.ann-away{transform:translateY(-101%)}'+
  '.ann-b{inset:auto 0 0;border-bottom:0;border-top:1px solid color-mix(in srgb,currentColor 18%,transparent)}'+
  '.ann-ic{flex:none;display:flex;align-items:center;justify-content:center;position:relative;overflow:hidden;width:64px;height:100%;border-right:1px solid color-mix(in srgb,currentColor 22%,transparent)}'+
  '.ann-ic svg{width:30px;height:30px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}'+
  '.ann-ic svg{position:relative;transform-origin:35% 65%;animation:annShake 3.4s ease-in-out infinite}'+
  '.ann-ic::before{content:"";position:absolute;left:50%;top:50%;width:38px;height:38px;margin:-19px 0 0 -19px;border:2px solid currentColor;border-radius:50%;opacity:0;animation:annPing 3.4s ease-out infinite}'+
  '.ann-m{flex:1;min-width:0;height:100%;display:flex;align-items:center;overflow:hidden;-webkit-mask-image:linear-gradient(90deg,transparent,#000 4%,#000 96%,transparent);mask-image:linear-gradient(90deg,transparent,#000 4%,#000 96%,transparent)}'+
  '.ann-tr{display:flex;flex:none;width:max-content;animation:annMove var(--ann-d,30s) linear infinite;will-change:transform}'+
  '.ann:hover .ann-tr{animation-play-state:paused}'+
  '.ann-g{display:flex;flex:none;align-items:center}'+
  '.ann-i{display:inline-flex;align-items:center;white-space:nowrap;font-weight:600}'+
  '.ann-i::after{content:"";width:5px;height:5px;margin:0 30px;border-radius:50%;background:currentColor;opacity:.55;flex:none}'+
  '.ann-i a{margin-left:12px;color:inherit;font-weight:600;text-decoration:underline;text-underline-offset:3px}'+
  '.ann-i a:hover{opacity:.7}'+
  '.ann-x{flex:none;width:32px;height:32px;margin:0 8px;border:0;border-radius:50%;background:none;color:inherit;font-size:20px;line-height:1;cursor:pointer;opacity:.6}'+
  '.ann-x:hover{opacity:1;background:color-mix(in srgb,currentColor 12%,transparent)}'+
  '.ann-x:focus-visible,.ann-i a:focus-visible{outline:2px solid currentColor;outline-offset:2px}'+
  '@keyframes annMove{to{transform:translateX(-50%)}}'+
  '@keyframes annShake{0%,38%,100%{transform:none}3%{transform:rotate(-16deg) translateX(-1px)}6%{transform:rotate(16deg) translateX(1px)}9%{transform:rotate(-14deg) translateX(-1px)}12%{transform:rotate(14deg) translateX(1px)}15%{transform:rotate(-12deg)}18%{transform:rotate(12deg)}21%{transform:rotate(-9deg)}24%{transform:rotate(9deg)}27%{transform:rotate(-5deg)}30%{transform:rotate(5deg)}33%{transform:rotate(-2deg)}}'+
  '@keyframes annPing{0%{opacity:.55;transform:scale(.55)}30%{opacity:0;transform:scale(1.35)}100%{opacity:0;transform:scale(1.35)}}'+
  'body.has-ann{padding-top:var(--ann-h,0px)}'+
  'body.has-ann-b{padding-bottom:var(--ann-h,0px)}'+
  'body.has-ann .bar{top:var(--ann-h,0px);transition:background .35s,box-shadow .35s,top .35s ease}'+
  'body.has-ann.ann-gone .bar{top:0}'+
  '@media(max-width:640px){.ann{font-size:13.5px;height:38px}.ann-ic{width:50px}.ann-ic svg{width:26px;height:26px}.ann-i::after{margin:0 22px}.ann-x{margin:0 4px}}'+
  '@media(prefers-reduced-motion:reduce){.ann,body.has-ann .bar{transition:none}.ann-tr{animation:none}.ann-ic svg,.ann-ic::before{animation:none}.ann-m{justify-content:center}}';
  document.head.appendChild(st);
 }

 function ensureBar(){
  if(bar)return bar;
  bar=document.createElement('div');
  bar.className='ann';bar.id='annBar';bar.setAttribute('role','region');bar.setAttribute('aria-label','Announcement');bar.hidden=true;
  document.body.insertBefore(bar,document.body.firstChild);
  return bar;
 }

 const measure=()=>{if(bar&&!bar.hidden)document.documentElement.style.setProperty('--ann-h',bar.offsetHeight+'px')};
 const onScroll=()=>{const away=!atBottom()&&window.scrollY>HIDE_AT;if(bar)bar.classList.toggle('ann-away',away);document.body.classList.toggle('ann-gone',away)};

 function hideBar(){
  if(bar)bar.hidden=true;
  document.body.classList.remove('has-ann','has-ann-b','ann-gone');
  document.documentElement.style.removeProperty('--ann-h');
 }

 /* one message (+ optional link) followed by its dot */
 function item(d){
  const i=document.createElement('span');i.className='ann-i';
  i.appendChild(document.createTextNode(String(d.text).trim())); /* text node: whatever is typed can never run as code */
  const href=safeLink(d.link);
  if(href){
   const a=document.createElement('a');a.href=href;
   a.textContent=String(d.linkText||'Learn more').trim()||'Learn more';
   if(/^https?:/i.test(href)&&href.indexOf(location.origin)!==0){a.target='_blank';a.rel='noopener noreferrer'}
   i.appendChild(a);
  }
  return i;
 }

 /* fill one group with enough copies to be wider than the screen, then double it so the loop has no gap */
 function build(){
  if(!cur||!track)return;
  track.textContent='';
  const g=document.createElement('span');g.className='ann-g';
  track.appendChild(g);
  g.appendChild(item(cur));
  if(!still){
   let n=1;
   while(g.offsetWidth<window.innerWidth&&n<40){g.appendChild(item(cur));n++}
   const g2=g.cloneNode(true);g2.setAttribute('aria-hidden','true');track.appendChild(g2);
   track.style.setProperty('--ann-d',Math.max(8,g.offsetWidth/(SPEEDS[cur.speed]||SPEED))+'s');
  }
 }

 function render(d){
  const text=d&&d.active&&String(d.text||'').trim();
  if(!text||text===closed()){hideBar();return}
  cur=Object.assign({},d,{position:d.position==='bottom'?'bottom':'top'});
  addStyle();ensureBar();
  bar.textContent='';
  const bg=hexOf(d.bg);
  bar.style.setProperty('--ann-bg',bg||'');if(!bg)bar.style.removeProperty('--ann-bg');
  bar.style.setProperty('--ann-fg',bg?fgFor(bg):'');if(!bg)bar.style.removeProperty('--ann-fg');
  bar.classList.toggle('ann-b',atBottom());
  bar.setAttribute('aria-label','Announcement: '+text);
  const ic=document.createElement('span');ic.className='ann-ic';ic.setAttribute('aria-hidden','true');
  ic.innerHTML='<svg viewBox="0 0 24 24"><path d="M3.5 10v4a1 1 0 0 0 1 1H6l1.2 4.5h2.2L8.3 15H10l8.5 3.5v-13L10 9H4.5a1 1 0 0 0-1 1z"/><path d="M21 9.5v5"/></svg>';
  bar.appendChild(ic);
  const m=document.createElement('div');m.className='ann-m';
  track=document.createElement('div');track.className='ann-tr';
  m.appendChild(track);bar.appendChild(m);
  const x=document.createElement('button');x.type='button';x.className='ann-x';x.setAttribute('aria-label','Close announcement');x.innerHTML='&times;';
  x.addEventListener('click',()=>{try{sessionStorage.setItem(DISMISS,text)}catch(e){}hideBar()});
  bar.appendChild(x);
  bar.hidden=false;
  document.body.classList.remove('has-ann','has-ann-b');
  document.body.classList.add(atBottom()?'has-ann-b':'has-ann');
  build();measure();onScroll();
 }

 function init(){
  try{localStorage.removeItem(DISMISS)}catch(e){} /* older versions remembered the close forever - forget that */
  try{const n=performance.getEntriesByType('navigation')[0];if(n&&n.type==='reload')sessionStorage.removeItem(DISMISS)}catch(e){} /* reload / refresh = show it again */
  if(ANNOUNCEMENT_URL&&window.fetch){
   fetch(ANNOUNCEMENT_URL,{headers:{Accept:'application/json'}}).then(r=>{if(!r.ok)throw 0;return r.json()}).then(render,()=>render(ANNOUNCEMENT));
  }else render(ANNOUNCEMENT);
  window.addEventListener('scroll',onScroll,{passive:true});
  window.addEventListener('resize',()=>{clearTimeout(rt);rt=setTimeout(()=>{build();measure()},150)});
 }

 window.VelantisAnnouncement={render};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();