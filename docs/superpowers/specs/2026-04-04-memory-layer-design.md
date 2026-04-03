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
  content: string              // Memory content, max 2000 characters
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
  stale: boolean               // true when underlying memories changed since last generation
  lastGeneratedAt: Date
  updatedAt: Date
}

// Compound unique index on (category, projectId) to prevent duplicate summaries
```

### Category Definitions

| Category | Description | Examples |
|----------|-------------|---------|
| `preference` | User preferences | "Prefers Feishu notifications", "Wants markdown weekly reports" |
| `rule` | Project rules/processes | "This project uses agile", "Code must be reviewed" |
| `fact` | Facts/knowledge | "Client contact is Zhang San", "Server IP is xx" |
| `decision` | Decision records | "Chose plan B", "Abandoned Redis approach" |

### Cascade Deletion

When a project is deleted, all `Memory` and `MemorySummary` documents with that `projectId` must be deleted. Add cleanup logic alongside existing project cascade deletion in `packages/backend/src/routes/projects.ts`.

---

## 2. Backend API

Route prefix: `/api/v1/memories` (consistent with existing `/api/v1/*` convention)

Routes registered in `packages/backend/src/app.ts` under the existing auth middleware, so all endpoints require JWT authentication.

### Memory CRUD

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/v1/memories` | List memories. Query: `category`, `projectId`, `verified`, `source`, `page` (default 1), `limit` (default 20) |
| `GET` | `/api/v1/memories/:id` | Get single memory |
| `POST` | `/api/v1/memories` | Create memory. Body: `content`, `category`, `projectId?`, `source`, `confidence?` |
| `PUT` | `/api/v1/memories/:id` | Update memory. Body: `content?`, `category?`, `confidence?`, `projectId?` |
| `PATCH` | `/api/v1/memories/:id/verify` | Mark as verified (`verified=true`, `lastVerifiedAt=now`) |
| `DELETE` | `/api/v1/memories/:id` | Delete memory |

All write operations (POST/PUT/DELETE) mark the corresponding `MemorySummary` as `stale=true`.

### Summary Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/v1/memories/summaries` | List summaries. Query: `category?`, `projectId?` |
| `POST` | `/api/v1/memories/summaries/generate` | Regenerate summary for given `category` and optional `projectId` |

### Validation

All endpoints use Zod schemas, consistent with existing route patterns. `content` max length: 2000 characters.

### Summary Generation Logic

- Triggered manually via the generate endpoint
- Memory write operations (create/update/delete) set `stale=true` on the affected MemorySummary but do NOT auto-regenerate (avoids unnecessary AI calls)
- Fetches all memories in the target category (+ projectId scope)
- Calls AI to generate a concise summary
- Upserts into `MemorySummary` using the `(category, projectId)` compound index
- On AI failure: keeps the existing summary unchanged, returns error to caller. The `stale` flag remains `true` so the user knows the summary is outdated
- Frontend shows a "stale" indicator on summaries so the user can manually trigger regeneration

### MCP Authentication

The MCP server's HTTP client (`packages/mcp-server/src/client.ts`) currently does not attach auth tokens. Two options:

1. **Internal API key**: Add an `X-Internal-Key` header check for MCP requests, bypassing JWT auth for trusted internal calls
2. **Service token**: MCP server authenticates with a long-lived JWT service token

Recommendation: Option 1 (internal API key via env var `MCP_INTERNAL_KEY`). Simple, no token expiry to manage, and the MCP server runs on the same machine. Add a middleware that accepts either a valid JWT Bearer token OR the internal key header.

---

## 3. MCP Tools

New file: `packages/mcp-server/src/tools/memories.ts`

| Tool | Description | Key Params |
|------|-------------|------------|
| `read_memories` | Query memories with filters | `category?`, `projectId?`, `page?`, `limit?` |
| `read_memory_summary` | Get summary for a category | `category`, `projectId?` |
| `add_memory` | Create a memory (source='ai') | `content`, `category`, `projectId?`, `confidence` |
| `update_memory` | Modify existing memory | `memoryId`, `content?`, `category?`, `confidence?` |
| `delete_memory` | Remove a memory | `memoryId` |

Design notes:
- `add_memory` sets `source='ai'`, `verified=false` by default
- `update_memory` allows updating `confidence` but NOT `verified` — only users can verify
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
Fetch projects + tasks + templates → fetch MemorySummary (all, including stale) → build context → inject into system prompt
```

### System Prompt Addition

Appended to the existing default system prompt (or the custom `systemPrompt` from AIConfig if set):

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
- Stale summaries are still injected (better than nothing) but marked with "(may be outdated)" in the prompt
- Project-scoped summaries are all included initially; can optimize to relevance-based later
- If the AIConfig has a custom `systemPrompt`, memory summaries are appended after it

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
│  [Pagination: < 1 2 3 >]               │
├─────────────────────────────────────────┤
│  Summary for current filters:           │
│  "User prefers Feishu notifications..." │
│  ⚠ Stale — [Regenerate Summary]        │
└─────────────────────────────────────────┘
```

#### Components

- **Memory card**: content, category tag (colored), source tag (AI/User), confidence (AI only), verified status, action buttons
- **New memory modal**: content (textarea), category (select), project (optional select), source fixed to 'user', confidence fixed to 1, verified fixed to true
- **Summary section**: displays summary text for current filter, stale indicator, regenerate button
- **Pagination**: page/limit consistent with existing list pages

#### Tech Stack

Ant Design components, API functions added to existing `packages/frontend/src/services/api.ts` (not a separate file), responsive layout — consistent with existing frontend patterns.

---

## 6. File Changes Summary

### New Files
- `packages/backend/src/models/Memory.ts` — Memory model
- `packages/backend/src/models/MemorySummary.ts` — MemorySummary model
- `packages/backend/src/routes/memories.ts` — REST API routes
- `packages/backend/src/services/memory.ts` — Summary generation logic
- `packages/mcp-server/src/tools/memories.ts` — MCP tools

### Modified Files
- `packages/backend/src/app.ts` — Register memory routes
- `packages/backend/src/middleware/auth.ts` — Support internal API key alongside JWT
- `packages/backend/src/services/ai.ts` — Inject memory summaries into askQuestion context
- `packages/backend/src/routes/projects.ts` — Cascade delete memories on project deletion
- `packages/mcp-server/src/tools/index.ts` — Register memory tools
- `packages/mcp-server/src/client.ts` — Add memory API client methods + internal key header
- `packages/frontend/src/services/api.ts` — Add memory API functions
- `packages/frontend/src/pages/Memories.tsx` — New memory management page
- `packages/frontend/src/App.tsx` — Add /memories route
- `packages/frontend/src/components/` — Add navigation entry
