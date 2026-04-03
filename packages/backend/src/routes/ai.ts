import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { AIConfig } from '../models/AIConfig.js';
import { generateSummary, generateReview, askQuestion } from '../services/ai.js';
import { validate } from '../middleware/validate.js';

const router = Router();

const configSchema = z.object({
  baseURL: z.string().min(1),
  apiKey: z.string().min(1),
  model: z.string().min(1),
  systemPrompt: z.string().optional(),
});

// GET /config — get active AI config (mask apiKey)
router.get('/config', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const config = await AIConfig.findOne({ isActive: true });
    if (!config) {
      res.status(404).json({ error: 'No active AI configuration found' });
      return;
    }

    const obj = config.toJSON();
    // Mask apiKey — show only last 4 chars
    if (obj.apiKey && obj.apiKey.length > 4) {
      obj.apiKey = '****' + obj.apiKey.slice(-4);
    }

    res.json(obj);
  } catch (err) {
    next(err);
  }
});

// PUT /config — upsert AI config
router.put('/config', validate(configSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const existing = await AIConfig.findOne({ isActive: true });

    if (existing) {
      existing.baseURL = req.body.baseURL;
      existing.apiKey = req.body.apiKey;
      existing.model = req.body.model;
      if (req.body.systemPrompt !== undefined) {
        existing.systemPrompt = req.body.systemPrompt;
      }
      await existing.save();
      const obj = existing.toJSON();
      if (obj.apiKey && obj.apiKey.length > 4) {
        obj.apiKey = '****' + obj.apiKey.slice(-4);
      }
      res.json(obj);
    } else {
      const config = await AIConfig.create({
        ...req.body,
        isActive: true,
      });
      const obj = config.toJSON();
      if (obj.apiKey && obj.apiKey.length > 4) {
        obj.apiKey = '****' + obj.apiKey.slice(-4);
      }
      res.status(201).json(obj);
    }
  } catch (err) {
    next(err);
  }
});

// POST /summary/:projectId — generate AI summary
router.post('/summary/:projectId', async (req: Request, res: Response, _next: NextFunction) => {
  try {
    const projectId = req.params.projectId as string;
    const summary = await generateSummary(projectId);
    res.json({ summary });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// POST /review/:projectId — generate AI review
router.post('/review/:projectId', async (req: Request, res: Response, _next: NextFunction) => {
  try {
    const projectId = req.params.projectId as string;
    const review = await generateReview(projectId);
    res.json({ review });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// POST /ask — AI Q&A with database context
const askSchema = z.object({
  question: z.string().min(1),
});

router.post('/ask', validate(askSchema), async (req: Request, res: Response, _next: NextFunction) => {
  try {
    const answer = await askQuestion(req.body.question);
    res.json({ answer });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

export default router;
