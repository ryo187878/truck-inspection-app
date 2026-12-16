/* Isolated TEST: keep unsaved fields per UID/company/office in this tab, never in shared business history. */
(function(){'use strict';
const memory=new Map(),fields=['date','vehicleSelect','driverSelect','vehicle','driver','overall','abnormal','previous','today','managerConfirmPerson'],prefix='tramo-test-inspection-draft-v1:';let current=null,suspended=true;
function capture(){return{version:1,fields:Object.fromEntries(fields.map(id=>[id,document.getElementById(id)?.value||''])),shakenConfirmed:!!document.getElementById('shakenConfirm')?.checked,results:{...results},requireItem18,driverChangeMode,previousDriverReport};}
function hold(){if(!current||suspended||window.InspectionCorrectionUI?.active())return;const value=capture();memory.set(current,value);try{sessionStorage.setItem(prefix+current,JSON.stringify(value));}catch{/* Keep the in-memory copy if storage is unavailable. */}}
function suspend(){hold();if(!suspended){resetAfterSave();suspended=true;}}
function restore(profile,user){const next=JSON.stringify([user.uid,profile.companyId,profile.officeId]);let value=memory.get(next);if(!value)try{value=JSON.parse(sessionStorage.getItem(prefix+next)||'null');}catch{}resetAfterSave();document.getElementById('date').value=localDateKey();current=next;suspended=false;if(!value||value.version!==1)return;
 for(const id of fields){const e=document.getElementById(id);if(e&&typeof value.fields?.[id]==='string')e.value=value.fields[id];}
 for(const[id,other]of [['vehicleSelect','vehicle'],['driverSelect','driver']]){const e=document.getElementById(id),selected=value.fields?.[id];if(e&&selected&&!e.value){e.value='その他';document.getElementById(other).value=selected;}}
 if(typeof syncVehicle==='function')syncVehicle();if(typeof syncDriver==='function')syncDriver();
 for(const [no,result]of Object.entries(value.results||{})){if(!/^([1-9]|1[0-9]|2[0-7])$/.test(no)||!['○','△','×','☆'].includes(result))continue;const b=[...document.querySelectorAll('.result button')].find(e=>e.getAttribute('onclick')?.includes(`setResult(${no},'${result}'`));if(b)setResult(Number(no),result,b);}
 requireItem18=value.requireItem18===true;if(value.driverChangeMode){toggleDriverChange();if(['有','無'].includes(value.previousDriverReport))setPreviousDriverReport(value.previousDriverReport);}
}
window.InspectionDraftSession={hold,suspend,restore,ready:()=>!!current&&!suspended};
for(const n of ['input','change','click'])document.addEventListener(n,e=>{if(e.target?.closest?.('#inspectionPage'))queueMicrotask(hold);},true);window.addEventListener('pagehide',hold);
})();
