import type { StoryNode, NovelMeta } from '../types';
import { plainText } from './project';
import { orderedChapters } from './publication';

const stop=new Set('yang dan di ke dari untuk dengan itu ini atau pada ada dalam adalah karena tidak saat akan sudah pun dia mereka aku kamu the a an and or in on to of for with as is was were it he she they'.split(' '));
export function storyTerms(value:string):Set<string>{
  return new Set((value.toLowerCase().normalize('NFKC').match(/[\p{L}\p{N}]+/gu)||[]).filter(t=>t.length>=3&&!stop.has(t)).slice(0,500));
}
export function buildStoryMemory(nodes:StoryNode[],meta:NovelMeta|null,query:string,activeId?:string,budget=18000):string{
  const chapters=orderedChapters(nodes);
  const i=activeId?chapters.findIndex(n=>n.id===activeId):-1;
  const prior=i>=0?chapters.slice(0,i):chapters;
  const terms=storyTerms(query);
  const ranked=prior.map((n,index)=>{
    const summary=meta?.chapterSummaries?.[n.id]||'';
    const text=plainText(n.content||'');
    const excerpt=summary||((text.length>1800?text.slice(0,800)+' … '+text.slice(-1000):text));
    const source=[n.title,excerpt,n.scene?.event,n.scene?.pov,n.scene?.location].filter(Boolean).join(' ');
    const found=storyTerms(source);
    const overlap=[...terms].filter(t=>found.has(t)).length;
    return {n,index,excerpt,score:overlap*4+((index+1)/Math.max(1,prior.length))*3};
  });
  const recent=ranked.slice(-3);
  const selected=new Map(recent.map(x=>[x.n.id,x]));
  for(const x of [...ranked].sort((a,b)=>b.score-a.score)) {if(selected.size>=14)break;if(x.score>3||selected.size<5)selected.set(x.n.id,x);}
  const lines=[...selected.values()].sort((a,b)=>a.index-b.index).map(x=>'[Bab '+(x.index+1)+' | '+x.n.title+'] '+x.excerpt.slice(0,1500)+(x.n.scene?' | Timeline: '+JSON.stringify(x.n.scene).slice(0,600):''));
  const header='Memori lokal terpilih ('+selected.size+'/'+prior.length+' bab). Cuplikan bukan bukti lengkap; jangan mengarang detail yang hilang.\n';
  let result=header;
  // Preserve recent chapters first when budget is exhausted; retain chronological order.
  for(const line of lines.reverse()){if(result.length+line.length+1>budget)continue;result=header+line+'\n'+result.slice(header.length);}
  return result;
}
