# Knowledge Base & Skill System Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add document upload, parsing, AI classification, vector embedding, semantic search, and a management UI so that AI Q&A and OpenClaw can retrieve relevant knowledge and follow skill rules from uploaded documents.

**Architecture:** Documents are uploaded (web multipart or MCP text/base64), parsed into text, AI-classified as knowledge or skill, chunked with overlap, embedded via OpenAI-compatible API, and stored in MongoDB. `askQuestion()` generates a query embedding, retrieves top-5 similar chunks, and injects them into the system prompt. A React page provides full CRUD and status monitoring.

**Tech Stack:** Express + Mongoose + Zod + multer (backend), pdf-parse + mammoth + csv-parse + xlsx (parsing), OpenAI embeddings API (vectors), React + Ant Design (frontend), @modelcontextprotocol/sdk (MCP)

**Spec:** `docs/superpowers/specs/2026-04-04-knowledge-base-design.md`

---

## File Structure

### New Files
| File | Responsibility |
|------|---------------|
| `packages/backend/src/models/Document.ts` | Document and DocumentChunk Mongoose models |
| `packages/backend/src/services/document.ts` | Document processing pipeline (parse, classify, chunk, embed, summarize) |
| `packages/backend/src/services/embedding.ts` | Embedding generation + vector search (isolated for testability) |
| `packages/backend/src/services/parser.ts` | File format parsers (PDF, Word, CSV, Excel, text) |
| `packages/backend/src/routes/documents.ts` | REST API routes |
| `packages/mcp-server/src/tools/documents.ts` | MCP tools |
| `packages/frontend/src/pages/Knowledge.tsx` | Knowledge base management page |

### Modified Files
| File | Change |
|------|--------|
| `packages/backend/package.json` | Add dependencies: pdf-parse, mammoth, csv-parse, xlsx, multer, @types/multer |
| `packages/backend/src/models/AIConfig.ts` | Add embeddingModel + embeddingDimensions fields |
| `packages/backend/src/app.ts:11,35` | Import + register document routes |
| `packages/backend/src/server.ts:42-48` | Add startup recovery for interrupted processing + ensure uploads dir |
| `packages/backend/src/routes/projects.ts:170-186` | Cascade delete documents + files |
| `packages/backend/src/services/ai.ts:97-173` | Add semantic search + injection into askQuestion |
| `packages/mcp-server/src/client.ts` | Add document API client methods |
| `packages/mcp-server/src/index.ts:12,28` | Import + register document tools |
| `packages/frontend/src/types/index.ts` | Add Document/DocumentChunk types |
| `packages/frontend/src/services/api.ts` | Add document API functions |
| `packages/frontend/src/App.tsx:9,20,28-29,105-107` | Add /knowledge route + nav entry |

---

### Task 1: Install Dependencies

**Files:**
- Modify: `packages/backend/package.json`

- [ ] **Step 1: Install parsing and upload dependencies**

```bash
cd packages/backend && npm install pdf-parse mammoth csv-parse xlsx multer @types/multer
```

- [ ] **Step 2: Create uploads directory and gitignore**

```bash
mkdir -p packages/backend/uploads
echo "uploads/" >> packages/backend/.gitignore
```

- [ ] **Step 3: Commit**

```bash
git add packages/backend/package.json packages/backend/package-lock.json packages/backend/.gitignore
git commit -m "feat(knowledge): install parsing and upload dependencies"
```

---

### Task 2: AIConfig — Add Embedding Fields

**Files:**
- Modify: `packages/backend/src/models/AIConfig.ts:4-21`

- [ ] **Step 1: Add embedding fields to AIConfigSchema**

Edit `packages/backend/src/models/AIConfig.ts`. Add two fields to the schema (after `systemPrompt` at line 19):

```typescript
  embeddingModel: { type: String, default: 'text-embedding-3-small' },
  embeddingDimensions: { type: Number, default: 1536 },
```

- [ ] **Step 2: Verify compilation**

Run: `cd packages/backend && npx tsc --noEmit`

- [ ] **Step 3: Commit**

```bash
git add packages/backend/src/models/AIConfig.ts
git commit -m "feat(knowledge): add embedding model config to AIConfig"
```

---

### Task 3: Document + DocumentChunk Models

**Files:**
- Create: `packages/backend/src/models/Document.ts`

- [ ] **Step 1: Create models**

Create `packages/backend/src/models/Document.ts`:

```typescript
import mongoose, { Schema } from 'mongoose';

const DOC_TYPES = ['knowledge', 'skill'] as const;
const DOC_STATUSES = ['processing', 'ready', 'error'] as const;
const DOC_SOURCES = ['web', 'mcp'] as const;

const DocumentSchema = new Schema(
  {
    title: { type: String, required: true },
    originalName: { type: String, required: true },
    mimeType: { type: String, required: true },
    fileSize: { type: Number, required: true },
    filePath: { type: String, required: true },
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', default: null },
    docType: { type: String, required: true, enum: DOC_TYPES, default: 'knowledge' },
    status: { type: String, required: true, enum: DOC_STATUSES, default: 'processing' },
    summary: { type: String, default: '' },
    skillRules: [{ type: String }],
    errorMessage: { type: String, default: null },
    source: { type: String, required: true, enum: DOC_SOURCES },
    chunkCount: { type: Number, default: 0 },
  },
  { timestamps: true },
);

DocumentSchema.index({ projectId: 1 });
DocumentSchema.index({ docType: 1, status: 1 });

const DocumentChunkSchema = new Schema(
  {
    documentId: { type: Schema.Types.ObjectId, ref: 'Document', required: true, index: true },
    content: { type: String, required: true },
    chunkIndex: { type: Number, required: true },
    embedding: { type: [Number], required: true },
    metadata: {
      page: { type: Number },
      section: { type: String },
    },
  },
  { timestamps: true },
);

// Note: For MongoDB Atlas or 7.0.2+, create a vector search index on 'embedding' field
// via Atlas UI or mongosh. For local MongoDB without vector search, the application
// falls back to in-memory cosine similarity.

export const DOC_TYPE_VALUES = DOC_TYPES;
export const Document = mongoose.model('Document', DocumentSchema);
export const DocumentChunk = mongoose.model('DocumentChunk', DocumentChunkSchema);
```

