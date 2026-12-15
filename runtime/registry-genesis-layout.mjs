// Unsigned byte-vector reference for the proposed Pinocchio rehearsal.
// Not a Solana address derivation, transaction builder, or Bitcoin verifier.
const recipeId = '30d27aa99db059facb40e7f91e01b2ec7db3b1a97302c080a8b3380cf1a428de';
const reveal = '2f3ce199b5c8e2f997cd77d8a28774d7c05fcaadaa9ebb1ce7653ccd68cc0fad';
const gguf = '99f71158acc10aa5ada8b6fd66773a93703c901d9fdda92436ec9e20c3bda7ba';

export function genesisAccountVector(bump) {
  if (!Number.isInteger(bump) || bump < 0 || bump > 255) throw Error('Invalid bump byte');
  const data = Buffer.alloc(128);
  data.write('BMRMODL1',0,'ascii');
  data.set([1,bump,1],8);
  data.writeUInt32LE(408,12);
  data.set(Buffer.from(reveal,'hex'),16);
  data.set(Buffer.from(recipeId,'hex'),52);
  data.set(Buffer.from(gguf,'hex'),84);
  data.writeBigUInt64LE(4223361792n,116);
  return data;
}
export function matchGenesisAccount(data, trustedBump) {
  // The caller must derive the canonical bump and independently verify the
  // account owner and cluster; matching bytes alone establishes none of these.
  return data instanceof Uint8Array && Buffer.from(data).equals(genesisAccountVector(trustedBump));
}
