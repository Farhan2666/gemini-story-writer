import React, { useEffect, Suspense, lazy } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import { 
  Globe, Users, Save, Loader2, Plus, Download, FileText, Pencil, 
  Trash2, MessageSquare, PenTool, DatabaseBackup, Upload, Wand2, 
  Maximize2, Minimize2, Volume2, Target, Image as ImageIcon,
  Folder, FolderOpen, Network, Cloud, LogIn, UserCheck, Cpu, Feather,
  Sun, Moon, BarChart3, CheckCircle2, BookOpen
} from 'lucide-react';

import AIPanel from './components/AIPanel';

const CharacterManager = lazy(() => import('./components/CharacterManager'));
const WorldManager = lazy(() => import('./components/WorldManager'));
const AIChatPanel = lazy(() => import('./components/AIChatPanel'));
const NotesManager = lazy(() => import('./components/NotesManager'));
const Outliner = lazy(() => import('./components/Outliner'));
const CoverGenerator = lazy(() => import('./components/CoverGenerator'));
const CloudManager = lazy(() => import('./components/CloudManager'));
const CharacterMindMap = lazy(() => import('./components/CharacterMindMap'));
const APISettings = lazy(() => import('./components/APISettings'));

import { useUISettings } from './hooks/useUISettings';
import { useStoryNodes } from './hooks/useStoryNodes';
import { useNovelMeta } from './hooks/useNovelMeta';
import { useCloudSync } from './hooks/useCloudSync';

import type { StoryNode } from './types';

