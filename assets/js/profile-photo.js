/* =====================================================================
   PROFILE PHOTO - DESKTOP SIDEBAR (profile-photo.js + profile-photo.css) - used by orders.html and wishlist.html
   Puts the same photo tools as the phone account page into the profile card of the desktop sidebar (round picture, "Hi, name", email):
     - hover the round picture (or press "Add photo" / "Change photo") to choose a picture from the computer
     - an editor window opens: drag the picture to move it, slider / mouse wheel to zoom, button to rotate; the round ring shows what is saved
     - "Remove" deletes the uploaded photo and the default picture (the letter circle) comes back
   The photo is the SAME one as on the account page: it is kept in this browser under "velantis_avatar:<email>" (a small 360x360 JPEG),
   so a photo added here also shows on the phone account page, the bottom nav and the desktop header, and the other way round.
   To also save it on your server, set these (optional) on window.VelantisAuth, exactly as described in auth.js:
       savePhoto: async (dataUrl,user)=>{...},  removePhoto: async (user)=>{...}      (throw new Error('message') to stop and show an error)
   The sidebar is hidden on phones (the account page does this job there), so nothing here shows or runs visibly on a phone.
   Load order: this file must come AFTER orders.js / wishlist.js (they write the letter into the circle first).
   ===================================================================== */