- [ ] **Step 2: Verify compilation**

Run: `cd packages/backend && npx tsc --noEmit`

- [ ] **Step 3: Commit**

```bash
git add packages/backend/src/models/Document.ts
git commit -m "feat(knowledge): add Document and DocumentChunk models"
```

---

### Task 4: File Parsers

**Files:**
- Create: `packages/backend/src/services/parser.ts`

- [ ] **Step 1: Create parser service**

Create `packages/backend/src/services/parser.ts`:

```typescript
import fs from 'fs/promises';
import path from 'path';

export interface ParseResult {
  text: string;
  metadata?: { pages?: number };
}

export async function parseDocument(filePath: string, mimeType: string): Promise<ParseResult> {
  const ext = path.extname(filePath).toLowerCase();

  switch (ext) {
    case '.pdf':
      return parsePDF(filePath);
    case '.docx':
      return parseDocx(filePath);
    case '.md':
    case '.txt':
      return parseText(filePath);
    case '.csv':
      return parseCSV(filePath);
    case '.xlsx':
    case '.xls':
      return parseExcel(filePath);
    default:
      throw new Error(`Unsupported file format: ${ext}`);
  }
}

async function parsePDF(filePath: string): Promise<ParseResult> {
  const pdfParse = (await import('pdf-parse')).default;
  const buffer = await fs.readFile(filePath);
  const data = await pdfParse(buffer);
  return { text: data.text, metadata: { pages: data.numpages } };
}

async function parseDocx(filePath: string): Promise<ParseResult> {
  const mammoth = await import('mammoth');
  const buffer = await fs.readFile(filePath);
  const result = await mammoth.extractRawText({ buffer });
  return { text: result.value };
}

async function parseText(filePath: string): Promise<ParseResult> {
  const text = await fs.readFile(filePath, 'utf-8');
  return { text };
}

async function parseCSV(filePath: string): Promise<ParseResult> {
  const { parse } = await import('csv-parse/sync');
  const content = await fs.readFile(filePath, 'utf-8');
  const records: string[][] = parse(content);
  const text = records.map((row) => row.join(' | ')).join('\n');
  return { text };
}

async function parseExcel(filePath: string): Promise<ParseResult> {
  const XLSX = await import('xlsx');
  const workbook = XLSX.readFile(filePath);
  const lines: string[] = [];
  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    const csv = XLSX.utils.sheet_to_csv(sheet);
    lines.push(`--- ${sheetName} ---\n${csv}`);
  }
  return { text: lines.join('\n\n') };
}

export interface Chunk {
  content: string;
  chunkIndex: number;
  metadata: { page?: number; section?: string };
}

export function chunkText(text: string, options?: { chunkSize?: number; overlap?: number }): Chunk[] {
  const chunkSize = options?.chunkSize || 800;
  const overlap = options?.overlap || 100;
  const chunks: Chunk[] = [];

  // Split by double newlines (paragraphs) first
  const paragraphs = text.split(/\n\s*\n/).filter((p) => p.trim());

  let buffer = '';
  let chunkIndex = 0;

  for (const para of paragraphs) {
    if (buffer.length + para.length > chunkSize && buffer.length > 0) {
      chunks.push({ content: buffer.trim(), chunkIndex, metadata: {} });
      chunkIndex++;
      // Keep overlap from end of buffer
      buffer = buffer.slice(-overlap) + '\n\n' + para;
    } else {
      buffer = buffer ? buffer + '\n\n' + para : para;
    }
  }

  if (buffer.trim()) {
    chunks.push({ content: buffer.trim(), chunkIndex, metadata: {} });
  }

  return chunks;
}

export const SUPPORTED_MIMETYPES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/markdown',
  'text/plain',
  'text/csv',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
]);

export const EXT_TO_MIMETYPE: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.md': 'text/markdown',
  '.txt': 'text/plain',
  '.csv': 'text/csv',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.xls': 'application/vnd.ms-excel',
};
```

- [ ] **Step 2: Verify compilation**

Run: `cd packages/backend && npx tsc --noEmit`

- [ ] **Step 3: Commit**

```bash
git add packages/backend/src/services/parser.ts
git commit -m "feat(knowledge): add multi-format document parser and chunker"
```

---

### Task 5: Embedding Service

**Files:**
- Create: `packages/backend/src/services/embedding.ts`

- [ ] **Step 1: Create embedding service**

Create `packages/backend/src/services/embedding.ts`:

