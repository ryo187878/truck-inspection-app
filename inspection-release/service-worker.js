'use strict';
const ASSETS={"auth-context.js":"3dd0eaa3940036ebb01a3b837295eefcf2b15ad8e4331fa59e9a68d83a635322","dispatch-service.js":"c1dfd48cc17c6ed202b3bd6d9d623ed7e666253349d0379fe97fb6afac197580","icon-192.png":"0cd833391d5e3451fa03c0c0048c87e124de692f1b5955024abd4561f7695384","icon-512.png":"1ed912ef03e459cc619dbe25ba52bfcffaf8bc0ff95a7b1b1ce0e43ef3e0bc10","index.html":"639d39327213bef222003c3cca4bae2f1c7e3c782761596d44cdd8c98d679b66","inspection-correction-draft.js":"e168fed343f10c15df0765e73b41ddb28f39dd10f3ce4aa5e9b8e948a1252ada","inspection-correction-ui.js":"5d3ac8c6ed8e4e12dbfa73eacc8347a4726c7e993c01e645477a7350566be46e","inspection-correction.js":"c5bef534778daa80168b37d4a8f3a8cfdc18dcfb3f7c6b24c7fc5af2b87b61d4","inspection-save-notice.js":"cf14d731723fd5db8ccbe3b538b626dd66cee77b90398aea7c7647729bc20092","inspection-unique.js":"f80188093974c948ffb6319894b76071add12a6655e1bed53246890944133eb4","manifest.json":"a189c6999bf0e46567bf523d51e759502c63fd3464759bd7b47aea98a66ccc19","master-alias-normal-auth.js":"8cbbb6f1fee884c37e2a8db76190b27c90d259421f6c8d23442b778877c16c24","qrcode.min.js":"c541ef06327885a8415bca8df6071e14189b4855336def4f36db54bde8484f36","staff-inspection-draft.js":"6c41440df94063d5d866fb0cf5f15f4bfe270905cd759d2697bb7f73c713dd9e","today-vehicle-status.js":"10f499bcac4f3efb847705f26eff049b900f5458a093babd8c1f24b0100db7f7","vendor/exceljs/exceljs.min.js":"7e49da68588e250dbb8bba190d2caa8ab3787cc0284bda1d8b2f805c4df742c9","yamato-daily.js":"3fec890dbe8f95d62e7a44031ff9a692e7a5bcf94b1a7dacaccbcb7e070e5b51"};
const VERSION="58f8281e7f418d6fe788207484d9530ca4168d86f189b9513dca7c114077f4ae";
(function runtime(){
 const base=new URL(self.registration.scope);
 const prefix='traselic-shell-v1:'+base.href+':';
 const cacheName=prefix+VERSION;
 const urls=new Map(Object.entries(ASSETS).map(([path,sha])=>[new URL(path,base).href,sha]));
 const index=new URL('index.html',base).href;
 const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
 async function verified(response,sha){
  return response&&response.ok&&!response.redirected&&hex(await crypto.subtle.digest('SHA-256',await response.clone().arrayBuffer()))===sha;
 }
 self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
   // Build a complete new cache before this worker can become active.
   // Same version is immutable; never delete a usable same-version cache on failure.
   const cache=await caches.open(cacheName);
   for(const [url,sha] of urls){
    const old=await cache.match(url);
    if(await verified(old,sha))continue;
    const response=await fetch(url,{cache:'no-store',credentials:'same-origin',redirect:'error'});
    if(!await verified(response,sha))throw Error('TRASELIC asset integrity mismatch');
    await cache.put(url,response);
   }
   for(const [url,sha] of urls)if(!await verified(await cache.match(url),sha))throw Error('TRASELIC incomplete shell');
   // Do not skipWaiting: existing tabs continue using their matching previous shell.
  })());
 });
 self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
   const cache=await caches.open(cacheName);
   for(const [url,sha] of urls)if(!await verified(await cache.match(url),sha))throw Error('TRASELIC incomplete shell');
   for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==cacheName)await caches.delete(key);
   // Do not claim existing uncontrolled tabs mid-session.
  })());
 });
 self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET')return;
  const url=new URL(event.request.url);
  if(url.origin!==base.origin)return;
  const navigation=event.request.mode==='navigate'&&(url.pathname===base.pathname||url.pathname===new URL(index).pathname);
  const key=navigation?index:url.href;
  if(!urls.has(key))return;
  event.respondWith((async()=>{
   const cache=await caches.open(cacheName),response=await cache.match(key);
   // Never combine a different deployment's HTML and scripts on cache miss.
   if(await verified(response,urls.get(key)))return response;
   return new Response('TRASELIC: アプリの更新が必要です。入力を保持し、画面を閉じて再起動してください。',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}});
  })());
 });
})();
