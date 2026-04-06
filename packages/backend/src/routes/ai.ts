import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { AIConfig } from '../models/AIConfig.js';
import { ChatSession } from '../models/ChatHistory.js';
import { generateSummary, generateReview, askQuestion } from '../services/ai.js';
import { validate } from '../middleware/validate.js';

const router = Router();

const configSchema = z.object({
  baseURL: z.string().min(1),
  apiKey: z.string().min(1),
  model: z.string().min(1),
  systemPrompt: z.string().optional(),
  embeddingModel: z.string().optional(),
  embeddingDimensions: z.number().int().min(1).optional(),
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
      if (req.body.embeddingModel !== undefined) {
        (existing as any).embeddingModel = req.body.embeddingModel;
      }
      if (req.body.embeddingDimensions !== undefined) {
        (existing as any).embeddingDimensions = req.body.embeddingDimensions;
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

// POST /ask — AI Q&A with database context, persisted to chat session
const askSchema = z.object({
  question: z.string().min(1),
  sessionId: z.string().optional(),
});

router.post('/ask', validate(askSchema), async (req: Request, res: Response, _next: NextFunction) => {
  try {
    const { question, sessionId } = req.body;
    const answer = await askQuestion(question);

    let session;
    if (sessionId) {
      session = await ChatSession.findById(sessionId);
      if (session) {
        session.messages.push(
          { role: 'user', content: question, createdAt: new Date() },
          { role: 'ai', content: answer, createdAt: new Date() },
        );
        await session.save();
      }
    }

    if (!session) {
      const title = question.length > 30 ? question.slice(0, 30) + '...' : question;
      session = await ChatSession.create({
        title,
        messages: [
          { role: 'user', content: question, createdAt: new Date() },
          { role: 'ai', content: answer, createdAt: new Date() },
        ],
      });
    }

    res.json({ answer, sessionId: String(session._id) });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// GET /chat/sessions — list chat sessions
router.get('/chat/sessions', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const sessions = await ChatSession.find()
      .select('title createdAt updatedAt')
      .sort({ updatedAt: -1 })
      .limit(50)
      .lean();
    res.json(sessions);
  } catch (err) {
    next(err);
  }
});

// GET /chat/sessions/:id — get session with messages
router.get('/chat/sessions/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const session = await ChatSession.findById(req.params.id as string);
    if (!session) {
      res.status(404).json({ error: 'Session not found' });
      return;
    }
    res.json(session);
  } catch (err) {
    next(err);
  }
});

// DELETE /chat/sessions/:id — delete session
router.delete('/chat/sessions/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await ChatSession.findByIdAndDelete(req.params.id as string);
    if (!result) {
      res.status(404).json({ error: 'Session not found' });
      return;
    }
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

export default router;
