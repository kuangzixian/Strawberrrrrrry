# Memory Layer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a memory layer that OpenClaw (MCP) and users (web UI) can read/write, with AI context injection via summaries.

**Architecture:** New `Memory` and `MemorySummary` MongoDB models with CRUD REST API, MCP tools, AI context injection, and a React management page. Auth middleware extended to support an internal API key for MCP access.

**Tech Stack:** Express + Mongoose + Zod (backend), React + Ant Design (frontend), @modelcontextprotocol/sdk (MCP), OpenAI SDK (summary generation)

**Spec:** `docs/superpowers/specs/2026-04-04-memory-layer-design.md`

---

## File Structure

### New Files
| File | Responsibility |
|------|---------------|
| `packages/backend/src/models/Memory.ts` | Memory and MemorySummary Mongoose models |
| `packages/backend/src/routes/memories.ts` | REST API routes for memories and summaries |
| `packages/backend/src/services/memory.ts` | Summary generation logic (calls AI) |
| `packages/mcp-server/src/tools/memories.ts` | MCP tools for OpenClaw |
| `packages/frontend/src/pages/Memories.tsx` | Memory management page |

### Modified Files
| File | Change |
|------|--------|
| `packages/backend/src/middleware/auth.ts` | Add internal API key support |
| `packages/backend/src/app.ts:33` | Register memory routes |
| `packages/backend/src/routes/projects.ts:177` | Cascade delete memories on project deletion |
| `packages/backend/src/services/ai.ts:96-167` | Inject memory summaries into askQuestion context |
| `packages/mcp-server/src/client.ts` | Add memory API client methods + internal key header |
| `packages/mcp-server/src/index.ts:11,26` | Import and register memory tools |
| `packages/frontend/src/types/index.ts` | Add Memory/MemorySummary types |
| `packages/frontend/src/services/api.ts` | Add memory API functions |
| `packages/frontend/src/App.tsx:23-27,98-104` | Add route and nav entry |

---

### Task 1: Backend Models (Memory + MemorySummary)

**Files:**
- Create: `packages/backend/src/models/Memory.ts`

- [ ] **Step 1: Create Memory and MemorySummary models**

Create `packages/backend/src/models/Memory.ts`:

```typescript
import mongoose, { Schema, Types } from 'mongoose';

const CATEGORIES = ['preference', 'rule', 'fact', 'decision'] as const;

const MemorySchema = new Schema(
  {
    content: { type: String, required: true, maxlength: 2000 },
    category: { type: String, required: true, enum: CATEGORIES },
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', default: null },
    source: { type: String, required: true, enum: ['ai', 'user'] },
    confidence: { type: Number, required: true, default: 1, min: 0, max: 1 },
    verified: { type: Boolean, default: false },
    lastVerifiedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

MemorySchema.index({ category: 1, projectId: 1 });
MemorySchema.index({ verified: 1 });

const MemorySummarySchema = new Schema(
  {
    category: { type: String, required: true, enum: CATEGORIES },
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', default: null },
    summary: { type: String, required: true },
    memoryCount: { type: Number, required: true, default: 0 },
    stale: { type: Boolean, default: true },
    lastGeneratedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

MemorySummarySchema.index({ category: 1, projectId: 1 }, { unique: true });

export const MEMORY_CATEGORIES = CATEGORIES;
export const Memory = mongoose.model('Memory', MemorySchema);
export const MemorySummary = mongoose.model('MemorySummary', MemorySummarySchema);
```

- [ ] **Step 2: Verify the models compile**

Run: `cd packages/backend && npx tsc --noEmit`
Expected: No errors related to Memory.ts

- [ ] **Step 3: Commit**

```bash
git add packages/backend/src/models/Memory.ts
git commit -m "feat(memory): add Memory and MemorySummary models"
```

---

### Task 2: Auth Middleware — Internal API Key Support

**Files:**
- Modify: `packages/backend/src/middleware/auth.ts:13-28`

- [ ] **Step 1: Add internal key check to authMiddleware**

Edit `packages/backend/src/middleware/auth.ts`. Replace the `authMiddleware` function (lines 13-28) with:

