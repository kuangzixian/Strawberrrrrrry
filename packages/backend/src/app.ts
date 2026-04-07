import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import healthRoutes from './routes/health.js';
import authRoutes from './routes/auth.js';
import templateRoutes from './routes/templates.js';
import projectRoutes from './routes/projects.js';
import { projectTaskRoutes, taskRoutes } from './routes/tasks.js';
import channelRoutes from './routes/channels.js';
import aiRoutes from './routes/ai.js';
import searchRoutes from './routes/search.js';
import memoryRoutes from './routes/memories.js';
import documentRoutes from './routes/documents.js';
import { authMiddleware } from './middleware/auth.js';
import { startReminderScheduler } from './scheduler/reminder.js';

const app = express();

app.use(cors());
app.use(express.json());

// Rate limiting (disabled in test environment)
const isTest = process.env.NODE_ENV === 'test';

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: isTest ? 0 : 20, // 0 = unlimited in test
  message: { error: '请求过于频繁，请稍后再试' },
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => isTest,
});

const apiLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: isTest ? 0 : 60, // 0 = unlimited in test
  message: { error: '请求过于频繁，请稍后再试' },
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => isTest,
});

const aiLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: isTest ? 0 : 10, // 0 = unlimited in test
  message: { error: 'AI 请求过于频繁，请稍后再试' },
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => isTest,
});

// Public routes (no auth required)
app.use('/api/v1/health', healthRoutes);
app.use('/api/v1/auth', authLimiter, authRoutes);

// Auth middleware — all routes below require login
app.use('/api/v1', apiLimiter, authMiddleware);

// Protected routes
app.use('/api/v1/templates', templateRoutes);
app.use('/api/v1/projects', projectRoutes);
app.use('/api/v1/projects', projectTaskRoutes);
app.use('/api/v1/tasks', taskRoutes);
app.use('/api/v1/channels', channelRoutes);
app.use('/api/v1/ai', aiLimiter, aiRoutes);
app.use('/api/v1/search', searchRoutes);
app.use('/api/v1/memories', memoryRoutes);
app.use('/api/v1/documents', documentRoutes);

// Global error handler
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  const status = (err as any).status || 500;
  res.status(status).json({
    error: err.message || 'Internal Server Error',
    status,
  });
});

// Start reminder scheduler
startReminderScheduler();

export default app;
