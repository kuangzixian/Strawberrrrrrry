# Knowledge Base & Skill System Design

## Overview

Add a document-powered knowledge base and skill system to Strawberry PM. Users upload documents (PDF, Word, Markdown, CSV, etc.) via web UI or MCP. Documents are parsed, classified by AI as "knowledge" (reference material) or "skill" (behavioral rules), chunked, and embedded for semantic vector search. AI Q&A and OpenClaw can retrieve relevant chunks to inform their responses.

## Problem

Users have external documents (specs, guidelines, data) that should inform AI behavior. Currently there is no way to feed documents into the system — the AI only knows what's in the database (projects, tasks, notes) and memories.

## Solution

A document processing pipeline with:
- File upload (web + MCP) with multi-format parsing
- AI-driven classification (knowledge vs skill) and rule extraction
- Text chunking with vector embeddings for semantic search
- Integration into AI Q&A context and MCP tools
- Web UI for document management and review

---

## 1. Data Models

### Document

```typescript
// packages/backend/src/models/Document.ts
{
  _id: ObjectId
  title: string                // Document title
  originalName: string         // Original filename
  mimeType: string             // e.g. application/pdf, text/markdown
  fileSize: number             // Bytes
  filePath: string             // Local path in uploads/ directory
  projectId?: ObjectId         // Optional project association; null = global
  docType: 'knowledge' | 'skill'  // AI-classified, user-editable
  status: 'processing' | 'ready' | 'error'
  summary: string              // AI-generated document summary
  skillRules?: string[]        // Extracted rules if docType is 'skill'
  errorMessage?: string        // Error details if status is 'error'
  source: 'web' | 'mcp'       // Upload origin
  chunkCount: number           // Number of chunks created
  createdAt: Date
  updatedAt: Date
}
```

### DocumentChunk

```typescript
// packages/backend/src/models/DocumentChunk.ts (same file as Document)
{
  _id: ObjectId
  documentId: ObjectId         // References Document
  content: string              // Chunk text content
  chunkIndex: number           // Order within document
  embedding: number[]          // Vector dimensions determined by AIConfig.embeddingDimensions
  metadata: {
    page?: number              // PDF page number
    section?: string           // Section heading
  }
  createdAt: Date
}
```

Index: vector index on `embedding` field for `$vectorSearch`. Fallback to application-level cosine similarity if MongoDB version doesn't support it.

### Cascade Deletion

When a project is deleted, all `Document` and `DocumentChunk` records with that `projectId` must be deleted, along with their local files. Add to existing cascade logic in `packages/backend/src/routes/projects.ts`.

---

## 2. Document Parsing

### Supported Formats

| Format | Parser | npm Package |
|--------|--------|-------------|
| PDF (.pdf) | Text extraction | `pdf-parse` |
| Word (.docx) | Text extraction | `mammoth` |
| Markdown (.md) | Direct read | built-in |
| Plain text (.txt) | Direct read | built-in |
| CSV (.csv) | Convert to text table | `csv-parse` |
| Excel (.xlsx) | Convert to text table | `xlsx` |
| Other | Reject with "unsupported format" | — |

### Chunking Strategy

- Split by paragraphs/sections, target 500-1000 characters per chunk
- 100 character overlap between consecutive chunks to preserve context
- PDF: preserve page numbers in chunk metadata
- Markdown: preserve section headings in chunk metadata

### AI Classification

1. Take first 2000 characters + filename → ask AI: "Is this document reference knowledge or behavioral rules/instructions (skill)?"
2. AI returns classification + reasoning
3. If skill: ask AI to extract all behavioral rules as a list
4. User can override classification and edit rules in web UI

---

## 3. Vector Search & AI Integration

### Embedding Configuration

Extend the existing `AIConfig` model with embedding-specific fields:

```typescript
// Add to AIConfigSchema in packages/backend/src/models/AIConfig.ts
embeddingModel: { type: String, default: 'text-embedding-3-small' }
embeddingDimensions: { type: Number, default: 1536 }
```

The `DocumentChunk.embedding` array length is determined by `embeddingDimensions` (not hardcoded).

### Embedding Generation

- Use `AIConfig` baseURL + apiKey + embeddingModel to call `/embeddings` endpoint
- Batch embedding requests: send up to 20 chunks per API call to reduce round trips
- One embedding per chunk, stored in `DocumentChunk.embedding`

### Retrieval Flow (during AI Q&A)

