// Canonical BitSOLvm reference syntax, not a claim validator.
const DECIMAL = '(0|[1-9][0-9]{0,15})';
const REFERENCE = new RegExp('^(?:' + DECIMAL + '\\.)?' + DECIMAL + '\\.bitmap$');

export function parseBitmapReference(input) {
  if (typeof input !== 'string' || input.length > 40) {
    throw new TypeError('Enter a Bitcoin Bitmap district or parcel.');
  }
  const match = REFERENCE.exec(input);
  if (!match || match[0] !== input) {
    throw new TypeError('Use a canonical reference such as 404.bitmap or 0.404.bitmap.');
  }
  const blockHeight = Number(match[2]);
  const transactionIndex = match[1] === undefined ? null : Number(match[1]);
  if (!Number.isSafeInteger(blockHeight) ||
      (transactionIndex !== null && !Number.isSafeInteger(transactionIndex))) {
    throw new RangeError('Bitmap coordinates exceed the supported integer range.');
  }
  return Object.freeze({
    network: 'bitcoin-mainnet',
    reference: input,
    kind: transactionIndex === null ? 'district' : 'parcel',
    blockHeight,
    transactionIndex,
  });
}
