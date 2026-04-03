# Strawberry PM Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a local-first project management system with AI summaries, MCP integration, multi-channel notifications, and Docker deployment.

**Architecture:** Monorepo with three packages (backend, frontend, mcp-server). Backend is Express+Mongoose serving REST API. Frontend is React+Vite+AntDesign consuming that API. MCP server wraps the REST API as MCP tools via stdio. node-cron handles reminder polling.

**Tech Stack:** TypeScript, React 18, Vite, Ant Design, Express, Mongoose, MongoDB, @modelcontextprotocol/sdk, openai (npm), nodemailer, node-cron, zod, Docker Compose.

---

## File Map

### packages/backend/

| File | Responsibility |
|---|---|
| `src/app.ts` | Express app setup, middleware, route mounting, cron start |
| `src/server.ts` | Entry point, MongoDB connect, start server |
| `src/models/Project.ts` | Mongoose Project schema (with embedded Stage, Note, Reminder, Contact) |
| `src/models/Task.ts` | Mongoose Task schema (with embedded Stage, Note, Reminder) |
| `src/models/StageTemplate.ts` | Mongoose StageTemplate schema |
| `src/models/NotificationChannel.ts` | Mongoose NotificationChannel schema |
| `src/models/AIConfig.ts` | Mongoose AIConfig schema (encrypted apiKey) |
| `src/models/NotificationLog.ts` | Mongoose log for notification delivery attempts |
| `src/routes/projects.ts` | Project CRUD + sub-resource routes (notes, reminders, contacts, stage) |
| `src/routes/tasks.ts` | Task CRUD + sub-resource routes (notes, reminders, stage) |
| `src/routes/templates.ts` | StageTemplate CRUD routes |
| `src/routes/channels.ts` | NotificationChannel CRUD + test route |
| `src/routes/ai.ts` | AI config + summary/review routes |
| `src/routes/health.ts` | Health check route |
| `src/services/notification.ts` | Send email/webhook, retry logic |
| `src/services/ai.ts` | OpenAI-compatible client, prompt building, summary/review |
| `src/services/encryption.ts` | AES-256-GCM encrypt/decrypt for API keys |
| `src/scheduler/reminder.ts` | node-cron job polling due reminders |
| `src/middleware/validate.ts` | Zod validation middleware |
| `src/types/index.ts` | Shared TypeScript types |
| `package.json` | Dependencies and scripts |
| `tsconfig.json` | TypeScript config |

### packages/frontend/

| File | Responsibility |
|---|---|
| `src/main.tsx` | React entry point |
| `src/App.tsx` | Router setup, layout |
| `src/services/api.ts` | Axios client wrapping all backend endpoints |
| `src/types/index.ts` | Shared TypeScript types (mirrors backend types) |
| `src/pages/Dashboard.tsx` | Project list overview, upcoming reminders |
| `src/pages/ProjectDetail.tsx` | Single project view: stages, tasks, notes, reminders |
| `src/pages/TaskDetail.tsx` | Single task view: stages, notes, reminders |
| `src/pages/Templates.tsx` | Stage template management |
| `src/pages/Settings.tsx` | AI config + notification channels |
| `src/components/StagesPipeline.tsx` | Visual stage pipeline component |
| `src/components/NotesList.tsx` | Notes list with add form |
| `src/components/RemindersList.tsx` | Reminders list with add/edit form |
| `src/components/ContactsList.tsx` | Contacts list with add/edit form |
| `src/components/AIInsights.tsx` | AI summary/review trigger and display |
| `package.json` | Dependencies and scripts |
| `vite.config.ts` | Vite config with API proxy |
| `index.html` | HTML entry |

### packages/mcp-server/

| File | Responsibility |
|---|---|
| `src/index.ts` | MCP server entry, register all tools |
| `src/client.ts` | HTTP client calling backend REST API |
| `src/tools/projects.ts` | Project MCP tools |
| `src/tools/tasks.ts` | Task MCP tools |
| `src/tools/notes.ts` | Note MCP tools (project + task) |
| `src/tools/reminders.ts` | Reminder MCP tools |
| `src/tools/stages.ts` | Stage + template MCP tools |
| `src/tools/contacts.ts` | Contact MCP tools |
| `src/tools/channels.ts` | Channel MCP tools |
| `src/tools/ai.ts` | AI config + summary/review MCP tools |
| `package.json` | Dependencies and scripts |
| `tsconfig.json` | TypeScript config |

### Root

| File | Responsibility |
|---|---|
| `docker-compose.yml` | Frontend + backend + MongoDB services |
| `packages/backend/Dockerfile` | Backend Docker image |
| `packages/frontend/Dockerfile` | Frontend build + nginx image |
| `packages/frontend/nginx.conf` | Nginx config proxying /api to backend |
| `.gitignore` | Ignore node_modules, dist, .env |
| `README.md` | Setup and usage docs |

---

## Task 1: Project Scaffolding & Backend Foundation

**Files:**
- Create: `packages/backend/package.json`
- Create: `packages/backend/tsconfig.json`
- Create: `packages/backend/src/app.ts`
- Create: `packages/backend/src/server.ts`
- Create: `packages/backend/src/types/index.ts`
- Create: `packages/backend/src/middleware/validate.ts`
- Create: `packages/backend/src/routes/health.ts`
- Create: `.gitignore`

