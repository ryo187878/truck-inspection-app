/* TEST candidate: presentation and submit lock only. No Firebase calls. */
(function(){
'use strict';
if(window.TramoInspectionSaveNotice)return; // Generated normal TEST pages may already include this shared helper.
let active=null,sequence=0,timer=null,shown=null,node=null,inputRevision=0;
const DUPLICATE_MESSAGE='既に点検済みのため登録できません';
// A changed-and-reverted value is still new input. No draft or pending request is removed here.
for(const name of ['input','change','click'])document.addEventListener?.(name,event=>{if(event.target?.closest?.('#inspectionPage')&&event.target?.closest?.('input,textarea,select,button'))inputRevision++;},true);
function ensure(){if(node)return node;const style=document.createElement('style');style.textContent=`
.tramo-inspection-save-notice{position:fixed;z-index:20000;top:max(16px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);width:max-content;max-width:calc(100% - 32px);padding:16px 24px;border:2px solid #8bacce;border-radius:12px;background:#edf5ff;color:#164573;box-shadow:0 5px 20px #14314d24;font-size:clamp(18px,2vw,24px);font-weight:800;line-height:1.6;text-align:center;white-space:pre-line;overflow-wrap:anywhere;pointer-events:none;font-family:inherit;}
.tramo-inspection-save-notice[data-kind=success]{background:#e8f7ef;border-color:#79b695;color:#145c37;}
.tramo-inspection-save-notice[data-kind=failure]{background:#fff0f1;border-color:#dd94a0;color:#a11f32;}
.tramo-inspection-save-notice[hidden]{display:none;}
@media(max-width:600px){.tramo-inspection-save-notice{max-width:calc(100% - 24px);padding:13px 17px;}}
`;document.head.append(style);node=document.createElement('div');node.id='tramoInspectionSaveNotice';node.className='tramo-inspection-save-notice';node.setAttribute('aria-atomic','true');node.hidden=true;document.body.append(node);return node;}
const identity=()=>[window.firebaseUser?.uid||'',window.firebaseProfile?.companyId||'',window.firebaseProfile?.officeId||''].join('|');
function display(attempt,kind,message){if(active!==attempt||attempt.identity!==identity())return;const box=ensure();clearTimeout(timer);shown=attempt.id+':'+kind;box.dataset.kind=kind;box.setAttribute('role',kind==='failure'?'alert':'status');box.setAttribute('aria-live',kind==='failure'?'assertive':'polite');box.textContent=message;box.hidden=false;if(kind==='success'){const tag=shown;timer=setTimeout(()=>{if(shown===tag)box.hidden=true;},3000);}}
function begin(){if(active)return null;active={id:++sequence,identity:identity(),confirmed:false,buttons:[...document.querySelectorAll('button[onclick]')].filter(b=>b.getAttribute('onclick').trim()==='saveRecord()').map(button=>({button,disabled:button.disabled,busy:button.getAttribute('aria-busy')}))};for(const{button}of active.buttons){button.disabled=true;button.setAttribute('aria-busy','true');}display(active,'pending','⏳ 保存中です...');return active;}
function success(attempt){if(!attempt)return;attempt.confirmed=true;display(attempt,'success','✅ 保存できました！');}
function failure(attempt,message='⚠️ クラウド保存に失敗しました'){display(attempt,'failure',message);}
function duplicate(attempt,{unchanged,clear}={}){
 display(attempt,'failure',DUPLICATE_MESSAGE);const tag=shown,revision=inputRevision;
 if(active!==attempt||attempt.identity!==identity())return;
 timer=setTimeout(()=>{if(shown!==tag||active||attempt.identity!==identity())return;hide();shown=null;const status=document.getElementById?.('status');if(status?.textContent===DUPLICATE_MESSAGE)status.textContent='';if(revision===inputRevision&&unchanged?.())clear?.();},3000);
}
function finish(attempt){if(active!==attempt)return;for(const{button,disabled,busy}of attempt.buttons){button.disabled=disabled;if(busy===null)button.removeAttribute('aria-busy');else button.setAttribute('aria-busy',busy);}active=null;if(attempt.identity!==identity())clearCompleted();}
function hide(){clearTimeout(timer);if(node)node.hidden=true;}
function clearCompleted(){if(active)return;const message=node?.textContent;hide();shown=null;const status=document.getElementById?.('status');if(message&&status?.textContent===message)status.textContent='';}
function clearDuplicate(){const messages=[DUPLICATE_MESSAGE,window.TramoInspectionUnique?.DUPLICATE];if(active||!node||node.dataset.kind!=='failure'||!messages.includes(node.textContent))return;const message=node.textContent;hide();shown=null;const status=document.getElementById?.('status');if(status?.textContent===message)status.textContent='';}
window.TramoInspectionSaveNotice={hide,clearCompleted,clearDuplicate,duplicate,DUPLICATE_MESSAGE,busy:()=>active!==null,begin,success,failure,finish};
})();
