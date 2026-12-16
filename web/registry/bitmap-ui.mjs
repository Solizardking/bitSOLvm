import {inspectBitmapPosition} from './bitmap-position.mjs';
import {lookupBitmapDistrict} from './bitmap-index.mjs';
import {parseBitmapReference} from './bitmap.mjs';

const form = document.querySelector('#bitmap-lookup');
const input = document.querySelector('#bitmap-reference');
const status = document.querySelector('#bitmap-result');
const blockLink = document.querySelector('#bitmap-block');

const claimButton = document.querySelector('#bitmap-check-claim');
const claimStatus = document.querySelector('#bitmap-claim-result');
const inscriptionLink = document.querySelector('#bitmap-inscription');
const positionButton = document.querySelector('#bitmap-check-position');
const positionStatus = document.querySelector('#bitmap-position-result');
const txLink = document.querySelector('#bitmap-transaction');
let district = null, reference = null, generation = 0, pending = false;

function clearResult() {
  generation++;
  district = reference = null;
  positionButton.hidden = true;
  positionStatus.textContent = '';
  txLink.hidden = true;
  txLink.removeAttribute('href');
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
    reference = ref.reference;
    positionButton.hidden = false;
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
  const token = generation;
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

positionButton.addEventListener('click', async () => {
  if (!reference || positionButton.disabled) return;
  const token = generation;
  positionButton.disabled = true;
  positionStatus.textContent = 'Reading Bitcoin block data…';
  txLink.hidden = true;
  txLink.removeAttribute('href');
  try {
    const result = await inspectBitmapPosition(reference);
    if (token !== generation) return;
    if (result.blockHash) blockLink.href = 'https://mempool.space/block/' + result.blockHash;
    const count = result.transactionCount;
    switch (result.status) {
      case 'parcel-root-matched':
        positionStatus.textContent = 'Parcel transaction matches the Merkle root reported by mempool.space. This does not verify a Bitmap claim or its owner.';
        txLink.href = 'https://mempool.space/tx/' + result.transactionId;
        txLink.hidden = false;
        break;
      case 'block-reported':
        positionStatus.textContent = 'mempool.space reports Bitcoin block ' + result.blockHeight +
          ' with ' + count + ' transaction(s). Bitmap claims are checked separately.';
        break;
      case 'out-of-range':
        positionStatus.textContent = 'This block has ' + count +
          ' transaction(s) per mempool.space. Parcel indices run from 0 to ' + (count - 1) + '.';
        break;
      case 'parcel-unverified':
        positionStatus.textContent = 'Block found, but the parcel proof could not be verified against the reported root.';
        break;
      default:
        positionStatus.textContent = 'Bitcoin data unavailable. Block and parcel status are unknown.';
    }
  } catch {
    if (token === generation) positionStatus.textContent = 'Bitcoin position unknown.';
  } finally {
    positionButton.disabled = false;
  }
});