- [ ] **Step 1: Create .gitignore**

```gitignore
node_modules/
dist/
.env
*.log
```

- [ ] **Step 2: Initialize backend package**

```bash
cd packages/backend
npm init -y
npm install express mongoose zod cors dotenv node-cron nodemailer openai axios
npm install -D typescript @types/express @types/node @types/cors @types/nodemailer @types/node-cron tsx
```

- [ ] **Step 3: Create tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "outDir": "./dist",
    "rootDir": "./src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "declaration": true
  },
  "include": ["src/**/*"]
}
```

- [ ] **Step 4: Create shared types file `src/types/index.ts`**

Define all TypeScript interfaces matching the spec data model: `IStage`, `INote`, `IReminder`, `IContact`, `IProject`, `ITask`, `IStageTemplate`, `INotificationChannel`, `IAIConfig`, `INotificationLog`. Include enums for `ProjectStatus`, `TaskStatus`, `StageStatus`, `NoteSource`, `ChannelType`, `NotifiedState`.

- [ ] **Step 5: Create zod validation middleware `src/middleware/validate.ts`**

A reusable Express middleware factory that takes a zod schema and validates `req.body`, returning 400 with error details on failure.

- [ ] **Step 6: Create health route `src/routes/health.ts`**

`GET /api/v1/health` returns `{ status: 'ok', timestamp: Date.now() }`.

- [ ] **Step 7: Create Express app `src/app.ts`**

Set up Express with `cors()`, `express.json()`, mount health route at `/api/v1`. Add a global error handler middleware at the end that catches errors and returns `{ error: message, status: code }` as JSON. Export the app.

- [ ] **Step 8: Create server entry `src/server.ts`**

Import `'dotenv/config'` at the top (loads `.env` for local development). Connect to MongoDB via `mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/strawberry')`, then start Express on port `process.env.PORT || 4000`.

- [ ] **Step 9: Add scripts to package.json**

```json
"scripts": {
  "dev": "tsx watch src/server.ts",
  "build": "tsc",
  "start": "node dist/server.js"
}
```

- [ ] **Step 10: Test manually — start backend, hit health endpoint**

```bash
cd packages/backend && npm run dev
# In another terminal:
curl http://localhost:4000/api/v1/health
# Expected: {"status":"ok","timestamp":...}
```

- [ ] **Step 11: Commit**

```bash
git add packages/backend .gitignore
git commit -m "feat: scaffold backend with Express, health endpoint"
```

---

## Task 2: Mongoose Models

**Files:**
- Create: `packages/backend/src/models/Project.ts`
- Create: `packages/backend/src/models/Task.ts`
- Create: `packages/backend/src/models/StageTemplate.ts`
- Create: `packages/backend/src/models/NotificationChannel.ts`
- Create: `packages/backend/src/models/AIConfig.ts`
- Create: `packages/backend/src/models/NotificationLog.ts`
- Create: `packages/backend/src/services/encryption.ts`

- [ ] **Step 1: Create encryption service `src/services/encryption.ts`**

Implement `encrypt(text: string): string` and `decrypt(encrypted: string): string` using `crypto.createCipheriv` / `crypto.createDecipheriv` with AES-256-GCM. Use env var `ENCRYPTION_KEY` (32 bytes hex) or generate a default for development. Format: `iv:authTag:ciphertext` (all hex-encoded).

- [ ] **Step 2: Create StageTemplate model**

Schema: `name` (String, required), `stages` (array of `{ name: String, order: Number }`), `isDefault` (Boolean, default false), `createdAt` (Date, default now).

- [ ] **Step 3: Create NotificationChannel model**

Schema: `name` (String, required), `type` (String, enum ['email', 'webhook'], required), `config` (Mixed, required), `enabled` (Boolean, default true), `createdAt` (Date, default now).

- [ ] **Step 4: Create AIConfig model**

Schema: `baseURL` (String, required), `apiKey` (String, required, get/set uses encryption service), `model` (String, required), `systemPrompt` (String, optional), `isActive` (Boolean, default true). Add a pre-save hook: if `isActive` is being set to true, set all other AIConfigs to `isActive: false`.

- [ ] **Step 5: Create Project model**

Schema matches spec exactly. Embedded subdocument schemas for Stage, Note (with `source` field), Reminder (with `notified` as Mixed to support `false | true | 'failed'`, `retryCount` default 0), Contact. Add `timestamps: true` for `createdAt/updatedAt`.

- [ ] **Step 6: Create Task model**

Schema matches spec. Same embedded Note/Reminder/Stage schemas. Reference `projectId` as ObjectId ref to 'Project'. Add `timestamps: true`.

- [ ] **Step 7: Create NotificationLog model**

Schema: `reminderId` (ObjectId), `channelId` (ObjectId), `channelType` (String), `success` (Boolean), `error` (String, optional), `createdAt` (Date, default now).

- [ ] **Step 8: Test — start backend, verify models load without errors**

