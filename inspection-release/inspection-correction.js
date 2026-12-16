/* Independent main candidate. Existing U.save transaction; no new API, data format or Rules. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.TraselicInspectionCorrection=api;})(typeof window!=='undefined'?window:globalThis,function(){
'use strict';
const die=(code,message)=>{throw Object.assign(Error(message),{code:'inspection/correction-'+code});};
// Typed encoding reused from lifecycle.cjs; Timestamp is distinct from a lookalike plain map.
function encode(x){
 if(x===null||typeof x==='string'||typeof x==='boolean')return x;
 if(typeof x==='number'){if(!Number.isFinite(x))die('format','Non-finite number');return x;}
 if(x instanceof Date)return {$type:'Date',value:x.toISOString()};
 if(x&&typeof x.toMillis==='function'&&Number.isInteger(x.seconds)&&Number.isInteger(x.nanoseconds))return {$type:'Timestamp',seconds:x.seconds,nanoseconds:x.nanoseconds};
 if(Array.isArray(x))return {$type:'Array',value:x.map(encode)};
 if(x&&Object.getPrototypeOf(x)===Object.prototype)return {$type:'Map',value:Object.keys(x).sort().map(k=>[k,encode(x[k])])};
 die('format','Unsupported value; original data must be reviewed, never coerced');
}
const text=x=>JSON.stringify(encode(x));
async function hash(x){const t=text(x);if(typeof module==='object'&&module.exports)return require('node:crypto').createHash('sha256').update(t).digest('hex');const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t));return [...new Uint8Array(bytes)].map(v=>v.toString(16).padStart(2,'0')).join('');}
function segment(v){return typeof v==='string'&&v.length>0&&!/[\/\x00-\x1f\x7f]/.test(v)&&v!=='.'&&v!=='..';}
const editable=['date','vehicle','driver','results','overall','abnormal','today'];
function ensureUnapproved(raw){if(!raw||typeof raw!=='object'||Array.isArray(raw)||raw.deletedAt)die('deleted','訂正対象が存在しないか消去されています。');if(raw.managerConfirmedAt)die('approved','承認済み記録の訂正は、この候補の対象外です。承認情報を変更せず停止しました。');}
async function prepare({id,raw,companyId,officeId,uid}){
 if(![id,companyId,officeId,uid].every(segment))die('scope','所属または記録IDを確認できません。');ensureUnapproved(raw);
 for(const[k,v]of [['id',id],['companyId',companyId],['officeId',officeId]])if(Object.hasOwn(raw,k)&&raw[k]!==v)die('scope','記録IDまたは所属が一致しません。');
 if(typeof raw.date!=='string'||typeof raw.vehicle!=='string'||typeof raw.driver!=='string')die('format','旧記録の識別項目を確認するまで訂正を停止します。');
 return Object.freeze({version:1,id,companyId,officeId,uid,path:'companies/'+companyId+'/offices/'+officeId+'/inspections/'+id,beforeHash:await hash(raw),before:raw});
}
function proposal(token,changes){
 if(!token||token.version!==1||!changes||Object.keys(changes).some(k=>!editable.includes(k)))die('fields','変更を許可していない項目があります。');
 if(changes.results!==undefined&&(!changes.results||Array.isArray(changes.results)||Object.keys(changes.results).some(k=>!/^([1-9]|1[0-9]|2[0-7])$/.test(k)||!['○','△','×','☆'].includes(changes.results[k]))))die('results','点検結果を確認してください。');
 if(Object.hasOwn(changes,'vehicle')&&changes.vehicle!==token.before.vehicle)die('vehicle-review','車両訂正時の車検情報の扱いが未確定のため、車両変更は保存せず停止しました。');
 const result={...token.before,...changes,id:token.id};if(Object.hasOwn(changes,'results'))result.results={...changes.results};return result;
}
function guardedSDK(s,db,token,session){
 return {...s,runTransaction:(target,fn,...args)=>{
  if(target!==db)die('database','訂正先が一致しません。');
  return s.runTransaction(target,async tx=>{
   let checked=false;session();
   const guarded={get:async ref=>{session();const snap=await tx.get(ref);if(ref.path===token.path){if(!snap.exists())die('missing','訂正対象がありません。');const actual=snap.data();ensureUnapproved(actual);if(await hash(actual)!==token.beforeHash)die('stale','他の操作で記録が更新されました。入力は保持しています。最新記録と比較してください。');checked=true;}return snap;},set:(ref,data,...opts)=>{
    session();if(!checked)die('unchecked','原本照合前の書込みはできません。');
    if(ref.path===token.path){for(const k of new Set([...Object.keys(token.before),...Object.keys(data)]))if(!editable.includes(k)&&!['cloudUpdatedAt','inspectionIdentity'].includes(k)){const own=Object.hasOwn(token.before,k),next=Object.hasOwn(data,k);if(own!==next||own&&text(token.before[k])!==text(data[k]))die('metadata','保存日時・承認・原本情報の変更を検出しました。');}}
    return tx.set(ref,data,...opts);
   }};
   const value=await fn(guarded);session();if(!checked)die('unchecked','訂正対象の原本照合が実行されていません。');return value;
  },...args);
 }};
}
async function save(U,s,db,token,changes,session){
 session();ensureUnapproved(token.before);if(s.authUid!==token.uid)die('actor','訂正操作者が一致しません。');const next=proposal(token,changes);U.name(next.vehicle);U.name(next.driver);U.text(next,{vehicle:'review-pending',driver:'review-pending'});
 return U.save(guardedSDK(s,db,token,session),db,token.companyId,token.officeId,next);
}
return{prepare,proposal,save,guardedSDK,encode,hash};
});
