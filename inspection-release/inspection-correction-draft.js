/* Local correction drafts only. Never read/write normal draft, save-request, Auth or business-history keys. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.TraselicCorrectionDraft=api;})(typeof window!=='undefined'?window:globalThis,function(){
'use strict';
const PREFIX='traselic-inspection-correction-draft-v1:',MAX_BYTES=256*1024,MAX_ROWS=128;
const fields=['date','vehicleSelect','vehicle','driverSelect','driver','overall','abnormal','previous','today','managerConfirmPerson','shakenConfirm'];
const statuses=['DRAFT','SUPERSEDED','ACKNOWLEDGED','CANCELLED','REVIEW'];
const fail=message=>{throw Object.assign(Error(message),{code:'inspection/correction-draft'});};
const part=v=>typeof v==='string'&&v.length>0&&v!=='.'&&v!=='..'&&!/[\/\x00-\x1f\x7f]/.test(v);
function context(x){if(!x||!['uid','companyId','officeId'].every(k=>part(x[k])))fail('訂正入力の所属を確認できません。');return {uid:x.uid,companyId:x.companyId,officeId:x.officeId};}
function scope(x){const c=context(x);return PREFIX+encodeURIComponent(JSON.stringify([c.uid,c.companyId,c.officeId]))+':';}
function validateForm(form){
 if(!form||Object.keys(form).sort().join('|')!==['fields','results','requireItem18','driverChangeMode','previousDriverReport'].sort().join('|'))fail('訂正入力の形式を確認できません。');
 if(!form.fields||Object.keys(form.fields).sort().join('|')!==[...fields].sort().join('|'))fail('訂正入力の項目を確認できません。');
 for(const name of fields){const row=form.fields[name];if(!row||Object.keys(row).sort().join('|')!=='checked|value'||typeof row.value!=='string'||typeof row.checked!=='boolean')fail('訂正入力の値を確認できません。');}
 if(!form.results||Array.isArray(form.results)||Object.keys(form.results).some(k=>!/^([1-9]|1[0-9]|2[0-7])$/.test(k)||!['○','△','×','☆'].includes(form.results[k])))fail('訂正入力の点検結果を確認できません。');
 if(typeof form.requireItem18!=='boolean'||typeof form.driverChangeMode!=='boolean'||typeof form.previousDriverReport!=='string')fail('訂正入力の付帯情報を確認できません。');
 return form;
}
function validate(row,c){
 if(!row||Object.keys(row).sort().join('|')!==['version','draftId','uid','companyId','officeId','recordId','beforeHash','form','status'].sort().join('|')||row.version!==1||!statuses.includes(row.status)||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(row.draftId)||!part(row.recordId)||!/^([a-f0-9]{64})$/.test(row.beforeHash))fail('端末の訂正入力を確認できません。上書きせず保持します。');
 const x=context(row);for(const k of Object.keys(c))if(x[k]!==c[k])fail('端末の訂正入力と所属が一致しません。');validateForm(row.form);return row;
}
function createStore(storage,id=()=>crypto.randomUUID()){
 if(!storage||typeof storage.getItem!=='function'||typeof storage.setItem!=='function'||typeof storage.key!=='function')fail('端末の訂正入力を保全できません。');
 function bytes(raw){return new TextEncoder().encode(raw).byteLength;}
 function list(c,{all=false}={}){
  c=context(c);const prefix=scope(c),rows=[];
  for(let i=0;i<storage.length;i++){const key=storage.key(i);if(typeof key!=='string'||!key.startsWith(prefix))continue;if(rows.length>=MAX_ROWS)fail('訂正入力の保全上限です。既存入力は削除していません。');const raw=storage.getItem(key);if(typeof raw!=='string'||bytes(raw)>MAX_BYTES)fail('訂正入力の保存サイズを確認できません。');let row;try{row=JSON.parse(raw);}catch{fail('端末の訂正入力を解析できません。変更せず保持します。');}validate(row,c);if(key!==prefix+row.draftId)fail('訂正入力の保存先が一致しません。');rows.push({key,row,raw});}
  return all?rows:rows.filter(x=>['DRAFT','REVIEW'].includes(x.row.status));
 }
 function put(handle,row){
  const next=JSON.stringify(row);if(bytes(next)>MAX_BYTES)fail('訂正入力が端末保全の上限を超えました。入力は画面に保持しています。');
  if(storage.getItem(handle.key)!==handle.raw)fail('別の操作で端末の訂正入力が変わりました。上書きしません。');
  storage.setItem(handle.key,next);if(storage.getItem(handle.key)!==next)fail('訂正入力の保存照合が一致しません。');handle.raw=next;handle.row=row;return handle;
 }
 function create(c,recordId,beforeHash,form){
  c=context(c);if(list(c,{all:true}).length>=MAX_ROWS)fail('訂正入力の保全上限です。既存入力は保持しています。');
  const row=validate({version:1,draftId:id(),...c,recordId,beforeHash,form,status:'DRAFT'},c),handle={key:scope(c)+row.draftId,raw:null,row};return put(handle,row);
 }
 function hold(handle,form){validateForm(form);if(handle.row.status!=='DRAFT')fail('確定済みの訂正入力は上書きしません。');return put(handle,{...handle.row,form});}
 function mark(handle,status){if(!statuses.includes(status)||status==='DRAFT')fail('訂正入力の確定状態が不正です。');return put(handle,{...handle.row,status});}
 return {list,create,hold,mark};
}
return {createStore,validateForm,scope,PREFIX,MAX_BYTES,MAX_ROWS};
});
