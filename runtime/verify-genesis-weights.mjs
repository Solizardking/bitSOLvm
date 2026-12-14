import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { verifyRecipeBytes } from '../web/mainnet-recipe.mjs';

export async function verifyWeights(path, model) {
  const st = await stat(path);
  if (!st.isFile() || st.size !== model.size) throw Error('Model size mismatch');
  const hash = createHash('sha256');
  let bytes = 0;
  for await (const chunk of createReadStream(path)) {
    bytes += chunk.length;
    if (bytes > model.size) throw Error('Model grew during read');
    hash.update(chunk);
  }
  const sha256 = hash.digest('hex');
  if (bytes !== model.size || sha256 !== model.sha256) throw Error('Model digest mismatch');
  return { bytes, sha256, status: 'byte-integrity-pass' };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.length !== 3) throw Error('Usage: node runtime/verify-genesis-weights.mjs LOCAL_GGUF');
  const recipe = await verifyRecipeBytes(await readFile(new URL('../web/api/v1/mainnet-recipe.json', import.meta.url)));
  const evidence = await verifyWeights(process.argv[2], recipe.model);
  console.log(JSON.stringify({ protocol: 'bitsolvm/weight-evidence/v1', model: recipe.model, evidence, limitations: ['Local byte integrity only', 'No license, Bitcoin consensus, inference or proof certification'] }, null, 2));
}
