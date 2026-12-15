import type { ChapterMeta, NovelMeta, StoryNode } from '../types';
import { chapterProse, outlineChapters, outlineIndex } from './canonicalMemory';
import { escapeHTML } from './project';

export function numberedOutline(plot:ChapterMeta[]):ChapterMeta[] {
  return plot.map((entry,i)=>{
    const title=entry.title.trim().replace(/^(?:(?:Bab|Chapter)\s*\d+\s*[:.\-–—]?\s*)+/i,'').trim();
    return {...entry,title:'Bab '+(i+1)+(title?': '+title:'')};
  });
}
function withTitle(node:StoryNode,title:string):StoryNode {
  if(node.title===title)return node;
  const doc=new DOMParser().parseFromString(node.content||'','text/html');
  const heading=doc.body.firstElementChild;
  // Rename a generated heading only if it exactly matches the previous title.
  if(heading&&/^H[1-6]$/.test(heading.tagName)&&heading.textContent?.trim()===node.title.trim()){
    heading.textContent=title;
    return {...node,title,content:doc.body.innerHTML};
  }
  return {...node,title};
}
export function filledOutlineCount(nodes:StoryNode[],meta:NovelMeta):number {
  return new Set(outlineChapters(nodes,meta).filter(n=>outlineIndex(n)>=0&&outlineIndex(n)<meta.plotInduk.length&&chapterProse(n).trim()).map(outlineIndex)).size;
}
/** Reconcile the plan with physical chapters. Idempotent; never discard authored prose. */
export function materializeOutline(nodes:StoryNode[],meta:NovelMeta,prior:NovelMeta=meta,rename=false) {
  const linked=outlineChapters(nodes,prior);
  const ids=new Set(linked.map(n=>n.id));
  const byIndex=new Map<number,StoryNode>();
  for(const n of linked){
    const i=outlineIndex(n),old=byIndex.get(i);
    if(!old||(!chapterProse(old).trim()&&chapterProse(n).trim()))byIndex.set(i,n);
  }
  const chosen=new Set<string>();
  const planned=meta.plotInduk.map((p,i):StoryNode=>{
    const old=byIndex.get(i);
    if(old){chosen.add(old.id);const next={...old,outlineId:meta.outlineId,outlineIndex:i};return rename?withTitle(next,p.title):next;}
    return {id:'ch-gen-'+crypto.randomUUID()+'-'+i,title:p.title,type:'chapter',parentId:null,outlineId:meta.outlineId,outlineIndex:i,content:'<h2>'+escapeHTML(p.title)+'</h2><p></p>'};
  });
  // Keep duplicate/surplus legacy chapters as independent chapters; never erase their text.
  const replacements=new Map(planned.map(n=>[n.id,n]));
  const result=nodes.map(n=>{
    const same=replacements.get(n.id);
    if(same)return same;
    if(ids.has(n.id)&&!chosen.has(n.id))return {...n,outlineId:undefined,outlineIndex:-1};
    return n;
  });
  const existing=new Set(nodes.map(n=>n.id));
  result.push(...planned.filter(n=>!existing.has(n.id)));
  return {nodes:result,planned,changed:JSON.stringify(result)!==JSON.stringify(nodes)};
}
