import axios from 'axios';
import type {
  Project,
  Task,
  StageTemplate,
  NotificationChannel,
  AIConfig,
  PaginatedResponse,
  Memory,
  MemorySummary,
  KBDocument,
  KBDocumentDetail,
  KBDocumentChunk,
} from '../types';

const api = axios.create({
  baseURL: '/api/v1',
});

// Attach token to every request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Redirect to login on 401
api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401 && !err.config?.url?.includes('/auth/')) {
      localStorage.removeItem('token');
      localStorage.removeItem('nickname');
      window.location.href = '/login';
    }
    return Promise.reject(err);
  },
);

// ---- Auth ----

export const login = (nickname: string, password: string) =>
  api.post<{ token: string; nickname: string }>('/auth/login', { nickname, password }).then((r) => r.data);

export const register = (nickname: string, password: string) =>
  api.post<{ token: string; nickname: string }>('/auth/register', { nickname, password }).then((r) => r.data);

// ---- Projects ----

export const getProjects = (params?: { page?: number; limit?: number; status?: string }) =>
  api.get<PaginatedResponse<Project>>('/projects', { params }).then((r) => r.data);

export const createProject = (data: { name: string; description?: string; stageTemplateId?: string }) =>
  api.post<Project>('/projects', data).then((r) => r.data);

export const getProject = (id: string) =>
  api.get<Project>(`/projects/${id}`).then((r) => r.data);

export const updateProject = (id: string, data: { name?: string; description?: string; status?: string }) =>
  api.put<Project>(`/projects/${id}`, data).then((r) => r.data);

export const deleteProject = (id: string) =>
  api.delete(`/projects/${id}`);

// ---- Project Notes ----

export const addProjectNote = (projectId: string, data: { content: string }) =>
  api.post<Project>(`/projects/${projectId}/notes`, data).then((r) => r.data);

export const deleteProjectNote = (projectId: string, noteId: string) =>
  api.delete<Project>(`/projects/${projectId}/notes/${noteId}`).then((r) => r.data);

// ---- Project Reminders ----

export const addProjectReminder = (projectId: string, data: { title: string; datetime: string; notifyChannels: string[] }) =>
  api.post<Project>(`/projects/${projectId}/reminders`, data).then((r) => r.data);

export const updateProjectReminder = (projectId: string, reminderId: string, data: { title?: string; datetime?: string; notifyChannels?: string[] }) =>
  api.put<Project>(`/projects/${projectId}/reminders/${reminderId}`, data).then((r) => r.data);

export const deleteProjectReminder = (projectId: string, reminderId: string) =>
  api.delete<Project>(`/projects/${projectId}/reminders/${reminderId}`).then((r) => r.data);

// ---- Project Contacts ----

export const addProjectContact = (projectId: string, data: { name: string; channelId: string; address: string }) =>
  api.post<Project>(`/projects/${projectId}/contacts`, data).then((r) => r.data);

export const updateProjectContact = (projectId: string, contactId: string, data: { name?: string; channelId?: string; address?: string }) =>
  api.put<Project>(`/projects/${projectId}/contacts/${contactId}`, data).then((r) => r.data);

export const deleteProjectContact = (projectId: string, contactId: string) =>
  api.delete<Project>(`/projects/${projectId}/contacts/${contactId}`).then((r) => r.data);

// ---- Project Stage ----

export const setProjectStage = (projectId: string, stageIndex: number) =>
  api.put<Project>(`/projects/${projectId}/stage`, { stageIndex }).then((r) => r.data);

export const advanceProjectStage = (projectId: string) =>
  api.post<Project>(`/projects/${projectId}/stage/advance`).then((r) => r.data);

// ---- Tasks ----

export const getTasks = (projectId: string, params?: { page?: number; limit?: number; status?: string }) =>
  api.get<PaginatedResponse<Task>>(`/projects/${projectId}/tasks`, { params }).then((r) => r.data);

