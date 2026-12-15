import { get, set, setMany, del, keys, update } from 'idb-keyval';
import { KEYS, getNodes, getNovelMeta, getCharacters, getWorldview, getNotes, getRelationships, getMindmapPositions, getBookCover } from './storage';
import type { StoryNode, NovelMeta, Character, Relationship, SceneInfo,ChapterQuality,NarrativeDraft } from '../types';
import { BIBLE_KEY,normalizeBible,getStoryBible } from './storyBible';
import type { StoryBible } from './storyBible';

export type ProjectSnapshot = {
  version: '4.0';
  nodes: StoryNode[];
  novelMeta: NovelMeta | null;
  characters: Character[];
  world: Record<string, string>;
  notes: string;
  relationships: Relationship[];
  mindmapPositions: Record<string, { x: number; y: number }>;
  bookCover: string | null;
  writingStyle: string;
  chatHistory?: {role:'user'|'model';text:string}[];
  storyBible?: StoryBible;
};
export type Workspace = { id: string; title: string; updatedAt: string; snapshot: ProjectSnapshot };
const LIBRARY = 'fictify-workspaces-v1';
const ACTIVE = 'fictify-active-workspace';
const RECOVERY = 'fictify-pre-restore';
let activeId = 'legacy';
export function activeWorkspaceId() { return activeId; }
export async function initializeWorkspace() {
  const stored = await get<string>(ACTIVE);
  activeId = stored || localStorage.getItem(ACTIVE) || 'legacy';
  if (!stored) await set(ACTIVE,activeId);
  try {localStorage.setItem(ACTIVE,activeId);} catch { /* IndexedDB remains authoritative */ }
}
export function normalizeScene(value: unknown): SceneInfo {
  const s = value && typeof value === 'object' ? value as Partial<SceneInfo> : {};
  const field = (v:unknown) => typeof v==='string' ? v.slice(0,4000) : '';
  return {time:field(s.time),location:field(s.location),pov:field(s.pov),event:field(s.event),status:s.status==='review'||s.status==='final'?s.status:'draft'};
}

