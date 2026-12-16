import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseBitmapReference} from './registry/bitmap.mjs';

test('canonical districts and zero-based parcels', () => {
  assert.deepEqual(parseBitmapReference('404.bitmap'), {
    network: 'bitcoin-mainnet', reference: '404.bitmap', kind: 'district',
    blockHeight: 404, transactionIndex: null,
  });
  assert.deepEqual(parseBitmapReference('0.404.bitmap'), {
    network: 'bitcoin-mainnet', reference: '0.404.bitmap', kind: 'parcel',
    blockHeight: 404, transactionIndex: 0,
  });
  assert.equal(parseBitmapReference('0.bitmap').blockHeight, 0);
});

test('rejects ambiguous or unsafe coordinates and suffixes', () => {
  for (const input of [null, 404, '0404.bitmap', '00.404.bitmap', '0.0404.bitmap',
    '-1.bitmap', '0.1.2.bitmap', '404.BITMAP', '404.bitmap\n', '４０４.bitmap',
    '404.bitmap/anything', 'https://example.com/404.bitmap', '9007199254740992.bitmap',
    '9007199254740992.404.bitmap', '1'.repeat(80) + '.bitmap']) {
    assert.throws(() => parseBitmapReference(input), undefined, String(input));
  }
});

test('inspector renders district and parcel, then clears an invalid result', async () => {
  const node = () => ({
    value:'', textContent:'', hidden:true, listeners:{},
    addEventListener(type, fn) { this.listeners[type] = fn; },
    removeAttribute(key) { delete this[key]; },
  });
  const form = node(), input = node(), status = node(), link = node();
  const nodes = {
    '#bitmap-check-claim':node(), '#bitmap-claim-result':node(), '#bitmap-inscription':node(),
    '#bitmap-lookup':form, '#bitmap-reference':input, '#bitmap-result':status, '#bitmap-block':link,
  };
  globalThis.document = {querySelector: key => nodes[key]};
  try {
    await import('./registry/bitmap-ui.mjs');
    input.value = '404.bitmap';
    let prevented = false;
    const submit = () => form.listeners.submit({preventDefault() { prevented = true; }});
    submit();
    assert.ok(prevented);
    assert.match(status.textContent, /District .* block 404.*not verified/);
    assert.equal(link.href, 'https://mempool.space/block/404');
    input.listeners.input();
    assert.ok(link.hidden);
    input.value = '0.404.bitmap';
    submit();
    assert.match(status.textContent, /Parcel .* transaction index 0/);
    input.value = '0404.bitmap';
    submit();
    assert.match(status.textContent, /canonical reference/);
    assert.ok(link.hidden);
    assert.equal(link.href, undefined);
  } finally {
    delete globalThis.document;
  }
});
