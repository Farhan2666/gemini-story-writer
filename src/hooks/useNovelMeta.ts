import { escapeHTML,activeWorkspaceId } from '../utils/project';
import { digest,chapterProse,outlineIndex,outlineChapters,extractMemory,validRecord,reconstructLore,canonContext } from '../utils/canonicalMemory';
import { runNarrative } from '../utils/narrativeEngine';
import { numberedOutline, materializeOutline, filledOutlineCount } from '../utils/outlineChapters';
import { getAISettings } from '../utils/ai';
import { getStoryBible,writingBrief } from '../utils/storyBible';
import { buildStoryMemory } from '../utils/storyMemory';
import { useState, useCallback, useRef } from 'react';
import type { NovelMeta, ChapterMeta, StoryNode, NarrativeMode,NarrativeDraft,ChapterMemoryRecord } from '../types';
import {
  buildCharacterContext,buildWorldContext,WRITING_STYLE_PROMPTS,emptyLoreState,
} from '../utils/novelGenerator';
import type { WritingStyle } from '../utils/novelGenerator';
import { getNovelMeta as getMetaFromDB, setNovelMeta as persistMeta, persistManuscript,getNodes } from '../utils/storage';
import type { Editor } from '@tiptap/react';

type SetNodes=React.Dispatch<React.SetStateAction<StoryNode[]>>;
type ChapterAction=(editor:Editor|null,nodes:StoryNode[],activeId:string,setNodes:SetNodes,setActiveId:(id:string)=>void,showToast:(message:string)=>void)=>Promise<void>;
// HTML entities may be serialized differently by TipTap after reloading. Compare the same DOM representation.
const canonicalHTML=(html:string)=>new DOMParser().parseFromString(html,'text/html').body.innerHTML;
const sourceNodes=(nodes:StoryNode[])=>nodes.map(n=>({id:n.id,parentId:n.parentId,type:n.type,title:n.title,content:canonicalHTML(n.content||''),outlineId:n.outlineId,outlineIndex:n.outlineIndex,scene:n.scene}));
async function sourceFingerprint(nodes:StoryNode[],meta:NovelMeta){
  const [brief,characters,world]=await Promise.all([getStoryBible(),buildCharacterContext(),buildWorldContext()]);
  return digest(JSON.stringify({workspace:activeWorkspaceId(),nodes:sourceNodes(nodes),outlineId:meta.outlineId,plot:meta.plotInduk,premise:meta.premise,target:meta.targetBabCount,complete:meta.isComplete,brief,characters,world}));
}
interface UseNovelMetaReturn {
  stage:string;
  error:string;
  cancelGeneration:()=>void;
  discardDraft:()=>Promise<void>;
  acceptDraft:ChapterAction;
  novelMeta: NovelMeta | null;
  isGenerating: boolean;
  saveNovelMeta: (meta: NovelMeta | null) => void;
  markChapterEdited:(id:string)=>void;
  setNovelMeta: React.Dispatch<React.SetStateAction<NovelMeta | null>>;
  setIsGenerating: React.Dispatch<React.SetStateAction<boolean>>;
  loadNovelMeta: (nodes:StoryNode[],setNodes:SetNodes) => Promise<void>;
  handlePlotGenerated: (
    premise: string,
    plotInduk: ChapterMeta[],
    nodes: StoryNode[],
    editor: Editor | null,
    activeChapterId: string,
    setNodes: React.Dispatch<React.SetStateAction<StoryNode[]>>,
    setActiveChapterId: (id: string) => void,
    setActiveTab: (tab: 'world' | 'character' | 'chapter' | 'chat' | 'notes' | 'outliner' | 'cover' | 'cloud' | 'mindmap' | 'continuity' | 'bible') => void,
    showToast: (msg: string) => void,
  ) => void;
  generateNextChapter: (
    editor: Editor | null,
    nodes: StoryNode[],
    activeChapterId: string,
    setNodes: React.Dispatch<React.SetStateAction<StoryNode[]>>,
    setActiveChapterId: (id: string) => void,
    showToast: (msg: string) => void,
    writingStyle?: WritingStyle,
    mode?: NarrativeMode,
    previewFirst?: boolean,
  ) => Promise<void>;
  handleTamatkanCerita: () => void;
}

