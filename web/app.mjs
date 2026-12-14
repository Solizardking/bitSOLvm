import {rehearse} from './transport.mjs';
const el=id=>document.getElementById(id);
const boot=el('boot'),reset=el('reset'),copy=el('copy'),log=el('log'),progress=el('progress'),result=el('result');
let receipt=null;
function line(text){log.textContent+='\n'+text;}
boot.addEventListener('click',async()=>{
  boot.disabled=true;reset.disabled=true;copy.disabled=true;receipt=null;progress.value=0;
  log.textContent='bitsolvm@local:~$ boot --synthetic';
  result.textContent='Verifying deterministic local fixture…';
  try {
    receipt=await rehearse((n,digest)=>{progress.value=n;line('OK chunk '+n+'/4 · '+digest.slice(0,16)+'…');});
    line('OK reconstructed '+receipt.bytes+' bytes');line('SHA-256 '+receipt.sha256);line('No Bitcoin, inference or proof execution.');
    result.textContent='PASS — synthetic byte integrity only.';copy.disabled=false;
  }catch(e){line('FAIL '+e.message);result.textContent='Verification failed. No receipt issued.';}
  finally{boot.disabled=false;reset.disabled=false;}
});
reset.addEventListener('click',()=>{receipt=null;progress.value=0;copy.disabled=true;log.textContent='bitsolvm@local:~$ ready\nNo model loaded. No external requests.';result.textContent='Awaiting local rehearsal.';});
copy.addEventListener('click',async()=>{if(!receipt)return;try{await navigator.clipboard.writeText(JSON.stringify(receipt,null,2));result.textContent='Synthetic receipt copied.';}catch{result.textContent='Clipboard unavailable; digest is shown in the terminal.';}});
