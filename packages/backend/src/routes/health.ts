import { Router, Request, Response } from 'express';
import mongoose from 'mongoose';

const router = Router();

router.get('/', async (_req: Request, res: Response) => {
  const checks: Record<string, string> = {};

  // MongoDB check
  try {
    if (mongoose.connection.readyState === 1) {
      checks.mongodb = 'ok';
    } else {
      checks.mongodb = 'disconnected';
    }
  } catch {
    checks.mongodb = 'error';
  }

  // Uploads directory check
  try {
    const fs = await import('fs/promises');
    const path = await import('path');
    const uploadsDir = path.resolve(new URL('.', import.meta.url).pathname, '../../uploads');
    await fs.access(uploadsDir);
    checks.uploads = 'ok';
  } catch {
    checks.uploads = 'unavailable';
  }

  const allOk = Object.values(checks).every((v) => v === 'ok');

  res.status(allOk ? 200 : 503).json({
    status: allOk ? 'ok' : 'degraded',
    checks,
    uptime: process.uptime(),
  });
});

export default router;
