import type {StoryNode,NovelMeta,ChapterMeta,NarrativeDraft} from '../types';
import {orderedChapters} from './publication';
import {chapterProse,outlineChapters,outlineIndex} from './canonicalMemory';

const belongs=(n:StoryNode,m:NovelMeta)=>m.outlineId?n.outlineId===m.outlineId:n.id.startsWith('ch-gen-');
export function nextChapterTarget(nodes:StoryNode[],meta:NovelMeta|null){
  const chapters=orderedChapters(nodes),last=chapters.at(-1);
  const planned=meta?outlineChapters(nodes,meta):[];
  const lastPlanned=planned.at(-1);
  const index=lastPlanned?(chapterProse(lastPlanned).trim()?outlineIndex(lastPlanned)+1:outlineIndex(lastPlanned)):0;
  // A completed outline is not a prohibition on writing further chapters.
  if(meta&&!meta.isComplete&&index>=0&&meta.plotInduk[index]){
    const replace=lastPlanned&&outlineIndex(lastPlanned)===index&&!chapterProse(lastPlanned).trim()?lastPlanned:undefined;
    return {chapter:meta.plotInduk[index],index,replace,freeform:false,prior:planned.filter(n=>outlineIndex(n)<index&&chapterProse(n).trim()),outlineId:meta.outlineId};
  }
  const replace=last&&!chapterProse(last).trim()?last:undefined;
  const number=replace?Number(replace.title.match(/^(?:Bab|Chapter)\s*(\d+)/i)?.[1])||chapters.length:Math.max(chapters.length,...chapters.map(n=>Number(n.title.match(/^(?:Bab|Chapter)\s*(\d+)/i)?.[1])||0))+1;
  const chapter:ChapterMeta={title:replace?.title||'Bab '+number,chapter_type:'Action/Scene',story_beat:'Continue the existing story with new events in a distinct chapter. Do not retell the previous chapter.',goal:'Advance the plot and character development naturally.',ending:'End at a natural scene or chapter boundary, without a forced resolution.'};
  return {chapter,index:Math.max(0,number-1),replace,freeform:true,prior:chapters.filter(n=>n.id!==replace?.id&&chapterProse(n).trim()),outlineId:undefined};
}

// Approval is a local operation. The only overwrite permitted is an empty, matching placeholder.
export function applyApprovedDraft(nodes:StoryNode[],meta:NovelMeta,draft:NarrativeDraft){
  const placeholder=draft.replaceId?nodes.find(n=>n.id===draft.replaceId&&n.type==='chapter'):undefined;
  const canFill=!!placeholder&&!chapterProse(placeholder).trim();
  const matchingPlan=!draft.freeform&&!!meta.plotInduk[draft.outlineIndex]&&
    (draft.outlineId===undefined||draft.outlineId===meta.outlineId)&&
    meta.plotInduk[draft.outlineIndex].title===draft.title;
  const occupied=matchingPlan&&nodes.some(n=>n.type==='chapter'&&belongs(n,meta)&&outlineIndex(n)===draft.outlineIndex&&n.id!==(canFill?placeholder?.id:undefined));
  const attach=matchingPlan&&!occupied;
  const alternate=!!occupied||!!placeholder&&!canFill||(!draft.freeform&&!matchingPlan);
  const usePlaceholder=canFill&&!occupied&&(draft.freeform||matchingPlan);
  const id=usePlaceholder?placeholder!.id:attach?'ch-gen-'+crypto.randomUUID()+'-'+draft.outlineIndex:'ch-'+crypto.randomUUID();
  const title=alternate?draft.title+' — Draf tambahan':draft.title;
  const chapter:StoryNode={
    ...(usePlaceholder?placeholder:{}),id,title,type:'chapter',
    parentId:usePlaceholder?placeholder!.parentId:null,
    outlineId:attach?meta.outlineId:undefined,outlineIndex:attach?draft.outlineIndex:undefined,
    quality:draft.quality
  };
  return {chapter,usePlaceholder,attach,alternate};
}