```typescript
export function authMiddleware(req: Request, res: Response, next: NextFunction): void {
  // Allow internal MCP requests via API key
  const internalKey = process.env.MCP_INTERNAL_KEY;
  if (internalKey && req.headers['x-internal-key'] === internalKey) {
    (req as any).user = { userId: 'mcp-internal', nickname: 'MCP' };
    next();
    return;
  }

  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: '未登录' });
    return;
  }

  try {
    const token = header.slice(7);
    const payload = jwt.verify(token, JWT_SECRET) as { userId: string; nickname: string };
    (req as any).user = payload;
    next();
  } catch {
    res.status(401).json({ error: '登录已过期，请重新登录' });
  }
}
```

- [ ] **Step 2: Verify compilation**

Run: `cd packages/backend && npx tsc --noEmit`
Expected: No errors

- [ ] **Step 3: Commit**

```bash
git add packages/backend/src/middleware/auth.ts
git commit -m "feat(auth): support internal API key for MCP requests"
```

---

### Task 3: Memory Summary Generation Service

**Files:**
- Create: `packages/backend/src/services/memory.ts`
- Modify: `packages/backend/src/services/ai.ts:8` (export `getAIClient`)

- [ ] **Step 1: Export getAIClient from ai.ts**

Edit `packages/backend/src/services/ai.ts`. Change `async function getAIClient()` (line 8) to:

```typescript
export async function getAIClient(): Promise<{ client: OpenAI; model: string; systemPrompt?: string }> {
```

- [ ] **Step 2: Create memory service**

Create `packages/backend/src/services/memory.ts`:

```typescript
import { Memory, MemorySummary } from '../models/Memory.js';
import { getAIClient } from './ai.js';

export async function generateMemorySummary(
  category: string,
  projectId?: string,
): Promise<string> {
  const filter: Record<string, any> = { category };
  filter.projectId = projectId || null;

  const memories = await Memory.find(filter).lean();

  if (memories.length === 0) {
    // No memories — clear the summary
    await MemorySummary.findOneAndUpdate(
      { category, projectId: projectId || null },
      { summary: '', memoryCount: 0, stale: false, lastGeneratedAt: new Date() },
      { upsert: true },
    );
    return '';
  }

  const { client, model } = await getAIClient();

  const memoriesText = memories
    .map((m, i) => `${i + 1}. [${m.source}] ${m.content}`)
    .join('\n');

  const response = await client.chat.completions.create({
    model,
    messages: [
      {
        role: 'system',
        content: '你是一个记忆摘要生成器。请将以下记忆条目总结为简洁的摘要，保留所有关键信息，不要遗漏。用中文回答，不超过 500 字。',
      },
      {
        role: 'user',
        content: `分类: ${category}\n\n记忆条目:\n${memoriesText}`,
      },
    ],
  });

  const summary = response.choices[0]?.message?.content || '';

  await MemorySummary.findOneAndUpdate(
    { category, projectId: projectId || null },
    {
      summary,
      memoryCount: memories.length,
      stale: false,
      lastGeneratedAt: new Date(),
    },
    { upsert: true },
  );

  return summary;
}

export async function markSummaryStale(category: string, projectId?: string): Promise<void> {
  await MemorySummary.updateMany(
    { category, projectId: projectId || null },
    { $set: { stale: true } },
  );
}

export async function getAllSummariesForContext(): Promise<string> {
  const summaries = await MemorySummary.find({ summary: { $ne: '' } }).lean();

  if (summaries.length === 0) return '';

  const globalSummaries = summaries.filter((s) => !s.projectId);
  const projectSummaries = summaries.filter((s) => s.projectId);

  let text = '## 用户记忆摘要\n以下是系统中存储的用户记忆摘要，回答问题时应参考这些信息：\n\n';

  const categoryLabels: Record<string, string> = {
    preference: '偏好',
    rule: '规则',
    fact: '事实',
    decision: '决策',
  };

  for (const s of globalSummaries) {
    text += `### 全局${categoryLabels[s.category] || s.category}\n${s.summary}${s.stale ? '（可能已过时）' : ''}\n\n`;
  }

  // Group project summaries by projectId
  const byProject = new Map<string, typeof projectSummaries>();
  for (const s of projectSummaries) {
    const pid = String(s.projectId);
    if (!byProject.has(pid)) byProject.set(pid, []);
    byProject.get(pid)!.push(s);
  }

  for (const [pid, items] of byProject) {
    text += `### 项目 ${pid} 相关记忆\n`;
    for (const s of items) {
      text += `- ${categoryLabels[s.category] || s.category}: ${s.summary}${s.stale ? '（可能已过时）' : ''}\n`;
    }
    text += '\n';
  }

  return text;
}
```

- [ ] **Step 2: Verify compilation**

Run: `cd packages/backend && npx tsc --noEmit`
Expected: No errors

- [ ] **Step 3: Commit**

```bash
git add packages/backend/src/services/memory.ts
git commit -m "feat(memory): add summary generation service"
```

---

### Task 4: Memory REST API Routes

**Files:**
- Create: `packages/backend/src/routes/memories.ts`
- Modify: `packages/backend/src/app.ts:33`

- [ ] **Step 1: Create memory routes**

Create `packages/backend/src/routes/memories.ts`:

```typescript
import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { Memory, MemorySummary, MEMORY_CATEGORIES } from '../models/Memory.js';
import { validate } from '../middleware/validate.js';
import { generateMemorySummary, markSummaryStale } from '../services/memory.js';

