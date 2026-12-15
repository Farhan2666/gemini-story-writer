import { plainText, escapeHTML,activeWorkspaceId } from '../utils/project';
import { digest,chapterProse,extractMemory,validRecord,reconstructLore,canonContext } from '../utils/canonicalMemory';
import { runNarrative } from '../utils/narrativeEngine';
import { nextChapterTarget,applyApprovedDraft } from '../utils/chapterFlow';
import { orderedChapters } from '../utils/publication';
import { getAISettings } from '../utils/ai';
import { getStoryBible,writingBrief } from '../utils/storyBible';
import { buildStoryMemory } from '../utils/storyMemory';
import { useState, useCallback, useRef } from 'react';
import type { NovelMeta, ChapterMeta, StoryNode, NarrativeMode,NarrativeDraft,ChapterMemoryRecord } from '../types';
import {
  buildCharacterContext,buildWorldContext,WRITING_STYLE_PROMPTS,emptyLoreState,
} from '../utils/novelGenerator';
import type { WritingStyle } from '../utils/novelGenerator';
import { getNovelMeta as getMetaFromDB, setNovelMeta as persistMeta, persistManuscript,setNodes as persistNodes } from '../utils/storage';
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
  loadNovelMeta: () => Promise<void>;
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
  const loadNovelMeta = useCallback(async () => {
    try {updateMemoryState(await getMetaFromDB());}catch{window.dispatchEvent(new Event('fictify-save-error'));}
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
    if (!plotInduk.length || generationLock.current) return;
    if (novelMeta?.pendingDraft) {showToast('Selesaikan atau buang draf yang tertunda terlebih dahulu.');return;}
    if (novelMeta && !confirm('Ganti kerangka novel aktif? Bab lama tetap tersimpan.')) return;
    const numberedPlotInduk = plotInduk.map((plot, i) => {
      const alreadyNumbered = /^Bab\s*\d+:/i.test(plot.title);
      return {
        ...plot,
        title: alreadyNumbered ? plot.title : `Bab ${i + 1}: ${plot.title}`,
      };
    });

    const outlineId=crypto.randomUUID();
    const meta: NovelMeta = {
      outlineId,
      premise,
      targetBabCount: numberedPlotInduk.length,
      plotInduk: numberedPlotInduk,
      generatedBabCount: 1,
      chapterSummaries: {},
      isComplete: false,
      loreState: emptyLoreState(),
      memoryRecords:{},
    };
    const firstPlot = numberedPlotInduk[0];
    const newId = `ch-gen-${Date.now()}-0`;
    const firstChapter: StoryNode = {
      id: newId,
      title: firstPlot.title,
      type: 'chapter',
      parentId: null,
      outlineIndex: 0,
      outlineId,
      content: `<h2>${escapeHTML(firstPlot.title)}</h2><p></p>`
    };

    if (editor) {
      const existingChapters = nodes.filter(n => n.type === 'chapter');
      const existingContent = editor.getHTML();
      let baseNodes = existingChapters.length > 0
        ? nodes.map(n => n.id === activeChapterId ? { ...n, content: existingContent } : n)
        : nodes;
      const empty=baseNodes.length===1 && baseNodes[0].type==='chapter' && !plainText(baseNodes[0].content||'');
      const finalNodes = empty?[firstChapter]:[...baseNodes, firstChapter];
      generationLock.current=true;
      setIsGenerating(true);
      void persistManuscript(finalNodes,meta).then(()=>{
        updateMemoryState(meta);setNodes(finalNodes);setActiveChapterId(newId);setActiveTab('chapter');
        showToast('Kerangka tersimpan. Mulai menulis Bab 1.');
      }).catch(()=>showToast('Gagal menyimpan kerangka. Naskah lama dipertahankan.')).finally(()=>{generationLock.current=false;setIsGenerating(false);});
    }
  }, [updateMemoryState, novelMeta]);

  const generateNextChapter = useCallback(async (
    editor: Editor|null,nodes:StoryNode[],activeChapterId:string,
    _setNodes:SetNodes,_setActiveChapterId:(id:string)=>void,showToast:(msg:string)=>void,
    writingStyle:WritingStyle='puitis',mode:NarrativeMode='balanced',
  )=>{
    if(!editor||generationLock.current)return;
    if(metaRef.current?.pendingDraft){showToast('Draf sudah tersedia. Tekan Setujui Bab untuk menyimpannya.');return;}
    const workspace=activeWorkspaceId();
    const initial:NovelMeta=metaRef.current||{premise:'',plotInduk:[],targetBabCount:0,generatedBabCount:0,chapterSummaries:{},isComplete:false,loreState:emptyLoreState(),memoryRecords:{}};
    const baseNodes=nodes.map(n=>n.id===activeChapterId?{...n,content:editor.getHTML()}:n);
    generationLock.current=true;setIsGenerating(true);setError('');setStage('Menyiapkan bab berikutnya');
    const controller=new AbortController();abortRef.current=controller;
    const options={signal:controller.signal,settings:getAISettings()};
    try{
      const target=nextChapterTarget(baseNodes,initial);
      const earlier=target.prior;
      // Save the editor's current text; do not reject due to autosave timing, short chapters or gaps.
      await persistNodes(baseNodes);
      const hash=await sourceFingerprint(baseNodes,initial);
      const records:Record<string,ChapterMemoryRecord>={};
      const missing:StoryNode[]=[];
      for(const n of earlier){
        const rec=initial.memoryRecords?.[n.id];
        try{if(rec&&await validRecord(n,rec)){records[n.id]=rec;continue;}}catch{/* raw chapter remains the source */}
        missing.push(n);
      }
      // Memory is an enhancement, not a gate. Index at most the most recent missing chapter.
      // A timed-out/malformed extraction falls back to the actual manuscript.
      if(mode!=='fast'&&missing.length){
        const n=missing.at(-1)!;
        setStage('Memperbarui memori (opsional)');
        const memoryAbort=new AbortController();
        const abort=()=>memoryAbort.abort();
        controller.signal.addEventListener('abort',abort,{once:true});
        const timer=setTimeout(abort,15000);
        try{controller.signal.throwIfAborted();records[n.id]=await extractMemory(n,{...options,signal:memoryAbort.signal});}
        catch{controller.signal.throwIfAborted();}
        finally{clearTimeout(timer);controller.signal.removeEventListener('abort',abort);}
      }
      controller.signal.throwIfAborted();
      const summaries=Object.fromEntries(Object.entries(records).map(([id,r])=>[id,r.summary]));
      const lore=reconstructLore(earlier,records);
      const [brief,characters,world,bible]=await Promise.all([writingBrief(),buildCharacterContext(),buildWorldContext(),getStoryBible()]);
      const previous=earlier.at(-1);
      const query=JSON.stringify(target.chapter)+' '+(previous?chapterProse(previous).slice(-2500):'');
      const memory=buildStoryMemory(earlier,{...initial,chapterSummaries:summaries},query,undefined,16000);
      const context=['AUTHOR BRIEF '+brief,'PREMISE '+initial.premise.slice(0,4000),'CHARACTERS '+characters.slice(0,14000),'WORLD '+world.slice(0,10000),'CURRENT STATE '+JSON.stringify(lore).slice(0,10000),'EVIDENCE '+canonContext(earlier,records,query),'STORY MEMORY '+memory,'PREVIOUS END '+(previous?chapterProse(previous).slice(-10000):'Opening chapter: establish hook, POV, atmosphere and a compelling story question.')].join('\n\n');
      const result=await runNarrative({mode,chapter:target.chapter,context,target:bible.rules.wordsPerChapter,style:WRITING_STYLE_PROMPTS[writingStyle],options,onStage:setStage});
      controller.signal.throwIfAborted();
      if(activeWorkspaceId()!==workspace)throw new Error('Proyek aktif berubah. Draf tidak disimpan ke proyek lain.');
      const fresh=metaRef.current||initial;
      const cache={...fresh.memoryRecords},cachedSummaries={...fresh.chapterSummaries};
      for(const n of earlier){delete cache[n.id];delete cachedSummaries[n.id];if(records[n.id]){cache[n.id]=records[n.id];cachedSummaries[n.id]=records[n.id].summary;}}
      const draft:NarrativeDraft={id:crypto.randomUUID(),workspaceId:workspace,sourceHash:hash,anchorId:activeChapterId,replaceId:target.replace?.id,outlineId:target.outlineId,freeform:target.freeform,outlineIndex:target.index,title:target.chapter.title,...result};
      const next={...fresh,pendingDraft:draft,memoryRecords:cache,chapterSummaries:cachedSummaries,loreState:lore,memoryStale:earlier.some(n=>!records[n.id])};
      await persistMeta(next);updateMemoryState(next);
      showToast('Draf '+draft.title+' tersedia. Tekan Setujui Bab untuk menyimpan.');
    }catch(e){const message=e instanceof Error?e.message:'Pembuatan draf gagal.';setError(controller.signal.aborted?'Proses dibatalkan. Naskah tetap aman.':message);}
    finally{abortRef.current=null;generationLock.current=false;setStage('');setIsGenerating(false);}
  },[updateMemoryState]);

  const discardDraft=useCallback(async()=>{
    if(generationLock.current)return;
    const m=metaRef.current;if(!m?.pendingDraft)return;
    try{const next={...m,pendingDraft:undefined};await persistMeta(next);updateMemoryState(next);setError('');}catch{setError('Draf tidak dapat dihapus. Coba lagi.');}
  },[updateMemoryState]);

  const acceptDraft:ChapterAction=useCallback(async(editor,nodes,activeId,setNodes,setActiveId,showToast)=>{
    if(generationLock.current)return;
    const m=metaRef.current,draft=m?.pendingDraft;
    if(!m||!draft)return;
    const workspace=activeWorkspaceId();
    generationLock.current=true;setIsGenerating(true);setError('');setStage('Menyimpan bab');
    try{
      if(workspace!==draft.workspaceId)throw new Error('Draf berasal dari proyek berbeda. Buka proyek asalnya.');
      const base=nodes.map(n=>n.id===activeId&&editor?{...n,content:editor.getHTML()}:n);
      const {chapter,usePlaceholder,attach,alternate}=applyApprovedDraft(base,m,draft);
      const html=canonicalHTML(draft.text.split(/\n+/).filter(p=>p.trim()).map(p=>'<p>'+escapeHTML(p)+'</p>').join(''));
      chapter.content=html;
      const final=usePlaceholder?base.map(n=>n.id===chapter.id?chapter:n):[...base,chapter];
      const records={...m.memoryRecords};delete records[chapter.id];
      const summaries={...m.chapterSummaries};delete summaries[chapter.id];
      const count=attach?Math.max(m.generatedBabCount,draft.outlineIndex+1):m.generatedBabCount;
      const next:NovelMeta={...m,pendingDraft:undefined,memoryRecords:records,chapterSummaries:summaries,memoryStale:true,generatedBabCount:count,isComplete:m.isComplete||(attach&&count>=m.targetBabCount),loreState:reconstructLore(orderedChapters(final),records)};
      // No provider requests, score thresholds, or source-fingerprint gates on approval.
      // Existing non-empty chapters are never overwritten; a conflicting draft becomes an additional chapter.
      await persistManuscript(final,next);
      try{localStorage.removeItem('fictify-editor-recovery')}catch{/* already committed */}
      if(usePlaceholder&&chapter.id===activeId&&editor)editor.commands.setContent(html,{emitUpdate:false});
      updateMemoryState(next);setNodes(final);setActiveId(chapter.id);
      showToast(alternate?'Draf disetujui sebagai bab tambahan; naskah lama tetap utuh.':chapter.title+' disetujui dan tersimpan.');
    }catch(e){setError(e instanceof Error?e.message:'Penyimpanan gagal. Draf tetap tersimpan.');}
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