1. User asks a question → generate question embedding
2. Query DocumentChunk with vector similarity → return top-5 most relevant chunks (only from `ready` documents)
3. Separate results by docType:
   - `knowledge` chunks → inject as "reference material" in system prompt
   - `skill` chunks → look up parent Document's `skillRules`, inject as "behavioral rules"
4. Skip chunks with similarity score < 0.3

### System Prompt Injection Format

Appended after memory summaries in the existing system prompt:

```
## Related Knowledge Base Content
The following are relevant reference materials. You may cite them when answering:

### Source: {document title}
{chunk content}

### Source: {document title 2}
{chunk content 2}

## Behavioral Rules (from Skill Documents)
The following rules must be followed:
1. {rule1}
2. {rule2}
```

### Token Control

- Maximum 5 chunks injected per query
- Each chunk capped at 1000 characters
- Skill rules injected separately (already concise)
- Low-similarity results (< 0.3) are excluded

### MongoDB Vector Search

- Use `$vectorSearch` aggregation stage if available (MongoDB 7.0.2+ or Atlas)
- Fallback: load chunk embeddings scoped by `projectId` (or global only), compute cosine similarity in application layer. Acceptable up to ~500 chunks; beyond that, recommend enabling MongoDB vector search or Atlas. Add a `projectId` filter to limit candidate set.

---

## 4. Backend API

Route prefix: `/api/v1/documents` (registered in `app.ts` under auth middleware)

### Document Management

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/v1/documents` | List documents. Query: `projectId`, `docType`, `status`, `page`, `limit` |
| `GET` | `/api/v1/documents/:id` | Get document detail with chunk list |
| `POST` | `/api/v1/documents/upload` | Upload file (`multipart/form-data`): `file`, `projectId?`, `title?` |
| `POST` | `/api/v1/documents/upload-text` | Upload text content (for MCP): `{ content, filename, projectId?, title? }` |
| `PUT` | `/api/v1/documents/:id` | Update document (title, docType, projectId, skillRules) |
| `DELETE` | `/api/v1/documents/:id` | Delete document + chunks + local file |
| `POST` | `/api/v1/documents/:id/reprocess` | Re-parse, re-classify, re-chunk, re-embed |

### Search

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/v1/documents/search` | Semantic search. Body: `{ query, projectId?, limit? }`. Returns relevant chunks with scores. |

### Validation Schemas (Zod)

```typescript
const uploadTextSchema = z.object({
  content: z.string().min(1),
  filename: z.string().min(1),
  projectId: z.string().optional(),
  title: z.string().optional(),
  encoding: z.enum(['text', 'base64']).optional().default('text'),
});

const updateSchema = z.object({
  title: z.string().min(1).optional(),
  docType: z.enum(['knowledge', 'skill']).optional(),
  projectId: z.string().nullable().optional(),
  skillRules: z.array(z.string()).optional(),
});

const searchSchema = z.object({
  query: z.string().min(1),
  projectId: z.string().optional(),
  limit: z.number().min(1).max(20).optional().default(5),
});
```

### File Upload

- Use `multer` middleware for multipart upload
- Store files in `packages/backend/uploads/` directory (created on startup if missing, added to `.gitignore`)
- Max file size: 20MB
- Validate mime type against supported formats

### Base64 Upload Flow (for MCP)

MCP tool sends `{ content: "<base64>", filename: "doc.pdf", encoding: "base64" }` → backend decodes base64 to buffer → writes to `uploads/` → proceeds with normal parsing pipeline. Text-format uploads (`encoding: 'text'` or omitted) write content directly as a text file.

### Async Processing

- Upload endpoints return immediately with Document (status: `processing`)
- Background processing: parse → classify → chunk → embed → update status to `ready` or `error`
- On processing error: update status to `error`, set `errorMessage`, clean up any partial chunks
- Frontend polls document status until ready

### Startup Recovery

On server boot, find all documents with `status: 'processing'` and mark them as `error` with message "Processing interrupted, please reprocess." The user can then trigger `/reprocess` from the UI.

### File Cleanup

- DELETE endpoint must remove the physical file from `uploads/`
- On processing error, keep the file (needed for reprocessing)
- Cascade delete on project deletion must also remove physical files

---

## 5. MCP Tools

New file: `packages/mcp-server/src/tools/documents.ts`

| Tool | Description | Key Params |
|------|-------------|------------|
| `upload_document` | Upload document (text or base64 content) | `content`, `filename`, `projectId?`, `title?`, `encoding?` |
| `list_documents` | List documents with filters | `projectId?`, `docType?`, `status?` |
| `get_document` | Get document details | `documentId` |
| `search_knowledge` | Semantic search across knowledge base | `query`, `projectId?`, `limit?` |
| `delete_document` | Delete a document | `documentId` |