export function plainText(html = ''): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script,style').forEach(el => el.remove());
  doc.querySelectorAll('p,div,h1,h2,h3,h4,h5,h6,li,br').forEach(el => el.append('\n'));
  return doc.body.textContent?.trim() || '';
}
export function escapeHTML(value: string) {
  return value.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c] || c));
}
export function safeHTML(value: string) {
  const doc = new DOMParser().parseFromString(value, 'text/html');
  const allowed = new Set(['P','H1','H2','H3','H4','H5','H6','BR','STRONG','B','EM','I','U','S','STRIKE','UL','OL','LI','BLOCKQUOTE','PRE','CODE','HR','SPAN','DIV','SUB','SUP','A']);
  doc.querySelectorAll('script,style,iframe,object,embed,svg,math,template,form').forEach(el => el.remove());
  for (const el of Array.from(doc.body.querySelectorAll('*'))) {
    if (!allowed.has(el.tagName)) { el.replaceWith(...Array.from(el.childNodes)); continue; }
    for (const attr of Array.from(el.attributes)) {
      if (el.tagName === 'A' && attr.name === 'href' && /^(https?:\/\/|mailto:)/i.test(attr.value)) continue;
      if (el.tagName === 'OL' && attr.name === 'start' && /^\d+$/.test(attr.value)) continue;
      el.removeAttribute(attr.name);
    }
  }
  return doc.body.innerHTML;
}
export function canMove(nodes: StoryNode[], id: string, parent: string | null): boolean {
  if (!nodes.some(n => n.id === id)) return false;
  const seen = new Set([id]);
  while (parent !== null) {
    if (seen.has(parent)) return false;
    seen.add(parent);
    const node = nodes.find(n => n.id === parent && n.type === 'folder');
    if (!node) return false;
    parent = node.parentId;
  }
  return true;
}
function validQuality(q:unknown):q is ChapterQuality {
  if(!q||typeof q!=='object')return false;
  const x=q as ChapterQuality;
  return ['fast','balanced','professional'].includes(x.mode)&&Number.isFinite(x.words)&&Number.isFinite(x.target)&&Number.isFinite(x.requests)&&Array.isArray(x.flags)&&x.flags.every(f=>typeof f==='string')&&(x.score===null||(typeof x.score==='number'&&x.score>=0&&x.score<=100))&&(x.scores===null||!!x.scores&&typeof x.scores==='object')&&Array.isArray(x.findings)&&x.findings.every(f=>f&&typeof f.aspect==='string'&&['high','medium','low'].includes(f.severity)&&typeof f.quote==='string'&&typeof f.finding==='string'&&typeof f.suggestion==='string');
}
function validDraft(value:unknown):value is NarrativeDraft {
  if(!value||typeof value!=='object')return false;
  const d=value as NarrativeDraft;
  return [d.id,d.workspaceId,d.sourceHash,d.anchorId,d.title,d.text,d.plan].every(x=>typeof x==='string')&&d.text.length<=200000&&Number.isInteger(d.outlineIndex)&&d.outlineIndex>=0&&(d.replaceId===undefined||typeof d.replaceId==='string')&&validQuality(d.quality);
}
export function normalizeProject(input: unknown): ProjectSnapshot {
  if (!input || typeof input !== 'object') throw new Error('Format proyek tidak valid.');
  const raw = input as Record<string, unknown>;
  const source = raw.nodes ?? (Array.isArray(raw.chapters) ? raw.chapters.map(c => ({ ...c, type:'chapter', parentId:null })) : null);
  if (!Array.isArray(source) || source.length > 10000) throw new Error('Daftar bab tidak valid.');
  const ids = new Set<string>();
  const nodes: StoryNode[] = source.map(n => {
    if (!n || typeof n.id !== 'string' || !n.id || ids.has(n.id) || typeof n.title !== 'string' ||
        !['folder','chapter'].includes(n.type) || (n.content != null && typeof n.content !== 'string') ||
        (n.parentId != null && typeof n.parentId !== 'string')) throw new Error('Struktur bab tidak valid atau ID duplikat.');
    ids.add(n.id);
    return { ...n, parentId:n.parentId ?? null, content:n.type === 'chapter' ? safeHTML(n.content || '') : undefined, scene:n.type==='chapter' && n.scene ? normalizeScene(n.scene):undefined, quality:validQuality(n.quality)?n.quality:undefined };
  });
  if (!nodes.some(n=>n.type==='chapter')) nodes.push({id:crypto.randomUUID(),title:'Bab 1',type:'chapter',parentId:null,content:''});
  if (nodes.some(n => !canMove(nodes,n.id,n.parentId))) throw new Error('Struktur folder tidak valid atau melingkar.');
  const meta = raw.novelMeta as NovelMeta | null | undefined;
  if (meta && (!Array.isArray(meta.plotInduk) || typeof meta.premise !== 'string' || !Number.isInteger(meta.generatedBabCount) ||
      !Number.isInteger(meta.targetBabCount) || meta.generatedBabCount < 0 || meta.targetBabCount < 0 ||
      !meta.loreState || !Array.isArray(meta.loreState.character_status) || !Array.isArray(meta.loreState.unresolved_mysteries))) {
    throw new Error('Metadata novel tidak valid.');
  }
  if(meta){
    if(!meta.chapterSummaries||typeof meta.chapterSummaries!=='object'||Array.isArray(meta.chapterSummaries))meta.chapterSummaries={};
    if(meta.pendingDraft&&!validDraft(meta.pendingDraft))throw new Error('Draf tertunda pada file proyek tidak valid.');
    if(meta.memoryRecords&&(!meta.memoryRecords||typeof meta.memoryRecords!=='object'||Array.isArray(meta.memoryRecords)))meta.memoryRecords={};
  }
  const characters = Array.isArray(raw.characters) ? raw.characters.filter(c => c && typeof c.id === 'string' && typeof c.name === 'string') as Character[] : [];
  const relationships = Array.isArray(raw.relationships) ? raw.relationships.filter(r => r && characters.some(c => c.id === r.fromId) && characters.some(c => c.id === r.toId)) as Relationship[] : [];
  const world = raw.world && typeof raw.world === 'object' && !Array.isArray(raw.world) ? Object.fromEntries(Object.entries(raw.world).filter(([,v]) => typeof v === 'string')) as Record<string,string> : {};
  const positions = raw.mindmapPositions && typeof raw.mindmapPositions === 'object' ? Object.fromEntries(Object.entries(raw.mindmapPositions).filter(([,p]) => p && Number.isFinite(p.x) && Number.isFinite(p.y))) as ProjectSnapshot['mindmapPositions'] : {};
  const cover = typeof raw.bookCover === 'string' && /^(https?:\/\/|data:image\/(png|jpeg|webp);base64,)/i.test(raw.bookCover) ? raw.bookCover : null;
  const chatHistory=Array.isArray(raw.chatHistory)?raw.chatHistory.filter(m=>m && (m.role==='user'||m.role==='model') && typeof m.text==='string').slice(-100):[];
  return { version:'4.0', nodes, novelMeta:meta ?? null, characters, world, notes:typeof raw.notes === 'string' ? raw.notes : '', relationships, mindmapPositions:positions, bookCover:cover, chatHistory, storyBible:normalizeBible(raw.storyBible), writingStyle:typeof raw.writingStyle === 'string' && ['lugas','puitis','kasual','epik','gelap'].includes(raw.writingStyle) ? raw.writingStyle : 'puitis' };
}
function legacy<T>(key:string, fallback:T):T {
  try { const value=localStorage.getItem(key); return value===null ? fallback : JSON.parse(value) as T; } catch { return fallback; }
}
export async function captureProject(nodes?:StoryNode[], meta?:NovelMeta|null):Promise<ProjectSnapshot> {
  return {
    version:'4.0', nodes:nodes ?? await getNodes(), novelMeta:meta === undefined ? await getNovelMeta() : meta,
    characters:await getCharacters(), world:await getWorldview(), notes:await getNotes(),
    relationships:await getRelationships(), mindmapPositions:await getMindmapPositions(),
    bookCover:await getBookCover(),
    writingStyle:localStorage.getItem('fictify-writing-style') || 'puitis',
    chatHistory:legacy('fictify-chat-'+activeWorkspaceId(),[]),
    storyBible:await getStoryBible(),
  };
}
export async function restoreProject(input:unknown, before?:ProjectSnapshot, targetId=activeWorkspaceId(), library?:Workspace[]) {
  const p=normalizeProject(input);
  // Imported or copied drafts belong to the workspace where the snapshot is restored.
  if(p.novelMeta?.pendingDraft)p.novelMeta={...p.novelMeta,pendingDraft:{...p.novelMeta.pendingDraft,workspaceId:targetId}};
  const previous=before ?? await captureProject();
  const previousId=activeWorkspaceId();
  // Single IndexedDB transaction: active project, archive, recovery and all manuscript data.
  const entries:[IDBValidKey,unknown][] = [
    [RECOVERY+'-'+previousId,previous],[ACTIVE,targetId],
    [KEYS.NODES,p.nodes],[KEYS.NOVEL_META,p.novelMeta],[KEYS.CHARACTERS,p.characters],
    [KEYS.WORLDVIEW,p.world],[KEYS.NOTES,p.notes],[KEYS.RELATIONSHIPS,p.relationships],
    [KEYS.MINDMAP_POSITIONS,p.mindmapPositions],[KEYS.BOOK_COVER,p.bookCover],[BIBLE_KEY,normalizeBible(p.storyBible)],
  ];
  if (library) entries.push([LIBRARY,library]);
  await setMany(entries);
  activeId=targetId;
  try {localStorage.setItem(ACTIVE,targetId);} catch { /* canonical ID remains stored */ }
  const mirrors: [string,unknown][] = [[KEYS.NODES,p.nodes],[KEYS.NOVEL_META,p.novelMeta],[KEYS.CHARACTERS,p.characters],[KEYS.WORLDVIEW,p.world],[KEYS.RELATIONSHIPS,p.relationships],[KEYS.MINDMAP_POSITIONS,p.mindmapPositions]];
  for (const [key,value] of mirrors) { try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key,JSON.stringify(value)); } catch { /* IndexedDB remains authoritative */ } }
  try {
    localStorage.setItem(KEYS.NOTES,p.notes);
    if (p.bookCover) localStorage.setItem(KEYS.BOOK_COVER,p.bookCover); else localStorage.removeItem(KEYS.BOOK_COVER);
    localStorage.setItem('fictify-writing-style',p.writingStyle);
    if (p.chatHistory?.length) localStorage.setItem('fictify-chat-'+targetId,JSON.stringify(p.chatHistory)); else localStorage.removeItem('fictify-chat-'+targetId);
    localStorage.removeItem('fictify-chapters'); localStorage.removeItem('story-content');
    localStorage.removeItem('fictify-editor-recovery');
  } catch { /* storage quota does not invalidate committed backup */ }
  return p;
}
export async function getRecovery() { return (await get<ProjectSnapshot>(RECOVERY+'-'+activeWorkspaceId())) ?? (activeWorkspaceId()==='legacy'?await get<ProjectSnapshot>(RECOVERY):undefined); }
export async function listWorkspaces():Promise<Workspace[]> { return (await get<Workspace[]>(LIBRARY)) ?? []; }
export async function switchWorkspace(id:string, current:ProjectSnapshot, newTitle?:string) {
  const library=await listWorkspaces();
  const active=activeWorkspaceId();
  const old=library.find(w=>w.id===active);
  const saved={id:active,title:old?.title || 'Novel Saya',updatedAt:new Date().toISOString(),snapshot:current};
  const target=library.find(w=>w.id===id);
  if (!target && !newTitle) throw new Error('Proyek tidak ditemukan.');
  const snapshot=target?.snapshot ?? normalizeProject({nodes:[{id:crypto.randomUUID(),title:'Bab 1',type:'chapter',parentId:null,content:''}]});
  const next=[saved,...library.filter(w=>w.id!==active && w.id!==id),{id,title:target?.title || newTitle || 'Novel',updatedAt:new Date().toISOString(),snapshot}];
  await restoreProject(snapshot,current,id,next);
}
export async function renameWorkspace(id:string,title:string,current:ProjectSnapshot) {
  const rows=await listWorkspaces(); const old=rows.find(w=>w.id===id);
  await set(LIBRARY,[{id,title,updatedAt:new Date().toISOString(),snapshot:old?.snapshot ?? current},...rows.filter(w=>w.id!==id)]);
}
export async function removeWorkspace(id:string) {
  if (id===activeWorkspaceId()) throw new Error('Tidak dapat menghapus proyek aktif.');
  await set(LIBRARY,(await listWorkspaces()).filter(w=>w.id!==id));
}
export async function clearRecovery() { await del(RECOVERY+'-'+activeWorkspaceId()); }
export function downloadProject(p:ProjectSnapshot, name='Novel_Fictify.fictify') {
  const url=URL.createObjectURL(new Blob([JSON.stringify(p,null,2)],{type:'application/json'}));
  const a=document.createElement('a'); a.href=url; a.download=name; a.click(); setTimeout(()=>URL.revokeObjectURL(url),1000);
}