const router = Router();

const categoryEnum = z.enum(MEMORY_CATEGORIES as unknown as [string, ...string[]]);

// ── Summaries (must be before /:id to avoid route conflict) ──

// GET /summaries
router.get('/summaries', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const filter: Record<string, any> = {};
    if (req.query.category) filter.category = req.query.category;
    if (req.query.projectId) {
      filter.projectId = req.query.projectId;
    } else if (req.query.projectId === '') {
      filter.projectId = null;
    }
    const summaries = await MemorySummary.find(filter).lean();
    res.json(summaries);
  } catch (err) {
    next(err);
  }
});

// POST /summaries/generate
const generateSchema = z.object({
  category: categoryEnum,
  projectId: z.string().optional(),
});

router.post('/summaries/generate', validate(generateSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { category, projectId } = req.body;
    const summary = await generateMemorySummary(category, projectId);
    res.json({ summary });
  } catch (err) {
    next(err);
  }
});

// ── Memory CRUD ──

// GET /
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const filter: Record<string, any> = {};
    if (req.query.category) filter.category = req.query.category;
    if (req.query.source) filter.source = req.query.source;
    if (req.query.verified !== undefined) filter.verified = req.query.verified === 'true';
    if (req.query.projectId) {
      filter.projectId = req.query.projectId;
    } else if (req.query.global === 'true') {
      filter.projectId = null;
    }

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const skip = (page - 1) * limit;

    const [data, total] = await Promise.all([
      Memory.find(filter).sort({ updatedAt: -1 }).skip(skip).limit(limit).lean(),
      Memory.countDocuments(filter),
    ]);

    res.json({ data, total, page, limit });
  } catch (err) {
    next(err);
  }
});

// GET /:id
router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const memory = await Memory.findById(req.params.id);
    if (!memory) {
      res.status(404).json({ error: 'Memory not found' });
      return;
    }
    res.json(memory);
  } catch (err) {
    next(err);
  }
});

// POST /
const createSchema = z.object({
  content: z.string().min(1).max(2000),
  category: categoryEnum,
  projectId: z.string().optional(),
  source: z.enum(['ai', 'user']),
  confidence: z.number().min(0).max(1).optional(),
});

router.post('/', validate(createSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = {
      ...req.body,
      confidence: req.body.confidence ?? (req.body.source === 'user' ? 1 : 0.8),
      verified: req.body.source === 'user',
      lastVerifiedAt: req.body.source === 'user' ? new Date() : null,
    };
    const memory = await Memory.create(data);
    await markSummaryStale(memory.category, memory.projectId?.toString());
    res.status(201).json(memory);
  } catch (err) {
    next(err);
  }
});

// PUT /:id
const updateSchema = z.object({
  content: z.string().min(1).max(2000).optional(),
  category: categoryEnum.optional(),
  confidence: z.number().min(0).max(1).optional(),
  projectId: z.string().nullable().optional(),
});

router.put('/:id', validate(updateSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const memory = await Memory.findById(req.params.id);
    if (!memory) {
      res.status(404).json({ error: 'Memory not found' });
      return;
    }

    const oldCategory = memory.category;
    const oldProjectId = memory.projectId?.toString();

    Object.assign(memory, req.body);
    await memory.save();

    // Mark old and new category summaries as stale
    await markSummaryStale(oldCategory, oldProjectId);
    if (memory.category !== oldCategory || memory.projectId?.toString() !== oldProjectId) {
      await markSummaryStale(memory.category, memory.projectId?.toString());
    }

    res.json(memory);
  } catch (err) {
    next(err);
  }
});