```typescript
import mongoose from 'mongoose';
import { AIConfig } from '../models/AIConfig.js';
import { DocumentChunk } from '../models/Document.js';
import OpenAI from 'openai';

async function getEmbeddingClient(): Promise<{ client: OpenAI; model: string; dimensions: number }> {
  const config = await AIConfig.findOne({ isActive: true });
  if (!config) throw new Error('AI not configured');

  const client = new OpenAI({
    baseURL: config.baseURL,
    apiKey: config.apiKey,
  });

  return {
    client,
    model: (config as any).embeddingModel || 'text-embedding-3-small',
    dimensions: (config as any).embeddingDimensions || 1536,
  };
}

export async function generateEmbeddings(texts: string[]): Promise<number[][]> {
  const { client, model, dimensions } = await getEmbeddingClient();

  // Batch in groups of 20
  const results: number[][] = [];
  for (let i = 0; i < texts.length; i += 20) {
    const batch = texts.slice(i, i + 20);
    const response = await client.embeddings.create({
      model,
      input: batch,
      dimensions,
    });
    for (const item of response.data) {
      results.push(item.embedding);
    }
  }

  return results;
}

export async function generateEmbedding(text: string): Promise<number[]> {
  const [embedding] = await generateEmbeddings([text]);
  return embedding;
}

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export interface SearchResult {
  chunkId: string;
  documentId: string;
  content: string;
  score: number;
  metadata: { page?: number; section?: string };
}

export async function searchSimilarChunks(
  queryEmbedding: number[],
  options?: { projectId?: string; limit?: number; minScore?: number },
): Promise<SearchResult[]> {
  const limit = options?.limit || 5;
  const minScore = options?.minScore || 0.3;

  // Try MongoDB $vectorSearch first
  try {
    const pipeline: any[] = [
      {
        $vectorSearch: {
          index: 'chunk_embedding_index',
          path: 'embedding',
          queryVector: queryEmbedding,
          numCandidates: limit * 10,
          limit: limit,
        },
      },
      { $addFields: { score: { $meta: 'vectorSearchScore' } } },
    ];

    if (options?.projectId) {
      // Need to join with Document to filter by projectId
      pipeline.push(
        { $lookup: { from: 'documents', localField: 'documentId', foreignField: '_id', as: 'doc' } },
        { $unwind: '$doc' },
        { $match: { 'doc.projectId': new mongoose.Types.ObjectId(options.projectId), 'doc.status': 'ready' } },
      );
    } else {
      pipeline.push(
        { $lookup: { from: 'documents', localField: 'documentId', foreignField: '_id', as: 'doc' } },
        { $unwind: '$doc' },
        { $match: { 'doc.status': 'ready' } },
      );
    }

    pipeline.push({ $match: { score: { $gte: minScore } } });

    const results = await DocumentChunk.aggregate(pipeline);
    return results.map((r: any) => ({
      chunkId: String(r._id),
      documentId: String(r.documentId),
      content: r.content,
      score: r.score,
      metadata: r.metadata || {},
    }));
  } catch {
    // Fallback: application-level cosine similarity
    return fallbackSearch(queryEmbedding, options);
  }
}

async function fallbackSearch(
  queryEmbedding: number[],
  options?: { projectId?: string; limit?: number; minScore?: number },
): Promise<SearchResult[]> {
  const limit = options?.limit || 5;
  const minScore = options?.minScore || 0.3;

  // Import Document to filter by status and projectId
  const { Document } = await import('../models/Document.js');

  const docFilter: Record<string, any> = { status: 'ready' };
  if (options?.projectId) docFilter.projectId = options.projectId;

  const readyDocs = await Document.find(docFilter).select('_id').lean();
  const docIds = readyDocs.map((d) => d._id);

  if (docIds.length === 0) return [];

  const chunks = await DocumentChunk.find({ documentId: { $in: docIds } })
    .select('content embedding metadata documentId')
    .lean();

  const scored = chunks
    .map((c: any) => ({
      chunkId: String(c._id),
      documentId: String(c.documentId),
      content: c.content,
      score: cosineSimilarity(queryEmbedding, c.embedding),
      metadata: c.metadata || {},
    }))
    .filter((r) => r.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  return scored;
}
```

- [ ] **Step 2: Verify compilation**

Run: `cd packages/backend && npx tsc --noEmit`

- [ ] **Step 3: Commit**

```bash
git add packages/backend/src/services/embedding.ts
git commit -m "feat(knowledge): add embedding generation and vector search service"
```

---

### Task 6: Document Processing Pipeline

**Files:**
- Create: `packages/backend/src/services/document.ts`

- [ ] **Step 1: Create document processing service**

Create `packages/backend/src/services/document.ts`:

```typescript
import { Document, DocumentChunk } from '../models/Document.js';
import { getAIClient } from './ai.js';
import { parseDocument, chunkText } from './parser.js';
import { generateEmbeddings } from './embedding.js';

export async function processDocument(documentId: string): Promise<void> {
  const doc = await Document.findById(documentId);
  if (!doc) throw new Error('Document not found');

  try {
    // 1. Parse document
    const { text } = await parseDocument(doc.filePath, doc.mimeType);

    if (!text.trim()) {
      throw new Error('Document is empty or could not be parsed');
    }

    // 2. AI classification
    const { client, model } = await getAIClient();

    const classifyResponse = await client.chat.completions.create({
      model,
      messages: [
        {
          role: 'system',
          content: '你是一个文档分类器。判断文档是"知识参考资料"(knowledge)还是"行为规则/指令"(skill)。只回答 knowledge 或 skill，然后换行说明理由。',
        },
        {
          role: 'user',
          content: `文件名: ${doc.originalName}\n\n文档内容（前2000字）:\n${text.slice(0, 2000)}`,
        },
      ],
    });

    const classifyText = classifyResponse.choices[0]?.message?.content || '';
    const docType = classifyText.toLowerCase().includes('skill') ? 'skill' : 'knowledge';
    doc.docType = docType;

    // 3. Extract skill rules if applicable
    if (docType === 'skill') {
      const rulesResponse = await client.chat.completions.create({
        model,
        messages: [
          {
            role: 'system',
            content: '从以下文档中提取所有行为规则和指令。每条规则单独一行，用简洁的中文表述。只输出规则列表，不要其他内容。',
          },
          {
            role: 'user',
            content: text.slice(0, 4000),
          },
        ],
      });

      const rulesText = rulesResponse.choices[0]?.message?.content || '';
      doc.skillRules = rulesText
        .split('\n')
        .map((r) => r.replace(/^\d+[\.\)]\s*/, '').trim())
        .filter((r) => r.length > 0);
    }

    // 4. Generate summary
    const summaryResponse = await client.chat.completions.create({
      model,
      messages: [
        {
          role: 'system',
          content: '用中文简洁地总结以下文档的核心内容，不超过 200 字。',
        },
        {
          role: 'user',
          content: text.slice(0, 4000),
        },
      ],
    });

    doc.summary = summaryResponse.choices[0]?.message?.content || '';

    // 5. Chunk text
    const chunks = chunkText(text);

    // 6. Generate embeddings
    const embeddings = await generateEmbeddings(chunks.map((c) => c.content));

    // 7. Clear old chunks and save new ones
    await DocumentChunk.deleteMany({ documentId: doc._id });

    const chunkDocs = chunks.map((c, i) => ({
      documentId: doc._id,
      content: c.content,
      chunkIndex: c.chunkIndex,
      embedding: embeddings[i],
      metadata: c.metadata,
    }));

    await DocumentChunk.insertMany(chunkDocs);

    // 8. Update document status
    doc.chunkCount = chunks.length;
    doc.status = 'ready';
    doc.errorMessage = null;
    await doc.save();
  } catch (err) {
    doc.status = 'error';
    doc.errorMessage = (err as Error).message;
    await doc.save();
    // Clean up any partial chunks
    await DocumentChunk.deleteMany({ documentId: doc._id });
  }
}
```

- [ ] **Step 2: Verify compilation**

