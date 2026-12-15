import { get, set } from 'idb-keyval';

export interface StoryRules {
  genre:string; audience:string; language:string; pov:string; tense:string;
  wordsPerChapter:number; styleSample:string; rules:string;
}
export interface StoryThread {id:string;title:string;setup:string;payoff:string;status:'open'|'resolved'}
export interface StoryBible {rules:StoryRules;threads:StoryThread[]}
export const BIBLE_KEY='fictify-story-bible';
export function normalizeBible(value:unknown):StoryBible {
  const v=value && typeof value==='object'?value as Partial<StoryBible>:{};
  const r=v.rules && typeof v.rules==='object'?v.rules:{} as Partial<StoryRules>;
  const field=(x:unknown,n=2000)=>typeof x==='string'?x.slice(0,n):'';
  const count=Number(r.wordsPerChapter);
  return {rules:{genre:field(r.genre,200),audience:field(r.audience,200),language:field(r.language,100),pov:field(r.pov,200),tense:field(r.tense,200),wordsPerChapter:Number.isFinite(count)?Math.min(5000,Math.max(300,Math.round(count))):1500,styleSample:field(r.styleSample,6000),rules:field(r.rules,5000)},threads:Array.isArray(v.threads)?v.threads.filter(x=>x&&typeof x.id==='string'&&typeof x.title==='string').slice(0,200).map(x=>({id:x.id,title:field(x.title,200),setup:field(x.setup),payoff:field(x.payoff),status:x.status==='resolved'?'resolved':'open'})):[]};
}
export async function getStoryBible(){return normalizeBible(await get(BIBLE_KEY));}
export async function saveStoryBible(value:StoryBible){await set(BIBLE_KEY,normalizeBible(value));}
export async function writingBrief(){
  const bible=await getStoryBible();
  const r=bible.rules;
  return JSON.stringify({genre:r.genre,audience:r.audience,language:r.language,pov:r.pov,tense:r.tense,targetWords:r.wordsPerChapter,customRules:r.rules,styleReference:r.styleSample.slice(0,5000),unresolvedThreads:bible.threads.filter(t=>t.status==='open').map(t=>({title:t.title,setup:t.setup,payoff:t.payoff})).slice(0,40)}).slice(0,18000);
}
