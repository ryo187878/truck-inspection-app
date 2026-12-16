/* Reuse existing inspection form. Unapproved records only; no new page, auth mode or cloud API. */
(function(){'use strict';
let active=null,opening=false;const suspended=new Map();let durable=null;
const scope=()=>inspectionUiScope(),epoch=()=>window.inspectionUiEpoch||0;
const same=x=>window.firebaseReady&&window.firebaseProfile?.role==='admin'&&scope()===x.scope&&epoch()===x.epoch;
const fields=['date','vehicleSelect','vehicle','driverSelect','driver','overall','abnormal','previous','today','managerConfirmPerson','shakenConfirm'];
const locked=['vehicleSelect','vehicle','previous','managerConfirmPerson','shakenConfirm','changeDriverButton','previousReportNone','previousReportYes'];
const byId=id=>document.getElementById(id);
function form(){return {fields:Object.fromEntries(fields.map(id=>[id,{value:byId(id)?.value||'',checked:!!byId(id)?.checked}])),results:{...results},requireItem18,driverChangeMode,previousDriverReport};}
function choose(id,other,value){const el=byId(id);el.value=value||'';if(value&&el.value!==value){el.value='その他';byId(other).value=value;}else byId(other).value='';if(id==='vehicleSelect')syncVehicle();else syncDriver();if(el.value==='その他')byId(other).value=value||'';}
function fill(value){
 resetAfterSave();choose('vehicleSelect','vehicle',value.vehicle);choose('driverSelect','driver',value.driver);
 for(const id of ['date','overall','abnormal','previous','today'])byId(id).value=typeof value[id]==='string'?value[id]:'';
 for(const [n,r]of Object.entries(value.results||{})){const button=[...document.querySelectorAll('.result button')].find(b=>b.getAttribute('onclick')?.includes(`setResult(${n},'${r}'`));if(button)setResult(Number(n),r,button);else results[n]=r;}
 byId('managerConfirmPerson').value=value.managerConfirmedBy||'';byId('shakenConfirm').checked=value.shakenConfirmed===true;
 if(value.driverChange){toggleDriverChange();if(['有','無'].includes(value.previousDriverReport))setPreviousDriverReport(value.previousDriverReport);}
 updateProgress();
}
function restoreForm(value){
 // Restore editable input only. Fresh server source owns all readonly metadata.
 fill(active.token.before);const d=value.fields;
 choose('driverSelect','driver',d.driverSelect?.value==='その他'?d.driver?.value:d.driverSelect?.value);
 for(const id of ['date','overall','abnormal','today'])byId(id).value=d[id]?.value||'';
 Object.keys(results).forEach(k=>delete results[k]);document.querySelectorAll('.result button').forEach(b=>b.classList.remove('active'));
 for(const[n,result]of Object.entries(value.results)){const b=[...document.querySelectorAll('.result button')].find(b=>b.getAttribute('onclick')?.includes(`setResult(${n},'${result}'`));if(b)setResult(Number(n),result,b);else results[n]=result;}
 requireItem18=value.requireItem18;updateProgress();
}
function context(){return {uid:window.firebaseUser?.uid,companyId:window.firebaseProfile?.companyId,officeId:window.firebaseProfile?.officeId};}
function storage(){if(!durable)durable=window.TraselicCorrectionDraft.createStore(localStorage);return durable;}
function persist(x){if(!x.handle)throw Error('訂正入力の端末保全を開始できません。');storage().hold(x.handle,form());}
function holdDraft(){if(!active||active.cloudSaved)return;try{persist(active);}catch(e){byId('status').textContent='訂正入力の端末保全を確認できません。画面の入力は保持しています。'+e.message;}}

function controls(x,on){
 const box=byId('inspectionCorrectionControls');if(box)box.hidden=!on;
 const label=byId('inspectionCorrectionLabel');if(label){label.hidden=!on;label.textContent=on?'訂正対象ID：'+x.token.id+'（未承認記録）。車両変更は未対応です。保存日時・確認情報・前日報告・乗換え情報は元記録を保持します。':'';}
 if(on&&!x.buttons){x.buttons=[...document.querySelectorAll('button[onclick]')].filter(b=>['saveRecord()','clearForm()'].includes(b.getAttribute('onclick')?.trim())).map(button=>({button,hidden:button.hidden}));x.locks=locked.map(id=>({el:byId(id),disabled:byId(id)?.disabled}));for(const row of x.buttons)row.button.hidden=true;for(const row of x.locks)if(row.el)row.el.disabled=true;}
 if(!on){for(const row of x.buttons||[])row.button.hidden=row.hidden;for(const row of x.locks||[])if(row.el)row.el.disabled=row.disabled;}
 if(byId('inspectionCorrectionSave'))byId('inspectionCorrectionSave').disabled=on&&(x.busy||x.cloudSaved===true);if(byId('inspectionCorrectionCancel'))byId('inspectionCorrectionCancel').disabled=on&&x.busy;
}
function freeze(x){x.inputLocks=[...document.querySelectorAll('#inspectionPage input,#inspectionPage select,#inspectionPage textarea,#inspectionPage button')].map(el=>({el,disabled:el.disabled}));for(const row of x.inputLocks)row.el.disabled=true;}
function unfreeze(x){for(const row of x.inputLocks||[])row.el.disabled=row.disabled;x.inputLocks=null;}
function end(x,restore){if(active!==x)return;unfreeze(x);controls(x,false);active=null;if(restore&&same(x))window.InspectionDraftSession?.restore(window.firebaseProfile,window.firebaseUser);}
async function beginId(id,{resumeOnly=false}={}){
 if(active||opening||window.TramoInspectionSaveNotice?.busy())return;
 if(!window.firebaseReady||window.firebaseProfile?.role!=='admin'){byId('status').textContent='訂正は同じ営業所の管理者だけが行えます。';return;}
 if(inspectionHistoryId({id})!==id){byId('status').textContent='記録IDを確認できないため訂正を停止しました。';return;}
 const x={scope:scope(),epoch:epoch(),busy:false,context:context()},normalStamp=resumeOnly?inspectionDraftFingerprint():null;let held;opening=true;
 try{
  const entries=storage().list(x.context).filter(e=>e.row.recordId===id);
  if(entries.length>1)throw Error('同じ対象の訂正入力が複数あります。どれも上書きせず保持し、自動復元を停止しました。');
  held=entries[0];if(resumeOnly&&(!held||held.row.status!=='DRAFT'))return;
  const raw=await window.firebaseCloud.readInspectionForCorrection(id);if(!same(x))return;
  x.token=await window.TraselicInspectionCorrection.prepare({id,raw,...x.context});if(!same(x))return;
  if(held&&held.row.beforeHash!==x.token.beforeHash){storage().mark(held,'REVIEW');throw Error('保全済みの訂正入力と現在の原文が一致しません。入力を保持し、自動復元・再送を停止しました。');}
  const retained=suspended.get(x.scope+'|'+id);if(retained&&retained.beforeHash!==x.token.beforeHash)throw Error('画面内に保留した訂正入力と原文が一致しません。保留入力を消去せず停止しました。');
  if(resumeOnly&&normalStamp!==inspectionDraftFingerprint()){byId('status').textContent='新しい入力を優先し、保全済み訂正入力の自動復元を停止しました。訂正入力は端末に保持しています。';return;}
  if(typeof window.InspectionDraftSession?.hold!=='function'||typeof window.InspectionDraftSession?.restore!=='function'||window.InspectionDraftSession.ready?.()!==true)throw Error('入力保全部品を読み込めないため訂正を開始しません。');
  window.InspectionDraftSession.hold();active=x;fill(raw);
  if(held)restoreForm(held.row.form);
  const memory=suspended.get(x.scope+'|'+id);if(memory&&memory.beforeHash===x.token.beforeHash)restoreForm(memory.form);
  x.handle=storage().create(x.context,id,x.token.beforeHash,form());
  if(held)storage().mark(held,'SUPERSEDED');suspended.delete(x.scope+'|'+id);
  controls(x,true);showPage('inspection',document.querySelector('[onclick="showPage(\'inspection\',this)"]')||{classList:{add(){}}});
  if(held)byId('status').textContent='訂正入力を端末から復元しました。原文を再照合済みです。保存は自動実行していません。';
 }catch(e){
  if(held&&['inspection/correction-approved','inspection/correction-deleted','inspection/correction-scope','inspection/correction-missing','permission-denied'].includes(e.code)){try{storage().mark(held,'REVIEW');}catch{}}
  byId('status').textContent=e.message;if(active===x)end(x,true);
 }finally{opening=false;}
}
async function begin(index){
 const rows=getRecords();if(!Number.isInteger(index)||!rows[index])return;
 try{inspectionDisplayUnique(rows.filter(r=>inspectionHistoryId(r)===inspectionHistoryId(rows[index])));}catch(e){byId('status').textContent=e.message;return;}
 return beginId(inspectionHistoryId(rows[index]));
}
async function resume(){
 if(active||opening||!window.firebaseReady||window.firebaseProfile?.role!=='admin')return;
 try{const rows=storage().list(context()),drafts=rows.filter(e=>e.row.status==='DRAFT');
  if(drafts.length===1)return beginId(drafts[0].row.recordId,{resumeOnly:true});
  if(drafts.length>1)byId('status').textContent='保全済みの訂正入力が複数あります。自動選択せず保持しています。履歴の対象記録から確認してください。';
  else if(rows.length)byId('status').textContent='原文または権限の確認が必要な訂正入力を端末に保持しています。自動適用・再送はしません。';
 }catch(e){byId('status').textContent=e.message;}
}

async function save(){
 const x=active;if(!x||x.busy||x.cloudSaved||!same(x)||window.TramoInspectionSaveNotice?.busy())return;
 const changes={date:byId('date').value,vehicle:selectedVehicle(),driver:selectedDriver(),results:{...results},overall:byId('overall').value,abnormal:byId('abnormal').value,today:byId('today').value};
 let next;try{next=window.TraselicInspectionCorrection.proposal(x.token,changes);if(!validateInspectionCorrection(next))return;persist(x);}catch(e){byId('status').textContent=e.message;return;}
 const notice=window.TramoInspectionSaveNotice,attempt=notice?.begin();if(!attempt)return;
 x.busy=true;freeze(x);controls(x,true);byId('status').textContent='訂正を保存中…入力内容を保持しています。';
 try{
  const ack=await window.firebaseCloud.saveInspectionCorrection(x.token,changes,()=>{if(!same(x))throw Error('認証または所属が変わりました。訂正を停止しました。');});
  if(active!==x||!same(x))return;if(ack?.id!==x.token.id)throw Error('訂正結果のIDを確認できません。');
  x.cloudSaved=true;storage().mark(x.handle,'ACKNOWLEDGED');inspectionApplyAck(ack);notice.success(attempt);byId('status').textContent='元の記録IDを維持して訂正を保存しました。';end(x,true);
 }catch(e){if(active===x&&same(x)){byId('status').textContent=(x.cloudSaved?'訂正は保存済みですが端末反映が未確認です。入力を保持し、最新履歴を確認してください。':'訂正未確定です。入力は保持しています。')+e.message;notice.failure(attempt,byId('status').textContent);}}
 finally{notice.finish(attempt);if(active===x){unfreeze(x);if(x.cloudSaved)freeze(x);x.busy=false;controls(x,true);}}
}
function cancel(){const x=active;if(!x||x.busy)return;try{if(x.cloudSaved){if(x.handle.row.status!=='ACKNOWLEDGED')storage().mark(x.handle,'ACKNOWLEDGED');}else{persist(x);storage().mark(x.handle,'CANCELLED');}end(x,true);}catch(e){byId('status').textContent='取消状態を端末へ反映できないため、入力を保持しています。'+e.message;}}
const original=window.saveRecord;
window.saveRecord=function(...args){if(active||opening){byId('status').textContent='訂正中は「訂正保存」または「取消」を使用してください。';return;}return original.apply(this,args);};
window.InspectionCorrectionUI={begin,resume,save,cancel,holdDraft,active:()=>!!active,holdForAuth(){if(active){suspended.set(active.scope+'|'+active.token.id,{beforeHash:active.token.beforeHash,form:form()});holdDraft();}},endForAuth(){if(active)end(active,false);}};
for(const name of ['input','change','click'])document.addEventListener(name,event=>{if(active&&event.target?.closest?.('#inspectionPage'))queueMicrotask(holdDraft);},true);window.addEventListener('pagehide',holdDraft);
})();
