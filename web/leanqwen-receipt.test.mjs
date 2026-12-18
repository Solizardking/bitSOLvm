import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

// Canonical LeanQwen model receipt (clawd.model-receipt.v1). The devnet
// release checks behind it: the signature finalized at slot 534292593 with
// no error, the registry account is owned by the registry program, and the
// stored account data contains the exact artifact SHA-256 pinned here.
// These tests pin the record and the page's rendering of it; they make no
// mainnet, Bitcoin, torrent, inference, or proof claim.
const root = new URL('./api/v1/', import.meta.url);
const doc = JSON.parse(await readFile(new URL('leanqwen-receipt.json', root), 'utf8'));

const SHA256 = '388aff93c61b420f914bcb492a4d8247611d5d3a898bd85889dbea9dc50771f4';
const REVISION = '4e82093a144f7068711e53336a5a1139f2f6151c';
const FILE = 'clawd-leanqwen-1.5b.Q4_K_M.gguf';
const PROGRAM = 'pxSmUiBpZa6X3sERm8wuseG7F8zEB5j8TcLbmRZweuM';
const ACCOUNT = '8a3V93JAbYLBQHs3HTZfGWmNwzYasMTuZYFKipb7nFBt';
const SIGNATURE = '2aMqadRAigBteZHxsxQwpLcRAhNpgJMj5kg73HKLJvma3bT9XHkoa7Upk7xiqbVv9vwP57hR4GL17qdEWCXFHCmb';
const TX_URL = 'https://explorer.solana.com/tx/' + SIGNATURE + '?cluster=devnet';
const ACCOUNT_URL = 'https://explorer.solana.com/address/' + ACCOUNT + '?cluster=devnet';
const DOWNLOAD_URL = 'https://huggingface.co/SolanaOS/CLAWD-LeanQwen-1.5B-GGUF/resolve/' + REVISION + '/' + FILE;
// The Lean Prover 7B recipe's inscription: it anchors the 7B, never LeanQwen.
const RECIPE_INSCRIPTION = '2f3ce199b5c8e2f997cd77d8a28774d7c05fcaadaa9ebb1ce7653ccd68cc0fadi0';
const sha256 = /^[0-9a-f]{64}$/;
const revision = /^[0-9a-f]{40}$/;

test('receipt pins the LeanQwen artifact identity', () => {
  assert.equal(doc.schema, 'clawd.model-receipt.v1');
  assert.equal(doc.model.name, 'CLAWD LeanQwen 1.5B');
  assert.equal(doc.artifact.file, FILE);
  assert.equal(doc.artifact.bytes, 986_047_936);
  assert.equal(doc.artifact.sha256, SHA256);
  assert.match(doc.artifact.sha256, sha256);
  assert.equal(doc.artifact.source.kind, 'huggingface');
  assert.equal(doc.artifact.source.repo, 'SolanaOS/CLAWD-LeanQwen-1.5B-GGUF');
  assert.equal(doc.artifact.source.revision, REVISION);
  assert.match(doc.artifact.source.revision, revision);
  assert.equal(doc.artifact.source.file, FILE);
  // The license is the model card's declaration, labeled as such.
  assert.equal(doc.artifact.license.id, 'Apache-2.0');
  assert.equal(doc.artifact.license.source, 'declared on the model card');
});

test('download is the pinned-revision resolve URL, never a mutable branch', () => {
  assert.equal(doc.artifact.source.download, DOWNLOAD_URL);
  assert.ok(!DOWNLOAD_URL.includes('/resolve/main/'));
  assert.ok(!DOWNLOAD_URL.includes('/blob/main/'));
});

test('solana evidence is devnet, finalized, and pinned', () => {
  const s = doc.solana;
  assert.equal(s.cluster, 'devnet');
  assert.equal(s.status, 'finalized');
  assert.equal(s.slot, 534_292_593);
  assert.equal(s.program, PROGRAM);
  assert.equal(s.instruction, 'register_model_v2');
  assert.equal(s.account, ACCOUNT);
  assert.equal(s.signature, SIGNATURE);
  assert.equal(s.transactionUrl, TX_URL);
  assert.equal(s.accountUrl, ACCOUNT_URL);
  assert.ok(s.transactionUrl.endsWith('?cluster=devnet'));
  assert.ok(s.accountUrl.endsWith('?cluster=devnet'));
});

test('statuses stay separate; unverified stays unverified', () => {
  assert.equal(doc.statuses.artifactBytes, 'sha256-matched');
  assert.equal(doc.statuses.solanaRegistry, 'finalized-devnet');
  assert.equal(doc.statuses.bitcoinAnchor, 'pending');
  assert.equal(doc.statuses.torrent, 'not-verified');
  assert.equal(doc.statuses.hostedInference, 'not-verified');
  assert.equal(doc.statuses.proofVerification, 'not-certified');
  assert.equal(doc.bitcoin.status, 'unsigned-payload-only');
  assert.equal(doc.bitcoin.inscription, null);
});

test('page renders the receipt with devnet links and separate statuses', async () => {
  const page = await readFile(new URL('./index.html', import.meta.url), 'utf8');
  const section = page.slice(page.indexOf('id="leanqwen-receipt"'), page.indexOf('id="code-in"'));
  assert.ok(section.length > 0);
  assert.ok(section.includes(SHA256));
  assert.ok(section.includes(ACCOUNT));
  assert.ok(section.includes(PROGRAM));
  assert.ok(section.includes(DOWNLOAD_URL));
  assert.ok(section.includes(TX_URL));
  assert.ok(section.includes(ACCOUNT_URL));
  assert.ok(section.includes('href="api/v1/leanqwen-receipt.json"'));
  // The three headline statuses, verbatim and separate.
  assert.ok(section.includes('Artifact bytes: SHA-256 matched the pinned GGUF.'));
  assert.ok(section.includes('Solana registry: Finalized on devnet.'));
  assert.ok(section.includes('Bitcoin anchor: Pending.'));
  // Explicit devnet-not-mainnet labeling.
  assert.ok(section.includes('SOLANA DEVNET'));
  assert.ok(/not mainnet/i.test(section));
});

test('receipt section makes no mainnet or Bitcoin-verified claim', async () => {
  const page = await readFile(new URL('./index.html', import.meta.url), 'utf8');
  const section = page.slice(page.indexOf('id="leanqwen-receipt"'), page.indexOf('id="code-in"'));
  assert.ok(!section.includes('?cluster=mainnet'));
  assert.ok(!section.includes('BITCOIN MAINNET'));
  assert.ok(!/bitcoin anchor:\s*(verified|anchored|complete)/i.test(section));
  // The 7B recipe's inscription must not leak into this model's evidence.
  assert.ok(!section.includes(RECIPE_INSCRIPTION));
  assert.ok(!section.includes('/resolve/main/'));
});
