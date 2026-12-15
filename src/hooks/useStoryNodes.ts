import { canMove } from '../utils/project';
import { useState, useEffect, useCallback, useRef } from 'react';
import type { StoryNode, NovelMeta } from '../types';
import {
  getNodes,
  setNodes as persistNodes,
} from '../utils/storage';

interface UseStoryNodesReturn {
  nodes: StoryNode[];
  activeChapterId: string;
  setActiveChapterId: (id: string) => void;
  isLoaded: boolean;
  addChapter: (parentId?: string | null) => string | null;
  addFolder: (parentId?: string | null) => void;
  renameNode: (id: string, currentTitle: string) => void;
  deleteNode: (id: string, showToast?: (msg: string) => void, novelMeta?: NovelMeta | null, saveNovelMeta?: (meta: NovelMeta | null) => void) => boolean;
  toggleFolderExpand: (id: string) => void;
  moveNode: (id: string, targetParentId: string | null) => void;
  updateNodeContent: (id: string, content: string) => void;
  saveCurrentToNodes: (editorContent: string) => StoryNode[];
  sortChapters: (a: StoryNode, b: StoryNode) => number;
  getChapterTitle: (id: string) => string;
  setNodes: React.Dispatch<React.SetStateAction<StoryNode[]>>;
}

