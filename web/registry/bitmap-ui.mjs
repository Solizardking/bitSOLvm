import {lookupBitmapDistrict} from './bitmap-index.mjs';
import {parseBitmapReference} from './bitmap.mjs';

const form = document.querySelector('#bitmap-lookup');
const input = document.querySelector('#bitmap-reference');
const status = document.querySelector('#bitmap-result');
const blockLink = document.querySelector('#bitmap-block');

const claimButton = document.querySelector('#bitmap-check-claim');
const claimStatus = document.querySelector('#bitmap-claim-result');
const inscriptionLink = document.querySelector('#bitmap-inscription');
let district = null, generation = 0, pending = false;

function clearResult() {
  generation++;
  district = null;
  claimButton.hidden = true;
  claimStatus.textContent = '';
  inscriptionLink.hidden = true;
  inscriptionLink.removeAttribute('href');
  blockLink.hidden = true;
  blockLink.removeAttribute('href');
  status.textContent = '';
}
input.addEventListener('input', clearResult);
form.addEventListener('submit', (event) => {
  event.preventDefault();
  clearResult();
  try {
    const ref = parseBitmapReference(input.value.trim());
    const label = ref.kind === 'district'
      ? 'District · Bitcoin block ' + ref.blockHeight
      : 'Parcel · Bitcoin block ' + ref.blockHeight + ' · transaction index ' + ref.transactionIndex;
    status.textContent = label + '. Syntax checked only; claim and ownership not verified.';
    blockLink.href = 'https://mempool.space/block/' + ref.blockHeight;
    blockLink.hidden = false;
    if (ref.kind === 'district') {
      district = ref.reference;
      claimButton.hidden = false;
    }
  } catch (err) {
    status.textContent = err.message;
  }
});

claimButton.addEventListener('click', async () => {
  if (!district || pending) return;
  const token = ++generation;
  pending = claimButton.disabled = true;
  claimStatus.textContent = 'Checking TRAC Bitmap and Ordinals…';
  inscriptionLink.hidden = true;
  try {
    const result = await lookupBitmapDistrict(district);
    if (token !== generation) return;
    if (result.claimStatus === 'index-reported-content-matched') {
      inscriptionLink.href = 'https://ordinals.com/inscription/' + result.inscriptionId;
      inscriptionLink.hidden = false;
      claimStatus.textContent = 'TRAC reports this claim; the Ordinals inscription body matches. ' +
        (result.ownerAddress ? 'Holder address reported by Ordinals: ' + result.ownerAddress +
          ' · observed ' + result.observedAt : 'Holder address unavailable.') +
        ' First claim and ownership are not independently verified.';
    } else {
      claimStatus.textContent = 'Indexed claim unavailable or mismatched. Ownership unknown.';
    }
  } catch {
    if (token === generation) claimStatus.textContent = 'Lookup failed. Ownership unknown.';
  } finally {
    pending = claimButton.disabled = false;
  }
});
