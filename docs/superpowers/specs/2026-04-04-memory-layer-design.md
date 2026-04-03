# Memory Layer Design

## Overview

Add a memory layer to Strawberry PM that allows OpenClaw (via MCP) and users (via web UI) to create, read, update, and delete persistent memories. Memories are injected into AI context as summaries to keep token usage manageable.

## Problem

OpenClaw interacts with Strawberry via MCP Server. Over time it accumulates context/assumptions that may drift from reality. There is no mechanism for the user to see what the AI "knows" or correct it.

## Solution

A dedicated Memory system with:
- MongoDB models for memories and category summaries
- REST API for CRUD operations
- MCP tools for OpenClaw read/write access
- AI context injection via summaries
- Web UI for human review and correction

---

## 1. Data Models

### Memory

```typescript
// packages/backend/src/models/Memory.ts
{
  _id: ObjectId
  content: string              // Memory content
  category: 'preference' | 'rule' | 'fact' | 'decision'
  projectId?: ObjectId         // Optional project association; null = global
  source: 'ai' | 'user'       // Who created it
  confidence: number           // 0-1, AI sets this; user-created defaults to 1
  verified: boolean            // Whether user has reviewed; default false
  lastVerifiedAt?: Date
  createdAt: Date
  updatedAt: Date
}
```

### MemorySummary

```typescript
// packages/backend/src/models/MemorySummary.ts
{
  _id: ObjectId
  category: 'preference' | 'rule' | 'fact' | 'decision'
  projectId?: ObjectId         // null = global summary
  summary: string              // AI-generated summary of all memories in this category
  memoryCount: number          // Count of memories summarized
  lastGeneratedAt: Date
  updatedAt: Date
}
```

### Category Definitions

| Category | Description | Examples |
|----------|-------------|---------|
| `preference` | User preferences | "Prefers Feishu notifications", "Wants markdown weekly reports" |
| `rule` | Project rules/processes | "This project uses agile", "Code must be reviewed" |
| `fact` | Facts/knowledge | "Client contact is Zhang San", "Server IP is xx" |
| `decision` | Decision records | "Chose plan B", "Abandoned Redis approach" |

---

## 2. Backend API

Route prefix: `/api/memories`

### Memory CRUD

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/memories` | List memories. Query params: `category`, `projectId`, `verified`, `source` |
| `GET` | `/api/memories/:id` | Get single memory |
| `POST` | `/api/memories` | Create memory. Body: `content`, `category`, `projectId?`, `source`, `confidence?` |
| `PUT` | `/api/memories/:id` | Update memory. Body: any writable field |
| `PATCH` | `/api/memories/:id/verify` | Mark as verified (`verified=true`, `lastVerifiedAt=now`) |
| `DELETE` | `/api/memories/:id` | Delete memory |

### Summary Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/memories/summaries` | List summaries. Query params: `category`, `projectId` |
| `POST` | `/api/memories/summaries/generate` | Regenerate summary for given `category` and optional `projectId` |

### Validation

All endpoints use Zod schemas, consistent with existing route patterns.

### Summary Generation Logic

- Triggered manually via API or when memories are created/updated/deleted (marks summary as stale)
- Fetches all memories in the target category (+ projectId scope)
- Calls AI to generate a concise summary
- Stores result in `MemorySummary` collection

---

## 3. MCP Tools

New file: `packages/mcp-server/src/tools/memories.ts`

| Tool | Description | Key Params |
|------|-------------|------------|
| `read_memories` | Query memories with filters | `category?`, `projectId?` |
| `read_memory_summary` | Get summary for a category | `category`, `projectId?` |
| `add_memory` | Create a memory (source='ai') | `content`, `category`, `projectId?`, `confidence` |
| `update_memory` | Modify existing memory | `memoryId`, `content?`, `category?` |
| `delete_memory` | Remove a memory | `memoryId` |

Design notes:
- `add_memory` sets `source='ai'`, `verified=false` by default
- `read_memory_summary` is the lightweight entry point — OpenClaw reads summaries first, drills into full memories only when needed
- Client layer: add corresponding HTTP methods in `packages/mcp-server/src/client.ts`

---

## 4. AI Context Injection

Modify `askQuestion()` in `packages/backend/src/services/ai.ts`:

### Current Flow
```
Fetch projects + tasks + templates → build context → inject into system prompt
```

### New Flow
```
Fetch projects + tasks + templates → fetch MemorySummary (all) → build context → inject into system prompt
```

### System Prompt Addition

```
## User Memory Summaries
The following are stored user memory summaries. Reference these when answering:

### Global Preferences
{preference global summary}

### Global Rules
{rule global summary}

### Global Facts
{fact global summary}

### Global Decisions
{decision global summary}

### Project "XX" Memories
{summaries scoped to project XX, by category}
```

Design notes:
- Only summaries are injected, never full memories — keeps token count controlled
- Categories with no summary are skipped
- Project-scoped summaries are all included initially; can optimize to relevance-based later

---

## 5. Frontend

### New Page: `/memories`

Add entry in bottom navigation alongside existing pages.

#### Layout

```
┌─────────────────────────────────────────┐
│  Tab: [Global Memories] [By Project ▼]  │
│  Filter: [Category ▼] [Status ▼]       │
│  [+ New Memory]                         │
├─────────────────────────────────────────┤
│  ┌─────────────────────────────────┐    │
│  │ Content text...                 │    │
│  │ [preference] [AI] confidence:0.8│    │
│  │ ⚠ Unverified                    │    │
│  │ [Edit] [Delete] [✓ Verify]     │    │
│  └─────────────────────────────────┘    │
│  ┌─────────────────────────────────┐    │
│  │ Content text...                 │    │
│  │ [rule] [User] ✓ Verified       │    │
│  │ [Edit] [Delete]                │    │
│  └─────────────────────────────────┘    │
│  ...                                    │
├─────────────────────────────────────────┤
│  Summary for current filters:           │
│  "User prefers Feishu notifications..." │
│  [Regenerate Summary]                   │
└─────────────────────────────────────────┘
```

#### Components

- **Memory card**: content, category tag (colored), source tag (AI/User), confidence (AI only), verified status, action buttons
- **New memory modal**: content (textarea), category (select), project (optional select), source fixed to 'user', confidence fixed to 1, verified fixed to true
- **Summary section**: displays summary text for current filter, regenerate button

#### Tech Stack

Ant Design components, axios API layer, responsive layout — consistent with existing frontend patterns.

---

## 6. File Changes Summary

### New Files
- `packages/backend/src/models/Memory.ts` — Memory model
- `packages/backend/src/models/MemorySummary.ts` — MemorySummary model
- `packages/backend/src/routes/memories.ts` — REST API routes
- `packages/backend/src/services/memory.ts` — Summary generation logic
- `packages/mcp-server/src/tools/memories.ts` — MCP tools
- `packages/frontend/src/pages/Memories.tsx` — Memory management page
- `packages/frontend/src/services/memories.ts` — API client

### Modified Files
- `packages/backend/src/server.ts` — Register memory routes
- `packages/backend/src/services/ai.ts` — Inject memory summaries into askQuestion context
- `packages/mcp-server/src/tools/index.ts` — Register memory tools
- `packages/mcp-server/src/client.ts` — Add memory API client methods
- `packages/frontend/src/App.tsx` — Add /memories route
- `packages/frontend/src/components/` — Add navigation entry