// PATCH /:id/verify
router.patch('/:id/verify', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const memory = await Memory.findByIdAndUpdate(
      req.params.id,
      { verified: true, lastVerifiedAt: new Date() },
      { new: true },
    );
    if (!memory) {
      res.status(404).json({ error: 'Memory not found' });
      return;
    }
    res.json(memory);
  } catch (err) {
    next(err);
  }
});

// DELETE /:id
router.delete('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const memory = await Memory.findById(req.params.id);
    if (!memory) {
      res.status(404).json({ error: 'Memory not found' });
      return;
    }
    const { category, projectId } = memory;
    await Memory.findByIdAndDelete(req.params.id);
    await markSummaryStale(category, projectId?.toString());
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

export default router;
```

- [ ] **Step 2: Register routes in app.ts**

Edit `packages/backend/src/app.ts`. Add import at line 10 (after other route imports):

```typescript
import memoryRoutes from './routes/memories.js';
```

Add route registration at line 33 (after the search route):

```typescript
app.use('/api/v1/memories', memoryRoutes);
```

- [ ] **Step 3: Verify compilation**

Run: `cd packages/backend && npx tsc --noEmit`
Expected: No errors

- [ ] **Step 4: Commit**

```bash
git add packages/backend/src/routes/memories.ts packages/backend/src/app.ts
git commit -m "feat(memory): add REST API routes with pagination"
```

---

### Task 5: Cascade Delete Memories on Project Deletion

**Files:**
- Modify: `packages/backend/src/routes/projects.ts:177`

- [ ] **Step 1: Add cascade delete**

Edit `packages/backend/src/routes/projects.ts`. Add import at the top (after existing imports):

```typescript
import { Memory, MemorySummary } from '../models/Memory.js';
```

In the DELETE handler (around line 177), after `await Task.deleteMany(...)` and before `await Project.findByIdAndDelete(...)`, add:

```typescript
    await Memory.deleteMany({ projectId: req.params.id });
    await MemorySummary.deleteMany({ projectId: req.params.id });
```

- [ ] **Step 2: Verify compilation**

Run: `cd packages/backend && npx tsc --noEmit`
Expected: No errors

- [ ] **Step 3: Commit**

```bash
git add packages/backend/src/routes/projects.ts
git commit -m "feat(memory): cascade delete memories on project deletion"
```

---

### Task 6: AI Context Injection

**Files:**
- Modify: `packages/backend/src/services/ai.ts:96-167`

- [ ] **Step 1: Import and inject memory summaries**

Edit `packages/backend/src/services/ai.ts`. Add import at the top:

```typescript
import { getAllSummariesForContext } from '../services/memory.js';
```

In the `askQuestion` function (around line 96), after the `context` variable is built (line 136) and before the `defaultSystemPrompt` is defined (line 140), add:

```typescript
  const memorySummaries = await getAllSummariesForContext();
```

Then in the `defaultSystemPrompt` string, append the memory summaries after the `## 系统数据` section. Replace line 154 (`${context}\``):

```typescript
${context}

${memorySummaries}`;
```

- [ ] **Step 2: Verify compilation**

Run: `cd packages/backend && npx tsc --noEmit`
Expected: No errors

- [ ] **Step 3: Commit**

```bash
git add packages/backend/src/services/ai.ts
git commit -m "feat(memory): inject memory summaries into AI context"
```

---

### Task 7: MCP Client Methods

**Files:**
- Modify: `packages/mcp-server/src/client.ts`

- [ ] **Step 1: Add internal key header to HTTP client**

Edit `packages/mcp-server/src/client.ts`. After the `http` axios instance creation (line 6), add an interceptor:

```typescript
// Attach internal API key for authentication
http.interceptors.request.use((config) => {
  const key = process.env.MCP_INTERNAL_KEY;
  if (key) {
    config.headers['X-Internal-Key'] = key;
  }
  return config;
});
```

- [ ] **Step 2: Add memory API methods**

Append to `packages/mcp-server/src/client.ts`:

```typescript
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
```

- [ ] **Step 3: Verify compilation**

Run: `cd packages/mcp-server && npx tsc --noEmit`
Expected: No errors

- [ ] **Step 4: Commit**

```bash
git add packages/mcp-server/src/client.ts
git commit -m "feat(mcp): add memory API client methods with internal key auth"
```

---

### Task 8: MCP Memory Tools

**Files:**
- Create: `packages/mcp-server/src/tools/memories.ts`
- Modify: `packages/mcp-server/src/index.ts:11,26`

- [ ] **Step 1: Create memory tools**

Create `packages/mcp-server/src/tools/memories.ts`:

```typescript
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import * as client from '../client.js';

export function registerMemoryTools(server: McpServer) {
  server.tool(
    'read_memories',
    'Read memories with optional filters / 读取记忆，支持按分类和项目筛选',
    {
      category: z.enum(['preference', 'rule', 'fact', 'decision']).optional().describe('Filter by category'),
      projectId: z.string().optional().describe('Filter by project ID (omit for global)'),
      page: z.number().optional().describe('Page number (default 1)'),
      limit: z.number().optional().describe('Items per page (default 20)'),
    },
    async (params) => {
      const result = await client.getMemories(params);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.tool(
    'read_memory_summary',
    'Get AI-generated summary for a memory category / 获取某个记忆分类的摘要',
    {
      category: z.enum(['preference', 'rule', 'fact', 'decision']).describe('Memory category'),
      projectId: z.string().optional().describe('Project ID (omit for global summary)'),
    },
    async (params) => {
      const result = await client.getMemorySummaries(params);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.tool(
    'add_memory',
    'Add a new memory (as AI source) / 新增一条记忆',
    {
      content: z.string().describe('Memory content (max 2000 chars)'),
      category: z.enum(['preference', 'rule', 'fact', 'decision']).describe('Memory category'),
      projectId: z.string().optional().describe('Associated project ID (omit for global)'),
      confidence: z.number().min(0).max(1).optional().describe('Confidence score 0-1 (default 0.8)'),
    },
    async ({ content, category, projectId, confidence }) => {
      const result = await client.createMemory({
        content,
        category,
        projectId,
        source: 'ai',
        confidence,
      });
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.tool(
    'update_memory',
    'Update an existing memory / 更新已有记忆',
    {
      memoryId: z.string().describe('Memory ID to update'),
      content: z.string().optional().describe('New content'),
      category: z.enum(['preference', 'rule', 'fact', 'decision']).optional().describe('New category'),
      confidence: z.number().min(0).max(1).optional().describe('New confidence score'),
    },
    async ({ memoryId, ...data }) => {
      const result = await client.updateMemory(memoryId, data);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.tool(
    'delete_memory',
    'Delete a memory / 删除一条记忆',
    {
      memoryId: z.string().describe('Memory ID to delete'),
    },
    async ({ memoryId }) => {
      const result = await client.deleteMemory(memoryId);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );
}
```

- [ ] **Step 2: Register tools in index.ts**

Edit `packages/mcp-server/src/index.ts`. Add import after line 11:

```typescript
import { registerMemoryTools } from './tools/memories.js';
```

Add registration after line 26:

```typescript
registerMemoryTools(server);
```

- [ ] **Step 3: Verify compilation**

Run: `cd packages/mcp-server && npx tsc --noEmit`
Expected: No errors

- [ ] **Step 4: Commit**

```bash
git add packages/mcp-server/src/tools/memories.ts packages/mcp-server/src/index.ts
git commit -m "feat(mcp): add memory tools for OpenClaw"
```

---

### Task 9: Frontend Types and API Functions

**Files:**
- Modify: `packages/frontend/src/types/index.ts`
- Modify: `packages/frontend/src/services/api.ts`

- [ ] **Step 1: Add types**

Edit `packages/frontend/src/types/index.ts`. Append:

```typescript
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
```

- [ ] **Step 2: Add API functions**

Edit `packages/frontend/src/services/api.ts`. Add import of new types at top (update the existing import line):

Add `Memory, MemorySummary` to the existing type import.

Append before the `// ---- Search ----` section:

```typescript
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
```

- [ ] **Step 3: Verify compilation**

Run: `cd packages/frontend && npx tsc --noEmit`
Expected: No errors

- [ ] **Step 4: Commit**

```bash
git add packages/frontend/src/types/index.ts packages/frontend/src/services/api.ts
git commit -m "feat(frontend): add memory types and API functions"
```

---

### Task 10: Frontend — Memory Management Page

**Files:**
- Create: `packages/frontend/src/pages/Memories.tsx`
- Modify: `packages/frontend/src/App.tsx:4-9,23-27,98-104,108-148`

- [ ] **Step 1: Create Memories page**

Create `packages/frontend/src/pages/Memories.tsx`:

```tsx
import React, { useEffect, useState, useCallback } from 'react';
import {
  Typography,
  Card,
  Tag,
  Select,
  Button,
  Modal,
  Form,
  Input,
  Pagination,
  Space,
  message,
  Popconfirm,
  Spin,
  Empty,
  Alert,
} from 'antd';
import {
  PlusOutlined,
  CheckCircleOutlined,
  ExclamationCircleOutlined,
  ReloadOutlined,
} from '@ant-design/icons';
import type { Memory, MemorySummary, Project } from '../types';
import {
  getMemories,
  createMemory,
  updateMemory,
  deleteMemory,
  verifyMemory,
  getMemorySummaries,
  regenerateMemorySummary,
  getProjects,
} from '../services/api';

const { Title, Paragraph, Text } = Typography;
const { TextArea } = Input;

const categoryOptions = [
  { value: 'preference', label: '偏好', color: 'blue' },
  { value: 'rule', label: '规则', color: 'orange' },
  { value: 'fact', label: '事实', color: 'green' },
  { value: 'decision', label: '决策', color: 'purple' },
];

const categoryColorMap: Record<string, string> = {
  preference: 'blue',
  rule: 'orange',
  fact: 'green',
  decision: 'purple',
};

const categoryLabelMap: Record<string, string> = {
  preference: '偏好',
  rule: '规则',
  fact: '事实',
  decision: '决策',
};

const Memories: React.FC = () => {
  const [memories, setMemories] = useState<Memory[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [summaries, setSummaries] = useState<MemorySummary[]>([]);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [regenerating, setRegenerating] = useState<string | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);

  // Filters
  const [filterCategory, setFilterCategory] = useState<string | undefined>();
  const [filterVerified, setFilterVerified] = useState<string | undefined>();
  const [filterProjectId, setFilterProjectId] = useState<string | undefined>();
  const [viewMode, setViewMode] = useState<'global' | 'project'>('global');

  // Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMemory, setEditingMemory] = useState<Memory | null>(null);
  const [form] = Form.useForm();
  const [submitting, setSubmitting] = useState(false);

  const fetchMemories = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, any> = { page, limit: 20 };
      if (filterCategory) params.category = filterCategory;
      if (filterVerified !== undefined) params.verified = filterVerified;
      if (viewMode === 'global') {
        params.global = 'true';
      } else if (filterProjectId) {
        params.projectId = filterProjectId;
      }
      const res = await getMemories(params);
      setMemories(res.data);
      setTotal(res.total);
    } catch {
      message.error('获取记忆列表失败');
    } finally {
      setLoading(false);
    }
  }, [page, filterCategory, filterVerified, viewMode, filterProjectId]);

  const fetchSummaries = useCallback(async () => {
    setSummaryLoading(true);
    try {
      const params: Record<string, any> = {};
      if (filterCategory) params.category = filterCategory;
      if (viewMode === 'project' && filterProjectId) params.projectId = filterProjectId;
      const res = await getMemorySummaries(params);
      setSummaries(res);
    } catch {
      // ignore
    } finally {
      setSummaryLoading(false);
    }
  }, [filterCategory, viewMode, filterProjectId]);

  useEffect(() => {
    getProjects().then((res) => setProjects(res.data)).catch(() => {});
  }, []);

  useEffect(() => {
    fetchMemories();
    fetchSummaries();
  }, [fetchMemories, fetchSummaries]);

  const openCreate = () => {
    setEditingMemory(null);
    form.resetFields();
    form.setFieldsValue({ category: 'fact' });
    setModalOpen(true);
  };

  const openEdit = (memory: Memory) => {
    setEditingMemory(memory);
    form.setFieldsValue({
      content: memory.content,
      category: memory.category,
      projectId: memory.projectId || undefined,
    });
    setModalOpen(true);
  };

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      setSubmitting(true);
      if (editingMemory) {
        await updateMemory(editingMemory._id, {
          content: values.content,
          category: values.category,
          projectId: values.projectId || null,
        });
        message.success('记忆已更新');
      } else {
        await createMemory({
          content: values.content,
          category: values.category,
          projectId: values.projectId || undefined,
          source: 'user',
          confidence: 1,
        });
        message.success('记忆已创建');
      }
      setModalOpen(false);
      form.resetFields();
      fetchMemories();
      fetchSummaries();
    } catch {
      // validation error
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteMemory(id);
      message.success('记忆已删除');
      fetchMemories();
      fetchSummaries();
    } catch {
      message.error('删除失败');
    }
  };

  const handleVerify = async (id: string) => {
    try {
      await verifyMemory(id);
      message.success('已标记为已审查');
      fetchMemories();
    } catch {
      message.error('操作失败');
    }
  };

  const handleRegenerate = async (category: string, projectId?: string) => {
    setRegenerating(category + (projectId || ''));
    try {
      await regenerateMemorySummary({ category, projectId });
      message.success('摘要已重新生成');
      fetchSummaries();
    } catch {
      message.error('生成摘要失败');
    } finally {
      setRegenerating(null);
    }
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <Title level={3} style={{ margin: 0 }}>记忆管理</Title>
        <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
          新增记忆
        </Button>
      </div>

      {/* Filters */}
      <Space wrap style={{ marginBottom: 16 }}>
        <Select
          value={viewMode}
          onChange={(v) => { setViewMode(v); setPage(1); }}
          style={{ width: 120 }}
          options={[
            { value: 'global', label: '全局记忆' },
            { value: 'project', label: '按项目' },
          ]}
        />
        {viewMode === 'project' && (
          <Select
            value={filterProjectId}
            onChange={(v) => { setFilterProjectId(v); setPage(1); }}
            placeholder="选择项目"
            allowClear
            style={{ width: 200 }}
            options={projects.map((p) => ({ value: p._id, label: p.name }))}
          />
        )}
        <Select
          value={filterCategory}
          onChange={(v) => { setFilterCategory(v); setPage(1); }}
          placeholder="分类"
          allowClear
          style={{ width: 120 }}
          options={categoryOptions}
        />
        <Select
          value={filterVerified}
          onChange={(v) => { setFilterVerified(v); setPage(1); }}
          placeholder="审查状态"
          allowClear
          style={{ width: 120 }}
          options={[
            { value: 'true', label: '已审查' },
            { value: 'false', label: '待审查' },
          ]}
        />
      </Space>

      {/* Memory List */}
      <Spin spinning={loading}>
        {memories.length === 0 ? (
          <Empty description="暂无记忆" style={{ marginTop: 48 }} />
        ) : (
          <Space direction="vertical" style={{ width: '100%' }} size={12}>
            {memories.map((m) => (
              <Card key={m._id} size="small">
                <Paragraph style={{ marginBottom: 8 }}>{m.content}</Paragraph>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <Space size={4} wrap>
                    <Tag color={categoryColorMap[m.category]}>{categoryLabelMap[m.category]}</Tag>
                    <Tag color={m.source === 'ai' ? 'cyan' : 'default'}>{m.source === 'ai' ? 'AI' : '用户'}</Tag>
                    {m.source === 'ai' && (
                      <Text type="secondary" style={{ fontSize: 12 }}>置信度: {m.confidence}</Text>
                    )}
                    {m.verified ? (
                      <Tag icon={<CheckCircleOutlined />} color="success">已审查</Tag>
                    ) : (
                      <Tag icon={<ExclamationCircleOutlined />} color="warning">待审查</Tag>
                    )}
                  </Space>
                  <Space size={4}>
                    {!m.verified && (
                      <Button type="link" size="small" onClick={() => handleVerify(m._id)}>
                        审查通过
                      </Button>
                    )}
                    <Button type="link" size="small" onClick={() => openEdit(m)}>编辑</Button>
                    <Popconfirm title="确定删除？" onConfirm={() => handleDelete(m._id)} okText="确定" cancelText="取消">
                      <Button type="link" danger size="small">删除</Button>
                    </Popconfirm>
                  </Space>
                </div>
              </Card>
            ))}
          </Space>
        )}
      </Spin>

      {total > 20 && (
        <div style={{ textAlign: 'center', marginTop: 16 }}>
          <Pagination current={page} total={total} pageSize={20} onChange={setPage} showSizeChanger={false} />
        </div>
      )}

      {/* Summaries */}
      <Card title="记忆摘要" style={{ marginTop: 24 }} loading={summaryLoading}>
        {summaries.length === 0 ? (
          <Text type="secondary">暂无摘要</Text>
        ) : (
          <Space direction="vertical" style={{ width: '100%' }} size={12}>
            {summaries.map((s) => (
              <div key={s._id}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                  <Space>
                    <Tag color={categoryColorMap[s.category]}>{categoryLabelMap[s.category]}</Tag>
                    <Text type="secondary" style={{ fontSize: 12 }}>{s.memoryCount} 条记忆</Text>
                    {s.stale && <Tag color="warning">需更新</Tag>}
                  </Space>
                  <Button
                    size="small"
                    icon={<ReloadOutlined />}
                    loading={regenerating === s.category + (s.projectId || '')}
                    onClick={() => handleRegenerate(s.category, s.projectId || undefined)}
                  >
                    重新生成
                  </Button>
                </div>
                {s.stale && (
                  <Alert message="此摘要可能已过时，建议重新生成" type="warning" showIcon style={{ marginBottom: 8 }} />
                )}
                <Paragraph style={{ marginBottom: 0, whiteSpace: 'pre-wrap' }}>{s.summary}</Paragraph>
              </div>
            ))}
          </Space>
        )}
      </Card>

      {/* Create/Edit Modal */}
      <Modal
        title={editingMemory ? '编辑记忆' : '新增记忆'}
        open={modalOpen}
        onOk={handleSubmit}
        onCancel={() => { setModalOpen(false); form.resetFields(); }}
        confirmLoading={submitting}
        okText="确定"
        cancelText="取消"
      >
        <Form form={form} layout="vertical" initialValues={{ category: 'fact' }}>
          <Form.Item name="content" label="内容" rules={[{ required: true, message: '请输入记忆内容' }]}>
            <TextArea rows={4} maxLength={2000} showCount placeholder="输入记忆内容..." />
          </Form.Item>
          <Form.Item name="category" label="分类" rules={[{ required: true }]}>
            <Select options={categoryOptions} />
          </Form.Item>
          <Form.Item name="projectId" label="关联项目（可选）">
            <Select
              placeholder="不关联（全局记忆）"
              allowClear
              options={projects.map((p) => ({ value: p._id, label: p.name }))}
            />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default Memories;
```

- [ ] **Step 2: Add route and navigation**

Edit `packages/frontend/src/App.tsx`.

Add import at the top (after other page imports):

```typescript
import Memories from './pages/Memories';
```

Add to the `menuItems` array (line 23-27), before the settings entry:

```typescript
{ key: '/memories', icon: <BulbOutlined />, label: '记忆' },
```

Add `BulbOutlined` to the `@ant-design/icons` import (line 4-9).

Add route inside `<Routes>` (around line 98-104):

```typescript
<Route path="/memories" element={<Memories />} />
```

- [ ] **Step 3: Verify compilation**

Run: `cd packages/frontend && npx tsc --noEmit`
Expected: No errors

- [ ] **Step 4: Manual smoke test**

Run: `cd packages/frontend && npm run dev`

1. Open browser, navigate to `/memories`
2. Verify page loads with empty state
3. Click "+ 新增记忆", fill form, submit — verify memory appears in list
4. Click verify button — verify status changes
5. Click edit — verify modal prefills, save updates the card
6. Click delete — verify memory removed
7. Check summary section and regenerate button

- [ ] **Step 5: Commit**

```bash
git add packages/frontend/src/pages/Memories.tsx packages/frontend/src/App.tsx
git commit -m "feat(frontend): add memory management page with CRUD and summaries"
```

---

### Task 11: Integration Smoke Test

**Files:** None (testing only)

- [ ] **Step 1: Start backend and test API**

```bash
cd packages/backend && npm run dev
```

Test with curl:

```bash
# Create a memory
curl -X POST http://localhost:4000/api/v1/memories \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <your-token>" \
  -d '{"content":"用户偏好飞书通知","category":"preference","source":"user"}'

# List memories
curl http://localhost:4000/api/v1/memories \
  -H "Authorization: Bearer <your-token>"

# Generate summary
curl -X POST http://localhost:4000/api/v1/memories/summaries/generate \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <your-token>" \
  -d '{"category":"preference"}'

# Verify MCP internal key works
curl http://localhost:4000/api/v1/memories \
  -H "X-Internal-Key: <your-mcp-key>"
```

- [ ] **Step 2: Test MCP tools**

Start MCP server and verify the 5 memory tools are registered. Test `add_memory` and `read_memories` via an MCP client (or OpenClaw).

- [ ] **Step 3: Test AI context injection**

Use the AI chat to ask a question. Check that memory summaries appear in the AI's context (the AI should reference stored memories in its answer).

- [ ] **Step 4: Test cascade deletion**

Create a project, add memories scoped to it, delete the project, verify memories are cleaned up.
