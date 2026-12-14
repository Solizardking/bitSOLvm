import {readFile} from 'node:fs/promises';
import {INSCRIPTION_ID, RECIPE_BYTES, RECIPE_SHA256, readLiveReveal, verifyRecipeBytes} from '../web/mainnet-recipe.mjs';

// Render serves web/ unchanged. Run this offline check in CI to verify the exact
// public API bytes, without a build dependency on a third-party Bitcoin service.
const bytes = await readFile(new URL('../web/api/v1/mainnet-recipe.json', import.meta.url));
const recipe = await verifyRecipeBytes(bytes);
const receipt = {
  inscriptionId:INSCRIPTION_ID, network:'bitcoin-mainnet', bytes:RECIPE_BYTES,
  sha256:RECIPE_SHA256, recipe
};
if (process.argv.includes('--live')) receipt.reveal = await readLiveReveal();
console.log(JSON.stringify(receipt, null, 2));
