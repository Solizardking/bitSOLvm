import {readHauhauReveal} from './hauhau.mjs';
import {readLiveReveal} from '../mainnet-recipe.mjs';
const list=document.querySelector('#models'),search=document.querySelector('#search');
const el=(tag,txt)=>Object.assign(document.createElement(tag),{textContent:txt});
function link(href,label){return Object.assign(el('a',label),{href,rel:'noopener noreferrer'});}
try{
  const r=await fetch('../api/v1/model-registry.json');
  if(!r.ok)throw Error();
  const {models}=await r.json();
  function draw(){
    const q=search.value.trim().toLowerCase();
    const matches=models.filter(m=>[m.label,m.id,m.modelId,m.source.repo,m.bitcoin.inscriptionId].some(x=>x?.toLowerCase().includes(q)));
    list.replaceChildren();
    if(!matches.length)list.append(el('p','No matching models.'));
    for(const m of matches){
      const card=el('article',''), status=el('p','Bitcoin readback not checked in this session.'),button=el('button','Check Bitcoin reveal');
      const btc=m.bitcoin;
      card.append(el('h2',m.label),el('p',m.identity+(m.modelId?': '+m.modelId:'')),
        el('p','Bitcoin: '+btc.recordKind+' · '+btc.inscriptionId),
        el('p','Solana: not registered · Weights: off-chain, metadata pin only'),
        link('https://huggingface.co/'+m.source.repo+'/blob/'+m.source.revision+'/'+encodeURIComponent(m.source.file),'Pinned source'),el('span',' · '),
        link('https://ordinals.com/inscription/'+btc.inscriptionId,'Ordinals explorer'),el('br',''),button,status);
      status.setAttribute('role','status');
      button.addEventListener('click',async()=>{
        status.textContent='Reading Bitcoin witness…';button.disabled=true;
        try{
          const x=await(m.id==='hauhau-qwen36'?readHauhauReveal():readLiveReveal());
          const chain=x.state==='confirmed'?'explorer reports block '+x.blockHeight:'unconfirmed';
          status.textContent='Pinned witness matched · '+chain+(m.id==='hauhau-qwen36'?' · no envelope metaprotocol tag':'');
        }catch{status.textContent='Readback unavailable or mismatched. Confirmation unknown.';}
        finally{button.disabled=false;}
      });
      list.append(card);
    }
  }
  search.addEventListener('input',draw);draw();
}catch{list.textContent='Catalog unavailable.';}