Run: `cd packages/backend && npx tsc --noEmit`

- [ ] **Step 3: Commit**

```bash
git add packages/backend/src/services/document.ts
git commit -m "feat(knowledge): add document processing pipeline"
```

---

### Task 7: Document REST API Routes

**Files:**
- Create: `packages/backend/src/routes/documents.ts`
- Modify: `packages/backend/src/app.ts:11,35`

- [ ] **Step 1: Create document routes**

Create `packages/backend/src/routes/documents.ts`:

```typescript
import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import multer from 'multer';
import path from 'path';
import fs from 'fs/promises';
import { Document, DocumentChunk, DOC_TYPE_VALUES } from '../models/Document.js';
import { validate } from '../middleware/validate.js';
import { processDocument } from '../services/document.js';
import { generateEmbedding, searchSimilarChunks } from '../services/embedding.js';
import { SUPPORTED_MIMETYPES, EXT_TO_MIMETYPE } from '../services/parser.js';

const router = Router();

const UPLOADS_DIR = path.resolve(new URL('.', import.meta.url).pathname, '../../uploads');

// Ensure uploads dir exists
fs.mkdir(UPLOADS_DIR, { recursive: true }).catch(() => {});

const upload = multer({
  dest: UPLOADS_DIR,
  limits: { fileSize: 20 * 1024 * 1024 }, // 20MB
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const mime = EXT_TO_MIMETYPE[ext];
    if (mime) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported file format'));
    }
  },
});

// ── Search (before /:id) ──

const searchSchema = z.object({
  query: z.string().min(1),
  projectId: z.string().optional(),
  limit: z.number().min(1).max(20).optional().default(5),
});

router.post('/search', validate(searchSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { query, projectId, limit } = req.body;
    const queryEmbedding = await generateEmbedding(query);
    const results = await searchSimilarChunks(queryEmbedding, { projectId, limit });

    // Enrich with document titles
    const docIds = [...new Set(results.map((r) => r.documentId))];
    const docs = await Document.find({ _id: { $in: docIds } }).select('title docType').lean();
    const docMap = new Map(docs.map((d: any) => [String(d._id), d]));

    const enriched = results.map((r) => ({
      ...r,
      documentTitle: docMap.get(r.documentId)?.title || '',
      docType: docMap.get(r.documentId)?.docType || 'knowledge',
    }));

    res.json(enriched);
  } catch (err) {
    next(err);
  }
});

// ── Upload endpoints (before /:id) ──

router.post('/upload', upload.single('file'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'No file provided' });
      return;
    }

    const ext = path.extname(req.file.originalname).toLowerCase();
    const mime = EXT_TO_MIMETYPE[ext] || req.file.mimetype;

    // Rename to preserve extension
    const newPath = req.file.path + ext;
    await fs.rename(req.file.path, newPath);

    const doc = await Document.create({
      title: req.body.title || req.file.originalname,
      originalName: req.file.originalname,
      mimeType: mime,
      fileSize: req.file.size,
      filePath: newPath,
      projectId: req.body.projectId || null,
      source: 'web',
      status: 'processing',
    });

    // Process async
    setImmediate(() => processDocument(String(doc._id)).catch(console.error));

    res.status(201).json(doc);
  } catch (err) {
    next(err);
  }
});

const uploadTextSchema = z.object({
  content: z.string().min(1),
  filename: z.string().min(1),
  projectId: z.string().optional(),
  title: z.string().optional(),
  encoding: z.enum(['text', 'base64']).optional().default('text'),
});

router.post('/upload-text', validate(uploadTextSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { content, filename, projectId, title, encoding } = req.body;

    const ext = path.extname(filename).toLowerCase();
    const mime = EXT_TO_MIMETYPE[ext];
    if (!mime) {
      res.status(400).json({ error: `Unsupported file format: ${ext}` });
      return;
    }

    const filePath = path.join(UPLOADS_DIR, `${Date.now()}-${filename}`);

    if (encoding === 'base64') {
      const buffer = Buffer.from(content, 'base64');
      await fs.writeFile(filePath, buffer);
    } else {
      await fs.writeFile(filePath, content, 'utf-8');
    }

    const stat = await fs.stat(filePath);

    const doc = await Document.create({
      title: title || filename,
      originalName: filename,
      mimeType: mime,
      fileSize: stat.size,
      filePath,
      projectId: projectId || null,
      source: 'mcp',
      status: 'processing',
    });

    setImmediate(() => processDocument(String(doc._id)).catch(console.error));

    res.status(201).json(doc);
  } catch (err) {
    next(err);
  }
});

// ── Reprocess (before /:id) ──

router.post('/:id/reprocess', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const doc = await Document.findById(req.params.id);
    if (!doc) {
      res.status(404).json({ error: 'Document not found' });
      return;
    }

    doc.status = 'processing';
    doc.errorMessage = null;
    await doc.save();

    setImmediate(() => processDocument(String(doc._id)).catch(console.error));

    res.json(doc);
  } catch (err) {
    next(err);
  }
});

// ── CRUD ──

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const filter: Record<string, any> = {};
    if (req.query.projectId) filter.projectId = req.query.projectId;
    if (req.query.docType) filter.docType = req.query.docType;
    if (req.query.status) filter.status = req.query.status;
    if (req.query.global === 'true') filter.projectId = null;

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const skip = (page - 1) * limit;

    const [data, total] = await Promise.all([
      Document.find(filter).sort({ updatedAt: -1 }).skip(skip).limit(limit).lean(),
      Document.countDocuments(filter),
    ]);

    res.json({ data, total, page, limit });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const doc = await Document.findById(req.params.id).lean();
    if (!doc) {
      res.status(404).json({ error: 'Document not found' });
      return;
    }

    const chunks = await DocumentChunk.find({ documentId: doc._id })
      .select('content chunkIndex metadata')
      .sort({ chunkIndex: 1 })
      .lean();

    res.json({ ...doc, chunks });
  } catch (err) {
    next(err);
  }
});

const updateSchema = z.object({
  title: z.string().min(1).optional(),
  docType: z.enum(DOC_TYPE_VALUES as unknown as [string, ...string[]]).optional(),
  projectId: z.string().nullable().optional(),
  skillRules: z.array(z.string()).optional(),
});

router.put('/:id', validate(updateSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const doc = await Document.findById(req.params.id);
    if (!doc) {
      res.status(404).json({ error: 'Document not found' });
      return;
    }

    Object.assign(doc, req.body);
    await doc.save();
    res.json(doc);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const doc = await Document.findById(req.params.id);
    if (!doc) {
      res.status(404).json({ error: 'Document not found' });
      return;
    }

    await DocumentChunk.deleteMany({ documentId: doc._id });

    // Remove physical file
    try {
      await fs.unlink(doc.filePath);
    } catch {
      // File may already be gone
    }

    await Document.findByIdAndDelete(doc._id);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

export default router;
```