```bash
cd packages/backend && npm run dev
# Should start without Mongoose validation errors
```

- [ ] **Step 9: Commit**

```bash
git add packages/backend/src/models packages/backend/src/services/encryption.ts
git commit -m "feat: add Mongoose models and encryption service"
```

---

## Task 3: Stage Template Routes

**Files:**
- Create: `packages/backend/src/routes/templates.ts`
- Modify: `packages/backend/src/app.ts` (mount template routes)

- [ ] **Step 1: Create template routes `src/routes/templates.ts`**

Implement full CRUD:
- `GET /api/v1/templates` — find all, sorted by createdAt desc
- `POST /api/v1/templates` — create with zod validation (`name` required, `stages` array required with at least 1 entry)
- `PUT /api/v1/templates/:id` — update by id, return 404 if not found
- `DELETE /api/v1/templates/:id` — delete by id, prevent deleting default templates, return 404 if not found

- [ ] **Step 2: Mount in app.ts**

```typescript
import templateRoutes from './routes/templates.js';
app.use('/api/v1/templates', templateRoutes);
```

- [ ] **Step 3: Create seed for default templates**

In `src/server.ts`, after MongoDB connects, check if any default templates exist. If not, seed two defaults:
- "Software Development": Requirements → Design → Development → Testing → Release
- "General": Planning → In Progress → Review → Complete

- [ ] **Step 4: Test manually**

```bash
# List templates (should see 2 defaults)
curl http://localhost:4000/api/v1/templates
# Create custom template
curl -X POST http://localhost:4000/api/v1/templates -H 'Content-Type: application/json' -d '{"name":"Marketing","stages":[{"name":"Research","order":0},{"name":"Campaign","order":1},{"name":"Review","order":2}]}'
# Update
curl -X PUT http://localhost:4000/api/v1/templates/<id> -H 'Content-Type: application/json' -d '{"name":"Marketing v2"}'
# Delete
curl -X DELETE http://localhost:4000/api/v1/templates/<id>
```

- [ ] **Step 5: Commit**

```bash
git add packages/backend/src/routes/templates.ts packages/backend/src/app.ts packages/backend/src/server.ts
git commit -m "feat: add stage template CRUD with default seeds"
```

---

## Task 4: Project Routes (CRUD + Sub-resources)

**Files:**
- Create: `packages/backend/src/routes/projects.ts`
- Modify: `packages/backend/src/app.ts` (mount project routes)

- [ ] **Step 1: Create project routes `src/routes/projects.ts`**

Implement with zod validation for each endpoint:

**Core CRUD:**
- `GET /` — list with pagination (`page`, `limit` query params, default page=1 limit=20), optional `status` filter. Return `{ data, total, page, limit }`.
- `POST /` — create project. If `stageTemplateId` provided, look up template and copy its stages (set all to `status: 'pending'`). Set `currentStage: 0`, `status: 'active'`.
- `GET /:id` — get by id, 404 if not found.
- `PUT /:id` — update fields (name, description, status). On status change to 'archived': find all tasks with `projectId` and set their status to 'completed'.
- `DELETE /:id` — delete project AND all tasks with matching `projectId` (cascade).

**Notes sub-resource:**
- `POST /:id/notes` — push new note with `source: 'user'` to project's `notes` array.
- `DELETE /:id/notes/:noteId` — pull note from array by `_id`.

**Reminders sub-resource:**
- `POST /:id/reminders` — push new reminder with `notified: false`, `retryCount: 0`.
- `PUT /:id/reminders/:reminderId` — update reminder fields (title, datetime, notifyChannels).
- `DELETE /:id/reminders/:reminderId` — pull reminder from array.

**Contacts sub-resource:**
- `POST /:id/contacts` — push new contact.
- `PUT /:id/contacts/:contactId` — update contact fields.
- `DELETE /:id/contacts/:contactId` — pull contact from array.

**Stage:**
- `PUT /:id/stage` — accepts `{ stageIndex: number }`. Validate index is within bounds. Set `currentStage` to given index. Set that stage's status to 'in_progress', all prior stages to 'completed', all later stages to 'pending'.
- `POST /:id/stage/advance` — advance to next stage (currentStage + 1). Return 400 if already at last stage. Atomically increments and updates stage statuses in a single DB operation.

- [ ] **Step 2: Mount in app.ts**

```typescript
import projectRoutes from './routes/projects.js';
app.use('/api/v1/projects', projectRoutes);
```

- [ ] **Step 3: Test manually — project CRUD**

```bash
# Create project from template
curl -X POST http://localhost:4000/api/v1/projects -H 'Content-Type: application/json' -d '{"name":"My App","description":"Test project","stageTemplateId":"<template_id>"}'
# List
curl 'http://localhost:4000/api/v1/projects?page=1&limit=10'
# Get detail
curl http://localhost:4000/api/v1/projects/<id>
# Add note
curl -X POST http://localhost:4000/api/v1/projects/<id>/notes -H 'Content-Type: application/json' -d '{"content":"First note"}'
# Set stage
curl -X PUT http://localhost:4000/api/v1/projects/<id>/stage -H 'Content-Type: application/json' -d '{"stageIndex":2}'
# Delete (should cascade tasks)
curl -X DELETE http://localhost:4000/api/v1/projects/<id>
```

