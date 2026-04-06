export type ProjectStatus = 'active' | 'completed' | 'archived';
export type TaskStatus = 'pending' | 'in_progress' | 'completed';
export type StageStatus = 'pending' | 'in_progress' | 'completed';
export type NoteSource = 'user' | 'ai_summary' | 'ai_review';
export type ChannelType = 'email' | 'webhook';
export type NotifiedState = false | true | 'failed';

export interface Stage {
  name: string;
  order: number;
  status: StageStatus;
}

export interface Note {
  _id?: string;
  content: string;
  source: NoteSource;
  createdAt?: string;
}

export interface Reminder {
  _id?: string;
  title: string;
  datetime: string;
  notifyChannels: string[];
  notified: NotifiedState;
  retryCount: number;
}

export interface Contact {
  _id?: string;
  name: string;
  channelId: string;
  address: string;
}

export interface Project {
  _id: string;
  name: string;
  description: string;
  stageTemplateId?: string;
  stages: Stage[];
  currentStage: number;
  notes: Note[];
  reminders: Reminder[];
  contacts: Contact[];
  status: ProjectStatus;
  createdAt?: string;
  updatedAt?: string;
}

export interface Task {
  _id: string;
  projectId: string;
  name: string;
  description: string;
  stages: Stage[];
  currentStage: number;
  notes: Note[];
  reminders: Reminder[];
  status: TaskStatus;
  createdAt?: string;
  updatedAt?: string;
}

export interface StageTemplate {
  _id: string;
  name: string;
  stages: { name: string; order: number }[];
  isDefault: boolean;
  createdAt?: string;
}

export interface NotificationChannel {
  _id: string;
  name: string;
  type: ChannelType;
  config: Record<string, any>;
  enabled: boolean;
  createdAt?: string;
}

export interface AIConfig {
  _id?: string;
  baseURL: string;
  apiKey: string;
  model: string;
  systemPrompt?: string;
  embeddingModel?: string;
  embeddingDimensions?: number;
  isActive: boolean;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
}

export type MemoryCategory = 'preference' | 'rule' | 'fact' | 'decision';
export type MemorySource = 'ai' | 'user';

export interface Memory {
  _id: string;
  content: string;
  category: MemoryCategory;
  projectId?: string;
  source: MemorySource;
  confidence: number;
  verified: boolean;
  lastVerifiedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MemorySummary {
  _id: string;
  category: MemoryCategory;
  projectId?: string;
  summary: string;
  memoryCount: number;
  stale: boolean;
  lastGeneratedAt?: string;
  updatedAt: string;
}

export type DocType = 'knowledge' | 'skill';
export type DocStatus = 'processing' | 'ready' | 'error';
export type DocSource = 'web' | 'mcp';

export interface KBDocument {
  _id: string;
  title: string;
  originalName: string;
  mimeType: string;
  fileSize: number;
  projectId?: string;
  docType: DocType;
  status: DocStatus;
  summary: string;
  skillRules?: string[];
  errorMessage?: string;
  source: DocSource;
  chunkCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface KBDocumentChunk {
  _id: string;
  content: string;
  chunkIndex: number;
  metadata: { page?: number; section?: string };
}

export interface KBDocumentDetail extends KBDocument {
  chunks: KBDocumentChunk[];
}