- [ ] **Step 2: Register routes in app.ts**

Edit `packages/backend/src/app.ts`. Add import after line 11:

```typescript
import documentRoutes from './routes/documents.js';
```

Add route registration after line 35:

```typescript
app.use('/api/v1/documents', documentRoutes);
```

- [ ] **Step 3: Verify compilation**

Run: `cd packages/backend && npx tsc --noEmit`

- [ ] **Step 4: Commit**

```bash
git add packages/backend/src/routes/documents.ts packages/backend/src/app.ts
git commit -m "feat(knowledge): add document REST API with upload and search"
```

---

### Task 8: Startup Recovery + Cascade Delete

**Files:**
- Modify: `packages/backend/src/server.ts:42-48`
- Modify: `packages/backend/src/routes/projects.ts:170-186`

- [ ] **Step 1: Add startup recovery in server.ts**

Edit `packages/backend/src/server.ts`. Add import at the top:

```typescript
import { Document, DocumentChunk } from './models/Document.js';
import fs from 'fs';
import path from 'path';
```

After `await seedDefaultTemplates();` (line 44) and before `app.listen(...)` (line 45), add:

```typescript
    // Ensure uploads directory exists
    const uploadsDir = path.resolve(__dirname, '../uploads');
    if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

    // Recover interrupted document processing
    const interrupted = await Document.updateMany(
      { status: 'processing' },
      { $set: { status: 'error', errorMessage: 'Processing interrupted, please reprocess.' } },
    );
    if (interrupted.modifiedCount > 0) {
      console.log(`Recovered ${interrupted.modifiedCount} interrupted document(s)`);
    }
```

- [ ] **Step 2: Add cascade delete in projects.ts**

Edit `packages/backend/src/routes/projects.ts`. Add import at the top:

```typescript
import { Document as KBDocument, DocumentChunk } from '../models/Document.js';
```

In the DELETE handler, after the Memory/MemorySummary deleteMany lines (around line 180) and before `await Project.findByIdAndDelete(...)`, add:

```typescript
    // Delete documents and their files
    const docs = await KBDocument.find({ projectId: req.params.id }).select('filePath').lean();
    for (const d of docs) {
      try { await import('fs/promises').then((fs) => fs.unlink(d.filePath)); } catch {}
    }
    await DocumentChunk.deleteMany({ documentId: { $in: docs.map((d) => d._id) } });
    await KBDocument.deleteMany({ projectId: req.params.id });
```

Note: Import as `KBDocument` to avoid conflict with the DOM `Document` type.

- [ ] **Step 3: Verify compilation**

Run: `cd packages/backend && npx tsc --noEmit`

- [ ] **Step 4: Commit**

```bash
git add packages/backend/src/server.ts packages/backend/src/routes/projects.ts
git commit -m "feat(knowledge): add startup recovery and cascade deletion"
```

---

### Task 9: AI Context Injection with Semantic Search

**Files:**
- Modify: `packages/backend/src/services/ai.ts:97-173`

- [ ] **Step 1: Add knowledge base context to askQuestion**

Edit `packages/backend/src/services/ai.ts`. Add imports at the top:

```typescript
import { generateEmbedding, searchSimilarChunks } from './embedding.js';
import { Document as KBDocument } from '../models/Document.js';
```

In the `askQuestion` function, after `const memorySummaries = await getAllSummariesForContext();` (line 139) and before the `defaultSystemPrompt` definition (line 143), add:

```typescript
  // Semantic search for relevant knowledge base content
  let knowledgeContext = '';
  try {
    const queryEmbedding = await generateEmbedding(question);
    const searchResults = await searchSimilarChunks(queryEmbedding, { limit: 5, minScore: 0.3 });

    if (searchResults.length > 0) {
      const docIds = [...new Set(searchResults.map((r) => r.documentId))];
      const docs = await KBDocument.find({ _id: { $in: docIds } }).select('title docType skillRules').lean();
      const docMap = new Map(docs.map((d: any) => [String(d._id), d]));

      const knowledgeChunks = searchResults.filter((r) => docMap.get(r.documentId)?.docType === 'knowledge');
      const skillDocIds = [...new Set(searchResults.filter((r) => docMap.get(r.documentId)?.docType === 'skill').map((r) => r.documentId))];

      if (knowledgeChunks.length > 0) {
        knowledgeContext += '\n\n## 相关知识库内容\n以下是与当前问题相关的参考资料，回答时可以引用：\n\n';
        for (const chunk of knowledgeChunks) {
          const title = docMap.get(chunk.documentId)?.title || '未知文档';
          knowledgeContext += `### 来源：${title}\n${chunk.content.slice(0, 1000)}\n\n`;
        }
      }

      if (skillDocIds.length > 0) {
        const allRules: string[] = [];
        for (const id of skillDocIds) {
          const rules = docMap.get(id)?.skillRules || [];
          allRules.push(...rules);
        }
        if (allRules.length > 0) {
          knowledgeContext += '\n\n## 行为规则（来自 Skill 文档）\n以下规则必须遵守：\n';
          allRules.forEach((rule, i) => {
            knowledgeContext += `${i + 1}. ${rule}\n`;
          });
        }
      }
    }
  } catch {
    // Knowledge base search failure should not block Q&A
  }
```

Then in the `defaultSystemPrompt` template string, change the end from:

```typescript
${memorySummaries}`;
```

to:

