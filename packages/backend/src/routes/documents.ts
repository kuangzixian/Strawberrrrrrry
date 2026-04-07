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
import logger from '../logger.js';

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

    // Decode non-ASCII filenames (multer uses latin1 for originalname)
    const originalName = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
    const ext = path.extname(originalName).toLowerCase();
    const mime = EXT_TO_MIMETYPE[ext] || req.file.mimetype;

    // Rename to preserve extension
    const newPath = req.file.path + ext;
    await fs.rename(req.file.path, newPath);

    const doc = await Document.create({
      title: req.body.title || originalName,
      originalName,
      mimeType: mime,
      fileSize: req.file.size,
      filePath: newPath,
      projectId: req.body.projectId || null,
      source: 'web',
      status: 'processing',
    });

    // Process async
    setImmediate(() => processDocument(String(doc._id)).catch((err) => logger.error({ err }, 'Document processing failed')));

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

    const filePath = path.join(UPLOADS_DIR, `${Date.now()}-${path.basename(filename)}`);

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

    setImmediate(() => processDocument(String(doc._id)).catch((err) => logger.error({ err }, 'Document processing failed')));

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

    setImmediate(() => processDocument(String(doc._id)).catch((err) => logger.error({ err }, 'Document processing failed')));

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
