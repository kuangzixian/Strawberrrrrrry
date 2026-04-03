# Strawberry Project Management System — Design Spec

## Overview

A local-first, open-source project management system for individuals and small teams. Features AI-powered summaries and recommendations, MCP integration for AI assistant control, and multi-channel notifications. Deployed via Docker Compose.

## Goals

1. **Simple operation** — minimal clicks, intuitive UI, AI handles the heavy thinking
2. **AI-native** — MCP exposes full system capabilities; AI assistants are first-class operators
3. **Self-hosted** — Docker Compose one-command deployment, no external dependencies
4. **Maintainable by docs** — OpenSpec-driven, comprehensive specs so AI can maintain the codebase
5. **Open source** — anyone can clone, configure, and run locally

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 18 + Vite + TypeScript |
| UI Library | Ant Design (mature, well-documented, good for form-heavy apps) |
| Backend | Node.js + Express + TypeScript |
| Database | MongoDB + Mongoose |
| MCP | @modelcontextprotocol/sdk (stdio transport) |
| AI | OpenAI-compatible API (supports Kimi, GLM, DeepSeek, etc.) |
| Notifications | nodemailer (email), axios (webhooks), MCP callback |
| Scheduler | node-cron (reminder polling) |
| Deployment | Docker Compose (frontend nginx + backend + MongoDB) |
| Dev Framework | OpenSpec |

## Data Model

### Project

| Field | Type | Description |
|---|---|---|
| _id | ObjectId | Primary key |
| name | string | Project name |
| description | string | Project description |
| stageTemplateId | ObjectId? | Source template (nullable) |
| stages | Stage[] | Actual stages for this project |
| currentStage | number | Index of current stage |
| notes | Note[] | Embedded notes |
| reminders | Reminder[] | Embedded reminders |
| contacts | Contact[] | Notification contacts for this project |
| status | enum | active / completed / archived |
| createdAt | Date | Creation time |
| updatedAt | Date | Last update time |

### Task

| Field | Type | Description |
|---|---|---|
| _id | ObjectId | Primary key |
| projectId | ObjectId | Parent project |
| name | string | Task name |
| description | string | Task description |
| stages | Stage[] | Inherited from project or custom |
| currentStage | number | Index of current stage |
| notes | Note[] | Embedded notes |
| reminders | Reminder[] | Embedded reminders |
| status | enum | pending / in_progress / completed |
| createdAt | Date | Creation time |
| updatedAt | Date | Last update time |

### StageTemplate

| Field | Type | Description |
|---|---|---|
| _id | ObjectId | Primary key |
| name | string | Template name (e.g., "Software Dev", "Marketing") |
| stages | { name: string, order: number }[] | Ordered stage definitions |
| isDefault | boolean | Whether this is a built-in template |
| createdAt | Date | Creation time |

### NotificationChannel

| Field | Type | Description |
|---|---|---|
| _id | ObjectId | Primary key |
| name | string | Display name |
| type | enum | email / webhook |
| config | object | Type-specific config (address, url, headers, etc.) |
| enabled | boolean | Whether active |
| createdAt | Date | Creation time |

### AIConfig

| Field | Type | Description |
|---|---|---|
| _id | ObjectId | Primary key |
| baseURL | string | API endpoint |
| apiKey | string | API key (encrypted at rest) |
| model | string | Model name |
| systemPrompt | string? | Optional system prompt override |
| isActive | boolean | Whether this is the active config |

### Embedded Types

**Stage**: `{ name: string, order: number, status: 'pending' | 'in_progress' | 'completed' }`

**Note**: `{ _id: ObjectId, content: string, source: 'user' | 'ai_summary' | 'ai_review', createdAt: Date }`

**Reminder**: `{ _id: ObjectId, title: string, datetime: Date, notifyChannels: ObjectId[], notified: false | true | 'failed', retryCount: number }`

**Contact**: `{ _id: ObjectId, name: string, channelId: ObjectId, address: string }`

## API Design

RESTful API, all under `/api/v1/`.

### Projects
- `GET /projects` — list projects (with pagination, filter by status)
- `POST /projects` — create project
- `GET /projects/:id` — get project detail
- `PUT /projects/:id` — update project
- `DELETE /projects/:id` — delete project
- `POST /projects/:id/notes` — add note
- `DELETE /projects/:id/notes/:noteId` — delete note
- `POST /projects/:id/reminders` — add reminder
- `PUT /projects/:id/reminders/:reminderId` — update reminder
- `DELETE /projects/:id/reminders/:reminderId` — delete reminder
- `PUT /projects/:id/stage` — advance/set current stage

### Tasks
- `GET /projects/:projectId/tasks` — list tasks (with pagination, filter by status)
- `POST /projects/:projectId/tasks` — create task
- `GET /tasks/:id` — get task detail
- `PUT /tasks/:id` — update task
- `DELETE /tasks/:id` — delete task
- `POST /tasks/:id/notes` — add note
- `DELETE /tasks/:id/notes/:noteId` — delete note
- `POST /tasks/:id/reminders` — add reminder
- `PUT /tasks/:id/reminders/:reminderId` — update reminder
- `DELETE /tasks/:id/reminders/:reminderId` — delete reminder
- `PUT /tasks/:id/stage` — advance/set current stage

