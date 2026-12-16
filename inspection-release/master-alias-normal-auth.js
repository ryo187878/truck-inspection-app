(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.TraselicMasterAliasProductionCandidate=api;})(typeof window!=='undefined'?window:globalThis,function(){
'use strict';
// C361 independent normal-authenticated browser candidate. No administrative credentials or migration writes. Original TEST module is unchanged.
const pending=new Map();
const fail=m=>{throw Object.assign(Error(m),{code:'alias/review-required'});};
function encode(x){
 if(x===null||typeof x==='string'||typeof x==='boolean')return x;
 if(typeof x==='number'&&Number.isFinite(x))return x;
 if(x instanceof Date)return {$type:'Date',value:x.toISOString()};
 if(x&&typeof x.toMillis==='function'&&Number.isInteger(x.seconds)&&Number.isInteger(x.nanoseconds))return {$type:'Timestamp',seconds:x.seconds,nanoseconds:x.nanoseconds};
 if(Array.isArray(x))return {$type:'Array',value:x.map(encode)};
 if(x&&Object.getPrototypeOf(x)===Object.prototype)return {$type:'Map',value:Object.keys(x).sort().map(k=>[k,encode(x[k])])};
 fail('既存マスターの形式を確認してください。');
}
async function digest(text){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');}
const hash=x=>digest(JSON.stringify(encode(x)));
const PROJECT='truck-inspection-app-6a0c8';
function validSegment(x){return typeof x==='string'&&x.length>0&&!x.includes('/')&&!/[\x00-\x1f]/.test(x)&&x!=='.'&&x!=='..';}
function scope(s,db,c,o,auth){
 const t=db?._delegate||db,app=db?.app||t?.app;
 if(typeof location==='undefined'||location.protocol!=='https:'||globalThis.isSecureContext!==true||new URLSearchParams(location.search).has('testProject')||location.pathname.split('/').some(x=>x.toLowerCase()==='demo')||
    !app||auth?.app!==app||app.options?.projectId!==PROJECT||t?._databaseId?.projectId!==PROJECT||t?._databaseId?.database!=='(default)'||t?._settings?.host!=='firestore.googleapis.com'||t?._settings?.ssl!==true||auth.emulatorConfig!==null||
    !validSegment(c)||!validSegment(o)||!validSegment(s.authUid)||auth.currentUser?.uid!==s.authUid)fail('認証済みの通常版接続と所属を確認してください。');
 return 'companies/'+c+'/offices/'+o;
}
// Independent production connection wrapper: never relax the synthetic adapter's guard.
async function add(U,s,db,c,o,auth,request,guard){
 if(typeof guard!=='function')fail('認証セッションを確認してください。');
 const base=scope(s,db,c,o,auth);
 const checked=()=>{scope(s,db,c,o,auth);guard();};
 checked();
 return addWithinValidatedScope(U,s,db,c,o,auth,base,request,checked);
}
async function addWithinValidatedScope(U,s,db,c,o,auth,base,request,guard){
 if(!['driver-add','vehicle-add'].includes(request.kind))fail('対象の追加操作を確認してください。');
 const vehicle=request.kind==='vehicle-add',name=String(request.newName||'').trim(),key=await U.labelKey(name);
 if(vehicle&&(!request.masterId||typeof request.masterId!=='string'||/[\/\x00-\x1f]/.test(request.masterId)||['.','..'].includes(request.masterId)))fail('車両IDを確認してください。');
 const input=vehicle?{kind:request.kind,newName:name,masterId:request.masterId,vehicleData:{...request.vehicleData}}:{kind:request.kind,newName:name};
 if(vehicle){const d=input.vehicleData;if(Object.keys(d).some(k=>!['name','vehicleNumber','shaken','jibaiseki','optional','companyId','officeId'].includes(k))||d.name!==name||d.vehicleNumber!==name||d.companyId!==c||d.officeId!==o)fail('車両入力を確認してください。');}
 const slot=JSON.stringify([PROJECT,base,s.authUid,await hash(input)]);
 let operation=pending.get(slot);if(!operation){operation={id:crypto.randomUUID(),personId:[...crypto.getRandomValues(new Uint8Array(32))].map(x=>x.toString(16).padStart(2,'0')).join(''),at:new Date().toISOString()};pending.set(slot,operation);}
 const change=vehicle?{...input,reviewed:true,vehicleData:{...input.vehicleData,cloudUpdatedAt:operation.at}}:{...input,reviewed:true,personId:operation.personId};
 const refs=[s.doc(db,'users/'+s.authUid),s.doc(db,base+'/settings/inspectionUniqueness'),s.doc(db,base+(vehicle?'/vehicles/'+input.masterId:'/settings/masterData')),s.doc(db,base+'/inspectionKeyEvents/'+operation.id)];
 const capRef=vehicle?s.doc(db,'companies/'+c+'/inspectionControls/vehicleCapacity'):null,companyRef=vehicle?s.doc(db,'companies/'+c):null;
 let result;
 try{result=await s.runTransaction(db,async tx=>{
  guard();const [ps,cs,ms,es]=await Promise.all(refs.map(r=>tx.get(r)));
  const p=ps.exists()?ps.data():null,b=cs.exists()?cs.data():null,bm=ms.exists()?ms.data():null;
  let cap=null,limit=null;
  if(vehicle){const [capSnap,companySnap]=await Promise.all([tx.get(capRef),tx.get(companyRef)]);cap=capSnap.exists()?capSnap.data():null;limit=companySnap.exists()?companySnap.data().vehicleLimit:null;}
  if(p?.role!=='admin'||p.companyId!==c||p.officeId!==o||p.enabled===false)fail('管理者権限を確認してください。');
  if(b?.version!==1||b.identityMode!=='main-stable-v1'||b.ready!==true||!Number.isSafeInteger(b.revision)||b.revision<0||!b.driverAliases||!b.vehicleAliases||b.ownDriverRefs||Object.hasOwn(b,'registryRevision'))fail('識別情報の準備状態を確認してください。');
  if(es.exists()){const e=es.data();if(e.kind!=='master-alias'||e.actor!==s.authUid||e.operationId!==operation.id||e.companyId!==c||e.officeId!==o||await hash(e.change)!==await hash(change))fail('保存済み操作との不一致を確認してください。');return {alreadyComplete:true,masterId:vehicle?input.masterId:null};}
  if(vehicle&&(!cap||cap.version!==1||cap.ready!==true||!Number.isSafeInteger(cap.count)||cap.count<0||!Number.isSafeInteger(limit)||limit<=0||cap.count>=limit))throw Object.assign(Error('車両登録上限または移行状態を確認してください。'),{code:'capacity/unavailable'});
  const field=vehicle?'vehicleAliases':'driverAliases',map=b[field],ref=vehicle?'v:'+await digest(c+'/'+o+'/vehicle:'+input.masterId):'d:'+operation.personId;
  if(Object.hasOwn(map,key)||Object.values(map).includes(ref))fail('同名または過去の識別情報が存在します。既存の対応を確認してください。');
  let am;
  if(vehicle){if(bm!==null)fail('同一車両IDが存在します。');am={...change.vehicleData};}
  else{if(!bm||!Array.isArray(bm.drivers))fail('既存運転者マスターを確認してください。');const seen=new Set();for(const n of bm.drivers){const k=await U.labelKey(n);if(seen.has(k)||!b.driverAliases[k]||k===key)fail('既存運転者の対応を確認してください。');seen.add(k);}am={...bm,drivers:[...bm.drivers,name]};}
  const a={...b,[field]:{...map,[key]:ref},revision:b.revision+1,lastAliasOperation:{id:operation.id,actor:s.authUid}};
  const beforeConfigHash=await hash(b),afterConfigHash=await hash(a),planDigest=await hash({operationId:operation.id,actor:s.authUid,change,beforeConfigHash,afterConfigHash,beforeMaster:bm,afterMaster:am});
  guard();tx.set(refs[2],am);tx.set(refs[1],a);tx.set(refs[3],{version:1,kind:'master-alias',planDigest,operationId:operation.id,actor:s.authUid,companyId:c,officeId:o,change,beforeMaster:bm,afterMaster:am,beforeConfigHash,afterConfigHash,at:s.serverTimestamp()});
  if(vehicle)tx.update(capRef,{count:cap.count+1,lastOperation:{officeId:o,vehicleId:input.masterId,operationId:operation.id,actor:s.authUid,at:s.serverTimestamp()}});
  return {alreadyComplete:false,masterId:vehicle?input.masterId:null};
 });}catch(original){
  // A rejected commit is not automatically a capacity error. Preserve its
  // diagnostic and verify the current state using only the same scoped SDK.
  if(vehicle&&original?.code==='permission-denied'){
   let full=false;
   try{
    guard();scope(s,db,c,o,auth);
    full=await s.runTransaction(db,async tx=>{
     guard();
     const [ps,cs,ms,es,capSnap,companySnap]=await Promise.all([...refs,capRef,companyRef].map(r=>tx.get(r)));
     const p=ps.exists()?ps.data():null,b=cs.exists()?cs.data():null,cap=capSnap.exists()?capSnap.data():null,limit=companySnap.exists()?companySnap.data().vehicleLimit:null;
     return p?.role==='admin'&&p.companyId===c&&p.officeId===o&&p.enabled!==false&&b?.version===1&&b.identityMode==='main-stable-v1'&&b.ready===true
      && !ms.exists()&&!es.exists()&&!Object.hasOwn(b.vehicleAliases||{},key)
      && cap?.version===1&&cap.ready===true&&Number.isSafeInteger(cap.count)&&Number.isSafeInteger(limit)&&limit>0&&cap.count>=limit;
    });
    guard();scope(s,db,c,o,auth);
   }catch{throw original;}
   if(full)throw Object.assign(Error('登録は完了していません。現在、会社の車両登録枠に空きがありません。',{cause:original}),{code:'capacity/now-full',originalCode:original.code});
  }
  throw original;
 }
 guard();pending.delete(slot);return result;
}
return {add};
});
