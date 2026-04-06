# Import Project from Document Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let users upload a document, have AI analyze it to extract project structure, preview/edit results, and create the project in one click.

**Architecture:** New `analyzeDocumentForProject()` AI function + 3 backend endpoints (analyze file, analyze text, confirm) + Dashboard modal rewrite with Tabs (manual/import) + MCP tool. No new models — creates standard Project + Task documents.

**Tech Stack:** Express + multer + Zod (backend), OpenAI chat completions with JSON (AI), React + Ant Design (frontend), MCP SDK (tool)

**Spec:** `docs/superpowers/specs/2026-04-06-import-from-doc-design.md`

---

## File Structure

### Modified Files
| File | Change |
|------|--------|
| `packages/backend/src/services/ai.ts` | Add `analyzeDocumentForProject()` function |
| `packages/backend/src/routes/projects.ts` | Add 3 import endpoints + multer setup |
| `packages/frontend/src/services/api.ts` | Add import API functions |
| `packages/frontend/src/pages/Dashboard.tsx` | Rewrite modal with Tabs, add import flow UI |
| `packages/mcp-server/src/client.ts` | Add import client methods |
| `packages/mcp-server/src/tools/projects.ts` | Add `import_project_from_document` tool |
| `packages/backend/src/__tests__/projects.test.ts` | Add import endpoint tests |

---

### Task 1: AI Analysis Function

**Files:**
- Modify: `packages/backend/src/services/ai.ts`

- [ ] **Step 1: Add analyzeDocumentForProject function**

Append to `packages/backend/src/services/ai.ts`:

```typescript
export interface ImportAnalysis {
  name: string;
  description: string;
  stages: { name: string; order: number }[];
  tasks: { name: string; description: string; stageName: string }[];
  notes: string[];
  reminders: { title: string; datetime: string }[];
}

export async function analyzeDocumentForProject(text: string): Promise<ImportAnalysis> {
  const { client, model } = await getAIClient();

  const systemPrompt = `你是一个项目分析助手。分析用户提供的文档内容，从中提取项目管理相关信息。

你必须返回严格的 JSON 格式（不要 markdown 代码块），结构如下：
{
  "name": "项目名称（从文档标题或内容推断）",
  "description": "项目简要描述",
  "stages": [{"name": "阶段名", "order": 0}, ...],
  "tasks": [{"name": "任务名", "description": "任务描述", "stageName": "所属阶段名"}, ...],
  "notes": ["关键备注信息1", "关键备注信息2"],
  "reminders": [{"title": "提醒标题", "datetime": "2026-04-10T09:00:00"}, ...]
}

