import { canMove } from '../utils/project';
import { useState, useEffect, useCallback, useRef } from 'react';
import type { StoryNode, NovelMeta } from '../types';
import {
  getNodes,
  setNodes as persistNodes,
  migrateFromLocalStorage,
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
      await migrateFromLocalStorage();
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
      if (savedNodes.length > 0) {
        setNodes(savedNodes);
        const firstChapter = savedNodes.find(n => n.type === 'chapter');
        if (firstChapter) {
          setActiveChapterId(firstChapter.id);
        }
      } else {
        const savedChapters = localStorage.getItem('fictify-chapters');
        if (savedChapters) {
          try {
            const parsedChapters = JSON.parse(savedChapters);
            if (parsedChapters?.length > 0) {
              const migrated: StoryNode[] = parsedChapters.map((ch: any) => ({
                id: ch.id,
                title: ch.title,
                type: 'chapter' as const,
                parentId: null,
                content: ch.content
              }));
              setNodes(migrated);
              setActiveChapterId(migrated[0].id);
              persistNodes(migrated);
            }
          } catch { /* silent */ }
        } else {
          const oldContent = localStorage.getItem('story-content');
          if (oldContent) {
            const migrated: StoryNode[] = [{ id: 'ch-1', title: 'Bab 1', type: 'chapter' as const, parentId: null, content: oldContent }];
            setNodes(migrated);
            setActiveChapterId(migrated[0].id);
            await persistNodes(migrated);
          } else {
            const chapter: StoryNode = { id:'ch-'+crypto.randomUUID(),title:'Bab 1',type:'chapter',parentId:null,content:'' };
            setNodes([chapter]);setActiveChapterId(chapter.id);await persistNodes([chapter]);
          }
        }
      }
      if (!cancelled) setIsLoaded(true);
    })().catch(() => { if (!cancelled) window.dispatchEvent(new Event('fictify-save-error')); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (isLoaded) {
      void persistNodes(nodes).then(() => {
        try {
          const journal = JSON.parse(localStorage.getItem('fictify-editor-recovery') || 'null');
          if (journal && nodes.some(n => n.id === journal.id && n.content === journal.content)) localStorage.removeItem('fictify-editor-recovery');
        } catch { /* best-effort journal */ }
      }).catch(() => window.dispatchEvent(new Event('fictify-save-error')));
    }
  }, [nodes, isLoaded]);

  const updateNodeContent = useCallback((id: string, content: string) => {
    setNodes(prev => prev.map(n => n.id === id ? { ...n, content } : n));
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
      const remainingGenChapters = updated.filter(n => n.type === 'chapter' && n.id.startsWith('ch-gen-')).length;
      const chapterSummaries = { ...novelMeta.chapterSummaries };
      idsToDelete.forEach(delId => delete chapterSummaries[delId]);
      const updatedMeta: NovelMeta = {
        ...novelMeta,
        generatedBabCount: remainingGenChapters,
        chapterSummaries,
        memoryStale: true,
        loreState: {unresolved_mysteries:[],character_status:[],recent_events_summary:''},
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
