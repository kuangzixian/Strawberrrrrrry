# Import Project from Document Design

## Overview

Add a "Import from Document" feature that lets users upload a document (PDF, Word, Markdown, etc.), have AI analyze it to extract project structure (name, description, stages, tasks, notes, reminders), preview and edit the results, then create the project with all extracted data in one click.

## Problem

Users often have project plans, requirements documents, or meeting notes that contain project structure information. Currently they must manually create a project and add tasks/stages one by one. This feature automates the extraction.

## Solution

- A new AI analysis endpoint that parses a document and returns structured project data as JSON
- A confirmation endpoint that creates the project from the analyzed data
- Frontend: "Import from Document" tab in the create project modal + standalone button on Dashboard
- MCP tool for OpenClaw to import projects from documents directly

---

## 1. AI Analysis Service

New function in `packages/backend/src/services/ai.ts`:

### `analyzeDocumentForProject(text: string)`

Calls the AI with a structured prompt requesting JSON output:

**Prompt strategy:**
- System prompt instructs AI to analyze the document and extract project management information
- Requests a strict JSON structure
- AI should infer stages from the document's workflow/phases, or fall back to a generic template
- Tasks should be actionable items with descriptions
- Notes capture key facts/context that don't fit as tasks
- Reminders capture any mentioned deadlines/dates

**Expected return structure:**
```typescript
interface ImportAnalysis {
  name: string;               // Project name (inferred from doc title/content)
  description: string;        // Brief project description
  stages: { name: string; order: number }[];
  tasks: { name: string; description: string; stageName: string }[];
  notes: string[];            // Key facts, context, constraints
  reminders: { title: string; datetime: string }[];  // ISO date strings
}
```

**Error handling:** If AI returns invalid JSON, retry once. If still invalid, return error to caller.

---

## 2. Backend API

### `POST /api/v1/projects/import-analyze`

Upload a document and get AI analysis result.

- Input: `multipart/form-data` with `file` field (reuses existing multer config from documents route)
- Flow: parse file → extract text → call `analyzeDocumentForProject(text)` → return JSON
- Response: `{ analysis: ImportAnalysis }` with status 200
- The uploaded file is temporary — delete after analysis (not stored permanently)
- Supported formats: same as knowledge base (PDF, Word, Markdown, TXT, CSV, Excel)

### `POST /api/v1/projects/import-confirm`

Create a project from the analyzed (and potentially user-edited) data.

- Input: JSON body matching `ImportAnalysis` structure
- Validation: Zod schema for the full structure
- Flow:
  1. Create Project with `name`, `description`, `stages`
  2. Create Tasks for each task entry, mapping `stageName` to the correct stage index
  3. Add notes to the project (source: `'user'`)
  4. Add reminders to the project
- Response: The created Project object with status 201

### Zod Schemas

```typescript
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
```

---

## 3. MCP Tool

New tool in `packages/mcp-server/src/tools/projects.ts` (add to existing file):

### `import_project_from_document`

- Params: `content` (string), `filename` (string), `encoding?` ('text' | 'base64')
- Flow: calls `/projects/import-analyze` via upload-text-like approach, then immediately calls `/projects/import-confirm` with the analysis result
- Returns: the created project
- This is the "direct create without preview" path for OpenClaw

Requires a new MCP client method and a backend endpoint to accept text content for analysis:

### `POST /api/v1/projects/import-analyze-text`

Same as import-analyze but accepts JSON body `{ content, filename, encoding? }` instead of multipart. Reuses the same write-to-temp-file + parse + analyze flow from the documents upload-text pattern.

---

## 4. Frontend

### Dashboard Changes (`pages/Dashboard.tsx`)

Add an "从文档导入" button next to "新建项目":

```tsx
<Button icon={<ImportOutlined />} onClick={() => { setModalOpen(true); setActiveTab('import'); }}>
  从文档导入
</Button>
```

### Create Project Modal Changes

Convert the existing modal to use Tabs:

```
┌─────────────────────────────────────┐
│  Tab: [手动创建] [从文档导入]         │
├─────────────────────────────────────┤
│                                     │
│  (Tab content varies)               │
│                                     │
└─────────────────────────────────────┘
```

**"手动创建" Tab:** Existing form (name, description, template) — unchanged.

**"从文档导入" Tab — Step 1 (Upload):**
- Dragger file upload area
- "分析文档" button
- Loading state with "AI 正在分析文档..."

**"从文档导入" Tab — Step 2 (Preview/Edit):**
```
┌─────────────────────────────────────┐
│ 项目名称: [editable input]          │
│ 项目描述: [editable textarea]       │
├─────────────────────────────────────┤
│ 阶段 (3):                          │
│  1. 需求分析  [×]                   │
│  2. 开发实现  [×]                   │
│  3. 测试上线  [×]                   │
│  [+ 添加阶段]                       │
├─────────────────────────────────────┤
│ 任务 (5):                          │
│  ☐ 编写需求文档  (需求分析)   [×]   │
│  ☐ 设计数据库    (开发实现)   [×]   │
│  ...                                │
│  [+ 添加任务]                       │
├─────────────────────────────────────┤
│ 备注 (2):            [可折叠]       │
│  • 甲方要求月底前交付               │
│  • 需要对接第三方支付               │
├─────────────────────────────────────┤
│ 提醒 (1):            [可折叠]       │
│  ⏰ 项目截止日期 2026-04-30 09:00   │
├─────────────────────────────────────┤
│ [直接创建]  [返回修改上传]           │
└─────────────────────────────────────┘
```

All fields are editable. User can add/remove stages, tasks, notes, reminders before confirming.

**Modal footer buttons change based on step:**
- Step 1: "分析文档" (disabled until file selected)
- Step 2: "确认创建" + "重新上传"

---

## 5. File Changes Summary

### New Files
- None — all changes are additions to existing files

### Modified Files
- `packages/backend/src/services/ai.ts` — Add `analyzeDocumentForProject()` function
- `packages/backend/src/routes/projects.ts` — Add import-analyze, import-analyze-text, import-confirm endpoints
- `packages/mcp-server/src/client.ts` — Add import analysis + confirm client methods
- `packages/mcp-server/src/tools/projects.ts` — Add `import_project_from_document` tool
- `packages/frontend/src/services/api.ts` — Add import API functions
- `packages/frontend/src/pages/Dashboard.tsx` — Add import button + rewrite modal with tabs and preview UI
- `packages/backend/src/__tests__/projects.test.ts` — Add import endpoint tests

### Dependencies
- No new dependencies — reuses existing multer, parser, AI client
