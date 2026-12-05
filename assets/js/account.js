/* =====================================================================
   ACCOUNT (account.js) - the ONE place that holds the customer account rules and data
   Used by:  auth.js (phone + tablet account page, login.html)  /  profile-photo.js (desktop sidebar on orders.html, wishlist.html, write-review.html)
             checkout.js (fills in the saved phone number)
   Load it BEFORE those files:  <script src="/assets/js/account.js"></script>

   Both screens only DRAW the account (buttons, boxes, messages) and call the functions below, so there is one set of rules and one place to connect the backend.

   window.VelantisAccount = {
     user()                      -> the signed-in customer {name,email,...} or null
     id(user)                    -> the key that identifies this customer (email, else name, lower case)
     getPhoto(user)              -> the uploaded photo (data:image/jpeg;base64,...) or ''
     async savePhoto(data,user)  -> stores the photo (throws Error('message') to show an error)
     async removePhoto(user)
     getPhone(user)              -> the saved phone number or ''
     phoneError(text)            -> '' when the number is fine, otherwise the message to show (10 to 14 digits)
     async savePhone(text,user)  -> checks it, stores it, returns the cleaned number (throws Error('message'))
     async removePhone(user)
     onChange(fn)                -> fn() runs when the account, photo or phone changes (also from another tab)
   }

   TO CONNECT THE BACKEND: until a server exists everything is kept in this browser (localStorage):
       velantis_user            {name,email}            the signed-in customer (auth.js)
       velantis_avatar:<email>  the photo               (data address of a 360x360 JPEG)
       velantis_phone:<email>   the phone number
   When your server is ready, set these on window.VelantisAuth BEFORE the scripts load (all optional). They run first, and if one throws, nothing is saved here:
       savePhoto:   async (dataUrl, user) => {...},     removePhoto: async (user) => {...}
       savePhone:   async (phone,   user) => {...},     removePhone: async (user) => {...}
   Then change the storage lines inside this file (the three get / save / remove pairs) to read and write the profile from your API instead of localStorage.
   Nothing in auth.js, profile-photo.js or checkout.js has to change.
   ===================================================================== */
window.VelantisAccount=window.VelantisAccount||(()=>{
 const KEY='velantis_user',PHOTO='velantis_avatar:',PHONE='velantis_phone:';
 const hooks=()=>window.VelantisAuth||{};

 /* ---------- who is signed in ---------- */
 const user=()=>{try{const u=JSON.parse(localStorage.getItem(KEY)||'null');return u&&typeof u==='object'&&(u.name||u.email)?u:null}catch(e){return null}};
 const id=u=>String((u&&(u.email||u.name))||'').trim().toLowerCase();

 /* ---------- photo ---------- */
 const getPhoto=u=>{if(!id(u))return'';try{const v=localStorage.getItem(PHOTO+id(u));return v&&/^data:image\/(jpeg|png|webp);base64,/.test(v)?v:''}catch(e){return''}};
 async function savePhoto(data,u){
  if(!id(u))throw new Error('Please sign in first.');
  if(hooks().savePhoto)await hooks().savePhoto(data,u);
  try{localStorage.setItem(PHOTO+id(u),data)}
  catch(x){throw new Error('Your browser could not store the photo (storage is full or blocked).')}
 }
 async function removePhoto(u){
  if(hooks().removePhoto)await hooks().removePhoto(u);
  try{localStorage.removeItem(PHOTO+id(u))}catch(e){}
 }

 /* ---------- phone number ---------- */
 const clean=v=>String(v||'').trim().replace(/\s+/g,' ');
 const getPhone=u=>{if(!id(u))return'';try{return String(localStorage.getItem(PHONE+id(u))||'')}catch(e){return''}};
 const phoneError=v=>{v=clean(v);if(!v)return'Please enter your phone number.';const n=v.replace(/\D/g,'');return/^[+\d\s().-]+$/.test(v)&&n.length>=10&&n.length<=14?'':'Please enter a valid phone number (10 to 14 digits).'};
 async function savePhone(v,u){
  if(!id(u))throw new Error('Please sign in first.');
  v=clean(v);const m=phoneError(v);if(m)throw new Error(m);
  if(hooks().savePhone)await hooks().savePhone(v,u);
  try{localStorage.setItem(PHONE+id(u),v)}
  catch(x){throw new Error('Your browser could not save the number (storage is full or blocked).')}
  return v;
 }
 async function removePhone(u){
  if(hooks().removePhone)await hooks().removePhone(u);
  try{localStorage.removeItem(PHONE+id(u))}catch(e){}
 }

 /* ---------- change notice (another tab, or the sign-in changing) ---------- */
 const onChange=fn=>window.addEventListener('storage',e=>{if(!e.key||e.key===KEY||e.key.indexOf(PHOTO)===0||e.key.indexOf(PHONE)===0)fn()});

 return{user,id,getPhoto,savePhoto,removePhoto,getPhone,phoneError,savePhone,removePhone,onChange};
})();