Design notes:
- `upload_document` uses the `/upload-text` endpoint (not multipart), accepting raw text or base64-encoded binary content
- `search_knowledge` is the primary tool for OpenClaw — ask a natural language question, get relevant document fragments
- Client layer: add corresponding HTTP methods in `packages/mcp-server/src/client.ts`

---

## 6. AI Context Injection

Modify `askQuestion()` in `packages/backend/src/services/ai.ts`:

### Current Flow (after memory layer)
```
Fetch projects + tasks + templates → fetch memory summaries → inject into system prompt
```

### New Flow
```
Fetch projects + tasks + templates → fetch memory summaries → semantic search for relevant chunks → inject all into system prompt
```

### Implementation

1. Generate embedding for the user's question
2. Search DocumentChunk for top-5 similar chunks (similarity >= 0.3, only from ready documents)
3. For knowledge chunks: inject content directly
4. For skill chunks: look up parent Document's skillRules, inject as rules
5. Append to system prompt after memory summaries

---

## 7. Frontend

### New Page: `/knowledge`

Add entry in bottom navigation.

#### Document List Layout

```
┌─────────────────────────────────────────┐
│  Tab: [All] [Knowledge] [Skill]         │
│  Filter: [Project ▼] [Status ▼]        │
│  [+ Upload Document]                    │
├─────────────────────────────────────────┤
│  ┌─────────────────────────────────────┐│
│  │ product-spec.pdf                     ││
│  │ [knowledge] [ready] 12 chunks        ││
│  │ Summary: This document describes...  ││
│  │ [Detail] [Reprocess] [Delete]        ││
│  └─────────────────────────────────────┘│
│  ...                                    │
│  [Pagination]                           │
└─────────────────────────────────────────┘
```

#### Document Detail (Modal)

- Basic info: title, type, size, upload time, source
- Editable fields: title, docType (knowledge/skill), project
- AI summary (read-only)
- Skill rules list (editable: add, edit, delete individual rules)
- Chunk list (read-only: content preview + metadata)

#### Upload Modal

- Drag-and-drop or file picker
- Optional: title, project association
- Shows "processing" state after upload, polls until ready

#### Tech Stack

Ant Design Upload/Dragger component, Modal for detail, consistent with existing pages.

---

## 8. Processing Service

New file: `packages/backend/src/services/document.ts`

Responsibilities:
1. **parseDocument(filePath, mimeType)** — Extract text from file using appropriate parser
2. **classifyDocument(text, filename)** — Call AI to determine knowledge vs skill
3. **extractSkillRules(text)** — Call AI to extract behavioral rules
4. **chunkText(text, metadata)** — Split text into overlapping chunks with metadata
5. **generateEmbeddings(chunks)** — Call embedding API for each chunk
6. **generateSummary(text)** — Call AI to summarize the document
7. **processDocument(documentId)** — Orchestrate the full pipeline: parse → classify → chunk → embed → summarize → update status

`processDocument` is called asynchronously after upload (via `setImmediate` or similar).

---

## 9. File Changes Summary

### New Files
- `packages/backend/src/models/Document.ts` — Document and DocumentChunk models
- `packages/backend/src/routes/documents.ts` — REST API routes
- `packages/backend/src/services/document.ts` — Document processing pipeline
- `packages/mcp-server/src/tools/documents.ts` — MCP tools
- `packages/frontend/src/pages/Knowledge.tsx` — Knowledge base management page

### Modified Files
- `packages/backend/src/app.ts` — Register document routes + startup recovery
- `packages/backend/src/models/AIConfig.ts` — Add embeddingModel + embeddingDimensions fields
- `packages/backend/src/services/ai.ts` — Add semantic search + injection into askQuestion
- `packages/backend/src/routes/projects.ts` — Cascade delete documents + files on project deletion
- `packages/mcp-server/src/client.ts` — Add document API client methods
- `packages/mcp-server/src/index.ts` — Register document tools
- `packages/frontend/src/types/index.ts` — Add Document/DocumentChunk types
- `packages/frontend/src/services/api.ts` — Add document API functions
- `packages/frontend/src/App.tsx` — Add /knowledge route and nav entry

### New Dependencies
- `pdf-parse` — PDF text extraction
- `mammoth` — Word document text extraction
- `csv-parse` — CSV parsing
- `xlsx` — Excel parsing
- `multer` + `@types/multer` — File upload middleware
- Note: `openai` package (already installed) handles embedding API calls, no new dependency needed
