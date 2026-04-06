import axios from 'axios';

const http = axios.create({
  baseURL: process.env.BACKEND_URL || 'http://localhost:4000/api/v1',
  timeout: 30_000,
});

// Attach internal API key for authentication
http.interceptors.request.use((config) => {
  const key = process.env.MCP_INTERNAL_KEY;
  if (key) {
    config.headers['X-Internal-Key'] = key;
  }
  return config;
});

// ── Projects ────────────────────────────────────────────────

export const getProjects = (params?: { page?: number; limit?: number; status?: string }) =>
  http.get('/projects', { params }).then((r) => r.data);

export const createProject = (data: { name: string; description?: string; stageTemplateId?: string }) =>
  http.post('/projects', data).then((r) => r.data);

export const getProject = (id: string) =>
  http.get(`/projects/${id}`).then((r) => r.data);

export const updateProject = (id: string, data: Record<string, unknown>) =>
  http.put(`/projects/${id}`, data).then((r) => r.data);

export const deleteProject = (id: string) =>
  http.delete(`/projects/${id}`).then((r) => r.data);

// ── Project Notes ───────────────────────────────────────────

export const addProjectNote = (projectId: string, content: string) =>
  http.post(`/projects/${projectId}/notes`, { content }).then((r) => r.data);

export const deleteProjectNote = (projectId: string, noteId: string) =>
  http.delete(`/projects/${projectId}/notes/${noteId}`).then((r) => r.data);

// ── Project Reminders ───────────────────────────────────────

export const addProjectReminder = (projectId: string, data: { title: string; datetime: string; notifyChannels: string[] }) =>
  http.post(`/projects/${projectId}/reminders`, data).then((r) => r.data);

export const updateProjectReminder = (projectId: string, reminderId: string, data: Record<string, unknown>) =>
  http.put(`/projects/${projectId}/reminders/${reminderId}`, data).then((r) => r.data);

export const deleteProjectReminder = (projectId: string, reminderId: string) =>
  http.delete(`/projects/${projectId}/reminders/${reminderId}`).then((r) => r.data);

// ── Project Contacts ────────────────────────────────────────

export const addProjectContact = (projectId: string, data: Record<string, unknown>) =>
  http.post(`/projects/${projectId}/contacts`, data).then((r) => r.data);

export const updateProjectContact = (projectId: string, contactId: string, data: Record<string, unknown>) =>
  http.put(`/projects/${projectId}/contacts/${contactId}`, data).then((r) => r.data);

export const deleteProjectContact = (projectId: string, contactId: string) =>
  http.delete(`/projects/${projectId}/contacts/${contactId}`).then((r) => r.data);

// ── Project Stage ───────────────────────────────────────────

export const setProjectStage = (projectId: string, stageIndex: number) =>
  http.put(`/projects/${projectId}/stage`, { stageIndex }).then((r) => r.data);

export const advanceProjectStage = (projectId: string) =>
  http.post(`/projects/${projectId}/stage/advance`).then((r) => r.data);

// ── Tasks ───────────────────────────────────────────────────

export const getTasks = (projectId: string, params?: { page?: number; limit?: number; status?: string }) =>
  http.get(`/projects/${projectId}/tasks`, { params }).then((r) => r.data);

export const createTask = (projectId: string, data: { name: string; description?: string }) =>
  http.post(`/projects/${projectId}/tasks`, data).then((r) => r.data);

export const getTask = (id: string) =>
  http.get(`/tasks/${id}`).then((r) => r.data);

export const updateTask = (id: string, data: Record<string, unknown>) =>
  http.put(`/tasks/${id}`, data).then((r) => r.data);

export const deleteTask = (id: string) =>
  http.delete(`/tasks/${id}`).then((r) => r.data);

// ── Task Notes ──────────────────────────────────────────────

export const addTaskNote = (taskId: string, content: string) =>
  http.post(`/tasks/${taskId}/notes`, { content }).then((r) => r.data);

export const deleteTaskNote = (taskId: string, noteId: string) =>
  http.delete(`/tasks/${taskId}/notes/${noteId}`).then((r) => r.data);

// ── Task Reminders ──────────────────────────────────────────

export const addTaskReminder = (taskId: string, data: { title: string; datetime: string; notifyChannels: string[] }) =>
  http.post(`/tasks/${taskId}/reminders`, data).then((r) => r.data);

