import { plainText, escapeHTML } from '../utils/project';
import { useState, useCallback, useRef } from 'react';
import type { NovelMeta, ChapterMeta, StoryNode } from '../types';
import {
  generateChapter,
  summarizeChapterContent,
  extractLoreAndUpdateState,
  emptyLoreState,
} from '../utils/novelGenerator';
import type { WritingStyle } from '../utils/novelGenerator';
import { getNovelMeta as getMetaFromDB, setNovelMeta as persistMeta } from '../utils/storage';
import type { Editor } from '@tiptap/react';

interface UseNovelMetaReturn {
  novelMeta: NovelMeta | null;
  isGenerating: boolean;
  saveNovelMeta: (meta: NovelMeta | null) => void;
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
    setActiveTab: (tab: 'world' | 'character' | 'chapter' | 'chat' | 'notes' | 'outliner' | 'cover' | 'cloud' | 'mindmap') => void,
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
  ) => Promise<void>;
  handleTamatkanCerita: () => void;
}

export function useNovelMeta(): UseNovelMetaReturn {
  const [novelMeta, setNovelMeta] = useState<NovelMeta | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const generationLock = useRef(false);

  const saveNovelMeta = useCallback((meta: NovelMeta | null) => {
    setNovelMeta(meta);
    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    saveTimeoutRef.current = setTimeout(() => {
      void persistMeta(meta).catch(() => window.dispatchEvent(new Event('fictify-save-error')));
    }, 100);
    if (meta) {
      localStorage.setItem('fictify-novel-meta', JSON.stringify(meta));
    } else {
      localStorage.removeItem('fictify-novel-meta');
    }
  }, []);

  const loadNovelMeta = useCallback(async () => {
    const meta = await getMetaFromDB();
    if (meta) {
      setNovelMeta(meta);
      localStorage.setItem('fictify-novel-meta', JSON.stringify(meta));
    }
  }, []);

  const handlePlotGenerated = useCallback((
    premise: string,
    plotInduk: ChapterMeta[],
    nodes: StoryNode[],
    editor: Editor | null,
    activeChapterId: string,
    setNodes: React.Dispatch<React.SetStateAction<StoryNode[]>>,
    setActiveChapterId: (id: string) => void,
    setActiveTab: (tab: 'world' | 'character' | 'chapter' | 'chat' | 'notes' | 'outliner' | 'cover' | 'cloud' | 'mindmap') => void,
    showToast: (msg: string) => void,
  ) => {
    if (!plotInduk.length || generationLock.current) return;
    if (novelMeta && !confirm('Ganti kerangka novel aktif? Bab lama tetap tersimpan.')) return;
    const numberedPlotInduk = plotInduk.map((plot, i) => {
      const alreadyNumbered = /^Bab\s*\d+:/i.test(plot.title);
      return {
        ...plot,
        title: alreadyNumbered ? plot.title : `Bab ${i + 1}: ${plot.title}`,
      };
    });

    const meta: NovelMeta = {
      premise,
      targetBabCount: numberedPlotInduk.length,
      plotInduk: numberedPlotInduk,
      generatedBabCount: 1,
      chapterSummaries: {},
      isComplete: false,
      loreState: emptyLoreState(),
    };
    saveNovelMeta(meta);

    const firstPlot = numberedPlotInduk[0];
    const newId = `ch-gen-${Date.now()}-0`;
    const firstChapter: StoryNode = {
      id: newId,
      title: firstPlot.title,
      type: 'chapter',
      parentId: null,
      outlineIndex: 0,
      content: `<h2>${escapeHTML(firstPlot.title)}</h2><p></p>`
    };

    if (editor) {
      const existingChapters = nodes.filter(n => n.type === 'chapter');
      const existingContent = editor.getHTML();
      let baseNodes = existingChapters.length > 0
        ? nodes.map(n => n.id === activeChapterId ? { ...n, content: existingContent } : n)
        : nodes;
      const finalNodes = [...baseNodes, firstChapter];
      setNodes(finalNodes);
      setActiveChapterId(newId);
      setActiveTab('chapter');
      showToast(`Plot ${numberedPlotInduk.length} bab berhasil dibuat! Mulai menulis Bab 1.`);
    }
  }, [saveNovelMeta, novelMeta]);

  const generateNextChapter = useCallback(async (
    editor: Editor | null,
    nodes: StoryNode[],
    activeChapterId: string,
    setNodes: React.Dispatch<React.SetStateAction<StoryNode[]>>,
    setActiveChapterId: (id: string) => void,
    showToast: (msg: string) => void,
    writingStyle?: WritingStyle,
  ) => {
    if (!editor || generationLock.current) return;

    const freshMeta: NovelMeta | null = (() => {
      try {
        const saved = localStorage.getItem('fictify-novel-meta');
        return saved ? JSON.parse(saved) : null;
      } catch { return null; }
    })();
    if (!freshMeta) return;

    const currentChapterIndex = freshMeta.generatedBabCount;
    if (currentChapterIndex >= freshMeta.targetBabCount) {
      showToast('Semua bab sudah selesai dibuat!');
      return;
    }

    const editorContent = editor.getHTML();
    const updatedNodes = nodes.map(n =>
      n.id === activeChapterId ? { ...n, content: editorContent } : n
    );
    setNodes(updatedNodes);

    generationLock.current = true;
    setIsGenerating(true);

    try {
      const activeChapter = updatedNodes.find(n => n.id === activeChapterId && n.type === 'chapter');
      const currentPlot = freshMeta.plotInduk[currentChapterIndex];
      if (!currentPlot) {
        throw new Error(`Plot bab index ${currentChapterIndex} tidak ditemukan.`);
      }

      const chapters = updatedNodes.filter(n => n.type === 'chapter' && n.id.startsWith('ch-gen-'));
      const preceding = chapters[chapters.length - 1] || activeChapter;
      if (!preceding || plainText(preceding.content || '').length < 60) throw new Error('Tulis atau lanjutkan Bab 1 dahulu sebelum membuat bab selanjutnya.');
      const priorText = plainText(preceding.content || '');
      const summaryBefore = await summarizeChapterContent(priorText);
      const baseLore = await extractLoreAndUpdateState(priorText, freshMeta.memoryStale ? emptyLoreState() : freshMeta.loreState);
      const memory = [freshMeta.premise, ...Object.values(freshMeta.chapterSummaries), summaryBefore].join('\n');
      const content = await generateChapter(currentPlot, baseLore, preceding.content, writingStyle, memory);
      const html = content.split(/\n+/).filter(p => p.trim()).map(p => '<p>' + escapeHTML(p) + '</p>').join('');
      const [summary, loreState] = await Promise.all([
        summarizeChapterContent(content), extractLoreAndUpdateState(content, baseLore),
      ]);
      if (editor.getHTML() !== editorContent) throw new Error('Naskah berubah saat AI bekerja. Hasil tidak diterapkan agar tulisan aman.');

      const newId = `ch-gen-${Date.now()}-${currentChapterIndex}`;
      const newChapter: StoryNode = {
        id: newId,
        title: freshMeta.plotInduk[currentChapterIndex].title,
        type: 'chapter',
        parentId: null,
        outlineIndex: currentChapterIndex,
        content: html,
      };
      const finalNodes = [...updatedNodes, newChapter];
      setNodes(finalNodes);
      setActiveChapterId(newId);

      const updatedMeta: NovelMeta = {
        ...freshMeta,
        generatedBabCount: currentChapterIndex + 1,
        loreState,
        memoryStale: false,
        chapterSummaries: {
          ...freshMeta.chapterSummaries,
          [preceding.id]: summaryBefore,
          [newId]: summary,
        },
        isComplete: currentChapterIndex + 1 >= freshMeta.targetBabCount,
      };
      saveNovelMeta(updatedMeta);
      showToast(`Bab ${currentChapterIndex + 1} dari ${freshMeta.targetBabCount} berhasil dibuat!`);
    } catch (error: any) {
      console.error(error);
      alert('Gagal membuat bab: ' + error.message);
    } finally {
      generationLock.current = false;
      setIsGenerating(false);
    }
  }, [saveNovelMeta]);

  const handleTamatkanCerita = useCallback(() => {
    if (!novelMeta) return;
    if (!confirm('Akhiri cerita sekarang? Bab yang belum ditulis akan ditandai sebagai selesai.')) return;
    const updatedMeta: NovelMeta = { ...novelMeta, isComplete: true };
    saveNovelMeta(updatedMeta);
  }, [novelMeta, saveNovelMeta]);

  return {
    novelMeta,
    isGenerating,
    saveNovelMeta,
    setNovelMeta,
    setIsGenerating,
    loadNovelMeta,
    handlePlotGenerated,
    generateNextChapter,
    handleTamatkanCerita,
  };
}
