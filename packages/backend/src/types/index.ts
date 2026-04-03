// Enums

export type ProjectStatus = 'active' | 'completed' | 'archived';

export type TaskStatus = 'pending' | 'in_progress' | 'completed';

export type StageStatus = 'pending' | 'in_progress' | 'completed';

export type NoteSource = 'user' | 'ai_summary' | 'ai_review';

export type ChannelType = 'email' | 'webhook';

export type NotifiedState = false | true | 'failed';

// Interfaces

export interface IStage {
  name: string;
  order: number;
  status: StageStatus;
}

export interface INote {
  _id?: string;
  content: string;
  source: NoteSource;
  createdAt?: Date;
}

export interface IReminder {
  _id?: string;
  title: string;
  datetime: Date;
  notifyChannels: string[];
  notified: NotifiedState;
  retryCount: number;
}

export interface IContact {
  _id?: string;
  name: string;
  channelId: string;
  address: string;
}

export interface IProject {
  _id?: string;
  name: string;
  description: string;
  stageTemplateId?: string;
  stages: IStage[];
  currentStage: number;
  notes: INote[];
  reminders: IReminder[];
  contacts: IContact[];
  status: ProjectStatus;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface ITask {
  _id?: string;
  projectId: string;
  name: string;
  description: string;
  stages: IStage[];
  currentStage: number;
  notes: INote[];
  reminders: IReminder[];
  status: TaskStatus;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface IStageTemplate {
  _id?: string;
  name: string;
  stages: IStage[];
  isDefault: boolean;
  createdAt?: Date;
}

export interface INotificationChannel {
  _id?: string;
  name: string;
  type: ChannelType;
  config: Record<string, any>;
  enabled: boolean;
  createdAt?: Date;
}

export interface IAIConfig {
  _id?: string;
  baseURL: string;
  apiKey: string;
  model: string;
  systemPrompt?: string;
  isActive: boolean;
}

export interface INotificationLog {
  _id?: string;
  reminderId: string;
  channelId: string;
  channelType: ChannelType;
  success: boolean;
  error?: string;
  createdAt?: Date;
}
