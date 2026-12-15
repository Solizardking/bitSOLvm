import {test} from 'node:test';
import assert from 'node:assert/strict';
import {genesisAccountVector,matchGenesisAccount} from './registry-genesis-layout.mjs';
test('candidate account layout is exact at all specified offsets',()=>{
  const b=genesisAccountVector(254);
  assert.equal(b.length,128);assert.equal(b.toString('hex'),
    '424d524d4f444c3101fe010098010000'+
    '2f3ce199b5c8e2f997cd77d8a28774d7c05fcaadaa9ebb1ce7653ccd68cc0fad00000000'+
    '30d27aa99db059facb40e7f91e01b2ec7db3b1a97302c080a8b3380cf1a428de'+
    '99f71158acc10aa5ada8b6fd66773a93703c901d9fdda92436ec9e20c3bda7ba'+
    '0063bbfb0000000000000000');
  assert.ok(matchGenesisAccount(b,254));
});
test('wrong bytes at any offset, extra length, and wrong bump fail closed',()=>{
  const b=genesisAccountVector(254);
  for(let i=0;i<b.length;i++){const x=Buffer.from(b);x[i]^=1;assert.equal(matchGenesisAccount(x,254),false);}
  assert.equal(matchGenesisAccount(Buffer.concat([b,Buffer.alloc(1)]),254),false);
  assert.equal(matchGenesisAccount(b,255),false);
  assert.throws(()=>genesisAccountVector(256),/Invalid/);
});