export function useStoryNodes(): UseStoryNodesReturn {
  const [nodes, setNodes] = useState<StoryNode[]>([]);
  const [activeChapterId, setActiveChapterId] = useState<string>('');
  const [isLoaded, setIsLoaded] = useState(false);
  const nodesRef = useRef(nodes);
  nodesRef.current = nodes;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let savedNodes = await getNodes();
      try {
        const journal = JSON.parse(localStorage.getItem('fictify-editor-recovery') || 'null');
        if (journal && typeof journal.content === 'string' && savedNodes.some(n => n.id === journal.id)) {
          savedNodes = savedNodes.map(n => n.id === journal.id ? {...n,content:journal.content} : n);
          await persistNodes(savedNodes);
          localStorage.removeItem('fictify-editor-recovery');
        }
      } catch { /* preserve stored manuscript */ }
      if (cancelled) return;
      if (!savedNodes.length) {
        const legacy=localStorage.getItem('fictify-chapters');
        if (legacy) {
          try {
            const parsed:unknown=JSON.parse(legacy);
            if (Array.isArray(parsed)) savedNodes=parsed.filter(ch=>ch && typeof ch.id==='string' && typeof ch.title==='string').map(ch=>({id:ch.id,title:ch.title,type:'chapter',parentId:null,content:typeof ch.content==='string'?ch.content:''}));
          } catch { /* legacy source remains intact */ }
        }
        if (!savedNodes.length) {
          const oldContent=localStorage.getItem('story-content');
          savedNodes=[{id:'ch-'+crypto.randomUUID(),title:'Bab 1',type:'chapter',parentId:null,content:oldContent||''}];
        }
      }
      if (!savedNodes.some(n=>n.type==='chapter')) savedNodes=[...savedNodes,{id:'ch-'+crypto.randomUUID(),title:'Bab 1',type:'chapter',parentId:null,content:''}];
      if (cancelled) return;
      setNodes(savedNodes);
      const previous=localStorage.getItem('fictify-active-chapter');
      setActiveChapterId(savedNodes.find(n=>n.id===previous&&n.type==='chapter')?.id || savedNodes.find(n=>n.type==='chapter')!.id);
      if (!cancelled) setIsLoaded(true);
    })().catch(() => { if (!cancelled) window.dispatchEvent(new Event('fictify-save-error')); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => { if (isLoaded && activeChapterId) { try {localStorage.setItem('fictify-active-chapter',activeChapterId);} catch { /* optional preference */ } } },[activeChapterId,isLoaded]);

  useEffect(() => {
    if (isLoaded) {
      void persistNodes(nodes).then(() => {
        try {
          const journal = JSON.parse(localStorage.getItem('fictify-editor-recovery') || 'null');
          if (journal && nodes.some(n => n.id === journal.id && n.content === journal.content)) localStorage.removeItem('fictify-editor-recovery');
        } catch { /* best-effort journal */ }
        window.dispatchEvent(new Event('fictify-save-ok'));
      }).catch(() => window.dispatchEvent(new Event('fictify-save-error')));
    }
  }, [nodes, isLoaded]);

  const updateNodeContent = useCallback((id: string, content: string) => {
    setNodes(prev => prev.map(n => n.id === id && n.content!==content ? { ...n, content,quality:undefined } : n));
  }, []);

  const saveCurrentToNodes = useCallback((editorContent: string): StoryNode[] => {
    const updated = nodesRef.current.map(n => n.id === activeChapterId ? {...n,content:editorContent} : n);
    setNodes(updated);
    return updated;
  }, [activeChapterId]);

  const addChapter = useCallback((parentId: string | null = null) => {
    const newId = 'ch-' + crypto.randomUUID();
    setNodes(prev => {
      const chapterCount = prev.filter(n => n.type === 'chapter').length;
      const newChapter: StoryNode = {
        id: newId,
        title: `Bab ${chapterCount + 1}: Bab Baru`,
        type: 'chapter',
        parentId,
        content: '',
      };
      return [...prev, newChapter];
    });
    return newId;
  }, []);

  const addFolder = useCallback((parentId: string | null = null) => {
    setNodes(prev => {
      const folderCount = prev.filter(n => n.type === 'folder').length;
      const newFolder: StoryNode = {
        id: `fold-${Date.now()}`,
        title: `Folder ${folderCount + 1}`,
        type: 'folder',
        parentId,
        isExpanded: true,
      };
      return [...prev, newFolder];
    });
  }, []);

  const renameNode = useCallback((id: string, currentTitle: string) => {
    const newTitle = prompt("Masukkan nama baru:", currentTitle);
    if (newTitle?.trim()) {
      setNodes(prev => prev.map(n => n.id === id ? { ...n, title: newTitle.trim() } : n));
    }
  }, []);

  const deleteNode = useCallback((
    id: string,
    showToast?: (msg: string) => void,
    novelMeta?: NovelMeta | null,
    saveNovelMeta?: (meta: NovelMeta | null) => void,
  ): boolean => {
    const nodeToDelete = nodes.find(n => n.id === id);
    if (!nodeToDelete) return false;

    const isChapter = nodeToDelete.type === 'chapter';
    const confirmMsg = isChapter
      ? "Yakin ingin menghapus bab ini secara permanen?"
      : "Yakin ingin menghapus folder ini beserta seluruh isinya secara permanen?";

    if (!confirm(confirmMsg)) return false;

    let idsToDelete = [id];
    if (!isChapter) {
      const findChildrenIds = (parentId: string): string[] => {
        const children = nodes.filter(n => n.parentId === parentId);
        const childIds = children.map(c => c.id);
        children.forEach(c => {
          if (c.type === 'folder') {
            childIds.push(...findChildrenIds(c.id));
          }
        });
        return childIds;
      };
      idsToDelete = [...idsToDelete, ...findChildrenIds(id)];
    }

    const updated = nodes.filter(n => !idsToDelete.includes(n.id));
    if (updated.filter(n => n.type === 'chapter').length === 0) {
      alert("Novel harus memiliki setidaknya 1 bab.");
      return false;
    }

    if (idsToDelete.includes(activeChapterId)) {
      const remainingChapters = updated.filter(n => n.type === 'chapter');
      setActiveChapterId(remainingChapters[0].id);
    }

    if (novelMeta && saveNovelMeta) {
      const generated=updated.filter(n=>n.type==='chapter'&&(novelMeta.outlineId?n.outlineId===novelMeta.outlineId:n.id.startsWith('ch-gen-')));
      const remainingGenChapters=generated.length?Math.max(...generated.map((n,i)=>(n.outlineIndex??(Number(n.id.split('-').pop())||i))+1)):0;
      const chapterSummaries = { ...novelMeta.chapterSummaries };
      idsToDelete.forEach(delId => delete chapterSummaries[delId]);
      const memoryRecords={...novelMeta.memoryRecords};idsToDelete.forEach(delId=>delete memoryRecords[delId]);
      const updatedMeta: NovelMeta = {
        ...novelMeta,
        generatedBabCount: remainingGenChapters,
        chapterSummaries,memoryRecords,
        memoryStale: true,
        isComplete: remainingGenChapters >= novelMeta.targetBabCount,
      };
      saveNovelMeta(updatedMeta);
    }

    setNodes(updated);
    if (showToast) showToast(isChapter ? "Bab dihapus" : "Folder dihapus");
    return true;
  }, [nodes, activeChapterId]);

  const toggleFolderExpand = useCallback((id: string) => {
    setNodes(prev => prev.map(n => n.id === id ? { ...n, isExpanded: !n.isExpanded } : n));
  }, []);

  const moveNode = useCallback((id: string, targetParentId: string | null) => {
    setNodes(prev => canMove(prev,id,targetParentId) ? prev.map(n => n.id === id ? {...n,parentId:targetParentId} : n) : prev);
  }, []);

  const sortChapters = useCallback((a: StoryNode, b: StoryNode) => {
    if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
    const matchA = a.title.match(/Bab\s*(\d+)/i);
    const matchB = b.title.match(/Bab\s*(\d+)/i);
    if (!matchA && !matchB) return a.title.localeCompare(b.title);
    if (!matchA) return 1;
    if (!matchB) return -1;
    return parseInt(matchA[1]) - parseInt(matchB[1]);
  }, []);

  const getChapterTitle = useCallback((id: string) => {
    return nodes.find(n => n.id === id && n.type === 'chapter')?.title || 'Bab';
  }, [nodes]);

  return {
    nodes,
    activeChapterId,
    setActiveChapterId,
    isLoaded,
    addChapter,
    addFolder,
    renameNode,
    deleteNode,
    toggleFolderExpand,
    moveNode,
    updateNodeContent,
    saveCurrentToNodes,
    sortChapters,
    getChapterTitle,
    setNodes,
  };
}