- [ ] **Step 4: Commit**

```bash
git add packages/backend/src/routes/projects.ts packages/backend/src/app.ts
git commit -m "feat: add project routes with notes, reminders, contacts, stages"
```

---

## Task 5: Task Routes (CRUD + Sub-resources)

**Files:**
- Create: `packages/backend/src/routes/tasks.ts`
- Modify: `packages/backend/src/app.ts` (mount task routes)

- [ ] **Step 1: Create task routes `src/routes/tasks.ts`**

Two route groups — tasks nested under projects and standalone by task id:

**Under `/api/v1/projects/:projectId/tasks`:**
- `GET /` — list tasks for project with pagination and optional `status` filter.
- `POST /` — create task. Look up parent project, copy its `stages` array (copy-on-create). Set `currentStage: 0`, `status: 'pending'`.

**Under `/api/v1/tasks`:**
- `GET /:id` — get task by id.
- `PUT /:id` — update task fields (name, description, status).
- `DELETE /:id` — delete task.
- `POST /:id/notes` — add note (source: 'user').
- `DELETE /:id/notes/:noteId` — remove note.
- `POST /:id/reminders` — add reminder.
- `PUT /:id/reminders/:reminderId` — update reminder.
- `DELETE /:id/reminders/:reminderId` — remove reminder.
- `PUT /:id/stage` — set stage index (same logic as project stage).
- `POST /:id/stage/advance` — advance to next stage (same logic as project advance).

- [ ] **Step 2: Mount in app.ts**

```typescript
import { projectTaskRoutes, taskRoutes } from './routes/tasks.js';
app.use('/api/v1/projects', projectTaskRoutes);
app.use('/api/v1/tasks', taskRoutes);
```

- [ ] **Step 3: Test manually**

```bash
# Create task under project
curl -X POST http://localhost:4000/api/v1/projects/<projectId>/tasks -H 'Content-Type: application/json' -d '{"name":"Login feature","description":"Implement login"}'
# List tasks
curl 'http://localhost:4000/api/v1/projects/<projectId>/tasks?status=pending'
# Get task
curl http://localhost:4000/api/v1/tasks/<taskId>
# Add note to task
curl -X POST http://localhost:4000/api/v1/tasks/<taskId>/notes -H 'Content-Type: application/json' -d '{"content":"Started work"}'
```

- [ ] **Step 4: Commit**

```bash
git add packages/backend/src/routes/tasks.ts packages/backend/src/app.ts
git commit -m "feat: add task routes with notes, reminders, stages"
```

---

## Task 6: Notification Channels & Notification Service

**Files:**
- Create: `packages/backend/src/routes/channels.ts`
- Create: `packages/backend/src/services/notification.ts`
- Modify: `packages/backend/src/app.ts` (mount channel routes)

- [ ] **Step 1: Create notification service `src/services/notification.ts`**

```typescript
export async function sendNotification(channel: INotificationChannel, message: { title: string, body: string }): Promise<void>
```