export const createTask = (projectId: string, data: { name: string; description?: string }) =>
  api.post<Task>(`/projects/${projectId}/tasks`, data).then((r) => r.data);

export const getTask = (id: string) =>
  api.get<Task>(`/tasks/${id}`).then((r) => r.data);

export const updateTask = (id: string, data: { name?: string; description?: string; status?: string }) =>
  api.put<Task>(`/tasks/${id}`, data).then((r) => r.data);

export const deleteTask = (id: string) =>
  api.delete(`/tasks/${id}`);

// ---- Task Notes ----

export const addTaskNote = (taskId: string, data: { content: string }) =>
  api.post<Task>(`/tasks/${taskId}/notes`, data).then((r) => r.data);

export const deleteTaskNote = (taskId: string, noteId: string) =>
  api.delete<Task>(`/tasks/${taskId}/notes/${noteId}`).then((r) => r.data);

// ---- Task Reminders ----

export const addTaskReminder = (taskId: string, data: { title: string; datetime: string; notifyChannels: string[] }) =>
  api.post<Task>(`/tasks/${taskId}/reminders`, data).then((r) => r.data);

export const updateTaskReminder = (taskId: string, reminderId: string, data: { title?: string; datetime?: string; notifyChannels?: string[] }) =>
  api.put<Task>(`/tasks/${taskId}/reminders/${reminderId}`, data).then((r) => r.data);

export const deleteTaskReminder = (taskId: string, reminderId: string) =>
  api.delete<Task>(`/tasks/${taskId}/reminders/${reminderId}`).then((r) => r.data);

// ---- Task Stage ----

export const setTaskStage = (taskId: string, stageIndex: number) =>
  api.put<Task>(`/tasks/${taskId}/stage`, { stageIndex }).then((r) => r.data);

export const advanceTaskStage = (taskId: string) =>
  api.post<Task>(`/tasks/${taskId}/stage/advance`).then((r) => r.data);

// ---- Templates ----

export const getTemplates = () =>
  api.get<StageTemplate[]>('/templates').then((r) => r.data);

export const createTemplate = (data: { name: string; stages: { name: string; order: number }[] }) =>
  api.post<StageTemplate>('/templates', data).then((r) => r.data);

export const updateTemplate = (id: string, data: { name?: string; stages?: { name: string; order: number }[] }) =>
  api.put<StageTemplate>(`/templates/${id}`, data).then((r) => r.data);

export const deleteTemplate = (id: string) =>
  api.delete(`/templates/${id}`);

// ---- Channels ----

export const getChannels = () =>
  api.get<NotificationChannel[]>('/channels').then((r) => r.data);

export const createChannel = (data: { name: string; type: string; config: Record<string, any>; enabled?: boolean }) =>
  api.post<NotificationChannel>('/channels', data).then((r) => r.data);

export const updateChannel = (id: string, data: { name?: string; type?: string; config?: Record<string, any>; enabled?: boolean }) =>
  api.put<NotificationChannel>(`/channels/${id}`, data).then((r) => r.data);

export const deleteChannel = (id: string) =>
  api.delete(`/channels/${id}`);

export const testChannel = (id: string) =>
  api.post<{ success: boolean; error?: string }>(`/channels/${id}/test`).then((r) => r.data);

// ---- AI ----

export const getAIConfig = () =>
  api.get<AIConfig>('/ai/config').then((r) => r.data);

export const updateAIConfig = (data: { baseURL: string; apiKey: string; model: string; systemPrompt?: string }) =>
  api.put<AIConfig>('/ai/config', data).then((r) => r.data);

export const generateSummary = (projectId: string) =>
  api.post<{ summary: string }>(`/ai/summary/${projectId}`).then((r) => r.data);

export const generateReview = (projectId: string) =>
  api.post<{ review: string }>(`/ai/review/${projectId}`).then((r) => r.data);

export const askAI = (question: string, sessionId?: string) =>
  api.post<{ answer: string; sessionId: string }>('/ai/ask', { question, sessionId }).then((r) => r.data);