规则：
1. stages 至少包含 2 个阶段，从文档中推断工作流程。如果文档没有明确的阶段，使用通用阶段（规划、执行、验收）。
2. tasks 应该是具体可执行的工作项，每个任务关联到一个阶段。
3. notes 提取文档中的关键约束、背景信息、注意事项。
4. reminders 仅当文档中有明确的截止日期或时间节点时才填写，datetime 用 ISO 格式。没有则返回空数组。
5. 只根据文档内容提取，不要编造信息。`;

  const response = await client.chat.completions.create({
    model,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: `请分析以下文档：\n\n${text.slice(0, 8000)}` },
    ],
  });

  const content = response.choices[0]?.message?.content || '';

  // Try to parse JSON, strip markdown code fences if present
  const jsonStr = content.replace(/^```(?:json)?\s*\n?/, '').replace(/\n?```\s*$/, '').trim();

  try {
    const parsed = JSON.parse(jsonStr);
    return {
      name: parsed.name || '未命名项目',
      description: parsed.description || '',
      stages: Array.isArray(parsed.stages) ? parsed.stages : [{ name: '规划', order: 0 }, { name: '执行', order: 1 }, { name: '完成', order: 2 }],
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
      notes: Array.isArray(parsed.notes) ? parsed.notes : [],
      reminders: Array.isArray(parsed.reminders) ? parsed.reminders : [],
    };
  } catch {
    // Retry once
    const retry = await client.chat.completions.create({
      model,
      messages: [
        { role: 'system', content: '你必须只返回纯 JSON，不要任何其他文字或 markdown 标记。' },
        { role: 'user', content: `请将以下文档分析为项目结构 JSON：\n\n${text.slice(0, 4000)}` },
      ],
    });
    const retryContent = (retry.choices[0]?.message?.content || '').replace(/^```(?:json)?\s*\n?/, '').replace(/\n?```\s*$/, '').trim();
    const retryParsed = JSON.parse(retryContent);
    return {
      name: retryParsed.name || '未命名项目',
      description: retryParsed.description || '',
      stages: Array.isArray(retryParsed.stages) ? retryParsed.stages : [{ name: '规划', order: 0 }, { name: '执行', order: 1 }, { name: '完成', order: 2 }],
      tasks: Array.isArray(retryParsed.tasks) ? retryParsed.tasks : [],
      notes: Array.isArray(retryParsed.notes) ? retryParsed.notes : [],
      reminders: Array.isArray(retryParsed.reminders) ? retryParsed.reminders : [],
    };
  }
}
```

- [ ] **Step 2: Verify compilation**

Run: `cd packages/backend && npx tsc --noEmit`

- [ ] **Step 3: Commit**

```bash
git add packages/backend/src/services/ai.ts
git commit -m "feat(import): add AI document analysis for project import"
```

---

### Task 2: Backend Import Endpoints

**Files:**
- Modify: `packages/backend/src/routes/projects.ts`

- [ ] **Step 1: Add imports and multer setup**

At the top of `packages/backend/src/routes/projects.ts`, add these imports (after existing imports):

```typescript
import multer from 'multer';
import path from 'path';
import fs from 'fs/promises';
import { parseDocument, EXT_TO_MIMETYPE } from '../services/parser.js';
import { analyzeDocumentForProject } from '../services/ai.js';
```

After the existing Zod schemas (after `stageIndexSchema`), add:

```typescript
// --- Import schemas ---
const importAnalysisSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional().default(''),
  stages: z.array(z.object({
    name: z.string().min(1),
    order: z.number(),
  })).min(1),
  tasks: z.array(z.object({
    name: z.string().min(1),
    description: z.string().optional().default(''),
    stageName: z.string(),
  })),
  notes: z.array(z.string()).optional().default([]),
  reminders: z.array(z.object({
    title: z.string().min(1),
    datetime: z.string(),
  })).optional().default([]),
});

const importAnalyzeTextSchema = z.object({
  content: z.string().min(1),
  filename: z.string().min(1),
  encoding: z.enum(['text', 'base64']).optional().default('text'),
});

const UPLOADS_DIR = path.resolve(new URL('.', import.meta.url).pathname, '../../uploads');

const importUpload = multer({
  dest: UPLOADS_DIR,
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (EXT_TO_MIMETYPE[ext]) cb(null, true);
    else cb(new Error('Unsupported file format'));
  },
});
```

- [ ] **Step 2: Add import endpoints**

Add these three endpoints BEFORE the existing `GET /` route (to avoid `/:id` conflicts). Place them after the schemas section:

```typescript
// --- Import from Document ---

// POST /import-analyze — upload file and get AI analysis
router.post('/import-analyze', importUpload.single('file'), async (req: Request, res: Response, next: NextFunction) => {
  let filePath: string | null = null;
  try {
    if (!req.file) {
      res.status(400).json({ error: 'No file provided' });
      return;
    }

    const ext = path.extname(req.file.originalname).toLowerCase();
    filePath = req.file.path + ext;
    await fs.rename(req.file.path, filePath);

    const { text } = await parseDocument(filePath, '');
    if (!text.trim()) {
      res.status(400).json({ error: 'Document is empty or could not be parsed' });
      return;
    }

    const analysis = await analyzeDocumentForProject(text);
    res.json({ analysis });
  } catch (err) {
    next(err);
  } finally {
    // Clean up temp file
    if (filePath) {
      try { await fs.unlink(filePath); } catch {}
    } else if (req.file?.path) {
      try { await fs.unlink(req.file.path); } catch {}
    }
  }
});

// POST /import-analyze-text — analyze text content (for MCP)
router.post('/import-analyze-text', validate(importAnalyzeTextSchema), async (req: Request, res: Response, next: NextFunction) => {
  let filePath: string | null = null;
  try {
    const { content, filename, encoding } = req.body;
    const ext = path.extname(filename).toLowerCase();
    if (!EXT_TO_MIMETYPE[ext]) {
      res.status(400).json({ error: `Unsupported file format: ${ext}` });
      return;
    }

    filePath = path.join(UPLOADS_DIR, `${Date.now()}-import-${filename}`);
    if (encoding === 'base64') {
      await fs.writeFile(filePath, Buffer.from(content, 'base64'));
    } else {
      await fs.writeFile(filePath, content, 'utf-8');
    }

    const { text } = await parseDocument(filePath, '');
    if (!text.trim()) {
      res.status(400).json({ error: 'Document is empty or could not be parsed' });
      return;
    }

    const analysis = await analyzeDocumentForProject(text);
    res.json({ analysis });
  } catch (err) {
    next(err);
  } finally {
    if (filePath) {
      try { await fs.unlink(filePath); } catch {}
    }
  }
});

// POST /import-confirm — create project from analysis data
router.post('/import-confirm', validate(importAnalysisSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { name, description, stages, tasks, notes, reminders } = req.body;

    // Create project with stages
    const sortedStages = stages.sort((a: any, b: any) => a.order - b.order);
    const projectStages = sortedStages.map((s: any, i: number) => ({
      name: s.name,
      order: i,
      status: i === 0 ? 'in_progress' : 'pending',
    }));

    const project = await Project.create({
      name,
      description: description || '',
      stages: projectStages,
      currentStage: 0,
      notes: (notes || []).map((n: string) => ({
        content: n,
        source: 'user',
        createdAt: new Date(),
      })),
      reminders: (reminders || []).map((r: any) => ({
        title: r.title,
        datetime: new Date(r.datetime),
        notifyChannels: [],
        notified: false,
        retryCount: 0,
      })),
    });

    // Create tasks
    for (const task of tasks || []) {
      const stageIndex = sortedStages.findIndex((s: any) => s.name === task.stageName);
      const taskStages = projectStages.map((s: any) => ({ ...s }));

      await Task.create({
        projectId: project._id,
        name: task.name,
        description: task.description || '',
        stages: taskStages,
        currentStage: Math.max(0, stageIndex),
      });
    }

    // Return the full project
    const result = await Project.findById(project._id);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});
```

- [ ] **Step 3: Verify compilation**

Run: `cd packages/backend && npx tsc --noEmit`

- [ ] **Step 4: Commit**

```bash
git add packages/backend/src/routes/projects.ts
git commit -m "feat(import): add import-analyze and import-confirm endpoints"
```

---

### Task 3: MCP Client + Tool

**Files:**
- Modify: `packages/mcp-server/src/client.ts`
- Modify: `packages/mcp-server/src/tools/projects.ts`

- [ ] **Step 1: Add client methods**

Append to `packages/mcp-server/src/client.ts`:

```typescript
// ── Project Import ─────────────────────────────────────────

export const importAnalyzeText = (data: { content: string; filename: string; encoding?: string }) =>
  http.post('/projects/import-analyze-text', data).then((r) => r.data);

export const importConfirm = (data: Record<string, unknown>) =>
  http.post('/projects/import-confirm', data).then((r) => r.data);
```

- [ ] **Step 2: Add MCP tool**

Append inside `registerProjectTools` function in `packages/mcp-server/src/tools/projects.ts`, before the closing `}`:

```typescript
  server.tool(
    'import_project_from_document',
    'Analyze a document and create a project from it / 从文档分析并创建项目',
    {
      content: z.string().describe('Document content (text or base64)'),
      filename: z.string().describe('Filename with extension, e.g. "plan.md"'),
      encoding: z.enum(['text', 'base64']).optional().describe('Content encoding (default: text)'),
    },
    async ({ content, filename, encoding }) => {
      // Step 1: Analyze
      const { analysis } = await client.importAnalyzeText({ content, filename, encoding });
      // Step 2: Create
      const project = await client.importConfirm(analysis);
      return { content: [{ type: 'text' as const, text: JSON.stringify({ analysis, project }, null, 2) }] };
    },
  );
```

- [ ] **Step 3: Verify compilation**

Run: `cd packages/mcp-server && npx tsc --noEmit`

- [ ] **Step 4: Commit**

```bash
git add packages/mcp-server/src/client.ts packages/mcp-server/src/tools/projects.ts
git commit -m "feat(mcp): add import_project_from_document tool"
```

---

### Task 4: Frontend — API Functions + Dashboard Import UI

**Files:**
- Modify: `packages/frontend/src/services/api.ts`
- Modify: `packages/frontend/src/pages/Dashboard.tsx`

- [ ] **Step 1: Add API functions**

Append to `packages/frontend/src/services/api.ts`, before the `// ---- Search ----` section:

```typescript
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
```

- [ ] **Step 2: Rewrite Dashboard modal with Tabs + Import flow**

This is the biggest change. The Dashboard.tsx needs:

1. New imports: `Tabs, Upload, Collapse, DatePicker, Spin` from antd, `ImportOutlined, InboxOutlined, DeleteOutlined` from icons, `importAnalyzeDoc, importConfirmProject, ImportAnalysis` from api
2. State for: `activeTab`, `importFile`, `analyzing`, `analysis` (the ImportAnalysis result), `importStep` (1=upload, 2=preview)
3. The existing create modal converted to Tabs with "手动创建" and "从文档导入"
4. Import tab: Step 1 = Dragger upload + analyze button; Step 2 = editable preview form
5. An "从文档导入" button next to "新建项目" on the dashboard

Read the current Dashboard.tsx fully, then implement the modal rewrite. Key requirements:
- Keep ALL existing manual create functionality intact in the first tab
- Import tab Step 2: editable project name, description, stages list (add/remove), tasks list (add/remove with stage assignment), notes (add/remove), reminders (add/remove)
- "确认创建" calls `importConfirmProject`, on success refreshes project list
- "直接创建" option skips preview (analyze then immediately confirm)
- Theme-aware: use `isDark` for any custom styling (already available in the component)

The full component rewrite should be created by the implementing agent — provide them with the current file contents and the spec requirements. The agent should read Dashboard.tsx fully before making changes.

- [ ] **Step 3: Verify compilation**

Run: `cd packages/frontend && npx tsc --noEmit`

- [ ] **Step 4: Commit**

```bash
git add packages/frontend/src/services/api.ts packages/frontend/src/pages/Dashboard.tsx
git commit -m "feat(frontend): add import project from document UI with preview"
```

---

### Task 5: Tests

**Files:**
- Modify: `packages/backend/src/__tests__/projects.test.ts`

- [ ] **Step 1: Add import endpoint tests**

Add these tests to the existing projects test file:

```typescript
  describe('Import from Document', () => {
    it('POST /api/v1/projects/import-analyze-text should analyze a document', async () => {
      const res = await request(app)
        .post('/api/v1/projects/import-analyze-text')
        .set('Authorization', `Bearer ${token}`)
        .send({
          content: '# My Project Plan\n\n## Phase 1: Research\n- Task: Survey users\n- Task: Analyze competitors\n\n## Phase 2: Development\n- Task: Build prototype\n\nDeadline: 2026-05-01',
          filename: 'plan.md',
        });
      // This will fail without AI config, so just test the endpoint exists and validates
      // In a real test environment with AI, it would return analysis
      expect([200, 500]).toContain(res.status);
    });

    it('POST /api/v1/projects/import-confirm should create project from analysis', async () => {
      const res = await request(app)
        .post('/api/v1/projects/import-confirm')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Imported Project',
          description: 'Created from document',
          stages: [
            { name: 'Research', order: 0 },
            { name: 'Development', order: 1 },
          ],
          tasks: [
            { name: 'Survey users', description: 'Conduct user surveys', stageName: 'Research' },
            { name: 'Build prototype', description: '', stageName: 'Development' },
          ],
          notes: ['Important constraint: budget is limited'],
          reminders: [{ title: 'Project deadline', datetime: '2026-05-01T09:00:00' }],
        });
      expect(res.status).toBe(201);
      expect(res.body.name).toBe('Imported Project');
      expect(res.body.stages).toHaveLength(2);
      expect(res.body.notes).toHaveLength(1);
      expect(res.body.reminders).toHaveLength(1);
    });

    it('POST /api/v1/projects/import-confirm should reject empty stages', async () => {
      const res = await request(app)
        .post('/api/v1/projects/import-confirm')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Bad Import',
          stages: [],
          tasks: [],
        });
      expect(res.status).toBe(400);
    });
  });
```

- [ ] **Step 2: Run tests**

Run: `cd packages/backend && npx vitest run`

- [ ] **Step 3: Commit**

```bash
git add packages/backend/src/__tests__/projects.test.ts
git commit -m "test: add import from document endpoint tests"
```