- If `channel.type === 'email'`: use nodemailer with `channel.config` as SMTP transport options. The recipient `to` address is passed in the `message` parameter (from the project Contact's `address` field), not hardcoded in channel config. Send with subject = `message.title`, text = `message.body`.
- If `channel.type === 'webhook'`: POST to `channel.config.url` with JSON body `{ title: message.title, body: message.body, timestamp: new Date() }`. Support optional `channel.config.headers` for custom headers.
- Throw on failure (caller handles retry).

- [ ] **Step 2: Create channel routes `src/routes/channels.ts`**

CRUD:
- `GET /` — list all channels.
- `POST /` — create channel. Zod validate: `name` required, `type` enum, `config` object required.
- `PUT /:id` — update channel.
- `DELETE /:id` — delete channel.
- `POST /:id/test` — call `sendNotification` with a test message. Return `{ success: true }` or `{ success: false, error: message }`.

- [ ] **Step 3: Mount in app.ts**

```typescript
import channelRoutes from './routes/channels.js';
app.use('/api/v1/channels', channelRoutes);
```

- [ ] **Step 4: Test manually**

```bash
# Create webhook channel
curl -X POST http://localhost:4000/api/v1/channels -H 'Content-Type: application/json' -d '{"name":"Test Webhook","type":"webhook","config":{"url":"https://httpbin.org/post"}}'
# Test it
curl -X POST http://localhost:4000/api/v1/channels/<id>/test
```

- [ ] **Step 5: Commit**

```bash
git add packages/backend/src/routes/channels.ts packages/backend/src/services/notification.ts packages/backend/src/app.ts
git commit -m "feat: add notification channels CRUD and notification service"
```

---

## Task 7: Reminder Scheduler (Cron Job)

**Files:**
- Create: `packages/backend/src/scheduler/reminder.ts`
- Modify: `packages/backend/src/app.ts` (start scheduler)

- [ ] **Step 1: Create reminder scheduler `src/scheduler/reminder.ts`**

```typescript
export function startReminderScheduler(): void
```

Use `node-cron` to schedule a job every minute (`'* * * * *'`).

On each tick:
1. Query all Projects and Tasks for embedded reminders where `datetime <= new Date()` and `notified === false`.
2. For each due reminder:
   a. Look up each `notifyChannels` ObjectId → fetch NotificationChannel documents.
   b. Look up the parent project's `contacts` array. For each contact whose `channelId` matches a notifyChannel, use the contact's `address` as the recipient. If no matching contact, fall back to channel defaults.
   c. Build message: `{ title: reminder.title, body: "Reminder due for project/task: <name>", to: contact.address }`.
   d. Call `sendNotification` for each channel with the resolved recipient.
   e. If all succeed: set `reminder.notified = true`, save document.
   f. If any fail: increment `reminder.retryCount`. If `retryCount >= 3`, set `reminder.notified = 'failed'`. Save document.
   g. Log each attempt to NotificationLog.

- [ ] **Step 2: Start scheduler in app.ts**

Call `startReminderScheduler()` after Express app setup (so it runs when server starts).

- [ ] **Step 3: Test — create a reminder due in the past, verify it gets processed**

```bash
# Create project with a reminder due 1 minute ago
curl -X POST http://localhost:4000/api/v1/projects -H 'Content-Type: application/json' -d '{"name":"Test Notify","description":"test"}'
curl -X POST http://localhost:4000/api/v1/projects/<id>/reminders -H 'Content-Type: application/json' -d '{"title":"Test reminder","datetime":"2026-04-03T00:00:00Z","notifyChannels":["<channelId>"]}'
# Wait ~60 seconds, then check project — reminder should be notified=true
curl http://localhost:4000/api/v1/projects/<id>
```

- [ ] **Step 4: Commit**

```bash
git add packages/backend/src/scheduler packages/backend/src/app.ts
git commit -m "feat: add reminder cron scheduler with retry and logging"
```

---

## Task 8: AI Integration (Service + Routes)

**Files:**
- Create: `packages/backend/src/services/ai.ts`
- Create: `packages/backend/src/routes/ai.ts`
- Modify: `packages/backend/src/app.ts` (mount AI routes)

- [ ] **Step 1: Create AI service `src/services/ai.ts`**

```typescript
export async function generateSummary(projectId: string): Promise<string>
export async function generateReview(projectId: string): Promise<string>
```

Implementation:
1. Load active AIConfig. If none, throw error "AI not configured".
2. Decrypt apiKey using encryption service.
3. Create `OpenAI` client with `baseURL` and `apiKey`.
4. Fetch project with all tasks.
5. Build prompt:
   - For summary: "Summarize this project's current status..." with all project data as JSON context.
   - For review: "Review this project's progress, identify risks, and provide actionable recommendations..." with all project data.
6. Call `client.chat.completions.create({ model, messages })`.
7. On success: save response as a Note on the project with `source: 'ai_summary'` or `source: 'ai_review'`. Return the text.
8. On failure: throw error with message (do NOT save a note per REQ-AI-014).

- [ ] **Step 2: Create AI routes `src/routes/ai.ts`**

- `GET /config` — find AIConfig where `isActive: true`. Return it (mask apiKey to last 4 chars in response).
- `PUT /config` — upsert AIConfig. If exists, update. If not, create with `isActive: true`.
- `POST /summary/:projectId` — call `generateSummary`, return `{ summary: string }`. On error return 500 with error message.
- `POST /review/:projectId` — call `generateReview`, return `{ review: string }`. On error return 500 with error message.

- [ ] **Step 3: Mount in app.ts**

```typescript
import aiRoutes from './routes/ai.js';
app.use('/api/v1/ai', aiRoutes);
```

- [ ] **Step 4: Test manually (with a real or mock API key)**

```bash
# Set AI config
curl -X PUT http://localhost:4000/api/v1/ai/config -H 'Content-Type: application/json' -d '{"baseURL":"https://api.openai.com/v1","apiKey":"sk-test","model":"gpt-4o-mini"}'
# Get config (apiKey should be masked)
curl http://localhost:4000/api/v1/ai/config
# Try summary (will fail without valid key, but should return structured error)
curl -X POST http://localhost:4000/api/v1/ai/summary/<projectId>
```

- [ ] **Step 5: Commit**

```bash
git add packages/backend/src/services/ai.ts packages/backend/src/routes/ai.ts packages/backend/src/app.ts
git commit -m "feat: add AI integration with OpenAI-compatible API"
```

---

## Task 9: Frontend Scaffolding

**Files:**
- Create: `packages/frontend/package.json`
- Create: `packages/frontend/vite.config.ts`
- Create: `packages/frontend/index.html`
- Create: `packages/frontend/tsconfig.json`
- Create: `packages/frontend/src/main.tsx`
- Create: `packages/frontend/src/App.tsx`
- Create: `packages/frontend/src/types/index.ts`
- Create: `packages/frontend/src/services/api.ts`

- [ ] **Step 1: Initialize frontend package**

```bash
cd packages/frontend
npm init -y
npm install react react-dom react-router-dom antd @ant-design/icons axios dayjs
npm install -D typescript @types/react @types/react-dom @vitejs/plugin-react vite
```

- [ ] **Step 2: Create tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "moduleResolution": "bundler",
    "jsx": "react-jsx",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true
  },
  "include": ["src"]
}
```

- [ ] **Step 3: Create vite.config.ts with API proxy**

```typescript
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    proxy: {
      '/api': 'http://localhost:4000',
    },
  },
});
```

- [ ] **Step 4: Create index.html, main.tsx, App.tsx**

`index.html`: standard Vite React template with `<div id="root">`.

`main.tsx`: render `<App />` into root.

`App.tsx`: Set up `BrowserRouter` with routes:
- `/` → Dashboard
- `/projects/:id` → ProjectDetail
- `/tasks/:id` → TaskDetail
- `/templates` → Templates
- `/settings` → Settings

Use Ant Design `Layout` with `Sider` navigation menu.

- [ ] **Step 5: Create shared types `src/types/index.ts`**

Mirror backend types: `Project`, `Task`, `StageTemplate`, `NotificationChannel`, `AIConfig`, `Stage`, `Note`, `Reminder`, `Contact`. These are the API response shapes (not Mongoose documents).

- [ ] **Step 6: Create API service `src/services/api.ts`**

Axios instance with `baseURL: '/api/v1'`. Export functions for every endpoint:
- `getProjects(params)`, `createProject(data)`, `getProject(id)`, `updateProject(id, data)`, `deleteProject(id)`
- `addProjectNote(id, content)`, `deleteProjectNote(id, noteId)`
- `addProjectReminder(id, data)`, `updateProjectReminder(id, reminderId, data)`, `deleteProjectReminder(id, reminderId)`
- `addProjectContact(id, data)`, `updateProjectContact(id, contactId, data)`, `deleteProjectContact(id, contactId)`
- `setProjectStage(id, stageIndex)`
- `getTasks(projectId, params)`, `createTask(projectId, data)`, `getTask(id)`, `updateTask(id, data)`, `deleteTask(id)`
- `addTaskNote(id, content)`, `deleteTaskNote(id, noteId)`
- `addTaskReminder(id, data)`, `updateTaskReminder(id, reminderId, data)`, `deleteTaskReminder(id, reminderId)`
- `setTaskStage(id, stageIndex)`
- `getTemplates()`, `createTemplate(data)`, `updateTemplate(id, data)`, `deleteTemplate(id)`
- `getChannels()`, `createChannel(data)`, `updateChannel(id, data)`, `deleteChannel(id)`, `testChannel(id)`
- `getAIConfig()`, `updateAIConfig(data)`, `generateSummary(projectId)`, `generateReview(projectId)`

- [ ] **Step 7: Add scripts to package.json**

```json
"scripts": {
  "dev": "vite",
  "build": "vite build",
  "preview": "vite preview"
}
```

- [ ] **Step 8: Test — start frontend, see empty shell**

```bash
cd packages/frontend && npm run dev
# Open http://localhost:3000 — should show Ant Design layout shell
```

- [ ] **Step 9: Commit**

```bash
git add packages/frontend
git commit -m "feat: scaffold frontend with React, Vite, Ant Design, API service"
```

---

## Task 10: Frontend — Dashboard Page

**Files:**
- Create: `packages/frontend/src/pages/Dashboard.tsx`

- [ ] **Step 1: Implement Dashboard**

- Fetch projects via `getProjects()` on mount.
- Display as Ant Design `Card` list showing: project name, status badge, current stage name, task count.
- "New Project" button opens a modal with form: name, description, template selector (fetched from `getTemplates()`).
- On create: call `createProject`, refresh list.
- Each card links to `/projects/:id`.
- Show upcoming reminders section: fetch all projects, extract reminders where `notified === false` and `datetime` is within next 7 days, sort by datetime.

- [ ] **Step 2: Test — verify Dashboard renders with backend running**

```bash
# Backend running on 4000, frontend on 3000
# Open http://localhost:3000
# Should see project list (empty initially), create button, reminder section
```

- [ ] **Step 3: Commit**

```bash
git add packages/frontend/src/pages/Dashboard.tsx
git commit -m "feat: add Dashboard page with project list and create modal"
```

---

## Task 11: Frontend — Project Detail Page

**Files:**
- Create: `packages/frontend/src/pages/ProjectDetail.tsx`
- Create: `packages/frontend/src/components/StagesPipeline.tsx`
- Create: `packages/frontend/src/components/NotesList.tsx`
- Create: `packages/frontend/src/components/RemindersList.tsx`
- Create: `packages/frontend/src/components/ContactsList.tsx`
- Create: `packages/frontend/src/components/AIInsights.tsx`

- [ ] **Step 1: Create StagesPipeline component**

Ant Design `Steps` component showing all stages. Current stage is highlighted. Clicking a stage calls `setProjectStage(id, index)` or `setTaskStage(id, index)`. Accept `stages`, `currentStage`, `onStageChange` as props (reusable for tasks too).

- [ ] **Step 2: Create NotesList component**

Props: `notes: Note[]`, `onAdd: (content: string) => void`, `onDelete: (noteId: string) => void`.
- List notes sorted by createdAt desc. Show `source` badge for AI-generated notes.
- "Add Note" button with TextArea input.

- [ ] **Step 3: Create RemindersList component**

Props: `reminders: Reminder[]`, `onAdd`, `onUpdate`, `onDelete`.
- List reminders with datetime, title, status badge (pending/notified/failed).
- "Add Reminder" with DatePicker, title input, channel multi-select (fetched from `getChannels()`).
- Edit button opens modal to update.

- [ ] **Step 4: Create ContactsList component**

Props: `contacts: Contact[]`, `onAdd`, `onUpdate`, `onDelete`.
- List contacts with name, channel, address.
- "Add Contact" form with name, channel select, address input.

- [ ] **Step 5: Create AIInsights component**

Props: `projectId: string`, `notes: Note[]`.
- Two buttons: "Generate Summary", "Generate Review".
- On click: call API, show loading spinner, then display result.
- Show historical AI notes filtered by source.

- [ ] **Step 6: Implement ProjectDetail page**

- Fetch project by id and tasks by projectId on mount.
- Layout with Ant Design `Tabs`:
  - **Overview**: StagesPipeline + project info + edit button
  - **Tasks**: task list with create button, each links to `/tasks/:id`
  - **Notes**: NotesList component
  - **Reminders**: RemindersList component
  - **Contacts**: ContactsList component
  - **AI Insights**: AIInsights component
- Delete project button with confirm dialog.

- [ ] **Step 7: Test — navigate to a project, verify all tabs work**

- [ ] **Step 8: Commit**

```bash
git add packages/frontend/src/pages/ProjectDetail.tsx packages/frontend/src/components/
git commit -m "feat: add ProjectDetail page with stages, notes, reminders, contacts, AI"
```

---

## Task 12: Frontend — Task Detail & Remaining Pages

**Files:**
- Create: `packages/frontend/src/pages/TaskDetail.tsx`
- Create: `packages/frontend/src/pages/Templates.tsx`
- Create: `packages/frontend/src/pages/Settings.tsx`

- [ ] **Step 1: Implement TaskDetail page**

Similar to ProjectDetail but for a task. Tabs: Overview (StagesPipeline), Notes (NotesList), Reminders (RemindersList). Back link to parent project.

- [ ] **Step 2: Implement Templates page**

- List all templates in a Table.
- Create button opens modal with form: name, dynamic stages list (add/remove/reorder with drag).
- Edit and delete buttons per row. Prevent deleting defaults.

- [ ] **Step 3: Implement Settings page**

Two sections:
- **AI Configuration**: form with baseURL, apiKey (password input), model, systemPrompt (optional). Load current config on mount, save calls `updateAIConfig`.
- **Notification Channels**: list channels in a Table. Create/edit modal with: name, type (email/webhook radio), config fields (conditional on type — SMTP fields for email, URL + headers for webhook). Test button per channel. Enable/disable toggle.

- [ ] **Step 4: Test — verify all pages render and function**

- [ ] **Step 5: Commit**

```bash
git add packages/frontend/src/pages/TaskDetail.tsx packages/frontend/src/pages/Templates.tsx packages/frontend/src/pages/Settings.tsx
git commit -m "feat: add TaskDetail, Templates, Settings pages"
```

---

## Task 13: MCP Server

**Files:**
- Create: `packages/mcp-server/package.json`
- Create: `packages/mcp-server/tsconfig.json`
- Create: `packages/mcp-server/src/index.ts`
- Create: `packages/mcp-server/src/client.ts`
- Create: `packages/mcp-server/src/tools/projects.ts`
- Create: `packages/mcp-server/src/tools/tasks.ts`
- Create: `packages/mcp-server/src/tools/notes.ts`
- Create: `packages/mcp-server/src/tools/reminders.ts`
- Create: `packages/mcp-server/src/tools/stages.ts`
- Create: `packages/mcp-server/src/tools/contacts.ts`
- Create: `packages/mcp-server/src/tools/channels.ts`
- Create: `packages/mcp-server/src/tools/ai.ts`

- [ ] **Step 1: Initialize mcp-server package**

```bash
cd packages/mcp-server
npm init -y
npm install @modelcontextprotocol/sdk axios
npm install -D typescript @types/node tsx
```

- [ ] **Step 2: Create tsconfig.json** (same as backend)

- [ ] **Step 3: Create HTTP client `src/client.ts`**

Axios instance with `baseURL: process.env.BACKEND_URL || 'http://localhost:4000/api/v1'`. Export typed request functions for all endpoints (thin wrapper — just passes through to axios and returns `.data`).

- [ ] **Step 4: Create tool files**

Each file exports a function that registers tools on the MCP server. Example for `src/tools/projects.ts`:

```typescript
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import * as client from '../client.js';

