import {rehearse} from './transport.mjs';
import {RECIPE_BYTES, readPinnedRecipe, readLiveReveal} from './mainnet-recipe.mjs';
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

const checkReveal = el('check-reveal');
const recipeResult = el('recipe-result');
const revealResult = el('reveal-result');
const recipeJson = el('recipe-json');

try {
  const recipe = await readPinnedRecipe();
  recipeJson.textContent = JSON.stringify(recipe, null, 2);
  recipeResult.textContent = 'Pinned copy verified: ' + RECIPE_BYTES + ' raw bytes match SHA-256.';
  checkReveal.disabled = false;
} catch {
  recipeResult.textContent = 'Pinned copy could not be verified. No recipe evidence shown.';
}

checkReveal.addEventListener('click', async () => {
  checkReveal.disabled = true;
  revealResult.textContent = 'Reading the fixed reveal from mempool.space…';
  try {
    const reveal = await readLiveReveal();
    const now = new Date().toISOString().replace('T', ' ').replace(/\.\d{3}Z$/, ' UTC');
    const status = reveal.state === 'confirmed'
      ? 'Mempool.space reports confirmation in Bitcoin block ' + reveal.blockHeight + '.'
      : 'Mempool.space has seen the reveal; it is not yet confirmed.';
    revealResult.textContent = status + ' The witness recipe matches the pinned digest. Checked ' + now + '. Ordinals indexing is separate.';
  } catch {
    revealResult.textContent = 'Live reveal unavailable or verification failed. Current confirmation is unknown.';
  } finally {
    checkReveal.disabled = false;
  }
});
