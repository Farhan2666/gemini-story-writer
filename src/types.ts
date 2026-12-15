export interface StoryNode {
  id: string;
  title: string;
  type: 'folder' | 'chapter';
  parentId: string | null;
  content?: string;
  isExpanded?: boolean;
  outlineIndex?: number;
  outlineId?: string;
  scene?: SceneInfo;
}

export interface SceneInfo {
  time: string;
  location: string;
  pov: string;
  event: string;
  status: 'draft' | 'review' | 'final';
}

export interface ChapterMeta {
  title: string;
  chapter_type: "Action/Scene" | "Reaction/Sequel";
  story_beat: string;
  goal: string;
  ending: string;
  arc?: string;
}

export type PlotBab = ChapterMeta;

export interface CharacterStatus {
  name: string;
  health: string;
  inventory: string[];
  current_location: string;
}

export interface NovelLoreState {
  unresolved_mysteries: string[];
  character_status: CharacterStatus[];
  recent_events_summary: string;
}

export interface NovelMeta {
  premise: string;
  targetBabCount: number;
  plotInduk: ChapterMeta[];
  generatedBabCount: number;
  chapterSummaries: Record<string, string>;
  isComplete: boolean;
  loreState: NovelLoreState;
  memoryStale?: boolean;
  outlineId?: string;
}

export interface Character {
  id: string;
  name: string;
  role: string;
  background: string;
  imageUrl?: string;
  personality?: string;
  motivation?: string;
  weakness?: string;
  voice?: string;
  secret?: string;
  arc?: string;
}

export interface Relationship {
  id: string;
  fromId: string;
  toId: string;
  type: string;
  color: string;
}

export interface UserProfile {
  penName: string;
  email: string;
  avatar: string;
  joinedDate: string;
}

export interface CloudRevision {
  id: string;
  timestamp: string;
  wordCount: number;
  chapterCount: number;
  note: string;
  data: string;
}