export function registerProjectTools(server: McpServer) {
  server.tool('create_project', 'Create a new project', {
    name: z.string().describe('Project name'),
    description: z.string().optional().describe('Project description'),
    stageTemplateId: z.string().optional().describe('Stage template ID to use'),
  }, async ({ name, description, stageTemplateId }) => {
    const result = await client.createProject({ name, description, stageTemplateId });
    return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
  });

  server.tool('list_projects', 'List all projects', {
    status: z.string().optional().describe('Filter by status: active, completed, archived'),
    page: z.number().optional().describe('Page number'),
    limit: z.number().optional().describe('Items per page'),
  }, async (params) => {
    const result = await client.getProjects(params);
    return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
  });

  // ... get_project, update_project, delete_project
}
```

Implement all tool files following this pattern:
- `projects.ts`: create_project, list_projects, get_project, update_project, delete_project
- `tasks.ts`: create_task, list_tasks, get_task, update_task, delete_task
- `notes.ts`: add_project_note, delete_project_note, add_task_note, delete_task_note
- `reminders.ts`: add_project_reminder, update_project_reminder, delete_project_reminder, add_task_reminder, update_task_reminder, delete_task_reminder
- `stages.ts`: set_project_stage, advance_project_stage (stageIndex = currentStage + 1), set_task_stage, advance_task_stage, list_templates, create_template, update_template, delete_template
- `contacts.ts`: add_contact, update_contact, delete_contact
- `channels.ts`: list_channels, create_channel, update_channel, delete_channel, test_channel
- `ai.ts`: get_ai_config, set_ai_config, summarize_project, review_project

- [ ] **Step 5: Create MCP server entry `src/index.ts`**

```typescript
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { registerProjectTools } from './tools/projects.js';
// ... import all tool registrations