export type LocalRevision = { id:string; timestamp:string; note:string; snapshot:ProjectSnapshot };
const revisionKey = () => 'fictify-local-revisions-' + activeWorkspaceId();
export async function listLocalRevisions():Promise<LocalRevision[]> {
  return (await get<LocalRevision[]>(revisionKey())) ?? [];
}
export async function saveLocalRevision(snapshot:ProjectSnapshot,note='Manual') {
  const key=revisionKey();
  await update<LocalRevision[]>(key, old=>{
    const rows=old ?? [];
    if (rows[0] && JSON.stringify(rows[0].snapshot)===JSON.stringify(snapshot)) return rows;
    return [{id:crypto.randomUUID(),timestamp:new Date().toISOString(),note,snapshot},...rows].slice(0,10);
  });
}
export async function listLegacyRevisions():Promise<LocalRevision[]> {
  const found:LocalRevision[]=[];
  for (const key of await keys()) {
    if (typeof key!=='string'||!key.startsWith('gemini-cloud-revisions-')) continue;
    const rows=await get<{id:string;timestamp:string;note:string;data:string}[]>(key);
    for (const row of rows ?? []) {
      try { found.push({id:key+':'+row.id,timestamp:row.timestamp,note:row.note,snapshot:normalizeProject(JSON.parse(row.data))}); } catch { /* skip unreadable legacy snapshot */ }
    }
  }
  return found;
}
