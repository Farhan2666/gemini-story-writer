import React, { useEffect, Suspense, lazy, useRef, useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import { EditorState } from '@tiptap/pm/state';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import { 
  Globe, Users, Save, Loader2, Plus, Download, FileText, Pencil, 
  Trash2, MessageSquare, PenTool, DatabaseBackup, Upload, Wand2, 
  Maximize2, Minimize2, Volume2, Target, Image as ImageIcon,
  Folder, FolderOpen, Network, UserCheck, Cpu, Feather,
  Sun, Moon, BarChart3, CheckCircle2, BookOpen
} from 'lucide-react';

import AIPanel from './components/AIPanel';
import EditorToolbar from './components/EditorToolbar';
import NarrativePanel from './components/NarrativePanel';
import ContinuationPanel from './components/ContinuationPanel';
import { chapterProse } from './utils/canonicalMemory';
import { generateAIContent } from './utils/ai';
import type {NarrativeMode} from './types';
import ManuscriptSearch,{replaceTextInHTML} from './components/ManuscriptSearch';
import { exportBook } from './utils/bookExport';
import { orderedChapters,manuscriptHTML,manuscriptText,downloadManuscript,printManuscript } from './utils/publication';

const CharacterManager = lazy(() => import('./components/CharacterManager'));
const WorldManager = lazy(() => import('./components/WorldManager'));
const AIChatPanel = lazy(() => import('./components/AIChatPanel'));
const NotesManager = lazy(() => import('./components/NotesManager'));
const Outliner = lazy(() => import('./components/Outliner'));
const CoverGenerator = lazy(() => import('./components/CoverGenerator'));
const LocalWorkspace = lazy(() => import('./components/LocalWorkspace'));
const ContinuityStudio = lazy(()=>import('./components/ContinuityStudio'));
const StoryBiblePanel=lazy(()=>import('./components/StoryBiblePanel'));
const CharacterMindMap = lazy(() => import('./components/CharacterMindMap'));
const APISettings = lazy(() => import('./components/APISettings'));

import { useUISettings } from './hooks/useUISettings';
import { useStoryNodes } from './hooks/useStoryNodes';
import { useNovelMeta } from './hooks/useNovelMeta';

import { captureProject, restoreProject, downloadProject, canMove, plainText, saveLocalRevision, listWorkspaces,activeWorkspaceId } from './utils/project';
import { setNodes as persistNodes,getCharacters } from './utils/storage';

export default function App() {
  const ui = useUISettings();
  const nodesHook = useStoryNodes();
  const novelMetaHook = useNovelMeta();
  const loadedChapter = useRef('');
  const [liveWords, setLiveWords] = useState(0);
  const [saveError, setSaveError] = useState(false);
  const [projectTitle,setProjectTitle]=useState('Novel Saya');
  const [characterCount,setCharacterCount]=useState(0);
  const [search,setSearch]=useState('');
  const [continuationBusy,setContinuationBusy]=useState(false);
  const activeView=useRef({tab:ui.activeTab,chapterId:nodesHook.activeChapterId});
  activeView.current={tab:ui.activeTab,chapterId:nodesHook.activeChapterId};
  const [narrativeMode,setNarrativeMode]=useState<NarrativeMode>(()=>{const v=localStorage.getItem('fictify-narrative-mode');return v==='fast'||v==='professional'?v:'balanced';});
  useEffect(()=>{try{localStorage.setItem('fictify-narrative-mode',narrativeMode);}catch{/* optional setting */}},[narrativeMode]);
  const [online,setOnline]=useState(navigator.onLine);
  useEffect(()=>{const change=()=>setOnline(navigator.onLine);window.addEventListener('online',change);window.addEventListener('offline',change);return()=>{window.removeEventListener('online',change);window.removeEventListener('offline',change);};},[]);
  useEffect(()=>{void listWorkspaces().then(w=>setProjectTitle(w.find(x=>x.id===activeWorkspaceId())?.title||'Novel Saya')).catch(()=>{});void getCharacters().then(c=>setCharacterCount(c.length)).catch(()=>{});},[ui.activeTab]);
  useEffect(()=>{const fail=()=>setSaveError(true);const ok=()=>setSaveError(false);window.addEventListener('fictify-save-error',fail);window.addEventListener('fictify-save-ok',ok);return()=>{window.removeEventListener('fictify-save-error',fail);window.removeEventListener('fictify-save-ok',ok);};},[]);

  const editor = useEditor({
    extensions: [
      StarterKit,
      Placeholder.configure({
        placeholder: 'Mulai menulis ceritamu di sini...',
      }),
    ],
    content: '',
    editorProps: {
      attributes: {
        class: `prose prose-sm sm:prose lg:prose-lg xl:prose-2xl mx-auto focus:outline-none min-h-[500px] p-4 pb-[50vh] transition-all duration-300 ${ui.isSerifFont ? 'font-serif text-gray-100' : 'text-gray-200'}`,
      },
    },
  });

  // Apply dark mode + load async data on mount
  useEffect(() => {
    ui.applyDarkModeOnMount();

  }, []);

  useEffect(() => { if (nodesHook.isLoaded) void novelMetaHook.loadNovelMeta(nodesHook.nodes,nodesHook.setNodes); }, [nodesHook.isLoaded,novelMetaHook.loadNovelMeta]);

  // Update editor when active chapter changes
  useEffect(() => {
    if (editor && nodesHook.isLoaded) {
      const activeCh = nodesHook.nodes.find(n => n.id === nodesHook.activeChapterId && n.type === 'chapter');
      if (activeCh) {
        if (loadedChapter.current !== activeCh.id) {
          loadedChapter.current = activeCh.id;
          editor.commands.setContent(activeCh.content || '', { emitUpdate: false });
          // Never allow Undo from the previous chapter to overwrite this chapter.
          editor.view.updateState(EditorState.create({schema:editor.schema,doc:editor.state.doc,plugins:editor.state.plugins}));
        }
        setLiveWords(editor.getText().trim().split(/\s+/).filter(Boolean).length);
      }
    }
  }, [nodesHook.activeChapterId, editor, nodesHook.nodes, nodesHook.isLoaded]);

  useEffect(() => {
    if (!editor || !nodesHook.isLoaded) return;
    const update = () => {
      const id = loadedChapter.current;
      if (!id) return;
      const content = editor.getHTML();
      try { localStorage.setItem('fictify-editor-recovery', JSON.stringify({id,content})); } catch { /* IndexedDB remains available */ }
      nodesHook.updateNodeContent(id,content);
      novelMetaHook.markChapterEdited(id);
      setLiveWords(editor.getText().trim().split(/\s+/).filter(Boolean).length);
    };
    editor.on('update',update);
    return () => { editor.off('update',update); };
  }, [editor,nodesHook.isLoaded,nodesHook.updateNodeContent,novelMetaHook.markChapterEdited]);

  useEffect(()=>{if(editor)editor.setEditable(!novelMetaHook.isGenerating,false);},[editor,novelMetaHook.isGenerating]);
  const currentNodes = () => nodesHook.nodes.map(n => n.id === loadedChapter.current && editor ? {...n,content:editor.getHTML()} : n);
  const generateTitle = async () => {
    if(!editor||novelMetaHook.isGenerating||!online)return;
    const id=loadedChapter.current;
    const chapter=nodesHook.nodes.find(n=>n.id===id);
    if(!chapter)return;
    const prose=chapterProse({...chapter,content:editor.getHTML()});
    if(!prose.trim()){ui.showToast('Tulis sedikit cerita dahulu.');return;}
    const workspace=activeWorkspaceId();
    novelMetaHook.setIsGenerating(true);
    try{
      const raw=await generateAIContent([{role:'user',text:prose.slice(0,16000)}],0.5,'[FICTIFY:TITLE] Create one concise, compelling chapter title in the manuscript language. Output only the title, no chapter number, markdown, or explanation.',false,{maxOutputTokens:150});
      const title=raw.trim().split(/\r?\n/)[0].replace(/^(?:Bab|Chapter)\s*\d+\s*[:.\-–]?\s*/i,'').replace(/^["“#*\s]+|["”*\s]+$/g,'').trim().slice(0,120);
      if(!title)throw new Error('AI tidak menghasilkan judul.');
      if(activeWorkspaceId()!==workspace||loadedChapter.current!==id)throw new Error('Bab aktif berubah.');
      const number=/^(?:Bab|Chapter)\s*(\d+)/i.exec(chapter.title)?.[1]||String(orderedChapters(nodesHook.nodes).findIndex(n=>n.id===id)+1);
      const nextTitle='Bab '+number+': '+title;
      nodesHook.setNodes(prev=>prev.map(n=>n.id===id?{...n,title:nextTitle}:n));
      ui.showToast('Judul bab dibuat: '+nextTitle);
    }catch(e){ui.showToast(e instanceof Error?e.message:'Gagal membuat judul.');}
    finally{novelMetaHook.setIsGenerating(false);}
  };
  const saveStory = async () => {
    if (editor) {
      const newContent = editor.getHTML();
      nodesHook.updateNodeContent(nodesHook.activeChapterId, newContent);
      try { await persistNodes(currentNodes()); setSaveError(false); ui.setLastSaved(new Date()); ui.showToast('Bab berhasil disimpan!'); } catch { setSaveError(true); ui.showToast('Gagal menyimpan. Unduh backup untuk melindungi naskah.'); }

    }
  };

  const handleExport=()=>downloadManuscript(manuscriptText(currentNodes(),projectTitle),projectTitle,'txt');
  const handleExportHTML=()=>downloadManuscript(manuscriptHTML(currentNodes(),projectTitle),projectTitle,'html');
  const handleExportPDF=()=>{try{printManuscript(currentNodes(),projectTitle);}catch(e){ui.showToast(e instanceof Error?e.message:'Cetak gagal.');}};
  const handleExportBook=async(format:'epub'|'docx')=>{try{await exportBook(currentNodes(),projectTitle,format);ui.showToast('Buku diekspor.');}catch(e){ui.showToast(e instanceof Error?e.message:'Ekspor gagal.');}};

  const snapshot = () => captureProject(currentNodes(),novelMetaHook.novelMeta);
  const replaceAll=async(query:string,value:string,sensitive:boolean)=>{
    if(!editor||novelMetaHook.isGenerating)throw new Error('Editor sedang bekerja.');
    const before=currentNodes();
    const initial=editor.getHTML();
    const initialId=loadedChapter.current;
    novelMetaHook.setIsGenerating(true);
    try {
    await saveLocalRevision(await captureProject(before,novelMetaHook.novelMeta),'Sebelum Find & Replace');
    if(loadedChapter.current!==initialId||editor.getHTML()!==initial||JSON.stringify(currentNodes())!==JSON.stringify(before))throw new Error('Naskah berubah. Ulangi pencarian.');
    const next=before.map(n=>{if(n.type!=='chapter')return n;const changed=replaceTextInHTML(n.content||'',query,value,sensitive);return changed.count?{...n,content:changed.html,quality:undefined}:n;});
    const active=next.find(n=>n.id===loadedChapter.current);
    await persistNodes(next);
    try{localStorage.removeItem('fictify-editor-recovery')}catch{/* saved in IndexedDB */}
    if(active)editor.commands.setContent(active.content||'',{emitUpdate:false});
    nodesHook.setNodes(next);
    setLiveWords(editor.getText().trim().split(/\s+/).filter(Boolean).length);
    if(novelMetaHook.novelMeta){const meta=novelMetaHook.novelMeta;const records={...meta.memoryRecords},summaries={...meta.chapterSummaries};for(const n of next){if(before.find(b=>b.id===n.id)?.content!==n.content){delete records[n.id];delete summaries[n.id];}}novelMetaHook.saveNovelMeta({...meta,memoryStale:true,chapterSummaries:summaries,memoryRecords:records});}
    }finally{novelMetaHook.setIsGenerating(false);}
  };
  const snapshotRef=useRef(snapshot);
  snapshotRef.current=snapshot;
  const generatingRef=useRef(novelMetaHook.isGenerating);
  generatingRef.current=novelMetaHook.isGenerating;
  useEffect(() => {
    if (!nodesHook.isLoaded) return;
    const interval = setInterval(() => { if (!generatingRef.current&&document.visibilityState === 'visible') void snapshotRef.current().then(p=>saveLocalRevision(p,'Otomatis')).catch(()=>setSaveError(true)); }, 300000);
    return () => clearInterval(interval);
  }, [nodesHook.isLoaded]);

  const handleBackup = async () => {
    try { downloadProject(await captureProject(currentNodes(),novelMetaHook.novelMeta)); }
    catch { ui.showToast('Backup gagal. Jangan tutup halaman.'); }
  };

  const handleRestoreLocal = async (data: unknown) => {
    if (novelMetaHook.isGenerating) return;
    if (!confirm('Pulihkan proyek? Salinan proyek saat ini akan dipertahankan untuk pemulihan.')) return;
    try {
      await restoreProject(data,await captureProject(currentNodes(),novelMetaHook.novelMeta));
      window.location.reload();
    } catch (error) { ui.showToast(error instanceof Error ? error.message : 'Pemulihan gagal.'); }
  };

  const handleLoadProject = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file=event.target.files?.[0]; event.target.value='';
    if (!file) return;
    if (file.size > 50*1024*1024) { ui.showToast('File proyek terlalu besar.'); return; }
    try { await handleRestoreLocal(JSON.parse(await file.text())); }
    catch { ui.showToast('File proyek tidak valid.'); }
  };

  const handleSpeak = () => {
    if (!editor) return;
    if (ui.isSpeaking) {
      window.speechSynthesis.cancel();
      ui.setIsSpeaking(false);
      return;
    }
    const text = editor.getText();
    if (!text) return;
    
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'id-ID';
    utterance.onend = () => ui.setIsSpeaking(false);
    window.speechSynthesis.speak(utterance);
    ui.setIsSpeaking(true);
  };

  // Add chapter wrapper that saves editor first
  const addChapterWithSave = (parentId: string | null = null) => {
    if (editor && !novelMetaHook.isGenerating) {
      const updatedNodes = nodesHook.nodes.map(n => 
        n.id === nodesHook.activeChapterId ? { ...n, content: editor.getHTML() } : n
      );
      nodesHook.setNodes(updatedNodes);

      const newId = nodesHook.addChapter(parentId);
      if (newId) {
        nodesHook.setActiveChapterId(newId);
        ui.setActiveTab('chapter');
        ui.showToast('Bab baru dibuat!');
      }
    }
  };

  const wordCount = liveWords;
  const totalWords = React.useMemo(() => nodesHook.nodes.filter(n=>n.type==='chapter').reduce((sum,n)=>sum+plainText(n.content).split(/\s+/).filter(Boolean).length,0),[nodesHook.nodes]);
  const charCount = editor ? editor.getText().replace(/\s/g, '').length : 0;
  const progressPercent = Math.min((wordCount / Math.max(1,ui.wordGoal)) * 100, 100);
  const chapterCount = nodesHook.nodes.filter(n => n.type === 'chapter').length;

  const renderContent = () => {
    if (!nodesHook.isLoaded) {
      return (
        <div className="flex-1 flex items-center justify-center">
          <div className="flex items-center gap-3 bg-gray-800/50 px-6 py-4 rounded-xl border border-purple-500/20">
            <Loader2 className="w-5 h-5 text-purple-400 animate-spin" />
            <span className="text-purple-200 font-medium">{saveError?'Penyimpanan gagal dimuat. Muat ulang halaman.':'Memuat Proyek...'}</span>
          </div>
        </div>
      );
    }

    const m = novelMetaHook.novelMeta;

    if (ui.activeTab === 'world') {
      return <WorldManager />;
    }
    if (ui.activeTab === 'character') {
      return <CharacterManager />;
    }
    if (ui.activeTab === 'chat') {
      return <AIChatPanel />;
    }
    if (ui.activeTab === 'notes') {
      return <NotesManager />;
    }
    if (ui.activeTab === 'outliner') {
      return <Outliner
        existing={m}
        onUpdate={(premise,plotInduk)=>novelMetaHook.handlePlotGenerated(premise,plotInduk,nodesHook.nodes,editor,nodesHook.activeChapterId,nodesHook.setNodes,nodesHook.setActiveChapterId,ui.setActiveTab,ui.showToast)}
        writingStyle={ui.writingStyle}
        onWritingStyleChange={ui.setWritingStyle}
        onPlotGenerated={(premise, plotInduk) =>
          novelMetaHook.handlePlotGenerated(
            premise, plotInduk,
            nodesHook.nodes, editor, nodesHook.activeChapterId,
            nodesHook.setNodes, nodesHook.setActiveChapterId, ui.setActiveTab, ui.showToast
          )
        }
      />;
    }
    if (ui.activeTab === 'cover') {
      return <CoverGenerator />;
    }
    if (ui.activeTab === 'mindmap') {
      return <CharacterMindMap />;
    }
    if (ui.activeTab === 'bible') return <StoryBiblePanel/>;
    if (ui.activeTab === 'continuity') return <ContinuityStudio nodes={nodesHook.nodes} meta={m} onScene={(id,scene)=>{if(!novelMetaHook.isGenerating)nodesHook.setNodes(prev=>prev.map(n=>n.id===id?{...n,scene}:n));}} onOpen={id=>{if(!novelMetaHook.isGenerating){nodesHook.setActiveChapterId(id);ui.setActiveTab('chapter');}}}/>;
    if (ui.activeTab === 'cloud') {
      return (
        <LocalWorkspace capture={snapshot} onRestore={handleRestoreLocal} busy={novelMetaHook.isGenerating} onBackup={handleBackup}        />
      );
    }
    return (
        <div className={`flex-1 overflow-auto p-3 sm:p-6 lg:p-8 relative transition-all duration-500 ${ui.isZenMode ? 'bg-black' : ''}`}>
        <div className={`max-w-3xl mx-auto rounded-xl shadow-xl overflow-hidden relative transition-all duration-500 ${ui.isZenMode ? 'bg-black border-transparent' : 'bg-gray-800/30 border border-gray-700/50'}`}>
           
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-gray-700/30 text-xs text-gray-400"><span>{chapterCount} bab · {totalWords.toLocaleString('id-ID')} kata dalam novel{!online?' · Offline':''}</span><span role="status" className={saveError?'text-red-400':'text-emerald-400'}>{saveError?'Penyimpanan gagal — unduh backup':'Autosave aktif'}</span></div>
            {m && (
             <div className="px-4 py-3 flex flex-wrap gap-3 items-center justify-between border-b border-gray-700/30">
               <div className="flex items-center gap-2">
                 <div className="flex gap-1">
                    {Array.from({ length: Math.min(m.targetBabCount, 50) }).map((_, i) => (
                      <div
                        key={i}
                        className={`w-2 h-2 rounded-full ${
                          nodesHook.nodes.some(n=>n.type==='chapter'&&(m.outlineId?n.outlineId===m.outlineId:n.id.startsWith('ch-gen-'))&&(n.outlineIndex??Number(n.id.split('-').pop()))===i&&chapterProse(n).trim())
                            ? 'bg-emerald-500'
                            : i === m.generatedBabCount
                            ? 'bg-purple-500 animate-pulse'
                            : 'bg-gray-700'
                        }`}
                        title={`Bab ${i + 1}`}
                      />
                    ))}
                    {m.targetBabCount > 50 && (
                      <span className="text-[10px] text-gray-500 ml-1">+{m.targetBabCount - 50}</span>
                    )}
                  </div>
                  <span className="text-xs text-gray-500 ml-2">
                    {nodesHook.nodes.filter(n=>n.type==='chapter'&&(m.outlineId?n.outlineId===m.outlineId:n.id.startsWith('ch-gen-'))&&chapterProse(n).trim()).length} / {m.targetBabCount} bab berisi naskah
                    {m.isComplete && ' · Kerangka ditutup'}
                  </span>
                </div>
                <div className="flex gap-2">
                  {!m.isComplete&&<button onClick={novelMetaHook.handleTamatkanCerita} disabled={novelMetaHook.isGenerating||!!m.pendingDraft} className="rounded-lg border border-gray-700 px-3 py-2 text-xs text-gray-300 disabled:opacity-40">Tamatkan Cerita</button>}
                </div>
             </div>
           )}

           {m&&<NarrativePanel mode={narrativeMode} setMode={setNarrativeMode} draft={m.pendingDraft} quality={nodesHook.nodes.find(n=>n.id===nodesHook.activeChapterId)?.quality} busy={novelMetaHook.isGenerating} stage={novelMetaHook.stage} error={novelMetaHook.error} canGenerate={!m.isComplete&&online} onGenerate={()=>{void novelMetaHook.generateNextChapter(editor,nodesHook.nodes,nodesHook.activeChapterId,nodesHook.setNodes,nodesHook.setActiveChapterId,ui.showToast,ui.writingStyle,narrativeMode)}} onAccept={()=>{void novelMetaHook.acceptDraft(editor,nodesHook.nodes,nodesHook.activeChapterId,nodesHook.setNodes,nodesHook.setActiveChapterId,ui.showToast)}} onDiscard={()=>{void novelMetaHook.discardDraft()}} onCancel={novelMetaHook.cancelGeneration}/>}
           <div className="px-4 py-2 flex justify-end border-b border-gray-700/30"><button disabled={!online||novelMetaHook.isGenerating} onClick={()=>void generateTitle()} className="rounded-lg border border-purple-500/40 px-3 py-2 text-xs text-purple-300 disabled:opacity-40">Buat Judul Bab Otomatis</button></div>
           <EditorToolbar editor={editor} disabled={novelMetaHook.isGenerating}/>
            <ManuscriptSearch nodes={nodesHook.nodes} disabled={novelMetaHook.isGenerating} onOpen={id=>{if(!novelMetaHook.isGenerating)nodesHook.setActiveChapterId(id)}} onReplace={replaceAll}/>
           <EditorContent editor={editor} className="fictify-manuscript min-h-[60vh]" />
           
           {novelMetaHook.isGenerating && !novelMetaHook.stage && !continuationBusy && (
               <div className="absolute inset-0 bg-gray-900/40 backdrop-blur-sm flex items-center justify-center z-10">
                 <div className="flex items-center gap-3 bg-gray-800 px-6 py-4 rounded-xl shadow-2xl border border-purple-500/30">
                   <Loader2 className="w-6 h-6 text-purple-500 animate-spin" />
                   <span className="text-purple-100 font-medium">Fictify sedang merangkai cerita...</span>
                 </div>
               </div>
           )}
         </div>
       </div>
     );
   };

  const activeChapterTitle = nodesHook.nodes.find(n => n.id === nodesHook.activeChapterId && n.type === 'chapter')?.title || 'Bab';

  const renderTreeNodes = (parentId: string | null, depth = 0) => {
    const levelNodes = nodesHook.nodes.filter(n => n.parentId === parentId);
    const sortedNodes = [...levelNodes].sort(nodesHook.sortChapters);

    return sortedNodes.filter(node=>!search.trim()||node.type==='folder'||node.title.toLowerCase().includes(search.toLowerCase())).map(node => {
      const isFolder = node.type === 'folder';
      const isSelected = ui.activeTab === 'chapter' && nodesHook.activeChapterId === node.id;
      const targetFolders = nodesHook.nodes.filter(n => n.type === 'folder' && canMove(nodesHook.nodes,node.id,n.id));

      return (
        <div key={node.id} className="relative group mt-0.5">
          <div 
            style={{ paddingLeft: `${depth * 10 + 8}px` }}
            className={`flex items-center justify-between py-1.5 pr-2 rounded-lg text-sm transition-all border border-transparent ${
              isSelected 
                ? 'bg-purple-900/30 text-purple-400 border-purple-500/30' 
                : 'hover:bg-gray-850/50 text-gray-400 hover:text-gray-200'
            }`}
          >
            <button
              onClick={() => {
                if (novelMetaHook.isGenerating) return;
                if (isFolder) {
                  nodesHook.toggleFolderExpand(node.id);
                } else {
                  if (editor) {
                    nodesHook.updateNodeContent(nodesHook.activeChapterId, editor.getHTML());
                  }
                  nodesHook.setActiveChapterId(node.id);
                  ui.setActiveTab('chapter');
                  ui.closeSidebar();
                }
              }}
              className="flex-1 flex items-center gap-2 text-left truncate cursor-pointer"
            >
              {isFolder ? (
                node.isExpanded ? (
                  <FolderOpen className="w-3.5 h-3.5 text-amber-500 shrink-0 animate-in fade-in duration-200" />
                ) : (
                  <Folder className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                )
              ) : (
                <FileText className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
              )}
              <span className="truncate">{node.title}</span>{!isFolder&&node.outlineIndex!==undefined&&node.outlineIndex>=0&&!chapterProse(node).trim()&&<span title="Bab belum ditulis" className="ml-auto shrink-0 rounded px-1.5 py-0.5 text-[9px] text-gray-400 bg-gray-800/70">Kosong</span>}
            </button>

            <div className="flex items-center gap-0.5 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity ml-1">
              {isFolder && (
                <button 
                  onClick={() => addChapterWithSave(node.id)} 
                  className="p-1.5 lg:p-1 text-gray-500 hover:text-purple-400" 
                  title="Tambah Bab"
                >
                  <Plus className="w-3.5 h-3.5 lg:w-3 lg:h-3" />
                </button>
              )}
              
              <select
                value={node.parentId || 'root'}
                disabled={novelMetaHook.isGenerating}
                onChange={(e) => {
                  const pId = e.target.value === 'root' ? null : e.target.value;
                  nodesHook.moveNode(node.id, pId);
                  ui.showToast("Posisi bab dipindahkan!");
                }}
                onClick={(e) => e.stopPropagation()}
                className="bg-gray-900 text-gray-500 text-[9px] lg:text-[9px] rounded border border-gray-800 py-0.5 lg:py-0.2 px-1 lg:px-0.5 max-w-[56px] lg:max-w-[48px] focus:outline-none"
                title="Pindahkan..."
              >
                <option value="root">Root</option>
                {targetFolders.map(tf => (
                  <option key={tf.id} value={tf.id}>{tf.title}</option>
                ))}
              </select>

              <button disabled={novelMetaHook.isGenerating} onClick={(e) => { e.stopPropagation(); nodesHook.renameNode(node.id, node.title); ui.showToast('Nama berhasil diubah!'); }} className="p-1.5 lg:p-0.5 text-gray-500 hover:text-blue-400" title="Ubah Nama">
                <Pencil className="w-3.5 h-3.5 lg:w-3 lg:h-3" />
              </button>
              <button disabled={novelMetaHook.isGenerating} onClick={(e) => { e.stopPropagation(); nodesHook.deleteNode(node.id, ui.showToast, novelMetaHook.novelMeta, novelMetaHook.saveNovelMeta); }} className="p-1.5 lg:p-0.5 text-gray-500 hover:text-red-400" title="Hapus">
                <Trash2 className="w-3.5 h-3.5 lg:w-3 lg:h-3" />
              </button>
            </div>
          </div>

          {isFolder && (node.isExpanded || search.trim()) && (
            <div className="mt-0.5">
              {renderTreeNodes(node.id, depth + 1)}
            </div>
          )}
        </div>
      );
    });
  };

  return (
    <div className="fictify-shell flex h-dvh bg-[#0d1117] text-gray-200 font-sans overflow-hidden">
      
      {/* Sidebar */}
      {!ui.isZenMode && (
        <>
          {/* Mobile overlay */}
          {ui.isSidebarOpen && (
            <div 
              className="fixed inset-0 bg-black/60 z-[65] lg:hidden"
              onClick={ui.closeSidebar}
            />
          )}
          <div data-testid="studio-sidebar" className={`fixed lg:relative inset-y-0 left-0 z-[70] lg:z-auto w-64 max-w-[90vw] min-h-0 bg-gray-950 border-r border-gray-850 flex flex-col shrink-0 transition-transform duration-300 ${
            ui.isSidebarOpen ? 'translate-x-0 visible' : '-translate-x-full invisible pointer-events-none lg:translate-x-0 lg:visible lg:pointer-events-auto'
          }`}>
          
          {/* Top of Sidebar */}
          <div className="flex-1 min-h-0 overflow-y-auto flex flex-col">
            <div className="p-4 border-b border-gray-900 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Feather className="w-6 h-6 text-purple-500 shrink-0" />
                <h1 className="text-xl font-bold font-mono">Fictify</h1>
              </div>
              <button
                onClick={() => ui.setIsApiSettingsOpen(true)}
                className="p-1.5 text-gray-500 hover:text-purple-400 hover:bg-gray-900/50 rounded-lg transition-all cursor-pointer"
                title="Pengaturan Mesin AI"
              >
                <Cpu className="w-5 h-5" />
              </button>
            </div>
            
            <div className="p-4 flex flex-col gap-4 flex-1 min-h-0 overflow-y-auto">
              <nav className="space-y-1">
                <h3 className="text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-2 px-2">Memulai</h3>
                <button 
                  onClick={() => { ui.setActiveTab('cover'); ui.closeSidebar(); }}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs text-left font-medium transition-colors mb-1 ${ui.activeTab === 'cover' ? 'bg-pink-950/30 text-pink-400 border border-pink-500/20' : 'bg-pink-900/5 hover:bg-pink-900/25 text-pink-400/90 border border-transparent'}`}
                >
                  <ImageIcon className="w-3.5 h-3.5" /> Sampul Buku
                </button>
                <button 
                  onClick={() => { ui.setActiveTab('outliner'); ui.closeSidebar(); }}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs text-left font-medium transition-colors ${ui.activeTab === 'outliner' ? 'bg-indigo-950/30 text-indigo-400 border border-indigo-500/20' : 'bg-purple-950/15 hover:bg-purple-950/30 text-purple-400 border border-purple-500/10'}`}
                >
                  <Wand2 className="w-3.5 h-3.5" /> Auto Novel · Kerangka AI
                </button>
              </nav>

              <nav className="space-y-1">
                <h3 className="text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-2 px-2">Riset & Peta</h3>
                <button 
                  onClick={() => { ui.setActiveTab('world'); ui.closeSidebar(); }}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs text-left transition-colors ${ui.activeTab === 'world' ? 'bg-gray-900 text-purple-400 border border-gray-850' : 'hover:bg-gray-900/40 text-gray-400 border border-transparent'}`}
                >
                  <Globe className="w-3.5 h-3.5" /> Aturan Dunia
                </button>
                <button 
                  onClick={() => { ui.setActiveTab('character'); ui.closeSidebar(); }}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs text-left transition-colors ${ui.activeTab === 'character' ? 'bg-gray-900 text-purple-400 border border-gray-850' : 'hover:bg-gray-900/40 text-gray-400 border border-transparent'}`}
                >
                  <Users className="w-3.5 h-3.5" /> Daftar Karakter
                </button>
                <button 
                  onClick={() => { ui.setActiveTab('mindmap'); ui.closeSidebar(); }}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs text-left font-medium transition-colors ${ui.activeTab === 'mindmap' ? 'bg-purple-950/30 text-purple-400 border border-purple-500/20' : 'hover:bg-gray-900/40 text-gray-400 border border-transparent'}`}
                >
                  <Network className="w-3.5 h-3.5" /> Peta Hubungan
                </button>
                <button 
                  onClick={() => { ui.setActiveTab('chat'); ui.closeSidebar(); }}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs text-left transition-colors ${ui.activeTab === 'chat' ? 'bg-gray-900 text-purple-400 border border-gray-850' : 'hover:bg-gray-900/40 text-gray-400 border border-transparent'}`}
                >
                  <MessageSquare className="w-3.5 h-3.5" /> Diskusi AI (Co-Pilot)
                </button>
                <button 
                  onClick={() => { ui.setActiveTab('notes'); ui.closeSidebar(); }}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs text-left transition-colors ${ui.activeTab === 'notes' ? 'bg-gray-900 text-purple-400 border border-gray-850' : 'hover:bg-gray-900/40 text-gray-400 border border-transparent'}`}
                >
                  <PenTool className="w-3.5 h-3.5" /> Catatan Ide
                </button>
              </nav>

              <button onClick={()=>{if(!novelMetaHook.isGenerating){ui.setActiveTab('bible');ui.closeSidebar();}}} className="w-full rounded-lg border border-gray-800 px-3 py-2.5 text-left text-sm font-medium text-purple-300 hover:bg-purple-900/20">Story Bible &amp; Aturan AI</button>
              <button onClick={()=>{if(!novelMetaHook.isGenerating){ui.setActiveTab('continuity');ui.closeSidebar();}}} className="w-full rounded-lg border border-purple-500/20 px-3 py-2.5 text-left text-sm font-medium text-purple-300 hover:bg-purple-900/20">Timeline &amp; Kontinuitas</button>
              {/* Collapsible Story Tree Nodes */}
              <div>
                <div className="flex items-center justify-between mb-2 px-2">
                  <h3 className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Struktur Buku</h3>
                  <div className="flex items-center gap-1.5">
                    <button disabled={novelMetaHook.isGenerating} onClick={() => nodesHook.addFolder(null)} className="text-gray-500 hover:text-amber-500 transition-colors p-0.5" title="Tambah Folder">
                      <Folder className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={() => addChapterWithSave(null)} className="text-gray-500 hover:text-purple-400 transition-colors p-0.5" title="Tambah Bab Baru">
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                
                <nav className="space-y-0.5 max-h-[220px] overflow-y-auto pr-1">
                  <input aria-label="Cari bab" placeholder="Cari bab…" className="w-full mb-2 rounded-lg bg-gray-900 border border-gray-700 px-2 py-2 text-xs" value={search} onChange={e=>setSearch(e.target.value)}/>
                  {renderTreeNodes(null, 0)}
                </nav>
              </div>

              <div>
                <h3 className="text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-2 px-2">Data Proyek</h3>
                <div className="space-y-1.5 px-2">
                  <button 
                    onClick={handleBackup}
                    className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-xs text-left bg-emerald-950/20 text-emerald-400 hover:bg-emerald-950/40 border border-emerald-500/10 transition-colors"
                  >
                    <DatabaseBackup className="w-3.5 h-3.5" /> Backup Proyek
                  </button>
                  <label 
                    className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-xs text-left bg-blue-950/20 text-blue-400 hover:bg-blue-950/40 border border-blue-500/10 transition-colors cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" /> Load Proyek
                    <input type="file" accept=".fictify,.json" onChange={handleLoadProject} className="hidden" />
                  </label>
                </div>
              </div>
            </div>
          </div>

          <div className="p-3 border-t border-gray-800 bg-gray-950 shrink-0">
            <button aria-label="Perpustakaan novel" onClick={() => { ui.setActiveTab('cloud'); ui.setIsRightPanelOpen(false);ui.closeSidebar(); }}
              className="w-full flex items-center gap-3 p-3 rounded-xl border border-gray-800 hover:border-purple-500/50 bg-gray-900/50 text-left">
              <DatabaseBackup className="w-5 h-5 text-purple-400 shrink-0" />
              <span className="flex-1 min-w-0"><span className="block text-sm font-semibold">Perpustakaan novel</span><span className="block text-xs text-gray-400">Lokal · tanpa akun</span></span>
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
            </button>
          </div>

          </div>
        </>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col pb-16 lg:pb-0">
        {/* Topbar */}
        {!ui.isZenMode && (
          <div className="min-h-14 py-2 gap-2 flex-wrap border-b border-gray-800 bg-gray-900/60 flex items-center justify-between px-3 lg:px-6 shrink-0 relative z-30">
            <div className="flex items-center gap-3">
              <button
                onClick={() => {ui.setIsRightPanelOpen(false);ui.setIsSidebarOpen(true);}}
                className="lg:hidden p-2 text-gray-400 hover:text-white hover:bg-gray-800 rounded-lg transition-colors"
                title="Buka menu" aria-label="Buka menu"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              </button>
              <h2 className="text-sm font-semibold text-gray-300 truncate max-w-[120px] sm:max-w-xs">
                {ui.activeTab === 'world' ? 'Aturan Dunia Novel' : 
                 ui.activeTab === 'character' ? 'Daftar Tokoh Cerita' : 
                 ui.activeTab === 'chat' ? 'Diskusi Penulisan AI' :
                 ui.activeTab === 'notes' ? 'Ide & Corat-coret' :
                 ui.activeTab === 'outliner' ? 'Auto Novel' :
                 ui.activeTab === 'cover' ? 'Pembuat Sampul Buku AI' :
                 ui.activeTab === 'mindmap' ? 'Peta Hubungan Tokoh' :
                 ui.activeTab === 'bible' ? 'Story Bible' :
                 ui.activeTab === 'continuity' ? 'Timeline & Kontinuitas' :
                 ui.activeTab === 'cloud' ? 'Perpustakaan & cadangan' :
                 `Sedang Menulis: ${activeChapterTitle}`}
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 lg:gap-3">
              {ui.activeTab === 'chapter' && (
                <button 
                  onClick={handleSpeak}
                  className={`flex items-center justify-center p-1.5 rounded-full transition-colors ${ui.isSpeaking ? 'bg-blue-500 text-white animate-pulse' : 'text-gray-400 hover:text-blue-400 hover:bg-blue-900/30'}`}
                  title="Bacakan Cerita (Text-to-Speech)" aria-label="Bacakan cerita"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
              )}
              {ui.activeTab === 'chapter' && (
                <button 
                  onClick={() => {
                    const newGoalStr = prompt("Masukkan target kata per bab Anda:", ui.wordGoal.toString());
                    if (newGoalStr) {
                      const parsed = parseInt(newGoalStr);
                      if (!isNaN(parsed) && parsed > 0) {
                        ui.updateWordGoal(parsed);
                        ui.showToast(`Target menulis harian diubah menjadi ${parsed} kata!`);
                      }
                    }
                  }}
                  className="hidden sm:flex items-center gap-2 bg-gray-900/80 pl-3 pr-2 py-1.5 rounded-lg text-xs text-gray-400 font-semibold border border-gray-850 relative overflow-hidden group cursor-pointer"
                  title={`Klik untuk mengubah target bab. Saat ini: ${wordCount} / ${ui.wordGoal} kata`}
                >
                  <Target className="w-3.5 h-3.5 text-yellow-500 animate-pulse relative z-10" />
                  <span className="relative z-10">{wordCount} / {ui.wordGoal}</span>
                  <div className="absolute left-0 top-0 bottom-0 bg-yellow-500/10 z-0 transition-all duration-500" style={{ width: `${progressPercent}%` }}></div>
                  {progressPercent >= 100 && (
                    <div className="absolute left-0 top-0 bottom-0 bg-yellow-500/30 z-0 transition-all duration-500 w-full animate-pulse"></div>
                  )}
                </button>
              )}
              {ui.activeTab === 'chapter' && (
                <button 
                  onClick={() => ui.setIsZenMode(true)}
                  className="hidden sm:flex items-center gap-2 bg-indigo-950/20 hover:bg-indigo-900/30 text-indigo-400 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors border border-indigo-500/10"
                  title="Fokus Mode"
                >
                  <Maximize2 className="w-3.5 h-3.5" /> Zen
                </button>
              )}
              {ui.activeTab === 'chapter' && (
                <button 
                  onClick={() => { ui.setIsRightPanelOpen(!ui.isRightPanelOpen); ui.closeSidebar(); }}
                  className="lg:hidden flex items-center justify-center p-1.5 text-gray-400 hover:text-purple-400 hover:bg-gray-800 rounded-lg transition-colors"
                  title="Buka Asisten AI" aria-label="Buka Asisten AI"
                >
                  <MessageSquare className="w-4 h-4" />
                </button>
              )}
              <div className="relative">
                <button 
                  onClick={() => ui.setIsExportOpen(!ui.isExportOpen)}
                  className="flex items-center gap-2 bg-gray-900 hover:bg-gray-850 text-gray-300 px-2 lg:px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors border border-gray-850"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Ekspor</span>
                </button>
                {ui.isExportOpen && (
                  <div className="absolute top-full right-0 mt-1 bg-gray-900 border border-gray-800 rounded-xl shadow-2xl z-50 min-w-[160px] py-1">
                    <button onClick={() => { handleExport(); ui.setIsExportOpen(false); }} className="w-full flex items-center gap-2 px-3 py-2 text-xs text-gray-300 hover:bg-gray-800 transition-colors text-left">
                      <FileText className="w-3.5 h-3.5 text-gray-500" /> .txt (Plain Text)
                    </button>
                    <button onClick={() => { handleExportHTML(); ui.setIsExportOpen(false); }} className="w-full flex items-center gap-2 px-3 py-2 text-xs text-gray-300 hover:bg-gray-800 transition-colors text-left">
                      <Globe className="w-3.5 h-3.5 text-blue-400" /> .html (Web Page)
                    </button>
                    <button onClick={()=>{void handleExportBook('epub');ui.setIsExportOpen(false);}} className="w-full flex items-center gap-2 px-3 py-2 text-xs text-gray-300 hover:bg-gray-800 text-left"><BookOpen className="w-3.5 h-3.5"/> EPUB (e-book)</button>
                    <button onClick={()=>{void handleExportBook('docx');ui.setIsExportOpen(false);}} className="w-full flex items-center gap-2 px-3 py-2 text-xs text-gray-300 hover:bg-gray-800 text-left"><FileText className="w-3.5 h-3.5"/> Word (DOCX)</button>
                    <button onClick={() => { handleExportPDF(); ui.setIsExportOpen(false); }} className="w-full flex items-center gap-2 px-3 py-2 text-xs text-gray-300 hover:bg-gray-800 transition-colors text-left">
                      <FileText className="w-3.5 h-3.5 text-red-400" /> PDF (Cetak)
                    </button>
                    <div className="border-t border-gray-800 my-1" />
                    <button onClick={() => { handleBackup(); ui.setIsExportOpen(false); }} className="w-full flex items-center gap-2 px-3 py-2 text-xs text-gray-300 hover:bg-gray-800 transition-colors text-left">
                      <DatabaseBackup className="w-3.5 h-3.5 text-emerald-400" /> .fictify (Backup)
                    </button>
                  </div>
                )}
              </div>
              <button
                onClick={() => ui.setIsStatsOpen(true)}
                className="flex items-center justify-center p-1.5 text-gray-400 hover:text-purple-400 hover:bg-gray-800 rounded-lg transition-colors"
                title="Statistik Cerita"
              >
                <BarChart3 className="w-4 h-4" />
              </button>
              <button
                onClick={ui.toggleDarkMode}
                className="flex items-center justify-center p-1.5 text-gray-400 hover:text-yellow-400 hover:bg-gray-800 rounded-lg transition-colors"
                title={ui.isDarkMode ? 'Mode Terang' : 'Mode Gelap'}
              >
                {ui.isDarkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
              {ui.activeTab === 'chapter' && (
                <button
                  onClick={() => {
                    const newSerif = !ui.isSerifFont;
                    ui.setIsSerifFont(newSerif);
                    localStorage.setItem('fictify-serif', String(newSerif));
                    if (editor) {
                      editor.chain().focus().run();
                      document.querySelector('.ProseMirror')?.classList.toggle('font-serif', newSerif);
                    }
                  }}
                  className={`flex items-center justify-center p-1.5 rounded-lg transition-colors ${ui.isSerifFont ? 'text-amber-400 bg-amber-900/20' : 'text-gray-400 hover:text-amber-400 hover:bg-gray-800'}`}
                  title={ui.isSerifFont ? 'Font Sans-serif' : 'Font Serif (Buku)'}
                >
                  <BookOpen className="w-4 h-4" />
                </button>
              )}
              {ui.activeTab === 'chapter' && (
                <button 
                  onClick={() => { void saveStory(); }}
                  className="flex items-center gap-1 bg-purple-600 hover:bg-purple-500 text-white px-2 lg:px-4 py-1.5 rounded-md text-xs font-bold shadow-lg shadow-purple-900/20 transition-all cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Simpan</span>
                </button>
              )}
              {ui.lastSaved && (
                <span className="hidden sm:flex items-center gap-1 text-[10px] text-gray-500">
                  <CheckCircle2 className="w-3 h-3 text-green-500" />
                  {Math.floor((Date.now() - ui.lastSaved.getTime()) / 60000)}m lalu
                </span>
              )}
            </div>
          </div>
        )}

        {/* Zen Mode Escape Button */}
        {ui.isZenMode && ui.activeTab === 'chapter' && (
          <div className="absolute top-4 right-4 z-50">
            <button 
              onClick={() => ui.setIsZenMode(false)}
              className="flex items-center gap-2 bg-gray-900/50 hover:bg-gray-850 text-gray-400 hover:text-white px-3.5 py-2 rounded-xl text-xs font-bold transition-all backdrop-blur"
            >
              <Minimize2 className="w-3.5 h-3.5" /> Keluar Zen Mode
            </button>
          </div>
        )}

        {/* Dynamic Content */}
        <Suspense fallback={<div className="flex-1 flex items-center justify-center p-8 text-gray-500 animate-pulse">Memuat modul...</div>}>
          {renderContent()}
        </Suspense>
        {ui.activeTab==='chapter'&&<ContinuationPanel key={nodesHook.activeChapterId}
          editor={editor} chapterId={nodesHook.activeChapterId} ready={nodesHook.isLoaded&&!!nodesHook.activeChapterId}
          busy={novelMetaHook.isGenerating} online={online} style={ui.writingStyle}
          pendingDraft={!!novelMetaHook.novelMeta?.pendingDraft} hasOutline={!!novelMetaHook.novelMeta}
          setBusy={value=>{setContinuationBusy(value);novelMetaHook.setIsGenerating(value);}}
          isCurrent={()=>activeView.current.tab==='chapter'&&activeView.current.chapterId===nodesHook.activeChapterId&&loadedChapter.current===nodesHook.activeChapterId}
          beforeApply={async()=>{await saveLocalRevision(await snapshot(),'Sebelum melanjutkan cerita');}}
          openOutliner={()=>{if(!novelMetaHook.isGenerating){ui.setIsRightPanelOpen(false);ui.closeSidebar();ui.setActiveTab('outliner');}}}
          onNotify={ui.showToast}
        />}
      </div>

      {/* Right AI Panel (Only visible in Editor mode) */}
      {!ui.isZenMode && ui.activeTab === 'chapter' && (() => {
        const getPreviousChapter = (): { title: string; content: string } | null => {
          const list=orderedChapters(nodesHook.nodes);

          const activeIndex = list.findIndex(ch => ch.id === nodesHook.activeChapterId);
          if (activeIndex > 0) {
            const prev = list[activeIndex - 1];
            return {
              title: prev.title,
              content: prev.content || ''
            };
          }
          return null;
        };

        const prevChapter = getPreviousChapter();

        return (
          <>
            {/* Mobile overlay for right panel */}
            {ui.isRightPanelOpen && (
              <div 
                className="fixed inset-0 bg-black/60 z-40 lg:hidden"
                onClick={() => ui.setIsRightPanelOpen(false)}
              />
            )}
            <div className={`fixed lg:relative inset-y-0 right-0 z-[70] lg:z-auto w-80 max-w-[90vw] lg:w-72 bg-gray-950 border-l border-gray-850 flex flex-col shrink-0 transition-transform duration-300 ${
              ui.isRightPanelOpen ? 'translate-x-0 visible' : 'translate-x-full invisible pointer-events-none lg:translate-x-0 lg:visible lg:pointer-events-auto'
            }`}>
              <div className="flex items-center justify-between p-3 border-b border-gray-850 lg:hidden">
                <span className="text-sm font-semibold text-gray-300">AI Assistant</span>
                <button 
                  onClick={() => ui.setIsRightPanelOpen(false)}
                  className="p-1.5 text-gray-400 hover:text-white hover:bg-gray-800 rounded-lg transition-colors"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
              <AIPanel key={nodesHook.activeChapterId}
                chapterId={nodesHook.activeChapterId}
                onBeforeApply={async()=>{await saveLocalRevision(await snapshot(),'Sebelum revisi AI');}}
                editor={editor} 
                isGenerating={novelMetaHook.isGenerating} 
                setIsGenerating={novelMetaHook.setIsGenerating} 
                previousChapterTitle={prevChapter?.title}
                previousChapterContent={prevChapter?.content}
                writingStyle={ui.writingStyle}
              />
            </div>
          </>
        );
      })()}

      {/* API Settings Modal */}
      <APISettings 
        isOpen={ui.isApiSettingsOpen} 
        onClose={() => ui.setIsApiSettingsOpen(false)} 
        onSaveNotify={() => ui.showToast("Pengaturan AI Berhasil Disimpan!")}
      />

      {/* Toast Notification */}
      {ui.toastMessage && (
        <div role="status" className="fixed bottom-20 left-1/2 -translate-x-1/2 bg-gray-900 text-emerald-400 border border-emerald-500/20 px-6 py-3.5 rounded-full shadow-2xl flex items-center gap-2.5 animate-in slide-in-from-bottom-5 fade-in duration-300 z-[70] backdrop-blur-md">
          <UserCheck className="w-4 h-4" />
          <span className="text-xs font-bold">{ui.toastMessage}</span>
        </div>
      )}

      {/* Stats Modal */}
      {ui.isStatsOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={() => ui.setIsStatsOpen(false)}>
          <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6 max-w-sm w-full mx-4 shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-sm font-bold text-gray-200 flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-purple-400" />
                Statistik Cerita
              </h3>
              <button onClick={() => ui.setIsStatsOpen(false)} className="text-gray-500 hover:text-gray-300 text-lg">×</button>
            </div>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-gray-800/50 rounded-xl p-3 text-center">
                  <div className="text-2xl font-bold text-purple-400">{totalWords.toLocaleString()}</div>
                  <div className="text-[10px] text-gray-500 mt-0.5">Kata dalam novel</div>
                </div>
                <div className="bg-gray-800/50 rounded-xl p-3 text-center">
                  <div className="text-2xl font-bold text-emerald-400">{charCount.toLocaleString()}</div>
                  <div className="text-[10px] text-gray-500 mt-0.5">Total Karakter</div>
                </div>
                <div className="bg-gray-800/50 rounded-xl p-3 text-center">
                  <div className="text-2xl font-bold text-yellow-400">{nodesHook.nodes.filter(n => n.type === 'chapter').length}</div>
                  <div className="text-[10px] text-gray-500 mt-0.5">Jumlah Bab</div>
                </div>
                <div className="bg-gray-800/50 rounded-xl p-3 text-center">
                  <div className="text-2xl font-bold text-blue-400">{characterCount}</div>
                  <div className="text-[10px] text-gray-500 mt-0.5">Karakter Cerita</div>
                </div>
              </div>
              <div className="bg-gray-800/50 rounded-xl p-3">
                <div className="flex justify-between text-xs text-gray-400 mb-2">
                  <span>Target Bab</span>
                  <span>{wordCount} / {ui.wordGoal} kata ({progressPercent.toFixed(0)}%)</span>
                </div>
                <div className="h-2 bg-gray-700 rounded-full overflow-hidden">
                  <div className="h-full bg-gradient-to-r from-purple-500 to-yellow-500 rounded-full transition-all" style={{ width: `${Math.min(progressPercent, 100)}%` }} />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Bottom Navigation */}
      {!ui.isZenMode && (
        <div className="fixed bottom-0 left-0 right-0 z-30 lg:hidden bg-gray-950/95 backdrop-blur border-t border-gray-850 safe-area-bottom">
          <div className="flex items-center justify-around py-2 px-1">
            <button 
              onClick={() => { ui.setActiveTab('chapter'); ui.setIsRightPanelOpen(false);ui.closeSidebar(); }}
              className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-lg transition-colors min-w-[48px] ${ui.activeTab === 'chapter' ? 'text-purple-400' : 'text-gray-500'}`}
            >
              <FileText className="w-5 h-5" />
              <span className="text-[10px]">Tulis</span>
            </button>
            <button 
              onClick={() => { ui.setActiveTab('character'); ui.closeSidebar(); }}
              className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-lg transition-colors min-w-[48px] ${ui.activeTab === 'character' ? 'text-purple-400' : 'text-gray-500'}`}
            >
              <Users className="w-5 h-5" />
              <span className="text-[10px]">Karakter</span>
            </button>
            <button 
              onClick={() => { ui.setActiveTab('chat'); ui.closeSidebar(); }}
              className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-lg transition-colors min-w-[48px] ${ui.activeTab === 'chat' ? 'text-purple-400' : 'text-gray-500'}`}
            >
              <MessageSquare className="w-5 h-5" />
              <span className="text-[10px]">AI Chat</span>
            </button>
            <button 
              onClick={() => { ui.setActiveTab('notes'); ui.closeSidebar(); }}
              className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-lg transition-colors min-w-[48px] ${ui.activeTab === 'notes' ? 'text-purple-400' : 'text-gray-500'}`}
            >
              <PenTool className="w-5 h-5" />
              <span className="text-[10px]">Catatan</span>
            </button>
            <button 
              aria-label="Perpustakaan novel" onClick={() => { ui.setActiveTab('cloud'); ui.setIsRightPanelOpen(false);ui.closeSidebar(); }}
              className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-lg transition-colors min-w-[48px] ${ui.activeTab === 'cloud' ? 'text-purple-400' : 'text-gray-500'}`}
            >
              <DatabaseBackup className="w-5 h-5" />
              <span className="text-[10px]">Novel</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
