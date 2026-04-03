import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { StageTemplate } from '../models/StageTemplate.js';
import { validate } from '../middleware/validate.js';

const router = Router();

const stageSchema = z.object({
  name: z.string().min(1),
  order: z.number(),
});

const createTemplateSchema = z.object({
  name: z.string().min(1),
  stages: z.array(stageSchema).min(1),
  isDefault: z.boolean().optional(),
});

const updateTemplateSchema = z.object({
  name: z.string().min(1).optional(),
  stages: z.array(stageSchema).min(1).optional(),
  isDefault: z.boolean().optional(),
});

// GET / — list all templates sorted by createdAt desc
router.get('/', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const templates = await StageTemplate.find().sort({ createdAt: -1 });
    res.json(templates);
  } catch (err) {
    next(err);
  }
});

// POST / — create a template
router.post('/', validate(createTemplateSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const template = await StageTemplate.create(req.body);
    res.status(201).json(template);
  } catch (err) {
    next(err);
  }
});

// PUT /:id — update a template
router.put('/:id', validate(updateTemplateSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const template = await StageTemplate.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!template) {
      res.status(404).json({ error: 'Template not found' });
      return;
    }
    res.json(template);
  } catch (err) {
    next(err);
  }
});

// DELETE /:id — delete a template (prevent deleting defaults)
router.delete('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const template = await StageTemplate.findById(req.params.id);
    if (!template) {
      res.status(404).json({ error: 'Template not found' });
      return;
    }
    if (template.isDefault) {
      res.status(400).json({ error: 'Cannot delete a default template' });
      return;
    }
    await StageTemplate.findByIdAndDelete(req.params.id);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

export default router;