```typescript
${memorySummaries}
${knowledgeContext}`;
```

- [ ] **Step 2: Verify compilation**

Run: `cd packages/backend && npx tsc --noEmit`

- [ ] **Step 3: Commit**

```bash
git add packages/backend/src/services/ai.ts
git commit -m "feat(knowledge): inject semantic search results into AI context"
```

---

### Task 10: MCP Client Methods + Tools

**Files:**
- Modify: `packages/mcp-server/src/client.ts`
- Create: `packages/mcp-server/src/tools/documents.ts`
- Modify: `packages/mcp-server/src/index.ts`

- [ ] **Step 1: Add document API methods to MCP client**

Append to `packages/mcp-server/src/client.ts`:

```typescript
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
```

- [ ] **Step 2: Create document MCP tools**

Create `packages/mcp-server/src/tools/documents.ts`:

```typescript
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import * as client from '../client.js';

export function registerDocumentTools(server: McpServer) {
  server.tool(
    'upload_document',
    'Upload a document to the knowledge base / 上传文档到知识库',
    {
      content: z.string().describe('Document content (text or base64-encoded binary)'),
      filename: z.string().describe('Filename with extension, e.g. "spec.pdf"'),
      projectId: z.string().optional().describe('Associated project ID (omit for global)'),
      title: z.string().optional().describe('Document title'),
      encoding: z.enum(['text', 'base64']).optional().describe('Content encoding (default: text)'),
    },
    async ({ content, filename, projectId, title, encoding }) => {
      const result = await client.uploadDocumentText({ content, filename, projectId, title, encoding });
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.tool(
    'list_documents',
    'List documents in the knowledge base / 列出知识库中的文档',
    {
      projectId: z.string().optional().describe('Filter by project ID'),
      docType: z.enum(['knowledge', 'skill']).optional().describe('Filter by type'),
      status: z.enum(['processing', 'ready', 'error']).optional().describe('Filter by status'),
    },
    async (params) => {
      const result = await client.getDocuments(params);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.tool(
    'get_document',
    'Get document details and chunks / 获取文档详情和切片',
    {
      documentId: z.string().describe('Document ID'),
    },
    async ({ documentId }) => {
      const result = await client.getDocument(documentId);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.tool(
    'search_knowledge',
    'Semantic search across the knowledge base / 语义搜索知识库',
    {
      query: z.string().describe('Natural language query'),
      projectId: z.string().optional().describe('Limit search to a project'),
      limit: z.number().optional().describe('Max results (default 5)'),
    },
    async (params) => {
      const result = await client.searchDocuments(params);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.tool(
    'delete_document',
    'Delete a document from the knowledge base / 删除知识库文档',
    {
      documentId: z.string().describe('Document ID to delete'),
    },
    async ({ documentId }) => {
      const result = await client.deleteDocument(documentId);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );
}
```

- [ ] **Step 3: Register tools in index.ts**

Edit `packages/mcp-server/src/index.ts`. Add import after the last tool import:

```typescript
import { registerDocumentTools } from './tools/documents.js';
```

Add registration after the last `register*Tools(server);`:

```typescript
registerDocumentTools(server);
```

- [ ] **Step 4: Verify compilation**

Run: `cd packages/mcp-server && npx tsc --noEmit`

- [ ] **Step 5: Commit**

```bash
git add packages/mcp-server/src/client.ts packages/mcp-server/src/tools/documents.ts packages/mcp-server/src/index.ts
git commit -m "feat(mcp): add document knowledge base tools"
```

---

### Task 11: Frontend Types and API Functions

**Files:**
- Modify: `packages/frontend/src/types/index.ts`
- Modify: `packages/frontend/src/services/api.ts`

- [ ] **Step 1: Add types**

Append to `packages/frontend/src/types/index.ts`:

```typescript
export type DocType = 'knowledge' | 'skill';
export type DocStatus = 'processing' | 'ready' | 'error';
export type DocSource = 'web' | 'mcp';

export interface KBDocument {
  _id: string;
  title: string;
  originalName: string;
  mimeType: string;
  fileSize: number;
  projectId?: string;
  docType: DocType;
  status: DocStatus;
  summary: string;
  skillRules?: string[];
  errorMessage?: string;
  source: DocSource;
  chunkCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface KBDocumentChunk {
  _id: string;
  content: string;
  chunkIndex: number;
  metadata: { page?: number; section?: string };
}

export interface KBDocumentDetail extends KBDocument {
  chunks: KBDocumentChunk[];
}
```

- [ ] **Step 2: Add API functions**

Add `KBDocument, KBDocumentDetail, KBDocumentChunk` to the type import in `packages/frontend/src/services/api.ts`.

Append before the `// ---- Search ----` section:

```typescript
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
```

- [ ] **Step 3: Verify compilation**

Run: `cd packages/frontend && npx tsc --noEmit`

- [ ] **Step 4: Commit**

```bash
git add packages/frontend/src/types/index.ts packages/frontend/src/services/api.ts
git commit -m "feat(frontend): add knowledge base types and API functions"
```

---

### Task 12: Frontend — Knowledge Base Page

**Files:**
- Create: `packages/frontend/src/pages/Knowledge.tsx`
- Modify: `packages/frontend/src/App.tsx`

- [ ] **Step 1: Create Knowledge page**

Create `packages/frontend/src/pages/Knowledge.tsx`:

```tsx
import React, { useEffect, useState, useCallback, useRef } from 'react';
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
  Upload,
  List,
  Collapse,
} from 'antd';
import {
  PlusOutlined,
  UploadOutlined,
  FileTextOutlined,
  ReloadOutlined,
  DeleteOutlined,
  EditOutlined,
  InboxOutlined,
} from '@ant-design/icons';
import type { KBDocument, KBDocumentDetail, Project } from '../types';
import {
  getDocuments,
  getDocumentDetail,
  uploadDocument,
  updateDocument,
  deleteDocument,
  reprocessDocument,
  getProjects,
} from '../services/api';

const { Title, Paragraph, Text } = Typography;
const { Dragger } = Upload;

const docTypeOptions = [
  { value: 'knowledge', label: '知识库', color: 'blue' },
  { value: 'skill', label: 'Skill', color: 'purple' },
];

const statusColorMap: Record<string, string> = {
  processing: 'processing',
  ready: 'success',
  error: 'error',
};

const statusLabelMap: Record<string, string> = {
  processing: '处理中',
  ready: '就绪',
  error: '失败',
};

const docTypeColorMap: Record<string, string> = {
  knowledge: 'blue',
  skill: 'purple',
};

const Knowledge: React.FC = () => {
  const [documents, setDocuments] = useState<KBDocument[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);

  // Filters
  const [filterDocType, setFilterDocType] = useState<string | undefined>();
  const [filterStatus, setFilterStatus] = useState<string | undefined>();
  const [filterProjectId, setFilterProjectId] = useState<string | undefined>();

  // Upload modal
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadForm] = Form.useForm();

  // Detail modal
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailDoc, setDetailDoc] = useState<KBDocumentDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [editForm] = Form.useForm();
  const [saving, setSaving] = useState(false);

  // Polling for processing docs
  const pollingRef = useRef<NodeJS.Timeout | null>(null);

  const fetchDocuments = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, any> = { page, limit: 20 };
      if (filterDocType) params.docType = filterDocType;
      if (filterStatus) params.status = filterStatus;
      if (filterProjectId) params.projectId = filterProjectId;
      const res = await getDocuments(params);
      setDocuments(res.data);
      setTotal(res.total);
    } catch {
      message.error('获取文档列表失败');
    } finally {
      setLoading(false);
    }
  }, [page, filterDocType, filterStatus, filterProjectId]);

  useEffect(() => {
    getProjects().then((res) => setProjects(res.data)).catch(() => {});
  }, []);

  useEffect(() => {
    fetchDocuments();
  }, [fetchDocuments]);

  // Poll for processing documents
  useEffect(() => {
    const hasProcessing = documents.some((d) => d.status === 'processing');
    if (hasProcessing) {
      pollingRef.current = setInterval(fetchDocuments, 5000);
    }
    return () => {
      if (pollingRef.current) clearInterval(pollingRef.current);
    };
  }, [documents, fetchDocuments]);

  const handleUpload = async () => {
    try {
      const values = await uploadForm.validateFields();
      if (!values.file?.[0]) {
        message.error('请选择文件');
        return;
      }
      setUploading(true);
      const formData = new FormData();
      formData.append('file', values.file[0].originFileObj);
      if (values.title) formData.append('title', values.title);
      if (values.projectId) formData.append('projectId', values.projectId);
      await uploadDocument(formData);
      message.success('文档已上传，正在处理...');
      setUploadOpen(false);
      uploadForm.resetFields();
      fetchDocuments();
    } catch {
      message.error('上传失败');
    } finally {
      setUploading(false);
    }
  };

  const openDetail = async (id: string) => {
    setDetailOpen(true);
    setDetailLoading(true);
    try {
      const doc = await getDocumentDetail(id);
      setDetailDoc(doc);
      editForm.setFieldsValue({
        title: doc.title,
        docType: doc.docType,
        projectId: doc.projectId || undefined,
        skillRules: doc.skillRules?.join('\n') || '',
      });
    } catch {
      message.error('获取文档详情失败');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSaveDetail = async () => {
    if (!detailDoc) return;
    try {
      const values = await editForm.validateFields();
      setSaving(true);
      await updateDocument(detailDoc._id, {
        title: values.title,
        docType: values.docType,
        projectId: values.projectId || null,
        skillRules: values.skillRules ? values.skillRules.split('\n').filter((r: string) => r.trim()) : undefined,
      });
      message.success('文档已更新');
      setDetailOpen(false);
      fetchDocuments();
    } catch {
      // validation
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDocument(id);
      message.success('文档已删除');
      fetchDocuments();
    } catch {
      message.error('删除失败');
    }
  };

  const handleReprocess = async (id: string) => {
    try {
      await reprocessDocument(id);
      message.success('重新处理中...');
      fetchDocuments();
    } catch {
      message.error('操作失败');
    }
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <Title level={3} style={{ margin: 0 }}>知识库</Title>
        <Button type="primary" icon={<UploadOutlined />} onClick={() => setUploadOpen(true)}>
          上传文档
        </Button>
      </div>

      <Space wrap style={{ marginBottom: 16 }}>
        <Select
          value={filterDocType}
          onChange={(v) => { setFilterDocType(v); setPage(1); }}
          placeholder="类型"
          allowClear
          style={{ width: 120 }}
          options={docTypeOptions}
        />
        <Select
          value={filterStatus}
          onChange={(v) => { setFilterStatus(v); setPage(1); }}
          placeholder="状态"
          allowClear
          style={{ width: 120 }}
          options={[
            { value: 'processing', label: '处理中' },
            { value: 'ready', label: '就绪' },
            { value: 'error', label: '失败' },
          ]}
        />
        <Select
          value={filterProjectId}
          onChange={(v) => { setFilterProjectId(v); setPage(1); }}
          placeholder="项目"
          allowClear
          style={{ width: 200 }}
          options={projects.map((p) => ({ value: p._id, label: p.name }))}
        />
      </Space>

      <Spin spinning={loading}>
        {documents.length === 0 ? (
          <Empty description="暂无文档" style={{ marginTop: 48 }} />
        ) : (
          <Space direction="vertical" style={{ width: '100%' }} size={12}>
            {documents.map((doc) => (
              <Card key={doc._id} size="small">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8 }}>
                  <div style={{ flex: 1, minWidth: 200 }}>
                    <Space size={4} align="center" style={{ marginBottom: 4 }}>
                      <FileTextOutlined />
                      <Text strong>{doc.title}</Text>
                    </Space>
                    <div style={{ marginBottom: 4 }}>
                      <Space size={4} wrap>
                        <Tag color={docTypeColorMap[doc.docType]}>{doc.docType === 'knowledge' ? '知识库' : 'Skill'}</Tag>
                        <Tag color={statusColorMap[doc.status]}>{statusLabelMap[doc.status]}</Tag>
                        {doc.status === 'ready' && <Text type="secondary" style={{ fontSize: 12 }}>{doc.chunkCount} 切片</Text>}
                        <Text type="secondary" style={{ fontSize: 12 }}>{formatSize(doc.fileSize)}</Text>
                      </Space>
                    </div>
                    {doc.summary && (
                      <Paragraph type="secondary" ellipsis={{ rows: 2 }} style={{ marginBottom: 0, fontSize: 13 }}>
                        {doc.summary}
                      </Paragraph>
                    )}
                    {doc.status === 'error' && doc.errorMessage && (
                      <Text type="danger" style={{ fontSize: 12 }}>{doc.errorMessage}</Text>
                    )}
                  </div>
                  <Space size={4}>
                    <Button type="link" size="small" onClick={() => openDetail(doc._id)}>详情</Button>
                    <Button type="link" size="small" icon={<ReloadOutlined />} onClick={() => handleReprocess(doc._id)}>
                      重新处理
                    </Button>
                    <Popconfirm title="确定删除？" onConfirm={() => handleDelete(doc._id)} okText="确定" cancelText="取消">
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

      {/* Upload Modal */}
      <Modal
        title="上传文档"
        open={uploadOpen}
        onOk={handleUpload}
        onCancel={() => { setUploadOpen(false); uploadForm.resetFields(); }}
        confirmLoading={uploading}
        okText="上传"
        cancelText="取消"
      >
        <Form form={uploadForm} layout="vertical">
          <Form.Item name="file" label="选择文件" valuePropName="fileList" getValueFromEvent={(e) => e?.fileList ? [...e.fileList] : []}
            rules={[{ required: true, message: '请选择文件' }]}>
            <Dragger beforeUpload={() => false} maxCount={1} accept=".pdf,.docx,.md,.txt,.csv,.xlsx,.xls">
              <p className="ant-upload-drag-icon"><InboxOutlined /></p>
              <p className="ant-upload-text">点击或拖拽文件到此区域</p>
              <p className="ant-upload-hint">支持 PDF, Word, Markdown, TXT, CSV, Excel</p>
            </Dragger>
          </Form.Item>
          <Form.Item name="title" label="标题（可选）">
            <Input placeholder="留空则使用文件名" />
          </Form.Item>
          <Form.Item name="projectId" label="关联项目（可选）">
            <Select placeholder="不关联（全局）" allowClear options={projects.map((p) => ({ value: p._id, label: p.name }))} />
          </Form.Item>
        </Form>
      </Modal>

      {/* Detail Modal */}
      <Modal
        title="文档详情"
        open={detailOpen}
        onOk={handleSaveDetail}
        onCancel={() => { setDetailOpen(false); setDetailDoc(null); }}
        confirmLoading={saving}
        okText="保存"
        cancelText="关闭"
        width={700}
      >
        <Spin spinning={detailLoading}>
          {detailDoc && (
            <>
              <Form form={editForm} layout="vertical">
                <Form.Item name="title" label="标题" rules={[{ required: true }]}>
                  <Input />
                </Form.Item>
                <Form.Item name="docType" label="类型">
                  <Select options={docTypeOptions} />
                </Form.Item>
                <Form.Item name="projectId" label="关联项目">
                  <Select placeholder="不关联（全局）" allowClear options={projects.map((p) => ({ value: p._id, label: p.name }))} />
                </Form.Item>
                {detailDoc.docType === 'skill' && (
                  <Form.Item name="skillRules" label="Skill 规则（每行一条）">
                    <Input.TextArea rows={6} placeholder="每行输入一条规则..." />
                  </Form.Item>
                )}
              </Form>

              <Card size="small" title="AI 摘要" style={{ marginBottom: 16 }}>
                <Paragraph>{detailDoc.summary || '暂无摘要'}</Paragraph>
              </Card>

              <Collapse
                items={[{
                  key: 'chunks',
                  label: `切片列表 (${detailDoc.chunks?.length || 0})`,
                  children: (
                    <List
                      size="small"
                      dataSource={detailDoc.chunks || []}
                      renderItem={(chunk) => (
                        <List.Item>
                          <div>
                            <Text type="secondary" style={{ fontSize: 11 }}>#{chunk.chunkIndex}</Text>
                            <Paragraph ellipsis={{ rows: 3 }} style={{ marginBottom: 0, fontSize: 13 }}>
                              {chunk.content}
                            </Paragraph>
                          </div>
                        </List.Item>
                      )}
                    />
                  ),
                }]}
              />
            </>
          )}
        </Spin>
      </Modal>
    </div>
  );
};

export default Knowledge;
```

- [ ] **Step 2: Add route and navigation in App.tsx**

Edit `packages/frontend/src/App.tsx`:

1. Add import after other page imports:
```typescript
import Knowledge from './pages/Knowledge';
```

2. Add `BookOutlined` to the `@ant-design/icons` import.

3. Add to `menuItems` array, before the memories entry:
```typescript
  { key: '/knowledge', icon: <BookOutlined />, label: '知识库' },
```

4. Add route inside `<Routes>`:
```typescript
<Route path="/knowledge" element={<Knowledge />} />
```

- [ ] **Step 3: Verify compilation**

Run: `cd packages/frontend && npx tsc --noEmit`

- [ ] **Step 4: Commit**

```bash
git add packages/frontend/src/pages/Knowledge.tsx packages/frontend/src/App.tsx
git commit -m "feat(frontend): add knowledge base management page"
```

---

### Task 13: Integration Smoke Test

**Files:** None (testing only)

- [ ] **Step 1: Test file upload via API**

```bash
# Upload a text file
echo "This is a test knowledge document about project management best practices." > /tmp/test.txt
curl -X POST http://localhost:4000/api/v1/documents/upload \
  -H "Authorization: Bearer <token>" \
  -F "file=@/tmp/test.txt" \
  -F "title=Test Document"

# Check status (poll until ready)
curl http://localhost:4000/api/v1/documents/<id> \
  -H "Authorization: Bearer <token>"
```

- [ ] **Step 2: Test semantic search**

```bash
curl -X POST http://localhost:4000/api/v1/documents/search \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <token>" \
  -d '{"query":"project management"}'
```

- [ ] **Step 3: Test MCP tools**

Verify all 5 document tools are registered. Test `upload_document` with text content and `search_knowledge`.

- [ ] **Step 4: Test AI context injection**

Ask a question via AI chat that relates to the uploaded document. Verify the AI references the document content in its answer.

- [ ] **Step 5: Test frontend**

1. Navigate to `/knowledge`
2. Upload a document via drag-and-drop
3. Wait for processing to complete (status changes from "处理中" to "就绪")
4. Click "详情" — verify summary, type, chunks
5. Edit title/type, save
6. Delete document
