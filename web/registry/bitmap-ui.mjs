import {parseBitmapReference} from './bitmap.mjs';

const form = document.querySelector('#bitmap-lookup');
const input = document.querySelector('#bitmap-reference');
const status = document.querySelector('#bitmap-result');
const blockLink = document.querySelector('#bitmap-block');

function clearResult() {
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
  } catch (err) {
    status.textContent = err.message;
  }
});