(()=>{
 const $=id=>document.getElementById(id);
 const KEY='velantis_user',PHOTO='velantis_avatar:';
 const readUser=()=>{try{const u=JSON.parse(localStorage.getItem(KEY)||'null');return u&&typeof u==='object'&&(u.name||u.email)?u:null}catch(e){return null}};
 const user=readUser(),av=$('orAv'),prof=av&&av.closest('.or-prof');
 if(!user||!av||!prof)return;
 const API=()=>window.VelantisAuth||{};
 const photoKey=u=>PHOTO+String((u&&(u.email||u.name))||'').trim().toLowerCase();
 const getPhoto=u=>{try{const v=localStorage.getItem(photoKey(u));return v&&/^data:image\/(jpeg|png|webp);base64,/.test(v)?v:''}catch(e){return''}};

 /* ---------- build the extra bits (markup lives here so orders.html / wishlist.html stay clean) ---------- */
 const CAM='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8.5A1.5 1.5 0 015.5 7H8l1.2-2h5.6L16 7h2.5A1.5 1.5 0 0120 8.5v9a1.5 1.5 0 01-1.5 1.5h-13A1.5 1.5 0 014 17.5z"/><circle cx="12" cy="13" r="3.2"/></svg>';
 const BIN='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12M10.5 11v5M13.5 11v5"/></svg>';
 av.classList.add('pp-on');
 av.insertAdjacentHTML('beforeend','<span class="pp-ov" aria-hidden="true">'+CAM+'</span>');
 prof.insertAdjacentHTML('beforeend',
  '<div class="pp-actions"><button type="button" class="pp-btn" id="ppChange">'+CAM+'<span id="ppTxt">Add photo</span></button>'+
  '<button type="button" class="pp-btn pp-del" id="ppDel" hidden>'+BIN+'<span>Remove</span></button></div>'+
  '<p class="pp-msg" id="ppMsg" role="status" aria-live="polite" hidden></p>'+
  '<input type="file" id="ppFile" accept="image/jpeg,image/png,image/webp,image/gif" hidden>');
 document.body.insertAdjacentHTML('beforeend',
  '<div class="pp-modal" id="ppModal" role="dialog" aria-modal="true" aria-labelledby="ppHead" hidden><div class="pp-box">'+
   '<h2 class="pp-h" id="ppHead">Edit your photo</h2>'+
   '<p class="pp-hint">Drag to move it. Use the slider or mouse wheel to zoom.</p>'+
   '<div class="pp-stage" id="ppStage" tabindex="0" aria-label="Photo preview. Use the arrow keys to move the picture."><canvas id="ppCanvas" width="600" height="600"></canvas><div class="pp-ring"></div></div>'+
   '<div class="pp-tools"><svg class="pp-zi" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="5.5"/><path d="M20 20l-4-4M8.5 11h5"/></svg>'+
   '<input type="range" id="ppZoom" min="1" max="3" step="0.01" value="1" aria-label="Zoom">'+
   '<svg class="pp-zi" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="5.5"/><path d="M20 20l-4-4M8.5 11h5M11 8.5v5"/></svg>'+
   '<button type="button" class="pp-rot" id="ppRot" aria-label="Rotate picture"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 11-2.5-5.8M20 4v5h-5"/></svg></button></div>'+
   '<p class="pp-err" id="ppErr" role="alert" hidden></p>'+
   '<div class="pp-row"><button type="button" class="pp-go pp-ghost" id="ppCancel">Cancel</button><button type="button" class="pp-go" id="ppSave">Save photo</button></div>'+
  '</div></div>');

 /* ---------- show the photo in the round picture ---------- */
 function showPhoto(){
  const mine=getPhoto(user);
  let im=av.querySelector('img.pp-pic');
  if(!mine){if(im)im.remove()}
  else{
   if(!im){im=new Image();im.className='pp-pic';im.alt='';im.onerror=()=>im.remove();av.insertBefore(im,av.querySelector('.pp-ov'))}
   if(im.getAttribute('src')!==mine)im.src=mine;
  }
  $('ppDel').hidden=!mine;$('ppTxt').textContent=mine?'Change photo':'Add photo';
 }

 /* ---------- editor ---------- */
 const pFile=$('ppFile'),pMsg=$('ppMsg'),modal=$('ppModal'),stage=$('ppStage'),cv=$('ppCanvas'),zoomEl=$('ppZoom'),eErr=$('ppErr'),saveBtn=$('ppSave');
 const OUT=360,MAX_MB=15; /* saved picture size in pixels / biggest file accepted */
 let img=null,rot=0,zoom=1,fx=0,fy=0,opener=null,noteT=0,drag=null; /* fx / fy = how far the picture is moved, as a share of the crop box */
 function note(t,err){
  clearTimeout(noteT);
  if(!t){pMsg.hidden=true;pMsg.textContent='';return}
  pMsg.textContent=t;pMsg.classList.toggle('is-error',!!err);pMsg.hidden=false;
  if(!err)noteT=setTimeout(()=>note(''),4500);
 }
 const dims=()=>rot%2?[img.naturalHeight,img.naturalWidth]:[img.naturalWidth,img.naturalHeight];
 function clamp(){ /* the picture always fills the whole round crop, so it can never be dragged off to show empty space */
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
  modal.hidden=false;document.documentElement.classList.add('pp-lock');
  redraw();saveBtn.focus({preventScroll:true});
 }
 function closeEditor(){
  modal.hidden=true;document.documentElement.classList.remove('pp-lock');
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
 $('ppChange').addEventListener('click',choose);
 av.addEventListener('click',choose); /* clicking the round picture does the same (the buttons are the keyboard / screen reader way) */
 pFile.addEventListener('change',()=>{const f=pFile.files&&pFile.files[0];pFile.value='';pick(f)}); /* value reset lets the same file be picked again */

 /* move: drag with the mouse / a finger, or the arrow keys when the preview is focused */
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
 $('ppRot').addEventListener('click',()=>{if(!img)return;rot=(rot+1)%4;fx=0;fy=0;redraw()});

 /* close: Cancel, Esc, or a click on the dark area. Tab stays inside the window while it is open. */
 $('ppCancel').addEventListener('click',closeEditor);
 modal.addEventListener('mousedown',e=>{if(e.target===modal)closeEditor()});
 modal.addEventListener('keydown',e=>{
  if(e.key==='Escape'){e.preventDefault();closeEditor();return}
  if(e.key!=='Tab')return;
  const f=focusables();if(!f.length)return;
  const first=f[0],last=f[f.length-1];
  if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}
  else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
 });

 /* save: crop to a small square JPEG and keep it for this customer (also sent to your server if savePhoto is set) */
 const changed=()=>{try{window.dispatchEvent(new Event('velantis:photo'))}catch(e){}}; /* tells header.js (bottom nav + desktop header) to refresh its picture */
 saveBtn.addEventListener('click',async()=>{
  if(!img)return;
  eErr.hidden=true;saveBtn.disabled=true;
  const out=document.createElement('canvas');out.width=out.height=OUT;paint(out);
  try{
   const data=out.toDataURL('image/jpeg',.88);
   if(API().savePhoto)await API().savePhoto(data,user);
   try{localStorage.setItem(photoKey(user),data)}
   catch(x){throw new Error('Your browser could not store the photo (storage is full or blocked).')}
  }catch(err){eErr.textContent=(err&&err.message)||'The photo could not be saved. Please try again.';eErr.hidden=false;saveBtn.disabled=false;return}
  closeEditor();showPhoto();changed();note('Your profile photo has been updated.');
 });

 /* remove: deletes only the uploaded photo, so the default picture (the letter circle) is back straight away */
 $('ppDel').addEventListener('click',async()=>{
  try{if(API().removePhoto)await API().removePhoto(user)}catch(err){note((err&&err.message)||'The photo could not be removed. Please try again.',true);return}
  try{localStorage.removeItem(photoKey(user))}catch(e){}
  showPhoto();changed();note('Photo removed. Your default picture is back.');
 });


 /* ---------- PHONE NUMBER (same saved number as the account page, key "velantis_phone:<email>"; checkout fills it in) ---------- */
 const PHONE='velantis_phone:';
 const phoneKey=u=>PHONE+String((u&&(u.email||u.name))||'').trim().toLowerCase();
 const getPhone=()=>{try{return String(localStorage.getItem(phoneKey(user))||'')}catch(e){return''}};
 const phoneOk=v=>{const n=v.replace(/\D/g,'');return /^[+\d\s().-]+$/.test(v)&&n.length>=10&&n.length<=14};
 const PH='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a1 1 0 01-1 1A15 15 0 014 5a1 1 0 011-1z"/></svg>';
 prof.insertAdjacentHTML('beforeend',
  '<div class="pp-phone"><div class="pp-ph-row">'+PH+'<div class="pp-ph-txt"><b>Phone number</b><span id="ppPhVal"></span></div><button type="button" class="pp-ph-btn" id="ppPhBtn" aria-expanded="false" aria-controls="ppPhForm">Add</button></div>'+
  '<form class="pp-ph-form" id="ppPhForm" hidden novalidate><input class="pp-ph-in" id="ppPhIn" type="tel" inputmode="tel" autocomplete="tel" placeholder="e.g. 0803 123 4567" maxlength="20" aria-label="Phone number">'+
  '<p class="pp-ph-err" id="ppPhErr" role="alert" hidden></p>'+
  '<div class="pp-ph-act"><button type="submit" class="pp-ph-save">Save number</button><button type="button" class="pp-ph-cancel" id="ppPhCancel">Cancel</button><button type="button" class="pp-ph-rm" id="ppPhRm" hidden>Remove</button></div></form>'+
  '<p class="pp-ph-ok" id="ppPhOk" role="status" aria-live="polite" hidden></p></div>');
 {
  const val=$('ppPhVal'),btn=$('ppPhBtn'),form=$('ppPhForm'),inp=$('ppPhIn'),err=$('ppPhErr'),ok=$('ppPhOk'),rm=$('ppPhRm');let t=0;
  const draw=()=>{const p=getPhone();val.textContent=p||'Add it once, checkout fills it in';val.classList.toggle('is-empty',!p);btn.textContent=p?'Edit':'Add';rm.hidden=!p};
  const toast=m=>{clearTimeout(t);ok.textContent=m;ok.hidden=false;t=setTimeout(()=>{ok.hidden=true},3500)};
  const open=()=>{inp.value=getPhone();err.hidden=true;inp.classList.remove('is-bad');form.hidden=false;btn.setAttribute('aria-expanded','true');ok.hidden=true;if(!matchMedia('(pointer:coarse)').matches)inp.focus()}; /* touch screens: the keyboard only opens when the number box is tapped */
  const close=()=>{form.hidden=true;btn.setAttribute('aria-expanded','false');btn.focus()};
  btn.addEventListener('click',()=>form.hidden?open():close());
  $('ppPhCancel').addEventListener('click',close);
  inp.addEventListener('input',()=>{err.hidden=true;inp.classList.remove('is-bad')});
  form.addEventListener('keydown',e=>{if(e.key==='Escape'&&!form.hidden){e.stopPropagation();close()}});
  form.addEventListener('submit',e=>{
   e.preventDefault();const v=inp.value.trim().replace(/\s+/g,' ');
   if(!phoneOk(v)){err.textContent=v?'Please enter a valid phone number (10 to 14 digits).':'Please enter your phone number.';err.hidden=false;inp.classList.add('is-bad');if(!matchMedia('(pointer:coarse)').matches)inp.focus();return}
   try{localStorage.setItem(phoneKey(user),v)}catch(x){err.textContent='Your browser could not save the number (storage is full or blocked).';err.hidden=false;return}
   draw();close();toast('Saved. Checkout will use it from now on.');
  });
  rm.addEventListener('click',()=>{try{localStorage.removeItem(phoneKey(user))}catch(x){}draw();close();toast('Phone number removed.')});
  window.addEventListener('storage',e=>{if(!e.key||e.key.indexOf(PHONE)===0)draw()});
  draw();
 }

 /* stay in step with changes made in another tab / on the account page */
 window.addEventListener('storage',e=>{if(!e.key||e.key.indexOf(PHOTO)===0)showPhoto()});
 window.addEventListener('pageshow',showPhoto);
 showPhoto();
})();