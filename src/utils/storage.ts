import { get, set, del, keys, setMany } from 'idb-keyval';

import type { StoryNode, NovelMeta, Character, Relationship, UserProfile, CloudRevision } from '../types';

export { get, set, del };

export const KEYS = {
  NODES: 'fictify-nodes',
  NOVEL_META: 'fictify-novel-meta',
  CHARACTERS: 'fictify-characters',
  WORLDVIEW: 'fictify-worldview',
  NOTES: 'fictify-notes',
  CLOUD_USER: 'fictify-cloud-user',
  RELATIONSHIPS: 'fictify-relationships',
  MINDMAP_POSITIONS: 'fictify-mindmap-positions',
  BOOK_COVER: 'fictify-book-cover',
  revisions: (email: string) => `gemini-cloud-revisions-${email}`,
  cloudUser: (email: string) => `gemini-cloud-user-${email}`,
} as const;

async function getJSON<T>(key: string): Promise<T | undefined> {
  return get<T>(key);
}

async function setJSON<T>(key: string, value: T): Promise<void> {
  return set(key, value);
}

async function delJSON(key: string): Promise<void> {
  return del(key);
}

export async function getNodes(): Promise<StoryNode[]> {
  return (await getJSON<StoryNode[]>(KEYS.NODES)) ?? [];
}

export async function setNodes(nodes: StoryNode[]): Promise<void> {
  return setJSON(KEYS.NODES, nodes);
}

export async function persistManuscript(nodes:StoryNode[],meta:NovelMeta|null):Promise<void> {
  await setMany([[KEYS.NODES,nodes],[KEYS.NOVEL_META,meta]]);
}

export async function getNovelMeta(): Promise<NovelMeta | null> {
  return (await getJSON<NovelMeta>(KEYS.NOVEL_META)) ?? null;
}

export async function setNovelMeta(meta: NovelMeta | null): Promise<void> {
  return setJSON(KEYS.NOVEL_META, meta);
}

export async function getCharacters(): Promise<Character[]> {
  return (await getJSON<Character[]>(KEYS.CHARACTERS)) ?? [];
}

export async function setCharacters(chars: Character[]): Promise<void> {
  return setJSON(KEYS.CHARACTERS, chars);
}

export async function getWorldview(): Promise<Record<string, string>> {
  return (await getJSON<Record<string, string>>(KEYS.WORLDVIEW)) ?? {};
}

export async function setWorldview(world: Record<string, string>): Promise<void> {
  return setJSON(KEYS.WORLDVIEW, world);
}

export async function getNotes(): Promise<string> {
  return (await getJSON<string>(KEYS.NOTES)) ?? '';
}

export async function setNotes(note: string): Promise<void> {
  return setJSON(KEYS.NOTES, note);
}

export async function getRelationships(): Promise<Relationship[]> {
  return (await getJSON<Relationship[]>(KEYS.RELATIONSHIPS)) ?? [];
}

export async function setRelationships(rels: Relationship[]): Promise<void> {
  return setJSON(KEYS.RELATIONSHIPS, rels);
}

export async function getMindmapPositions(): Promise<Record<string, { x: number; y: number }>> {
  return (await getJSON<Record<string, { x: number; y: number }>>(KEYS.MINDMAP_POSITIONS)) ?? {};
}

export async function setMindmapPositions(positions: Record<string, { x: number; y: number }>): Promise<void> {
  return setJSON(KEYS.MINDMAP_POSITIONS, positions);
}

export async function getCloudUser(): Promise<UserProfile | null> {
  return (await getJSON<UserProfile>(KEYS.CLOUD_USER)) ?? null;
}

export async function setCloudUser(user: UserProfile | null): Promise<void> {
  if (user) {
    return setJSON(KEYS.CLOUD_USER, user);
  }
  return delJSON(KEYS.CLOUD_USER);
}

export async function getCloudRevisions(email: string): Promise<CloudRevision[]> {
  return (await getJSON<CloudRevision[]>(KEYS.revisions(email))) ?? [];
}

export async function setCloudRevisions(email: string, revs: CloudRevision[]): Promise<void> {
  return setJSON(KEYS.revisions(email), revs);
}

