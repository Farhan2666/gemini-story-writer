import { plainText, escapeHTML,activeWorkspaceId } from '../utils/project';
import { digest,chapterProse,outlineIndex,outlineChapters,extractMemory,validRecord,reconstructLore,canonContext } from '../utils/canonicalMemory';
import { runNarrative,countWords } from '../utils/narrativeEngine';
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
    setNodes:SetNodes,_setActiveChapterId:(id:string)=>void,showToast:(msg:string)=>void,
    writingStyle:WritingStyle='puitis',mode:NarrativeMode='balanced',
  )=>{
    if(!editor||generationLock.current)return;
    const initial=metaRef.current;
    if(!initial||initial.isComplete||initial.pendingDraft)return;
    const baseNodes=nodes.map(n=>n.id===activeChapterId?{...n,content:editor.getHTML()}:n);
    generationLock.current=true;setIsGenerating(true);setError('');setStage('Menyiapkan konteks dan memori');
    const controller=new AbortController();abortRef.current=controller;
    const options={signal:controller.signal,settings:getAISettings()};
    try{
      const planned=outlineChapters(baseNodes,initial);
      const last=planned.at(-1);
      const active=baseNodes.find(n=>n.id===activeChapterId);
      if(!active||active.type!=='chapter')throw new Error('Buka bab aktif terlebih dahulu.');
      if(last&&last.id!==activeChapterId)throw new Error('Buka bab terakhir pada kerangka aktif.');
      // Empty outline placeholders are filled, never counted as written or skipped.
      const replace=last&&!chapterProse(last).trim()?last:undefined;
      const index=replace?outlineIndex(replace):last?outlineIndex(last)+1:0;
      if(index<0||index>=initial.plotInduk.length)throw new Error('Kerangka selesai atau nomor bab tidak valid.');
      const target=initial.plotInduk[index];
      const earlier=planned.filter(n=>outlineIndex(n)<index);
      if(earlier.some(n=>!chapterProse(n).trim()))throw new Error('Ada bab kosong sebelum bab tujuan. Lengkapi terlebih dahulu.');
      if(earlier.length!==index||earlier.some((n,i)=>outlineIndex(n)!==i))throw new Error('Urutan kerangka memiliki bab hilang atau duplikat. Pulihkan atau perbaiki kerangka sebelum melanjutkan.');
      if(last&&!replace&&countWords(chapterProse(last))<20)throw new Error('Lengkapi isi bab terakhir terlebih dahulu.');
      // Flush the active editor snapshot before evaluating it against IndexedDB later.
      const persisted=await getNodes();
      if(JSON.stringify(sourceNodes(persisted))!==JSON.stringify(sourceNodes(baseNodes))) {
        throw new Error('Perubahan naskah belum selesai disimpan. Coba lagi setelah autosave.');
      }
      const hash=await sourceFingerprint(baseNodes,initial);
      const records:Record<string,ChapterMemoryRecord>={};
      const missing:StoryNode[]=[];
      for(const n of earlier){const rec=initial.memoryRecords?.[n.id];if(rec&&await validRecord(n,rec))records[n.id]=rec;else missing.push(n);}
      // Bound historical replay per operation. Checkpoint verified existing-chapter evidence, then let the user continue.
      for(let i=0;i<Math.min(missing.length,8);i++){
        controller.signal.throwIfAborted();
        const n=missing[i];setStage('Membangun memori '+(i+1)+'/'+missing.length+': '+n.title);
        records[n.id]=await extractMemory(n,options);
        const current=metaRef.current;
        if(!current||current.outlineId!==initial.outlineId||await sourceFingerprint(await getNodes(),current)!==hash)throw new Error('Naskah atau kanon berubah.');
        const cache={...current,memoryRecords:{...current.memoryRecords,...records}};
        await persistMeta(cache);updateMemoryState(cache);
      }
      if(missing.length>8){showToast('Memori 8 bab telah diproses. Klik lagi untuk melanjutkan memori yang belum selesai.');return;}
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
      const next={...fresh,pendingDraft:draft,memoryRecords:records,chapterSummaries:{...fresh.chapterSummaries,...summaries},loreState:lore,memoryStale:false};
      await persistMeta(next);updateMemoryState(next);setNodes(latestNodes);
      showToast('Draf tersedia untuk ditinjau; naskah belum diubah.');
    }catch(e){const message=e instanceof Error?e.message:'Pembuatan draf gagal.';setError(controller.signal.aborted?'Proses dibatalkan. Naskah tetap aman.':message);showToast(controller.signal.aborted?'Proses dibatalkan.':'Gagal membuat draf. Lihat detail di editor.');}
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
    const base=nodes.map(n=>n.id===activeId?{...n,content:editor.getHTML()}:n);
    generationLock.current=true;setIsGenerating(true);setError('');setStage('Memeriksa sumber draf');
    const controller=new AbortController();abortRef.current=controller;
    try{
      if(activeId!==draft.anchorId||activeWorkspaceId()!==draft.workspaceId||await sourceFingerprint(base,m)!==draft.sourceHash)throw new Error('Draf berasal dari versi naskah atau bab berbeda. Buang draf dan buat ulang; tidak ada tulisan yang ditimpa.');
      const old=draft.replaceId?base.find(n=>n.id===draft.replaceId):undefined;
      if(draft.replaceId&&(!old||chapterProse(old).trim()))throw new Error('Bab pembuka sudah berisi naskah. Draf tidak akan menimpanya.');
      if(!m.plotInduk[draft.outlineIndex]||m.isComplete)throw new Error('Kerangka telah berubah.');
      const id=old?.id||'ch-gen-'+Date.now()+'-'+draft.outlineIndex;
      const html=canonicalHTML(draft.text.split(/\n+/).filter(p=>p.trim()).map(p=>'<p>'+escapeHTML(p)+'</p>').join(''));
      const chapter:StoryNode={...old,id,title:draft.title,type:'chapter',parentId:old?.parentId??null,content:html,outlineId:m.outlineId,outlineIndex:draft.outlineIndex,quality:draft.quality};
      setStage('Mengindeks fakta bab yang disetujui');
      const record=await extractMemory(chapter,{signal:controller.signal,settings:getAISettings()});
      controller.signal.throwIfAborted();
      const current=metaRef.current,latest=await getNodes();
      if(!current||current.pendingDraft?.id!==draft.id||await sourceFingerprint(latest,current)!==draft.sourceHash||editor.getHTML()!==base.find(n=>n.id===activeId)?.content)throw new Error('Sumber draf berubah. Tidak ada bab yang disimpan.');
      const final=old?latest.map(n=>n.id===old.id?chapter:n):[...latest,chapter];
      const records={...m.memoryRecords,[id]:record};
      const planned=outlineChapters(final,m);
      const count=Math.max(m.generatedBabCount,draft.outlineIndex+1);
      const next:NovelMeta={...m,pendingDraft:undefined,memoryRecords:records,loreState:reconstructLore(planned,records),chapterSummaries:{...m.chapterSummaries,[id]:record.summary},memoryStale:false,generatedBabCount:count,isComplete:count>=m.targetBabCount};
      await persistManuscript(final,next);
      try{localStorage.removeItem('fictify-editor-recovery')}catch{/* data committed */}
      // First chapter may replace the currently loaded placeholder: update editor explicitly without marking the fresh record stale.
      if(old?.id===activeId)editor.commands.setContent(html,{emitUpdate:false});
      updateMemoryState(next);setNodes(final);setActiveId(id);
      showToast('Bab '+(draft.outlineIndex+1)+' disetujui dan tersimpan.');
    }catch(e){setError(controller.signal.aborted?'Proses dibatalkan. Draf masih tersimpan.':e instanceof Error?e.message:'Penyimpanan gagal.');}
    finally{abortRef.current=null;generationLock.current=false;setStage('');setIsGenerating(false);}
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