export interface ChatSessionItem {
  _id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChatSessionDetail {
  _id: string;
  title: string;
  messages: Array<{ role: 'user' | 'ai'; content: string; createdAt: string }>;
}

export const getChatSessions = () =>
  api.get<ChatSessionItem[]>('/ai/chat/sessions').then((r) => r.data);

export const getChatSession = (id: string) =>
  api.get<ChatSessionDetail>(`/ai/chat/sessions/${id}`).then((r) => r.data);

export const deleteChatSession = (id: string) =>
  api.delete(`/ai/chat/sessions/${id}`);

// ---- Memories ----

export const getMemories = (params?: { category?: string; projectId?: string; verified?: string; source?: string; global?: string; page?: number; limit?: number }) =>
  api.get<PaginatedResponse<Memory>>('/memories', { params }).then((r) => r.data);

export const getMemory = (id: string) =>
  api.get<Memory>(`/memories/${id}`).then((r) => r.data);

export const createMemory = (data: { content: string; category: string; projectId?: string; source: string; confidence?: number }) =>
  api.post<Memory>('/memories', data).then((r) => r.data);

export const updateMemory = (id: string, data: { content?: string; category?: string; confidence?: number; projectId?: string | null }) =>
  api.put<Memory>(`/memories/${id}`, data).then((r) => r.data);

export const verifyMemory = (id: string) =>
  api.patch<Memory>(`/memories/${id}/verify`).then((r) => r.data);

export const deleteMemory = (id: string) =>
  api.delete(`/memories/${id}`);

export const getMemorySummaries = (params?: { category?: string; projectId?: string }) =>
  api.get<MemorySummary[]>('/memories/summaries', { params }).then((r) => r.data);

export const regenerateMemorySummary = (data: { category: string; projectId?: string }) =>
  api.post<{ summary: string }>('/memories/summaries/generate', data).then((r) => r.data);

// ---- Knowledge Base ----

export const getDocuments = (params?: { projectId?: string; docType?: string; status?: string; global?: string; page?: number; limit?: number }) =>
  api.get<PaginatedResponse<KBDocument>>('/documents', { params }).then((r) => r.data);

export const getDocumentDetail = (id: string) =>
  api.get<KBDocumentDetail>(`/documents/${id}`).then((r) => r.data);

export const uploadDocument = (formData: FormData) =>
  api.post<KBDocument>('/documents/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }).then((r) => r.data);

export const updateDocument = (id: string, data: { title?: string; docType?: string; projectId?: string | null; skillRules?: string[] }) =>
  api.put<KBDocument>(`/documents/${id}`, data).then((r) => r.data);

export const deleteDocument = (id: string) =>
  api.delete(`/documents/${id}`);

export const reprocessDocument = (id: string) =>
  api.post<KBDocument>(`/documents/${id}/reprocess`).then((r) => r.data);

export const searchKnowledge = (data: { query: string; projectId?: string; limit?: number }) =>
  api.post('/documents/search', data).then((r) => r.data);

// ---- Project Import ----

export interface ImportAnalysis {
  name: string;
  description: string;
  stages: { name: string; order: number }[];
  tasks: { name: string; description: string; stageName: string }[];
  notes: string[];
  reminders: { title: string; datetime: string }[];
}

export const importAnalyzeDoc = (formData: FormData) =>
  api.post<{ analysis: ImportAnalysis }>('/projects/import-analyze', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }).then((r) => r.data);

export const importConfirmProject = (data: ImportAnalysis) =>
  api.post<Project>('/projects/import-confirm', data).then((r) => r.data);

// ---- Search ----

export interface SearchResult {
  projects: Array<{ _id: string; name: string; description?: string; status: string }>;
  tasks: Array<{ _id: string; name: string; description?: string; status: string; projectId: string }>;
  notes: Array<{ _id: string; content: string; source: string; projectId: string; projectName: string; taskId?: string }>;
}

export const search = (q: string) =>
  api.get<SearchResult>('/search', { params: { q } }).then((r) => r.data);
