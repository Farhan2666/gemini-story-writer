import { useState, useEffect, useCallback, useRef } from 'react';
import type { UserProfile, CloudRevision, StoryNode } from '../types';
import {
  getCloudUser,
  setCloudUser as persistCloudUser,
  getCloudRevisions,
  setCloudRevisions as persistCloudRevisions,
} from '../utils/storage';
import type { Editor } from '@tiptap/react';

interface UseCloudSyncReturn {
  user: UserProfile | null;
  setUser: (user: UserProfile | null) => void;
  syncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  triggerCloudSyncDirectly: (currentNodes: StoryNode[], editor: Editor | null) => void;
  loadUser: () => Promise<void>;
}

export function useCloudSync(): UseCloudSyncReturn {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');
  const syncTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const userRef = useRef(user);
  userRef.current = user;

  const loadUser = useCallback(async () => {
    const savedUser = await getCloudUser();
    if (savedUser) {
      setUser(savedUser);
    }
  }, []);

  const setUserAndPersist = useCallback((newUser: UserProfile | null) => {
    setUser(newUser);
    persistCloudUser(newUser);
  }, []);

  const triggerCloudSyncDirectly = useCallback((currentNodes: StoryNode[], editor: Editor | null) => {
    const currentUser = userRef.current;
    if (!currentUser) return;
    if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);
    setSyncStatus('syncing');

    const projectData = {
      nodes: currentNodes,
      characters: JSON.parse(localStorage.getItem('fictify-characters') || '[]'),
      world: JSON.parse(localStorage.getItem('fictify-worldview') || '{}'),
      notes: localStorage.getItem('fictify-notes') || ''
    };

    syncTimeoutRef.current = setTimeout(async () => {
      syncTimeoutRef.current = null;
      const u = userRef.current;
      if (!u) return;

      const currentRevs = await getCloudRevisions(u.email);

      const activeText = editor ? editor.getText() : "";
      const textWordCount = activeText.trim().split(/\s+/).filter(w => w.length > 0).length;

      const newRev: CloudRevision = {
        id: `rev-${Date.now()}`,
        timestamp: new Date().toLocaleTimeString('id-ID') + ' ' + new Date().toLocaleDateString('id-ID'),
        wordCount: textWordCount,
        chapterCount: currentNodes.filter(n => n.type === 'chapter').length,
        note: `Backup Otomatis - ${new Date().toLocaleTimeString('id-ID')}`,
        data: JSON.stringify(projectData)
      };

      const updatedRevs = [newRev, ...currentRevs].slice(0, 10);
      await persistCloudRevisions(u.email, updatedRevs);
      setSyncStatus('synced');
    }, 1500);
  }, []);

  useEffect(() => {
    return () => {
      if (syncTimeoutRef.current) {
        clearTimeout(syncTimeoutRef.current);
      }
    };
  }, []);

  return {
    user,
    setUser: setUserAndPersist,
    syncStatus,
    triggerCloudSyncDirectly,
    loadUser,
  };
}