export const updateTaskReminder = (taskId: string, reminderId: string, data: Record<string, unknown>) =>
  http.put(`/tasks/${taskId}/reminders/${reminderId}`, data).then((r) => r.data);

export const deleteTaskReminder = (taskId: string, reminderId: string) =>
  http.delete(`/tasks/${taskId}/reminders/${reminderId}`).then((r) => r.data);

// ── Task Stage ──────────────────────────────────────────────

export const setTaskStage = (taskId: string, stageIndex: number) =>
  http.put(`/tasks/${taskId}/stage`, { stageIndex }).then((r) => r.data);

export const advanceTaskStage = (taskId: string) =>
  http.post(`/tasks/${taskId}/stage/advance`).then((r) => r.data);

// ── Templates ───────────────────────────────────────────────

export const getTemplates = () =>
  http.get('/templates').then((r) => r.data);

export const createTemplate = (data: { name: string; stages: { name: string; order: number }[] }) =>
  http.post('/templates', data).then((r) => r.data);

export const updateTemplate = (id: string, data: Record<string, unknown>) =>
  http.put(`/templates/${id}`, data).then((r) => r.data);

export const deleteTemplate = (id: string) =>
  http.delete(`/templates/${id}`).then((r) => r.data);

// ── Channels ────────────────────────────────────────────────

export const getChannels = () =>
  http.get('/channels').then((r) => r.data);

export const createChannel = (data: { name: string; type: string; config: Record<string, unknown> }) =>
  http.post('/channels', data).then((r) => r.data);

export const updateChannel = (id: string, data: Record<string, unknown>) =>
  http.put(`/channels/${id}`, data).then((r) => r.data);

export const deleteChannel = (id: string) =>
  http.delete(`/channels/${id}`).then((r) => r.data);

export const testChannel = (id: string) =>
  http.post(`/channels/${id}/test`).then((r) => r.data);

// ── AI ──────────────────────────────────────────────────────

export const getAIConfig = () =>
  http.get('/ai/config').then((r) => r.data);

export const updateAIConfig = (data: Record<string, unknown>) =>
  http.put('/ai/config', data).then((r) => r.data);

export const generateSummary = (projectId: string) =>
  http.post(`/ai/summary/${projectId}`).then((r) => r.data);

export const generateReview = (projectId: string) =>
  http.post(`/ai/review/${projectId}`).then((r) => r.data);

// ── Memories ───────────────────────────────────────────────

export const getMemories = (params?: { category?: string; projectId?: string; page?: number; limit?: number }) =>
  http.get('/memories', { params }).then((r) => r.data);

export const getMemory = (id: string) =>
  http.get(`/memories/${id}`).then((r) => r.data);

export const createMemory = (data: { content: string; category: string; projectId?: string; source: string; confidence?: number }) =>
  http.post('/memories', data).then((r) => r.data);

export const updateMemory = (id: string, data: { content?: string; category?: string; confidence?: number }) =>
  http.put(`/memories/${id}`, data).then((r) => r.data);

export const deleteMemory = (id: string) =>
  http.delete(`/memories/${id}`).then((r) => r.data);

export const getMemorySummaries = (params?: { category?: string; projectId?: string }) =>
  http.get('/memories/summaries', { params }).then((r) => r.data);

export const generateMemorySummary = (data: { category: string; projectId?: string }) =>
  http.post('/memories/summaries/generate', data).then((r) => r.data);

// ── Documents ──────────────────────────────────────────────

export const getDocuments = (params?: { projectId?: string; docType?: string; status?: string; page?: number; limit?: number }) =>
  http.get('/documents', { params }).then((r) => r.data);

export const getDocument = (id: string) =>
  http.get(`/documents/${id}`).then((r) => r.data);

export const uploadDocumentText = (data: { content: string; filename: string; projectId?: string; title?: string; encoding?: string }) =>
  http.post('/documents/upload-text', data).then((r) => r.data);

export const deleteDocument = (id: string) =>
  http.delete(`/documents/${id}`).then((r) => r.data);

export const searchDocuments = (data: { query: string; projectId?: string; limit?: number }) =>
  http.post('/documents/search', data).then((r) => r.data);

// ── Project Import ─────────────────────────────────────────

export const importAnalyzeText = (data: { content: string; filename: string; encoding?: string }) =>
  http.post('/projects/import-analyze-text', data).then((r) => r.data);

export const importConfirm = (data: Record<string, unknown>) =>
  http.post('/projects/import-confirm', data).then((r) => r.data);
