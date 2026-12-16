/* Shared inspection uniqueness protocol. Local-only drafts; no cloud credentials. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.TramoInspectionUnique=api;})(typeof window!=='undefined'?window:globalThis,function(){
'use strict';
const DUPLICATE='同じ日付・車両・運転者の点検はすでに登録されています。';
function canonical(v){if(Array.isArray(v))return v.map(canonical);if(v&&typeof v==='object')return Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])]));return v;}
function name(v){if(typeof v!=='string'||/[\x00-\x1f\x7f]/.test(v))throw Error('車両・運転者の入力を確認してください。');const n=v.replace(/[ \t\u3000]+/g,' ').trim();if(!n)throw Error('車両・運転者の入力を確認してください。');return n;}
function text(r,refs){if(typeof r.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(r.date)||new Date(r.date+'T00:00:00Z').toISOString().slice(0,10)!==r.date)throw Error('点検日を確認してください。');return 'v1\n'+r.date+'\n'+refs.vehicle+'\n'+refs.driver;}
async function digest(value){const bytes=new TextEncoder().encode(value);if(typeof module==='object'&&module.exports)return require('node:crypto').createHash('sha256').update(bytes).digest('hex');const b=await crypto.subtle.digest('SHA-256',bytes);return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');}
async function labelKey(v){return digest(name(v));}
async function identities(r,cfg={}){return r.inspectionIdentity||{vehicle:cfg.vehicleAliases?.[await labelKey(r.vehicle)]||'n:'+await labelKey(r.vehicle),driver:cfg.driverAliases?.[await labelKey(r.driver)]||'n:'+await labelKey(r.driver)};}
async function key(r,cfg){return digest(text(r,await identities(r,cfg)));}
async function ensure(s,db,c,o,r){
 const snap=await s.getDoc(s.doc(db,'companies/'+c+'/offices/'+o+'/settings/inspectionUniqueness'));
 if(!snap.exists()||snap.data().version!==1||snap.data().identityMode!=='main-stable-v1'||snap.data().ready!==true)throw fail('inspection/index-not-ready','点検記録の移行・重複整理中です。入力を保持して管理者へ確認してください。');
 const cfg=snap.data();for(const kind of ['vehicle','driver'])if(!cfg[kind+'Aliases']?.[await labelKey(r[kind])])throw fail('inspection/identity-review-required','車両・運転者の安定した識別対応が未設定です。氏名だけで推測せず管理者へ確認してください。');
}

function same(a,b){const clean=x=>{const v={...x};delete v.cloudUpdatedAt;return canonical(v);};return JSON.stringify(clean(a))===JSON.stringify(clean(b));}
function fail(code,message){return Object.assign(Error(message),{code});}
const pendingAttempts=new Map(),lastPendingAttempt=new Map();
function attempt(record,scope){
 const storage=globalThis.localStorage,slot='tramo-inspection-attempt-v1:'+scope,prefix=slot+':request:';
 if(!storage||!Number.isInteger(storage.length)||typeof storage.key!=='function')throw fail('inspection/pending-storage-unavailable','保存要求を保持できません。入力内容は保持しています。端末の保存設定を確認してください。');
 const fingerprintOf=r=>{const value={...r};delete value.id;delete value.savedAt;delete value.cloudUpdatedAt;return JSON.stringify(canonical(value));},fingerprint=fingerprintOf(record);
 const review=()=>fail('inspection/pending-review-required','保存要求の状態を確認できません。入力内容は保持しています。管理者に確認してください。');
 if(typeof record.id!=='string'||!record.id)throw review();
 const stored=new Map(),keys=[slot];for(let i=0;i<storage.length;i++){const k=storage.key(i);if(typeof k==='string'&&k.startsWith(prefix))keys.push(k);}
 for(const key of keys){
  const raw=storage.getItem(key);if(raw===null)continue;let entry;try{entry=JSON.parse(raw);}catch{throw review();}
  const id=entry?.record?.id;
  if(typeof id!=='string'||!id||typeof entry.fingerprint!=='string'||entry.fingerprint!==fingerprintOf(entry.record)||(key!==slot&&key!==prefix+encodeURIComponent(id)))throw review();
  const prior=stored.get(id);if(prior&&JSON.stringify(canonical(prior.record))!==JSON.stringify(canonical(entry.record)))throw review();stored.set(id,entry);
 }
 const own=pendingAttempts.get(scope)?.get(fingerprint),matches=[...stored.values()].filter(x=>x.fingerprint===fingerprint);
 if(!own&&matches.length>1)throw review();
 const chosen=own||matches[0]?.record||record,entry={fingerprint,record:chosen},requestKey=prefix+encodeURIComponent(chosen.id),prior=stored.get(chosen.id);
 if(prior&&(prior.fingerprint!==fingerprint||JSON.stringify(canonical(prior.record))!==JSON.stringify(canonical(chosen))))throw review();
 // Independent request entries preserve other tabs and leave the legacy slot unchanged.
 if(storage.getItem(requestKey)===null)storage.setItem(requestKey,JSON.stringify(entry));
 const snapshot=JSON.parse(JSON.stringify(entry)).record;
 if(!pendingAttempts.has(scope))pendingAttempts.set(scope,new Map());pendingAttempts.get(scope).set(fingerprint,snapshot);lastPendingAttempt.set(scope,{id:chosen.id,fingerprint});
 return JSON.parse(JSON.stringify(snapshot));
}
function complete(scope){
 const pending=lastPendingAttempt.get(scope);if(!pending)return;
 const storage=globalThis.localStorage,slot='tramo-inspection-attempt-v1:'+scope,requestKey=slot+':request:'+encodeURIComponent(pending.id),remove=[];
 if(!storage)throw fail('inspection/pending-storage-unavailable','保存要求の完了を端末へ反映できません。履歴を確認してください。');
 // Validate both entries before removing either; another request is never cleared by this ACK.
 for(const key of [requestKey,slot]){const raw=storage.getItem(key);if(raw===null)continue;let entry;try{entry=JSON.parse(raw);}catch{throw fail('inspection/pending-review-required','保存要求の状態を確認できません。入力内容は保持しています。管理者に確認してください。');}if(entry?.record?.id!==pending.id){if(key===requestKey)throw fail('inspection/pending-review-required','保存要求の状態を確認できません。入力内容は保持しています。管理者に確認してください。');continue;}if(entry.fingerprint!==pending.fingerprint)throw fail('inspection/pending-review-required','保存要求の状態を確認できません。入力内容は保持しています。管理者に確認してください。');remove.push(key);}
 for(const key of remove)storage.removeItem(key);
 pendingAttempts.get(scope)?.delete(pending.fingerprint);if(pendingAttempts.get(scope)?.size===0)pendingAttempts.delete(scope);lastPendingAttempt.delete(scope);
}
function approvalAttempt(record,scope){const slot='tramo-inspection-approval-v1:'+scope+':'+record.id,payload={...record};delete payload.managerConfirmedAt;delete payload.cloudUpdatedAt;const fingerprint=JSON.stringify(canonical(payload));let previous;try{previous=JSON.parse(globalThis.localStorage?.getItem(slot)||'null');}catch{}if(previous?.fingerprint===fingerprint)record.managerConfirmedAt=previous.at;else globalThis.localStorage?.setItem(slot,JSON.stringify({fingerprint,at:record.managerConfirmedAt}));return record;}
function approvalComplete(record,scope){globalThis.localStorage?.removeItem('tramo-inspection-approval-v1:'+scope+':'+record.id);}
async function confirm(s,db,c,o,r){if(typeof window!=='undefined'&&navigator.onLine===false)await new Promise(resolve=>window.addEventListener('online',resolve,{once:true}));const ref=s.doc(db,'companies/'+c+'/offices/'+o+'/inspections/'+r.id);return s.runTransaction(db,async tx=>{const snap=await tx.get(ref);if(!snap.exists()||snap.data().deletedAt)throw Error('承認対象の最新記録を確認してください。');const old=snap.data(),business=x=>{const v={...x,companyId:c,officeId:o};for(const k of ['id','managerConfirmedBy','managerConfirmedRole','managerConfirmedAt','cloudUpdatedAt'])delete v[k];return canonical(v);};if(JSON.stringify(business(old))!==JSON.stringify(business(r)))throw Error('他の端末で記録が更新されています。再読み込みして確認してください。');if(old.managerConfirmedAt){if(old.managerConfirmedBy===r.managerConfirmedBy&&old.managerConfirmedRole===r.managerConfirmedRole)return old;throw fail('inspection/already-approved','承認済みの記録です。承認履歴を確認してください。');}const data={...old,managerConfirmedBy:r.managerConfirmedBy,managerConfirmedRole:r.managerConfirmedRole,managerConfirmedAt:r.managerConfirmedAt,cloudUpdatedAt:new Date().toISOString()};tx.set(ref,data);return data;});}
async function save(s,db,c,o,record){
 if(typeof window!=='undefined'&&navigator.onLine===false)await new Promise(resolve=>window.addEventListener('online',resolve,{once:true}));
 await ensure(s,db,c,o,record);
 const data={...record,companyId:c,officeId:o,cloudUpdatedAt:new Date().toISOString()},b='companies/'+c+'/offices/'+o,ref=s.doc(db,b+'/inspections/'+String(record.id)),eventId=globalThis.crypto.randomUUID();
 const stored=await s.runTransaction(db,async tx=>{
  const [ready,old]=await Promise.all([tx.get(s.doc(db,b+'/settings/inspectionUniqueness')),tx.get(ref)]);
  const cfg=ready.data(),prior=old.exists()?old.data():null;
  const recordId=String(record.id);for(const k of ['id','companyId','officeId'])if(prior&&!Object.hasOwn(prior,k))delete data[k];
  if(!ready.exists()||cfg?.version!==1||cfg.identityMode!=='main-stable-v1'||cfg.ready!==true)throw fail('inspection/index-not-ready','点検記録の重複防止の準備が完了していません。管理者に確認してください。');
  if(!prior || prior.date!==data.date || prior.vehicle!==data.vehicle || prior.driver!==data.driver)data.inspectionIdentity=await identities({...data,inspectionIdentity:null},cfg);else if(prior.inspectionIdentity)data.inspectionIdentity=prior.inspectionIdentity;
  const newKey=await key(data,cfg);
  if(prior&&same(prior,data))return prior; // uncertain ACK retry: never rewrite an acknowledged record
  if(prior?.deletedAt)throw fail('inspection/deleted-record','消去済みの点検記録は変更できません。');
  const oldKey=prior?await key(prior,cfg):newKey;if(prior&&!data.deletedAt&&oldKey===newKey){tx.set(ref,data);return data;}
  const keys=[...new Set([oldKey,newKey])],snapshots=await Promise.all(keys.map(k=>tx.get(s.doc(db,b+'/inspectionKeys/'+k)))),values=new Map(keys.map((k,i)=>[k,snapshots[i].exists()?snapshots[i].data():null]));
  const active=values.get(newKey)?.activeIds||[];if(!data.deletedAt&&(!prior||oldKey!==newKey)&&active.some(id=>id!==recordId))throw fail('inspection/duplicate',DUPLICATE);
  const transitions=[];
  if(!prior){if(data.deletedAt)throw Error('消去済みの新規記録は作成できません。');transitions.push([newKey,[recordId]]);}
  else if(data.deletedAt){if(!values.get(oldKey)?.activeIds?.includes(recordId))throw Error('点検索引の整合性を管理者に確認してください。');transitions.push([oldKey,values.get(oldKey).activeIds.filter(id=>id!==recordId)]);}
  else if(oldKey!==newKey){if(!values.get(oldKey)?.activeIds?.includes(recordId))throw Error('点検索引の整合性を管理者に確認してください。');transitions.push([oldKey,values.get(oldKey).activeIds.filter(id=>id!==recordId)],[newKey,[recordId]]);}
  for(const [k,ids]of transitions){const previous=values.get(k);const next={version:1,activeIds:ids,revision:(previous?.revision||0)+1,recordId:recordId,operationId:eventId,at:s.serverTimestamp(),actor:s.authUid||null};tx.set(s.doc(db,b+'/inspectionKeys/'+k),next);}
  if(transitions.length)tx.set(s.doc(db,b+'/inspectionKeyEvents/'+eventId),{version:1,recordId:recordId,keys:transitions.map(x=>x[0]),kind:!prior?'create':data.deletedAt?'delete':'move',actor:s.authUid||null,at:s.serverTimestamp()});
  tx.set(ref,data);return data;
 });
 return {...stored,id:String(record.id)};
}
return{DUPLICATE,canonical,name,text,key,labelKey,identities,same,attempt,complete,approvalAttempt,approvalComplete,confirm,save};
});
