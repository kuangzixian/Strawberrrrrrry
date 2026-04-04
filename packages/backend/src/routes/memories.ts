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
