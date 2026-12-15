import {checkTokenizer} from './code-in.mjs';

const file = document.querySelector('#code-in-file');
const result = document.querySelector('#code-in-result');
const form = document.querySelector('#code-in-form');
let selection = 0;
file.addEventListener('change', () => {
  selection++;
  result.textContent = 'Ready to check. No file has been uploaded.';
  result.dataset.state = 'ready';
});
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const current = ++selection;
  result.dataset.state = 'ready';
  result.textContent = 'Checking bytes in this browser…';
  try {
    const verdict = await checkTokenizer(file.files[0]);
    if (current !== selection) return;
    result.dataset.state = verdict === 'match' ? 'pass' : 'fail';
    result.textContent = {
      match: 'SHA-256 matches the pinned tokenizer. Byte integrity only; source and inference were not checked.',
      'size-mismatch': 'Size mismatch. Expected the 1,059,962-byte tokenizer.',
      'hash-mismatch': 'SHA-256 mismatch. This is not the pinned tokenizer.',
    }[verdict];
  } catch {
    if (current !== selection) return;
    result.textContent = 'The browser could not hash this file. No verification result.';
    result.dataset.state = 'fail';
  }
});