export function useNovelMeta(): UseNovelMetaReturn {
  const [novelMeta, setNovelMeta] = useState<NovelMeta | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const metaRef = useRef<NovelMeta | null>(null);
  const generationLock = useRef(false);
  const abortRef=useRef<AbortController|null>(null);
  const [stage,setStage]=useState('');
  const [error,setError]=useState('');
  const cancelGeneration=()=>abortRef.current?.abort();

  const updateMemoryState = useCallback((meta:NovelMeta|null) => {
    metaRef.current=meta;setNovelMeta(meta);
    try { if(meta)localStorage.setItem('fictify-novel-meta',JSON.stringify(meta));else localStorage.removeItem('fictify-novel-meta'); } catch { /* canonical IndexedDB */ }
  },[]);
  const saveNovelMeta = useCallback((meta:NovelMeta|null) => {
    updateMemoryState(meta);
    void persistMeta(meta).catch(()=>window.dispatchEvent(new Event('fictify-save-error')));
  },[updateMemoryState]);
  const markChapterEdited=useCallback((id:string)=>{
    const meta=metaRef.current;
    if(!meta||(!Object.prototype.hasOwnProperty.call(meta.chapterSummaries,id)&&!meta.memoryRecords?.[id]))return;
    const summaries={...meta.chapterSummaries};delete summaries[id];
    const records={...meta.memoryRecords};delete records[id];
    saveNovelMeta({...meta,chapterSummaries:summaries,memoryRecords:records,memoryStale:true});
  },[saveNovelMeta]);
  const loadNovelMeta = useCallback(async (nodes:StoryNode[],setNodes:SetNodes) => {
    try {
      const old=await getMetaFromDB();
      if(!old||!old.plotInduk.length){updateMemoryState(old);return;}
      // Upgrade old projects that only materialized the opening chapter, without another AI request.
      const meta={...old,outlineId:old.outlineId||crypto.randomUUID()};
      const restored=materializeOutline(nodes,meta,old);
      const count=filledOutlineCount(restored.nodes,meta);
      const next={...meta,generatedBabCount:count,isComplete:old.isComplete||count>=meta.plotInduk.length};
      if(restored.changed||next.outlineId!==old.outlineId||count!==old.generatedBabCount||next.isComplete!==old.isComplete){
        await persistManuscript(restored.nodes,next);setNodes(restored.nodes);
      }
      updateMemoryState(next);
    }catch{window.dispatchEvent(new Event('fictify-save-error'));}
  },[updateMemoryState]);

  const handlePlotGenerated = useCallback((
    premise: string,
    plotInduk: ChapterMeta[],
    nodes: StoryNode[],
    editor: Editor | null,
    activeChapterId: string,
    setNodes: React.Dispatch<React.SetStateAction<StoryNode[]>>,
    setActiveChapterId: (id: string) => void,
    setActiveTab: (tab: 'world' | 'character' | 'chapter' | 'chat' | 'notes' | 'outliner' | 'cover' | 'cloud' | 'mindmap' | 'continuity' | 'bible') => void,
    showToast: (msg: string) => void,
  ) => {
    if(!plotInduk.length||generationLock.current)return;
    const previous=metaRef.current;
    const numberedPlotInduk=numberedOutline(plotInduk);
    if(previous?.pendingDraft&&previous.pendingDraft.outlineIndex>=numberedPlotInduk.length){
      showToast('Simpan draf yang berada di luar kerangka baru terlebih dahulu agar draf tidak hilang.');return;
    }
    const outlineId=previous?.outlineId||crypto.randomUUID();
    const meta:NovelMeta={
      ...previous,
      outlineId,premise,targetBabCount:numberedPlotInduk.length,plotInduk:numberedPlotInduk,
      generatedBabCount:0,chapterSummaries:previous?.chapterSummaries||{},isComplete:false,
      loreState:previous?.loreState||emptyLoreState(),memoryRecords:previous?.memoryRecords||{},
      memoryStale:true,
    };
    if(meta.pendingDraft)meta.pendingDraft={...meta.pendingDraft,title:numberedPlotInduk[meta.pendingDraft.outlineIndex].title};
    const base=editor?nodes.map(n=>n.id===activeChapterId?{...n,content:editor.getHTML()}:n):nodes;
    // A truly empty default starter chapter can be replaced; all other chapters survive.
    const isStarter=!previous&&base.length===1&&base[0].type==='chapter'&&/^Bab\s*1(?::\s*Bab Baru)?$/i.test(base[0].title)&&!chapterProse(base[0]).trim();
    const result=materializeOutline(isStarter?[]:base,meta,previous||meta,true);
    meta.generatedBabCount=filledOutlineCount(result.nodes,meta);
    meta.isComplete=meta.generatedBabCount>=meta.targetBabCount;
    const first=result.planned.find(n=>!chapterProse(n).trim())||result.planned[0];
    generationLock.current=true;setIsGenerating(true);setError('');
    void persistManuscript(result.nodes,meta).then(()=>{
      try{localStorage.removeItem('fictify-editor-recovery');}catch{/* committed */}
      if(editor&&first.id===activeChapterId)editor.commands.setContent(first.content||'',{emitUpdate:false});
      updateMemoryState(meta);setNodes(result.nodes);setActiveChapterId(first.id);setActiveTab('chapter');
      showToast(result.planned.length+' judul bab dimasukkan ke struktur buku.');
    }).catch(()=>showToast('Gagal menyimpan kerangka. Naskah lama dipertahankan.')).finally(()=>{generationLock.current=false;setIsGenerating(false);});
  },[updateMemoryState]);

  const generateNextChapter = useCallback(async (
    editor: Editor|null,nodes:StoryNode[],activeChapterId:string,
    setNodes:SetNodes,setActiveChapterId:(id:string)=>void,showToast:(msg:string)=>void,
    writingStyle:WritingStyle='puitis',mode:NarrativeMode='fast',previewFirst=false,
  )=>{
    if(!editor||generationLock.current)return;
    const initial=metaRef.current;
    if(!initial||initial.isComplete||initial.pendingDraft)return;
    const baseNodes=nodes.map(n=>n.id===activeChapterId?{...n,content:editor.getHTML()}:n);
    generationLock.current=true;setIsGenerating(true);setError('');setStage('Menyiapkan bab');
    const controller=new AbortController();abortRef.current=controller;
    const options={signal:controller.signal,settings:getAISettings()};
    try{
      const planned=outlineChapters(baseNodes,initial);
      const active=baseNodes.find(n=>n.id===activeChapterId);
      if(!active||active.type!=='chapter')throw new Error('Buka bab aktif terlebih dahulu.');
      // Find the first unfilled plan entry regardless of which chapter is selected.
      const selected=planned.find(n=>n.id===activeChapterId&&!chapterProse(n).trim()&&outlineIndex(n)>=0&&outlineIndex(n)<initial.plotInduk.length);
      const index=selected?outlineIndex(selected):initial.plotInduk.findIndex((_,i)=>!planned.some(n=>outlineIndex(n)===i&&chapterProse(n).trim()));
      if(index<0)throw new Error('Semua bab dalam kerangka sudah berisi tulisan.');
      const replace=planned.find(n=>outlineIndex(n)===index&&!chapterProse(n).trim());
      const target={...initial.plotInduk[index],title:replace?.title||initial.plotInduk[index].title};
      const earlier=planned.filter(n=>outlineIndex(n)<index&&chapterProse(n).trim());
      // Flush current editor snapshot, instead of rejecting a normal autosave race.
      await persistManuscript(baseNodes,initial);
      const hash=await sourceFingerprint(baseNodes,initial);
      const records:Record<string,ChapterMemoryRecord>={};
      const missing:StoryNode[]=[];
      for(const n of earlier){const rec=initial.memoryRecords?.[n.id];if(rec&&await validRecord(n,rec))records[n.id]=rec;else missing.push(n);}
      // Classic writing uses existing local summaries and manuscript context; no extra API calls.
      // Extra AI memory work is only enabled when the author selects an advanced mode.
      for(const n of (mode==='fast'?[]:missing.slice(-4))){
        controller.signal.throwIfAborted();
        setStage('Memperbarui memori: '+n.title);
        try{records[n.id]=await extractMemory(n,options);}catch{controller.signal.throwIfAborted();}
      }
      controller.signal.throwIfAborted();
      const summaries=Object.fromEntries(Object.entries(records).map(([id,r])=>[id,r.summary]));
      const lore=reconstructLore(earlier,records);
      const [brief,characters,world,bible]=await Promise.all([writingBrief(),buildCharacterContext(),buildWorldContext(),getStoryBible()]);
      const query=JSON.stringify(target)+' '+(earlier.at(-1)?chapterProse(earlier.at(-1)!).slice(-2500):'');
      const memory=buildStoryMemory(earlier,{...initial,chapterSummaries:summaries},query,undefined,16000);
      const context=['AUTHOR BRIEF '+brief,'PREMISE '+initial.premise.slice(0,4000),'CHARACTERS '+characters.slice(0,14000),'WORLD '+world.slice(0,10000),'CURRENT STATE '+JSON.stringify(lore).slice(0,10000),'EVIDENCE '+canonContext(earlier,records,query),'STORY MEMORY '+memory,'PREVIOUS END '+(earlier.at(-1)?chapterProse(earlier.at(-1)!).slice(-10000):'Opening chapter: establish hook, POV, atmosphere and a compelling story question. Avoid exposition dumps.')].join('\n\n');
      const result=await runNarrative({mode,chapter:target,context,target:bible.rules.wordsPerChapter,style:WRITING_STYLE_PROMPTS[writingStyle],options,onStage:setStage});
      controller.signal.throwIfAborted();
      const fresh=metaRef.current;
      const latestNodes=await getNodes();
      if(!fresh||await sourceFingerprint(latestNodes,fresh)!==hash||editor.getHTML()!==active.content)throw new Error('Naskah atau kanon berubah; draf tidak diterapkan.');
      const draft:NarrativeDraft={id:crypto.randomUUID(),workspaceId:activeWorkspaceId(),sourceHash:hash,anchorId:activeChapterId,replaceId:replace?.id,outlineIndex:index,title:target.title,...result};
      const next={...fresh,pendingDraft:draft,memoryRecords:{...fresh.memoryRecords,...records},chapterSummaries:{...fresh.chapterSummaries,...summaries},loreState:lore,memoryStale:earlier.some(n=>!records[n.id])};
      if(previewFirst){
        await persistMeta(next);updateMemoryState(next);setNodes(latestNodes);
        showToast('Draf tersedia untuk ditinjau; naskah belum diubah.');
      }else{
        // The old workflow: write once and commit directly to the selected empty chapter.
        // Never overwrite a nonempty target. Retain the result as a recoverable draft if saving fails.
        setStage('Menyimpan bab');
        const old=replace?latestNodes.find(n=>n.id===replace.id):undefined;
        if(old&&chapterProse(old).trim()){
          await persistMeta(next);updateMemoryState(next);
          showToast('Bab tujuan sudah terisi. Hasil AI disimpan sebagai draf agar naskah aman.');return;
        }
        const id=old?.id||'ch-gen-'+crypto.randomUUID()+'-'+index;
        const html=canonicalHTML(result.text.split(/\n+/).filter(p=>p.trim()).map(p=>'<p>'+escapeHTML(p)+'</p>').join(''));
        const chapter:StoryNode={...old,id,title:old?.title||target.title,type:'chapter',parentId:old?.parentId??null,content:html,outlineId:fresh.outlineId,outlineIndex:index,quality:result.quality};
        const final=old?latestNodes.map(n=>n.id===id?chapter:n):[...latestNodes,chapter];
        const count=filledOutlineCount(final,fresh);
        const committed:NovelMeta={...next,pendingDraft:undefined,generatedBabCount:count,isComplete:count>=fresh.targetBabCount,memoryStale:true};
        // Keep the draft on disk until the atomic chapter-and-metadata transaction succeeds.
        await persistMeta(next);updateMemoryState(next);
        await persistManuscript(final,committed);
        try{localStorage.removeItem('fictify-editor-recovery');}catch{/* committed */}
        if(id===activeChapterId)editor.commands.setContent(html,{emitUpdate:false});
        updateMemoryState(committed);setNodes(final);setActiveChapterId(id);
        showToast('Bab '+(index+1)+' berhasil ditulis dan disimpan.');
      }
    }catch(e){const message=e instanceof Error?e.message:'Pembuatan draf gagal.';setError(controller.signal.aborted?'Proses dibatalkan. Naskah tetap aman.':message);showToast(controller.signal.aborted?'Proses dibatalkan.':'Gagal menulis bab. Lihat detail di editor.');}
    finally{abortRef.current=null;generationLock.current=false;setStage('');setIsGenerating(false);}
  },[updateMemoryState]);

  const discardDraft=useCallback(async()=>{
    if(generationLock.current)return;
    const m=metaRef.current;if(!m?.pendingDraft)return;
    try{const next={...m,pendingDraft:undefined};await persistMeta(next);updateMemoryState(next);setError('');}catch{setError('Draf tidak dapat dihapus. Coba lagi.');}
  },[updateMemoryState]);

  const acceptDraft:ChapterAction=useCallback(async(editor,nodes,activeId,setNodes,setActiveId,showToast)=>{
    if(!editor||generationLock.current)return;
    const m=metaRef.current,draft=m?.pendingDraft;
    if(!m||!draft)return;
    generationLock.current=true;setIsGenerating(true);setError('');setStage('Menyimpan bab pilihan penulis');
    try{
      // Approval is a local operation: no additional provider call, score check or stale-source gate.
      if(activeWorkspaceId()!==draft.workspaceId)throw new Error('Draf berada di proyek lain. Buka proyek asal terlebih dahulu.');
      const base=nodes.map(n=>n.id===activeId?{...n,content:editor.getHTML()}:n);
      const old=(draft.replaceId?base.find(n=>n.id===draft.replaceId&&n.type==='chapter'):undefined)
        || outlineChapters(base,m).find(n=>outlineIndex(n)===draft.outlineIndex);
      const id=old?.id||'ch-gen-'+crypto.randomUUID()+'-'+draft.outlineIndex;
      const incoming=canonicalHTML(draft.text.split(/\n+/).filter(p=>p.trim()).map(p=>'<p>'+escapeHTML(p)+'</p>').join(''));
      const hadProse=!!old&&!!chapterProse(old).trim();
      // If an opening/target chapter was edited after the draft, append instead of overwriting.
      const same=hadProse&&chapterProse(old!).trim()===draft.text.trim();
      const html=hadProse?canonicalHTML((old!.content||'')+(same?'':incoming)):incoming;
      const chapter:StoryNode={...old,id,title:old?.title||draft.title,type:'chapter',parentId:old?.parentId??null,content:html,outlineId:m.outlineId,outlineIndex:draft.outlineIndex,quality:hadProse?undefined:draft.quality};
      const final=old?base.map(n=>n.id===id?chapter:n):[...base,chapter];
      const records={...m.memoryRecords};delete records[id];
      const summaries={...m.chapterSummaries};delete summaries[id];
      const planned=outlineChapters(final,m);
      const count=filledOutlineCount(final,m);
      const next:NovelMeta={...m,pendingDraft:undefined,memoryRecords:records,loreState:reconstructLore(planned,records),chapterSummaries:summaries,memoryStale:true,generatedBabCount:count,isComplete:m.isComplete||count>=m.targetBabCount};
      await persistManuscript(final,next);
      try{localStorage.removeItem('fictify-editor-recovery')}catch{/* data committed */}
      if(old?.id===activeId)editor.commands.setContent(html,{emitUpdate:false});
      updateMemoryState(next);setNodes(final);setActiveId(id);
      showToast(hadProse&&!same?'Draf disetujui dan ditambahkan tanpa menghapus tulisan sebelumnya.':'Bab '+(draft.outlineIndex+1)+' disetujui dan tersimpan.');
    }catch(e){setError(e instanceof Error?e.message:'Penyimpanan gagal. Draf tetap tersedia.');}
    finally{generationLock.current=false;setStage('');setIsGenerating(false);}

  },[updateMemoryState]);

  const handleTamatkanCerita = useCallback(() => {
    if (!novelMeta || generationLock.current || novelMeta.pendingDraft) return;
    if (!confirm('Akhiri cerita sekarang? Bab yang belum ditulis akan ditandai sebagai selesai.')) return;
    const updatedMeta: NovelMeta = { ...novelMeta, isComplete: true };
    saveNovelMeta(updatedMeta);
  }, [novelMeta, saveNovelMeta]);

  return {
    stage,error,cancelGeneration,discardDraft,acceptDraft,
    novelMeta,
    isGenerating,
    saveNovelMeta,
    markChapterEdited,
    setNovelMeta,
    setIsGenerating,
    loadNovelMeta,
    handlePlotGenerated,
    generateNextChapter,
    handleTamatkanCerita,
  };
}