### Project Contacts
- `POST /projects/:id/contacts` — add contact
- `PUT /projects/:id/contacts/:contactId` — update contact
- `DELETE /projects/:id/contacts/:contactId` — delete contact

### Stage Templates
- `GET /templates` — list templates
- `POST /templates` — create template
- `PUT /templates/:id` — update template
- `DELETE /templates/:id` — delete template

### Notification Channels
- `GET /channels` — list channels
- `POST /channels` — create channel
- `PUT /channels/:id` — update channel
- `DELETE /channels/:id` — delete channel
- `POST /channels/:id/test` — send test notification

### AI
- `GET /ai/config` — get active AI config
- `PUT /ai/config` — update AI config
- `POST /ai/summary/:projectId` — generate project summary
- `POST /ai/review/:projectId` — generate project review & recommendations

### System
- `GET /health` — health check

## MCP Server

Exposes all API capabilities as MCP tools via stdio transport. Tool categories:

1. **Project tools**: create_project, list_projects, get_project, update_project, delete_project
2. **Task tools**: create_task, list_tasks, get_task, update_task, delete_task
3. **Note tools**: add_note, delete_note (for both projects and tasks)
4. **Reminder tools**: add_reminder, update_reminder, delete_reminder
5. **Stage tools**: set_stage, advance_stage, list_templates, create_template, update_template, delete_template
6. **Contact tools**: add_contact, update_contact, delete_contact
7. **Channel tools**: list_channels, create_channel, update_channel, delete_channel, test_channel
8. **AI tools**: get_ai_config, set_ai_config, summarize_project, review_project

Each tool maps to the corresponding REST endpoint. MCP server calls the backend API internally.

## Notification System

- **node-cron** job runs every minute, queries reminders where `datetime <= now && notified == false`
- For each due reminder:
  1. Look up associated notification channels
  2. Send notification via each channel (email/webhook)
  3. On success: mark reminder as `notified = true`
  4. On failure: retry up to 3 times with 60s backoff, then mark `notified = 'failed'`
- **Email**: nodemailer with user-configured SMTP
- **Webhook**: POST to configured URL (supports DingTalk, Feishu, Slack, etc.)
- **Reminder states**: `notified` field is `false | true | 'failed'`
- All notification attempts are logged with timestamp, channel, and result

## AI Integration

- Single OpenAI-compatible client
- User configures: baseURL, apiKey, model
- **Summary**: Aggregates project stages, tasks, notes, reminders into a prompt; returns structured summary
- **Review**: Analyzes project progress, identifies risks, gives actionable recommendations
- Responses stored as notes with `source: 'ai_summary'` or `source: 'ai_review'` for history
- On AI endpoint failure: return error to user, do not store a note

## Frontend Pages

1. **Dashboard** — overview of all projects, upcoming reminders
2. **Project Detail** — stages pipeline, tasks list, notes, reminders
3. **Task Detail** — stage progress, notes, reminders
4. **Templates** — manage stage templates
5. **Settings** — AI config, notification channels
6. **AI Insights** — trigger and view AI summaries/reviews

## Directory Structure

```
Strawberrrrrrry/
├── openspec/                # OpenSpec specs and changes
├── packages/
│   ├── frontend/            # React + Vite app
│   │   ├── src/
│   │   │   ├── components/  # Reusable UI components
│   │   │   ├── pages/       # Page components
│   │   │   ├── services/    # API client
│   │   │   ├── hooks/       # Custom React hooks
│   │   │   ├── types/       # TypeScript types
│   │   │   └── App.tsx
│   │   ├── package.json
│   │   └── vite.config.ts
│   ├── backend/             # Express API server
│   │   ├── src/
│   │   │   ├── models/      # Mongoose models
│   │   │   ├── routes/      # Express routes
│   │   │   ├── services/    # Business logic
│   │   │   ├── scheduler/   # Cron jobs for reminders
│   │   │   ├── types/       # TypeScript types
│   │   │   └── app.ts
│   │   └── package.json
│   └── mcp-server/          # MCP server
│       ├── src/
│       │   ├── tools/       # MCP tool definitions
│       │   └── index.ts
│       └── package.json
├── docker-compose.yml
├── Dockerfile.frontend
├── Dockerfile.backend
└── README.md
```

## Docker Compose Services

| Service | Image | Port | Description |
|---|---|---|---|
| frontend | nginx:alpine | 3000 | Serves built React app |
| backend | node:20-alpine | 4000 | Express API server |
| mongodb | mongo:7 | 27017 | MongoDB database |

Frontend nginx proxies `/api` requests to backend.

## Security Considerations

- API key stored encrypted in MongoDB (aes-256-gcm)
- No authentication by default (local-only use), but structured to add auth later
- CORS configured for local development
- Input validation on all API endpoints (zod)
- Docker network isolation between services