export async function getBookCover(): Promise<string | null> {
  return (await getJSON<string>(KEYS.BOOK_COVER)) ?? null;
}

export async function setBookCover(url: string | null): Promise<void> {
  if (url) {
    return setJSON(KEYS.BOOK_COVER, url);
  }
  return delJSON(KEYS.BOOK_COVER);
}

export async function getCloudUserCred(email: string): Promise<any> {
  return getJSON(KEYS.cloudUser(email));
}

export async function setCloudUserCred(email: string, data: any): Promise<void> {
  return setJSON(KEYS.cloudUser(email), data);
}

const LS_KEYS: { idbKey: string; lsKey: string }[] = [
  { idbKey: KEYS.NODES, lsKey: 'fictify-nodes' },
  { idbKey: KEYS.NOVEL_META, lsKey: 'fictify-novel-meta' },
  { idbKey: KEYS.CHARACTERS, lsKey: 'fictify-characters' },
  { idbKey: KEYS.WORLDVIEW, lsKey: 'fictify-worldview' },
  { idbKey: KEYS.NOTES, lsKey: 'fictify-notes' },
  { idbKey: KEYS.RELATIONSHIPS, lsKey: 'fictify-relationships' },
  { idbKey: KEYS.MINDMAP_POSITIONS, lsKey: 'fictify-mindmap-positions' },
  { idbKey: KEYS.BOOK_COVER, lsKey: 'fictify-book-cover' },
  { idbKey: KEYS.CLOUD_USER, lsKey: 'fictify-cloud-user' },
];

export async function migrateFromLocalStorage(): Promise<boolean> {
  let migrated = false;
  // The old production mind map and cover wrote only to localStorage. Preserve their latest values once.
  if (!(await getJSON<boolean>('fictify-migration-v2'))) {
    for (const key of [KEYS.RELATIONSHIPS,KEYS.MINDMAP_POSITIONS,KEYS.BOOK_COVER]) {
      const raw=localStorage.getItem(key);
      if(raw!==null) {try{await setJSON(key,key===KEYS.BOOK_COVER?raw:JSON.parse(raw));}catch{/* retain legacy source */}}
    }
    await setJSON('fictify-migration-v2',true);
  }

  for (const { idbKey, lsKey } of LS_KEYS) {
    const lsData = localStorage.getItem(lsKey);
    if (!lsData) continue;

    const existing = await getJSON(idbKey);
    if (existing !== undefined) continue;

    try {
      await setJSON(idbKey, lsKey === KEYS.NOTES || lsKey === KEYS.BOOK_COVER ? lsData : JSON.parse(lsData));
      migrated = true;
    } catch {
      // skip invalid JSON
    }
  }

  const lsRevisions = Object.keys(localStorage).filter(k => k.startsWith('gemini-cloud-revisions-'));
  for (const lsKey of lsRevisions) {
    const lsData = localStorage.getItem(lsKey);
    if (!lsData) continue;
    const idbKey = lsKey;
    const existing = await getJSON(idbKey);
    if (existing !== undefined) continue;
    try {
      await setJSON(idbKey, JSON.parse(lsData));
      migrated = true;
    } catch { /* skip */ }
  }

  const lsCloudUsers = Object.keys(localStorage).filter(k => k.startsWith('gemini-cloud-user-'));
  for (const lsKey of lsCloudUsers) {
    const lsData = localStorage.getItem(lsKey);
    if (!lsData) continue;
    const idbKey = lsKey;
    const existing = await getJSON(idbKey);
    if (existing !== undefined) continue;
    try {
      await setJSON(idbKey, JSON.parse(lsData));
      migrated = true;
    } catch { /* skip */ }
  }

  const oldAccountKeys = new Set([...lsCloudUsers,...(await keys()).filter((k): k is string => typeof k === 'string' && k.startsWith('gemini-cloud-user-'))]);
  for (const key of oldAccountKeys) {
    try {
      const old = await getJSON<Record<string,unknown>>(key);
      if (old?.password !== undefined) { delete old.password; await setJSON(key,old); }
      const raw = localStorage.getItem(key);
      if (raw) { const profile = JSON.parse(raw); delete profile.password; localStorage.setItem(key,JSON.stringify(profile)); }
    } catch { /* preserve manuscript */ }
  }
  return migrated;
}