const server = new McpServer({
  name: 'strawberry-pm',
  version: '1.0.0',
});

registerProjectTools(server);
// ... register all tools

const transport = new StdioServerTransport();
await server.connect(transport);
```

- [ ] **Step 6: Add scripts to package.json**

```json
"scripts": {
  "start": "tsx src/index.ts",
  "build": "tsc"
}
```

- [ ] **Step 7: Test — run MCP server, verify it starts without errors**

```bash
cd packages/mcp-server && echo '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05","capabilities":{},"clientInfo":{"name":"test","version":"1.0"}}}' | npm start
# Should return initialize response with tools listed
```

- [ ] **Step 8: Commit**

```bash
git add packages/mcp-server
git commit -m "feat: add MCP server with all tools"
```

---

## Task 14: Docker Compose Deployment

**Files:**
- Create: `packages/backend/Dockerfile`
- Create: `packages/frontend/Dockerfile`
- Create: `packages/frontend/nginx.conf`
- Create: `docker-compose.yml`
- Create: `.env.example`

- [ ] **Step 1: Create backend Dockerfile**

```dockerfile
FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --production
COPY --from=build /app/dist ./dist/
EXPOSE 4000
CMD ["node", "dist/server.js"]
```

- [ ] **Step 2: Create frontend nginx.conf**

```nginx
server {
    listen 3000;
    root /usr/share/nginx/html;
    index index.html;

    location /api {
        proxy_pass http://backend:4000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

- [ ] **Step 3: Create frontend Dockerfile**

```dockerfile
FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 3000
```

- [ ] **Step 4: Create docker-compose.yml**

```yaml
services:
  mongodb:
    image: mongo:7
    volumes:
      - mongo-data:/data/db
    ports:
      - "27017:27017"

  backend:
    build: ./packages/backend
    ports:
      - "4000:4000"
    environment:
      - MONGODB_URI=mongodb://mongodb:27017/strawberry
      - ENCRYPTION_KEY=${ENCRYPTION_KEY}
    depends_on:
      - mongodb

  frontend:
    build: ./packages/frontend
    ports:
      - "3000:3000"
    depends_on:
      - backend

volumes:
  mongo-data:
```

- [ ] **Step 5: Create .env.example**

```env
MONGODB_URI=mongodb://localhost:27017/strawberry
PORT=4000
# Generate with: openssl rand -hex 32
ENCRYPTION_KEY=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef
```

- [ ] **Step 6: Test — build and run with Docker Compose**

```bash
# Generate .env with encryption key
echo "ENCRYPTION_KEY=$(openssl rand -hex 32)" > .env

# Build and start
docker compose up --build
# Open http://localhost:3000 — should see the full app
```

- [ ] **Step 7: Commit**

```bash
git add docker-compose.yml packages/backend/Dockerfile packages/frontend/Dockerfile packages/frontend/nginx.conf .env.example
git commit -m "feat: add Docker Compose deployment"
```

---

## Task 15: README & Final Polish

**Files:**
- Create: `README.md`

- [ ] **Step 1: Write README.md**

Include:
- Project description (Chinese + English)
- Features list
- Quick start with Docker Compose (3 commands: clone, set env, docker compose up)
- Development setup (manual MongoDB, npm run dev for each package)
- MCP configuration for AI assistants (JSON snippet for claude_desktop_config.json / OpenClaw)
- API documentation summary
- Tech stack
- License (MIT)

- [ ] **Step 2: Final test — full Docker Compose run**

```bash
docker compose down -v
docker compose up --build -d
# Test: create template, create project, add tasks, add notes, set stages
# Verify frontend works end-to-end
```

- [ ] **Step 3: Commit**

```bash
git add README.md
git commit -m "docs: add README with setup and usage instructions"
```