export default function App() {
  const ui = useUISettings();
  const nodesHook = useStoryNodes();
  const novelMetaHook = useNovelMeta();
  const cloudHook = useCloudSync();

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
    novelMetaHook.loadNovelMeta();
    cloudHook.loadUser();
  }, []);

  // Update editor when active chapter changes
  useEffect(() => {
    if (editor && nodesHook.isLoaded) {
      const activeCh = nodesHook.nodes.find(n => n.id === nodesHook.activeChapterId && n.type === 'chapter');
      if (activeCh) {
        editor.commands.setContent(activeCh.content || '', { emitUpdate: false });
      }
    }
  }, [nodesHook.activeChapterId, editor, nodesHook.nodes, nodesHook.isLoaded]);

  const saveStory = () => {
    if (editor) {
      const newContent = editor.getHTML();
      nodesHook.updateNodeContent(nodesHook.activeChapterId, newContent);
      ui.showToast('Bab berhasil disimpan!');

      if (cloudHook.user) {
        const freshNodes = nodesHook.nodes.map(n =>
          n.id === nodesHook.activeChapterId ? { ...n, content: newContent } : n
        );
        cloudHook.triggerCloudSyncDirectly(freshNodes, editor);
      }
    }
  };

  // Automated Simulated Cloud Sync every 30 seconds
  useEffect(() => {
    if (!cloudHook.user || novelMetaHook.novelMeta?.isComplete) return;
    const interval = setInterval(() => {
      cloudHook.triggerCloudSyncDirectly(nodesHook.nodes, editor);
    }, 30000);
    return () => clearInterval(interval);
  }, [cloudHook.user, nodesHook.nodes, novelMetaHook.novelMeta?.isComplete]);

  // Compile full novel recursively
  const compileContentRecursively = (sourceNodes: StoryNode[], parentId: string | null, depth = 0): string => {
    const levelNodes = sourceNodes.filter(n => n.parentId === parentId);
    const sortedNodes = [...levelNodes].sort(nodesHook.sortChapters);

    let text = "";
    sortedNodes.forEach(node => {
      if (node.type === 'folder') {
        const indent = "  ".repeat(depth);
        text += `\n${indent}=== FOLDER: ${node.title.toUpperCase()} ===\n`;
        text += compileContentRecursively(sourceNodes, node.id, depth + 1);
      } else {
        const indent = "  ".repeat(depth);
        text += `\n${indent}--- ${node.title.toUpperCase()} ---\n\n`;
        
        const tempDiv = document.createElement('div');
        tempDiv.innerHTML = node.content || "";
        const paragraphs = tempDiv.querySelectorAll('p, h1, h2, h3, h4, h5, h6, li');
        if (paragraphs.length > 0) {
          paragraphs.forEach(p => {
            text += indent + p.textContent + "\n\n";
          });
        } else {
          text += indent + tempDiv.innerText + "\n\n";
        }
      }
    });
    return text;
  };

  const handleExport = () => {
    let exportText = "=== NOVEL SAYA (STRUKTUR HIERARKI) ===\n\n";
    
    const currentEditorContent = editor?.getHTML() || "";
    const updatedNodes = nodesHook.nodes.map(n => 
      n.id === nodesHook.activeChapterId ? { ...n, content: currentEditorContent } : n
    );
    nodesHook.setNodes(updatedNodes);

    exportText += compileContentRecursively(updatedNodes, null, 0);
    
    const blob = new Blob([exportText], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Novel_Fictify.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportHTML = () => {
    const currentEditorContent = editor?.getHTML() || "";
    const updatedNodes = nodesHook.nodes.map(n => 
      n.id === nodesHook.activeChapterId ? { ...n, content: currentEditorContent } : n
    );
    nodesHook.setNodes(updatedNodes);

    let html = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>FICTIFY - Novel</title>';
    html += '<style>body{max-width:800px;margin:40px auto;padding:20px;font-family:Georgia,serif;line-height:1.8;color:#333}';
    html += 'h1{text-align:center;border-bottom:2px solid #7c3aed;padding-bottom:10px}';
    html += 'h2{color:#7c3aed;margin-top:30px}';
    html += '.chapter{margin-bottom:40px}</style></head><body>';
    html += '<h1>📖 Novel Saya</h1>';
    
    const buildHTML = (parentId: string | null) => {
      const children = updatedNodes.filter(n => n.parentId === parentId);
      children.forEach(node => {
        if (node.type === 'folder') {
          html += `<h2>📁 ${node.title}</h2>`;
          buildHTML(node.id);
        } else {
          html += `<div class="chapter"><h3>${node.title}</h3><div>${node.content || ''}</div></div>`;
        }
      });
    };
    buildHTML(null);
    html += '</body></html>';
    
    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Novel_Fictify.html';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportPDF = () => {
    window.print();
  };

  const handleBackup = () => {
    const currentEditorContent = editor?.getHTML() || "";
    const updatedNodes = nodesHook.nodes.map(n => 
      n.id === nodesHook.activeChapterId ? { ...n, content: currentEditorContent } : n
    );
    
    const projectData = {
      version: "3.0",
      nodes: updatedNodes,
      characters: JSON.parse(localStorage.getItem('fictify-characters') || '[]'),
      world: JSON.parse(localStorage.getItem('fictify-worldview') || '{}'),
      notes: localStorage.getItem('fictify-notes') || '',
      novelMeta: novelMetaHook.novelMeta,
    };

    const blob = new Blob([JSON.stringify(projectData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Novel_Saya.fictify';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleLoadProject = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const content = e.target?.result as string;
        const data = JSON.parse(content);

        if (data.nodes) {
          if (!Array.isArray(data.nodes)) {
            throw new Error('Format file tidak valid: nodes harus berupa array');
          }
          if (!data.nodes.every((n: any) => n && typeof n.id === 'string' && typeof n.title === 'string' && (n.type === 'chapter' || n.type === 'folder'))) {
            throw new Error('Format node tidak valid: setiap node harus memiliki id, title, dan type yang benar');
          }
          nodesHook.setNodes(data.nodes);
          const firstCh = data.nodes.find((n: any) => n.type === 'chapter');
          if (firstCh) {
            nodesHook.setActiveChapterId(firstCh.id);
            editor?.commands.setContent(firstCh.content || '');
          }
        } else if (data.chapters) {
          if (!Array.isArray(data.chapters)) {
            throw new Error('Format file tidak valid: chapters harus berupa array');
          }
          const migrated: StoryNode[] = data.chapters.map((ch: any) => ({
            id: ch.id,
            title: ch.title,
            type: 'chapter' as const,
            parentId: null,
            content: ch.content
          }));
          nodesHook.setNodes(migrated);
          nodesHook.setActiveChapterId(migrated[0].id);
          editor?.commands.setContent(migrated[0].content || '');
        }

        if (data.characters) localStorage.setItem('fictify-characters', JSON.stringify(data.characters));
        if (data.world) localStorage.setItem('fictify-worldview', JSON.stringify(data.world));
        if (data.notes !== undefined) localStorage.setItem('fictify-notes', data.notes);
        if (data.novelMeta) {
          localStorage.setItem('fictify-novel-meta', JSON.stringify(data.novelMeta));
          novelMetaHook.setNovelMeta(data.novelMeta);
        }

        ui.showToast("Proyek berhasil dipulihkan!");
        setTimeout(() => window.location.reload(), 1000);
      } catch {
        ui.showToast("File proyek tidak valid atau rusak.");
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  };

  const handleRestoreFromCloud = (cloudData: any) => {
    if (cloudData.nodes) {
      nodesHook.setNodes(cloudData.nodes);
      const firstCh = cloudData.nodes.find((n: any) => n.type === 'chapter');
      if (firstCh) {
        nodesHook.setActiveChapterId(firstCh.id);
        if (editor) editor.commands.setContent(firstCh.content || '');
      }
    }
    if (cloudData.characters) localStorage.setItem('fictify-characters', JSON.stringify(cloudData.characters));
    if (cloudData.world) localStorage.setItem('fictify-worldview', JSON.stringify(cloudData.world));
    if (cloudData.notes !== undefined) localStorage.setItem('fictify-notes', cloudData.notes);
    if (cloudData.novelMeta) {
      localStorage.setItem('fictify-novel-meta', JSON.stringify(cloudData.novelMeta));
      novelMetaHook.setNovelMeta(cloudData.novelMeta);
    }

    ui.showToast("Restorasi data dari Fictify Berhasil!");
    setTimeout(() => window.location.reload(), 800);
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
    if (editor) {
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

  const wordCount = editor ? editor.getText().trim().split(/\s+/).filter(w => w.length > 0).length : 0;
  const charCount = editor ? editor.getText().replace(/\s/g, '').length : 0;
  const progressPercent = Math.min((wordCount / ui.wordGoal) * 100, 100);
  const chapterCount = nodesHook.nodes.filter(n => n.type === 'chapter').length;
  const characters = (() => { try { return JSON.parse(localStorage.getItem('fictify-characters') || '[]'); } catch { return []; } })();

  const renderContent = () => {
    if (!nodesHook.isLoaded) {
      return (
        <div className="flex-1 flex items-center justify-center">
          <div className="flex items-center gap-3 bg-gray-800/50 px-6 py-4 rounded-xl border border-purple-500/20">
            <Loader2 className="w-5 h-5 text-purple-400 animate-spin" />
            <span className="text-purple-200 font-medium">Memuat Proyek...</span>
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
    if (ui.activeTab === 'cloud') {
      return (
        <CloudManager 
          user={cloudHook.user}
          setUser={cloudHook.setUser}
          syncStatus={cloudHook.syncStatus}
          triggerSync={() => cloudHook.triggerCloudSyncDirectly(nodesHook.nodes, editor)}
          onRestore={handleRestoreFromCloud}
          wordCount={wordCount}
          chapterCount={chapterCount}
        />
      );
    }
    return (
        <div className={`flex-1 overflow-auto p-3 sm:p-6 lg:p-8 relative transition-all duration-500 ${ui.isZenMode ? 'bg-black' : ''}`}>
        <div className={`max-w-3xl mx-auto rounded-xl shadow-xl overflow-hidden relative transition-all duration-500 ${ui.isZenMode ? 'bg-black border-transparent' : 'bg-gray-800/30 border border-gray-700/50'}`}>
           
            {m && (
             <div className="px-4 pt-4 pb-0 flex items-center justify-between border-b border-gray-700/30">
               <div className="flex items-center gap-2">
                 <div className="flex gap-1">
                    {Array.from({ length: Math.min(m.targetBabCount, 50) }).map((_, i) => (
                      <div
                        key={i}
                        className={`w-2 h-2 rounded-full ${
                          i < m.generatedBabCount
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
                    {m.generatedBabCount} / {m.targetBabCount} bab
                    {m.isComplete && ' ✅ Selesai'}
                  </span>
                </div>
                <div className="flex gap-2">
                   {!m.isComplete && m.generatedBabCount < m.targetBabCount && (
                    <button
                       onClick={() => novelMetaHook.generateNextChapter(
                         editor, nodesHook.nodes, nodesHook.activeChapterId,
                         nodesHook.setNodes, nodesHook.setActiveChapterId, ui.showToast,
                         ui.writingStyle,
                       )}
                      disabled={novelMetaHook.isGenerating}
                      className="flex items-center gap-1.5 bg-purple-600 hover:bg-purple-500 disabled:bg-purple-800/50 text-white px-3 py-1.5 rounded-lg text-xs font-bold shadow-lg shadow-purple-900/20 transition-all cursor-pointer disabled:cursor-not-allowed"
                    >
                      {novelMetaHook.isGenerating ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Wand2 className="w-3.5 h-3.5" />
                      )}
                      {novelMetaHook.isGenerating ? 'Menulis...' : 'Generate Bab Selanjutnya'}
                    </button>
                  )}
                   {!m.isComplete && (
                    <button
                      onClick={novelMetaHook.handleTamatkanCerita}
                      disabled={novelMetaHook.isGenerating}
                     className="flex items-center gap-1.5 bg-gray-800 hover:bg-gray-700 text-gray-300 px-3 py-1.5 rounded-lg text-xs font-bold border border-gray-700 transition-all cursor-pointer disabled:opacity-50"
                   >
                     Tamatkan Cerita
                   </button>
                 )}
               </div>
             </div>
           )}

           <EditorContent editor={editor} className="min-h-[60vh] max-h-[70vh] overflow-y-auto" />
           
           {novelMetaHook.isGenerating && (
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

    return sortedNodes.map(node => {
      const isFolder = node.type === 'folder';
      const isSelected = ui.activeTab === 'chapter' && nodesHook.activeChapterId === node.id;
      const targetFolders = nodesHook.nodes.filter(n => n.type === 'folder' && n.id !== node.id);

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
                if (isFolder) {
                  nodesHook.toggleFolderExpand(node.id);
                } else {
                  if (editor) {
                    nodesHook.updateNodeContent(nodesHook.activeChapterId, editor.getHTML());
                  }
                  nodesHook.setActiveChapterId(node.id);
                  ui.setActiveTab('chapter');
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
              <span className="truncate">{node.title}</span>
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

              <button onClick={(e) => { e.stopPropagation(); nodesHook.renameNode(node.id, node.title); ui.showToast('Nama berhasil diubah!'); }} className="p-1.5 lg:p-0.5 text-gray-500 hover:text-blue-400" title="Ubah Nama">
                <Pencil className="w-3.5 h-3.5 lg:w-3 lg:h-3" />
              </button>
              <button onClick={(e) => { e.stopPropagation(); nodesHook.deleteNode(node.id, ui.showToast, novelMetaHook.novelMeta, novelMetaHook.saveNovelMeta); }} className="p-1.5 lg:p-0.5 text-gray-500 hover:text-red-400" title="Hapus">
                <Trash2 className="w-3.5 h-3.5 lg:w-3 lg:h-3" />
              </button>
            </div>
          </div>

          {isFolder && node.isExpanded && (
            <div className="mt-0.5">
              {renderTreeNodes(node.id, depth + 1)}
            </div>
          )}
        </div>
      );
    });
  };

  return (
    <div className="flex h-screen bg-[#0d1117] text-gray-200 font-sans overflow-hidden">
      
      {/* Ambient Background with gradient + starfield */}
      <div className="relative" style={{ position: 'fixed', inset: 0, zIndex: -1 }}>
        <div style={{
          position: 'absolute', inset: 0,
          background: 'linear-gradient(-45deg, #0f0c29, #1a1a3e, #16213e, #0f3460)',
          backgroundSize: '400% 400%',
          animation: 'gradBg 15s ease infinite',
        }} />
        <div className="light-star-field" style={{
          position: 'absolute', inset: 0,
          backgroundImage: `
            radial-gradient(1px 1px at 20% 30%, rgba(255,255,255,0.7) 50%, transparent 50%),
            radial-gradient(1px 1px at 40% 70%, rgba(255,255,255,0.5) 50%, transparent 50%),
            radial-gradient(1.5px 1.5px at 60% 20%, rgba(255,255,255,0.8) 50%, transparent 50%),
            radial-gradient(1px 1px at 80% 50%, rgba(255,255,255,0.6) 50%, transparent 50%),
            radial-gradient(1px 1px at 10% 80%, rgba(255,255,255,0.4) 50%, transparent 50%),
            radial-gradient(1.5px 1.5px at 90% 10%, rgba(255,255,255,0.7) 50%, transparent 50%),
            radial-gradient(1px 1px at 30% 40%, rgba(255,255,255,0.5) 50%, transparent 50%),
            radial-gradient(1px 1px at 70% 90%, rgba(255,255,255,0.6) 50%, transparent 50%),
            radial-gradient(1px 1px at 50% 10%, rgba(255,255,255,0.4) 50%, transparent 50%),
            radial-gradient(2px 2px at 35% 60%, rgba(255,255,255,0.9) 50%, transparent 50%)
          `,
        }} />
        <style>{`
          @keyframes gradBg { 0%{background-position:0% 50%} 50%{background-position:100% 50%} 100%{background-position:0% 50%} }
          .light-star-field { mix-blend-mode: screen; }
        `}</style>
      </div>
      
      {/* Daily Writing Quote - subtle overlay */}
      <div className="fixed bottom-24 right-4 z-10 max-w-[200px] hidden lg:block opacity-40 hover:opacity-70 transition-opacity duration-500">
        <div className="daily-quote text-[10px] text-gray-400 italic leading-relaxed">
          "Satu kata hari ini, satu halaman besok. Teruslah menulis."
        </div>
      </div>
      
      {/* Sidebar */}
      {!ui.isZenMode && (
        <>
          {/* Mobile overlay */}
          {ui.isSidebarOpen && (
            <div 
              className="fixed inset-0 bg-black/60 z-40 lg:hidden"
              onClick={ui.closeSidebar}
            />
          )}
          <div className={`fixed lg:relative inset-y-0 left-0 z-50 lg:z-auto w-64 bg-gray-950 border-r border-gray-850 flex flex-col shrink-0 transition-transform duration-300 ${
            ui.isSidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
          }`}>
          
          {/* Top of Sidebar */}
          <div className="flex-1 overflow-y-auto flex flex-col">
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
            
            <div className="p-4 flex flex-col gap-5 flex-1">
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
                  <Wand2 className="w-3.5 h-3.5" /> AI Outliner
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

              {/* Collapsible Story Tree Nodes */}
              <div>
                <div className="flex items-center justify-between mb-2 px-2">
                  <h3 className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">Struktur Buku</h3>
                  <div className="flex items-center gap-1.5">
                    <button onClick={() => nodesHook.addFolder(null)} className="text-gray-500 hover:text-amber-500 transition-colors p-0.5" title="Tambah Folder">
                      <Folder className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={() => addChapterWithSave(null)} className="text-gray-500 hover:text-purple-400 transition-colors p-0.5" title="Tambah Bab Baru">
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                
                <nav className="space-y-0.5 max-h-[220px] overflow-y-auto pr-1">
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

          {/* Bottom of Sidebar: Login/Cloud Sync Status widget */}
          <div className="p-3 border-t border-gray-900 bg-gray-950 shrink-0">
            <button
              onClick={() => { ui.setActiveTab('cloud'); ui.closeSidebar(); }}
              className={`w-full flex items-center justify-between p-3.5 rounded-xl border transition-all text-left ${
                cloudHook.user 
                  ? 'bg-purple-950/15 border-purple-500/20 hover:bg-purple-950/30' 
                  : 'bg-gray-900/50 border-gray-800/80 hover:bg-gray-900 hover:border-gray-700'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {cloudHook.user ? (
                  <div className="w-8 h-8 rounded-lg bg-purple-900/40 border border-purple-500/30 flex items-center justify-center text-sm shrink-0">
                    {cloudHook.user.avatar.substring(0, 2)}
                  </div>
                ) : (
                  <div className="w-8 h-8 rounded-lg bg-gray-800 border border-gray-700 flex items-center justify-center shrink-0">
                    <Cloud className="w-4 h-4 text-gray-500" />
                  </div>
                )}

                <div className="min-w-0">
                  <h4 className="text-xs font-bold text-gray-200 truncate leading-tight">
                    {cloudHook.user ? cloudHook.user.penName : 'Offline Workspace'}
                  </h4>
                  <p className="text-[9px] text-gray-500 mt-0.5 truncate font-medium">
                    {cloudHook.user ? 'Fictify Sync Aktif' : 'Masuk Akun'}
                  </p>
                </div>
              </div>

              {cloudHook.user ? (
                <span className={`w-2 h-2 rounded-full shrink-0 ${
                  cloudHook.syncStatus === 'syncing' ? 'bg-amber-400 animate-ping' :
                  cloudHook.syncStatus === 'synced' ? 'bg-emerald-400' : 'bg-purple-500'
                }`} />
              ) : (
                <LogIn className="w-3.5 h-3.5 text-gray-500" />
              )}
            </button>
          </div>

          </div>
        </>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col pb-16 lg:pb-0">
        {/* Topbar */}
        {!ui.isZenMode && (
          <div className="h-14 border-b border-gray-850 bg-gray-900/30 backdrop-blur flex items-center justify-between px-3 lg:px-6 shrink-0 relative z-30">
            <div className="flex items-center gap-3">
              <button
                onClick={() => ui.setIsSidebarOpen(true)}
                className="lg:hidden p-2 text-gray-400 hover:text-white hover:bg-gray-800 rounded-lg transition-colors"
                title="Open menu"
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
                 ui.activeTab === 'outliner' ? 'Pembuat Kerangka Cerita AI' :
                 ui.activeTab === 'cover' ? 'Pembuat Sampul Buku AI' :
                 ui.activeTab === 'mindmap' ? 'Peta Hubungan Tokoh' :
                 ui.activeTab === 'cloud' ? 'Manajemen Sinkronisasi Fictify' :
                 `Sedang Menulis: ${activeChapterTitle}`}
              </h2>
            </div>
            <div className="flex items-center gap-1.5 lg:gap-3">
              {ui.activeTab === 'chapter' && (
                <button 
                  onClick={handleSpeak}
                  className={`flex items-center justify-center p-1.5 rounded-full transition-colors ${ui.isSpeaking ? 'bg-blue-500 text-white animate-pulse' : 'text-gray-400 hover:text-blue-400 hover:bg-blue-900/30'}`}
                  title="Bacakan Cerita (Text-to-Speech)"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
              )}
              {ui.activeTab === 'chapter' && (
                <button 
                  onClick={() => {
                    const newGoalStr = prompt("Masukkan target kata menulis harian Anda:", ui.wordGoal.toString());
                    if (newGoalStr) {
                      const parsed = parseInt(newGoalStr);
                      if (!isNaN(parsed) && parsed > 0) {
                        ui.updateWordGoal(parsed);
                        ui.showToast(`Target menulis harian diubah menjadi ${parsed} kata!`);
                      }
                    }
                  }}
                  className="hidden sm:flex items-center gap-2 bg-gray-900/80 pl-3 pr-2 py-1.5 rounded-lg text-xs text-gray-400 font-semibold border border-gray-850 relative overflow-hidden group cursor-pointer"
                  title={`Klik untuk mengubah target harian. Saat ini: ${wordCount} / ${ui.wordGoal} kata`}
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
                  title="Toggle AI Panel"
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
                  onClick={() => { saveStory(); ui.setLastSaved(new Date()); }}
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
      </div>

      {/* Right AI Panel (Only visible in Editor mode) */}
      {!ui.isZenMode && ui.activeTab === 'chapter' && (() => {
        const getPreviousChapter = (): { title: string; content: string } | null => {
          const list: StoryNode[] = [];
          const traverse = (parentId: string | null) => {
            const levelNodes = nodesHook.nodes.filter(n => n.parentId === parentId);
            const sorted = [...levelNodes].sort(nodesHook.sortChapters);
            sorted.forEach(node => {
              if (node.type === 'folder') {
                traverse(node.id);
              } else {
                list.push(node);
              }
            });
          };
          traverse(null);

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
            <div className={`fixed lg:relative inset-y-0 right-0 z-50 lg:z-auto w-80 lg:w-[28rem] bg-gray-950 border-l border-gray-850 flex flex-col shrink-0 transition-transform duration-300 ${
              ui.isRightPanelOpen ? 'translate-x-0' : 'translate-x-full lg:translate-x-0'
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
              <AIPanel 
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
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 bg-gray-900 text-emerald-400 border border-emerald-500/20 px-6 py-3.5 rounded-full shadow-2xl flex items-center gap-2.5 animate-in slide-in-from-bottom-5 fade-in duration-300 z-[70] backdrop-blur-md">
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
                  <div className="text-2xl font-bold text-purple-400">{wordCount.toLocaleString()}</div>
                  <div className="text-[10px] text-gray-500 mt-0.5">Total Kata</div>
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
                  <div className="text-2xl font-bold text-blue-400">{Object.keys(characters).length}</div>
                  <div className="text-[10px] text-gray-500 mt-0.5">Karakter Cerita</div>
                </div>
              </div>
              <div className="bg-gray-800/50 rounded-xl p-3">
                <div className="flex justify-between text-xs text-gray-400 mb-2">
                  <span>Target Harian</span>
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
        <div className="fixed bottom-0 left-0 right-0 z-[60] lg:hidden bg-gray-950/95 backdrop-blur border-t border-gray-850 safe-area-bottom">
          <div className="flex items-center justify-around py-2 px-1">
            <button 
              onClick={() => { ui.setActiveTab('chapter'); ui.closeSidebar(); }}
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
              onClick={() => { ui.setActiveTab('cloud'); ui.closeSidebar(); }}
              className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-lg transition-colors min-w-[48px] ${ui.activeTab === 'cloud' ? 'text-purple-400' : 'text-gray-500'}`}
            >
              <Cloud className="w-5 h-5" />
              <span className="text-[10px]">Cloud</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
