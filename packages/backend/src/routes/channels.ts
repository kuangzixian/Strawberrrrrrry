import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { NotificationChannel } from '../models/NotificationChannel.js';
import { sendNotification } from '../services/notification.js';
import { validate } from '../middleware/validate.js';

const router = Router();

const createChannelSchema = z.object({
  name: z.string().min(1),
  type: z.enum(['email', 'webhook']),
  config: z.record(z.string(), z.any()),
  enabled: z.boolean().optional(),
});

const updateChannelSchema = z.object({
  name: z.string().min(1).optional(),
  type: z.enum(['email', 'webhook']).optional(),
  config: z.record(z.string(), z.any()).optional(),
  enabled: z.boolean().optional(),
});

// GET / — list all channels
router.get('/', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const channels = await NotificationChannel.find().sort({ createdAt: -1 });
    res.json(channels);
  } catch (err) {
    next(err);
  }
});

// POST / — create a channel
router.post('/', validate(createChannelSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const channel = await NotificationChannel.create(req.body);
    res.status(201).json(channel);
  } catch (err) {
    next(err);
  }
});

// PUT /:id — update a channel
router.put('/:id', validate(updateChannelSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const channel = await NotificationChannel.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!channel) {
      res.status(404).json({ error: 'Channel not found' });
      return;
    }
    res.json(channel);
  } catch (err) {
    next(err);
  }
});

// DELETE /:id — delete a channel
router.delete('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const channel = await NotificationChannel.findByIdAndDelete(req.params.id);
    if (!channel) {
      res.status(404).json({ error: 'Channel not found' });
      return;
    }
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

// POST /:id/test — send a test notification
router.post('/:id/test', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const channel = await NotificationChannel.findById(req.params.id);
    if (!channel) {
      res.status(404).json({ error: 'Channel not found' });
      return;
    }
    await sendNotification(channel.toObject(), {
      title: 'Test Notification',
      body: 'This is a test notification from Strawberry PM.',
    });
    res.json({ success: true });
  } catch (err) {
    res.json({ success: false, error: (err as Error).message });
  }
});

export default router;
