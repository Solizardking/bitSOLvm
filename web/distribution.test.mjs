import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

// Pinned snapshot of the live ONCHAIN AI MAGNETS catalog, fetched from
// https://bitsoltorrent.fly.dev/api/catalog on 2026-12-17. These tests pin
// the snapshot's shape and its cross-consistency with the mainnet recipe;
// they do not rehash any weights.
const root = new URL('./api/v1/', import.meta.url);
const doc = JSON.parse(await readFile(new URL('distribution.json', root), 'utf8'));
const recipe = JSON.parse(await readFile(new URL('mainnet-recipe.json', root), 'utf8'));

const PROVER_Q4_BTIH = 'fa98ff5b2550569881e68264f41dd3bf5678fa9f';
const STORIES_SHA256 = '047bf46455a544931cff6fef14d7910154c56afbc23ab1c5e56a72e69912c04b';
const sha256 = /^[0-9a-f]{64}$/;
const btih = /^[0-9a-f]{40}$/;
const revision = /^[0-9a-f]{40}$/;

test('catalog snapshot pins four models with well-formed identities', () => {
  assert.equal(doc.schema, 'bitsolvm/distribution-catalog/v1');
  assert.equal(doc.models.length, 4);
  assert.equal(new Set(doc.models.map(m => m.btih)).size, 4);
  for (const m of doc.models) {
    assert.match(m.sha256, sha256);
    assert.match(m.btih, btih);
    assert.match(m.btmh, sha256);
    assert.ok(Number.isSafeInteger(m.bytes) && m.bytes > 0);
    assert.ok('license' in m);
    assert.equal(m.source.kind, 'huggingface');
    assert.match(m.source.revision, revision);
    assert.equal(m.source.file, m.name);
    // Hybrid v1+v2 magnet: both infohashes and the file name ride along.
    assert.ok(m.magnet.startsWith('magnet:?xt=urn:btih:' + m.btih));
    assert.ok(m.magnet.includes('&xt=urn:btmh:1220' + m.btmh));
    assert.ok(m.magnet.includes('&dn=' + m.name));
    assert.ok(m.magnet.includes('&ws=' + encodeURIComponent('https://huggingface.co/' +
      m.source.repo + '/resolve/' + m.source.revision + '/' + m.name)));
  }
});

test('recipe model is the catalog prover Q4 entry, byte for byte', () => {
  const q4 = doc.models.find(m => m.btih === PROVER_Q4_BTIH);
  assert.ok(q4);
  assert.equal(q4.name, recipe.model.file);
  assert.equal(q4.bytes, recipe.model.size);
  assert.equal(q4.sha256, recipe.model.sha256);
  assert.equal(q4.source.repo, recipe.model.repo);
  assert.equal(q4.source.revision, recipe.model.revision);
});

test('stories260K entry carries the DHT-proved file hash', () => {
  const stories = doc.models.find(m => m.name === 'stories260K.gguf');
  assert.ok(stories);
  assert.equal(stories.sha256, STORIES_SHA256);
  assert.equal(stories.bytes, 1_185_376);
  assert.equal(stories.license, null);
});

test('distribution section in HTML pins the same catalog and links', async () => {
  const page = await readFile(new URL('./index.html', import.meta.url), 'utf-8');
  assert.ok(page.includes('id="distribution"'));
  for (const m of doc.models) {
    assert.ok(page.includes(m.btih), m.name + ' btih on page');
    assert.ok(page.includes(m.sha256), m.name + ' sha256 on page');
  }
  assert.ok(page.includes('href="https://magnets.lean.trading/#catalog"'));
  assert.ok(page.includes('href="https://bitsoltorrent.fly.dev"'));
  assert.ok(page.includes('href="api/v1/distribution.json"'));
  // The recipe section cross-links to the distribution section.
  const recipeSection = page.slice(page.indexOf('id="mainnet-recipe"'), page.indexOf('id="distribution"'));
  assert.ok(recipeSection.includes('href="#distribution"'));
  assert.ok(recipeSection.includes(PROVER_Q4_BTIH));
});
