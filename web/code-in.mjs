export const CODE_IN = Object.freeze({
  signature: '29pN9wNnhhXDnpr6qUtzwZxHd7zKwgsewzsiwN76xxayYeTaCArtK3YS8KCRnWLxZizCEs66i6XgSr3XU858r39Q',
  bytes: 1059962,
  sha256: 'e089ad92ba36837a0d31433e555c8f45fe601ab5c221d4f607ded32d9f7a4349',
});

export async function checkTokenizer(file) {
  if (!file || file.size !== CODE_IN.bytes) return 'size-mismatch';
  const bytes = await file.arrayBuffer();
  if (bytes.byteLength !== CODE_IN.bytes) return 'size-mismatch';
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const hex = Array.from(digest, x => x.toString(16).padStart(2, '0')).join('');
  return hex === CODE_IN.sha256 ? 'match' : 'hash-mismatch';
}
