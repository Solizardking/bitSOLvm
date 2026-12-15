import {equal} from 'node:assert/strict';
import {test} from 'node:test';
import {checkTokenizer, CODE_IN} from './code-in.mjs';

test('wrong size fails before reading bytes', async () => {
  equal(await checkTokenizer({size: 5, arrayBuffer() {throw new Error('must not read');}}), 'size-mismatch');
});
test('correct size with wrong digest fails', async () => {
  equal(await checkTokenizer(new Blob([new Uint8Array(CODE_IN.bytes)])), 'hash-mismatch');
});
test('passing result requires the pinned SHA-256', async (t) => {
  const pin = Uint8Array.from(CODE_IN.sha256.match(/../g), byte => parseInt(byte, 16));
  t.mock.method(crypto.subtle, 'digest', async (algo, array) => {
    equal(algo, 'SHA-256');
    equal(array.byteLength, CODE_IN.bytes);
    return pin.buffer;
  });
  equal(await checkTokenizer(new Blob([new Uint8Array(CODE_IN.bytes)])), 'match');
});
