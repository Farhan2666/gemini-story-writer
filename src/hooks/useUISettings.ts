import { useState, useCallback } from 'react';
import type { WritingStyle } from '../utils/novelGenerator';

type ActiveTab = 'world' | 'character' | 'chapter' | 'chat' | 'notes' | 'outliner' | 'cover' | 'cloud' | 'mindmap' | 'continuity' | 'bible';

export function useUISettings() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('chapter');
  const [isZenMode, setIsZenMode] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [wordGoal, setWordGoal] = useState(() => {
    const saved = localStorage.getItem('fictify-word-goal');
    const parsed=Number(saved); return Number.isFinite(parsed)&&parsed>0?parsed:500;
  });
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isRightPanelOpen, setIsRightPanelOpen] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(() => localStorage.getItem('fictify-dark-mode') !== 'false');
  const [isSerifFont, setIsSerifFont] = useState(() => localStorage.getItem('fictify-serif') === 'true');
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isStatsOpen, setIsStatsOpen] = useState(false);
  const [isApiSettingsOpen, setIsApiSettingsOpen] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [writingStyle, setWritingStyle] = useState<WritingStyle>(() => {
    const saved = localStorage.getItem('fictify-writing-style');
    if (saved === 'lugas' || saved === 'puitis' || saved === 'kasual' || saved === 'epik' || saved === 'gelap') return saved;
    return 'puitis';
  });

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    setTimeout(() => setToastMessage(null), 3000);
  }, []);

  const closeSidebar = useCallback(() => setIsSidebarOpen(false), []);

  const toggleDarkMode = useCallback(() => {
    setIsDarkMode(prev => {
      const next = !prev;
      localStorage.setItem('fictify-dark-mode', String(next));
      document.documentElement.classList.toggle('dark', next);
      document.documentElement.classList.toggle('light', !next);
      return next;
    });
  }, []);

  const handleSetDarkMode = useCallback((value: boolean) => {
    setIsDarkMode(value);
    localStorage.setItem('fictify-dark-mode', String(value));
    document.documentElement.classList.toggle('dark', value);
    document.documentElement.classList.toggle('light', !value);
  }, []);

  const toggleSerifFont = useCallback(() => {
    setIsSerifFont(prev => {
      const next = !prev;
      localStorage.setItem('fictify-serif', String(next));
      return next;
    });
  }, []);

  const updateWordGoal = useCallback((newGoal: number) => {
    setWordGoal(newGoal);
    localStorage.setItem('fictify-word-goal', newGoal.toString());
  }, []);

  const applyDarkModeOnMount = useCallback(() => {
    const isDark = localStorage.getItem('fictify-dark-mode') !== 'false';
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.classList.toggle('light', !isDark);
  }, []);

  const handleSetWritingStyle = useCallback((style: WritingStyle) => {
    setWritingStyle(style);
    localStorage.setItem('fictify-writing-style', style);
  }, []);

  return {
    activeTab,
    setActiveTab,
    isZenMode,
    setIsZenMode,
    toastMessage,
    showToast,
    wordGoal,
    setWordGoal,
    updateWordGoal,
    isSidebarOpen,
    setIsSidebarOpen,
    closeSidebar,
    isRightPanelOpen,
    setIsRightPanelOpen,
    isDarkMode,
    setIsDarkMode: handleSetDarkMode,
    toggleDarkMode,
    isSerifFont,
    setIsSerifFont,
    toggleSerifFont,
    isExportOpen,
    setIsExportOpen,
    isStatsOpen,
    setIsStatsOpen,
    isApiSettingsOpen,
    setIsApiSettingsOpen,
    isSpeaking,
    setIsSpeaking,
    lastSaved,
    setLastSaved,
    applyDarkModeOnMount,
    writingStyle,
    setWritingStyle: handleSetWritingStyle,
  };
}
