import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { StageTemplate } from '../models/StageTemplate.js';
import { validate } from '../middleware/validate.js';
import { Memory, MemorySummary } from '../models/Memory.js';
import { Document as KBDocument, DocumentChunk } from '../models/Document.js';

const router = Router();

// --- Zod Schemas ---

const createProjectSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  stageTemplateId: z.string().optional(),
});

const updateProjectSchema = z.object({
  name: z.string().min(1).optional(),
  description: z.string().optional(),
  status: z.enum(['active', 'completed', 'archived']).optional(),
});

const noteSchema = z.object({
  content: z.string().min(1),
});

const reminderSchema = z.object({
  title: z.string().min(1),
  datetime: z.string(),
  notifyChannels: z.array(z.string()),
});

const updateReminderSchema = z.object({
  title: z.string().min(1).optional(),
  datetime: z.string().optional(),
  notifyChannels: z.array(z.string()).optional(),
});

const contactSchema = z.object({
  name: z.string().min(1),
  channelId: z.string(),
  address: z.string(),
});

const updateContactSchema = z.object({
  name: z.string().min(1).optional(),
  channelId: z.string().optional(),
  address: z.string().optional(),
});

const stageIndexSchema = z.object({
  stageIndex: z.number().int().min(0),
});

// --- Helper: update stage statuses based on current stage index ---

function updateStageStatuses(stages: any[], currentIndex: number) {
  for (let i = 0; i < stages.length; i++) {
    if (i < currentIndex) {
      stages[i].status = 'completed';
    } else if (i === currentIndex) {
      stages[i].status = 'in_progress';
    } else {
      stages[i].status = 'pending';
    }
  }
}

// --- Core CRUD ---

// GET / — list with pagination and optional status filter
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.max(1, parseInt(req.query.limit as string) || 20);
    const skip = (page - 1) * limit;

    const filter: Record<string, any> = {};
    if (req.query.status) {
      filter.status = req.query.status;
    }

    const [data, total] = await Promise.all([
      Project.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Project.countDocuments(filter),
    ]);

    res.json({ data, total, page, limit });
  } catch (err) {
    next(err);
  }
});

// POST / — create project
router.post('/', validate(createProjectSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { name, description, stageTemplateId } = req.body;

    let stages: any[] = [];
    if (stageTemplateId) {
      const template = await StageTemplate.findById(stageTemplateId);
      if (!template) {
        res.status(404).json({ error: 'Stage template not found' });
        return;
      }
      stages = template.stages.map((s: any) => ({
        name: s.name,
        order: s.order,
        status: 'pending',
      }));
    }

    const project = await Project.create({
      name,
      description,
      stageTemplateId,
      stages,
      currentStage: 0,
      status: 'active',
    });

    res.status(201).json(project);
  } catch (err) {
    next(err);
  }
});

// GET /:id — get by id
router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    res.json(project);
  } catch (err) {
    next(err);
  }
});

// PUT /:id — update project
router.put('/:id', validate(updateProjectSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    const { name, description, status } = req.body;
    if (name !== undefined) project.name = name;
    if (description !== undefined) project.description = description;
    if (status !== undefined) project.status = status;

    // On status change to 'archived', complete all associated tasks
    if (status === 'archived') {
      await Task.updateMany({ projectId: project._id } as any, { status: 'completed' });
    }

    await project.save();
    res.json(project);
  } catch (err) {
    next(err);
  }
});

// DELETE /:id — delete project and cascade delete tasks
router.delete('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    await Task.deleteMany({ projectId: req.params.id } as any);
    await Memory.deleteMany({ projectId: req.params.id });
    await MemorySummary.deleteMany({ projectId: req.params.id });
    // Delete knowledge base documents and their files
    const kbDocs = await KBDocument.find({ projectId: req.params.id }).select('filePath').lean();
    for (const d of kbDocs) {
      try { const fsp = await import('fs/promises'); await fsp.unlink(d.filePath); } catch {}
    }
    await DocumentChunk.deleteMany({ documentId: { $in: kbDocs.map((d) => d._id) } });
    await KBDocument.deleteMany({ projectId: req.params.id });
    await Project.findByIdAndDelete(req.params.id);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

// --- Notes sub-resource ---

// POST /:id/notes
router.post('/:id/notes', validate(noteSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    project.notes.push({
      content: req.body.content,
      source: 'user',
      createdAt: new Date(),
    } as any);

    await project.save();
    res.status(201).json(project);
  } catch (err) {
    next(err);
  }
});

// DELETE /:id/notes/:noteId
router.delete('/:id/notes/:noteId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const project = await Project.findByIdAndUpdate(
      req.params.id,
      { $pull: { notes: { _id: req.params.noteId } } },
      { new: true },
    );
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    res.json(project);
  } catch (err) {
    next(err);
  }
});

// --- Reminders sub-resource ---

// POST /:id/reminders
router.post('/:id/reminders', validate(reminderSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    project.reminders.push({
      title: req.body.title,
      datetime: new Date(req.body.datetime),
      notifyChannels: req.body.notifyChannels,
      notified: false,
      retryCount: 0,
    } as any);

    await project.save();
    res.status(201).json(project);
  } catch (err) {
    next(err);
  }
});

// PUT /:id/reminders/:reminderId
router.put('/:id/reminders/:reminderId', validate(updateReminderSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    const reminder = (project.reminders as any).id(req.params.reminderId);
    if (!reminder) {
      res.status(404).json({ error: 'Reminder not found' });
      return;
    }

    if (req.body.title !== undefined) reminder.title = req.body.title;
    if (req.body.datetime !== undefined) reminder.datetime = new Date(req.body.datetime);
    if (req.body.notifyChannels !== undefined) reminder.notifyChannels = req.body.notifyChannels;

    await project.save();
    res.json(project);
  } catch (err) {
    next(err);
  }
});

// DELETE /:id/reminders/:reminderId
router.delete('/:id/reminders/:reminderId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const project = await Project.findByIdAndUpdate(
      req.params.id,
      { $pull: { reminders: { _id: req.params.reminderId } } },
      { new: true },
    );
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    res.json(project);
  } catch (err) {
    next(err);
  }
});

// --- Contacts sub-resource ---

// POST /:id/contacts
router.post('/:id/contacts', validate(contactSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    project.contacts.push(req.body as any);
    await project.save();
    res.status(201).json(project);
  } catch (err) {
    next(err);
  }
});

// PUT /:id/contacts/:contactId
router.put('/:id/contacts/:contactId', validate(updateContactSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    const contact = (project.contacts as any).id(req.params.contactId);
    if (!contact) {
      res.status(404).json({ error: 'Contact not found' });
      return;
    }

    if (req.body.name !== undefined) contact.name = req.body.name;
    if (req.body.channelId !== undefined) contact.channelId = req.body.channelId;
    if (req.body.address !== undefined) contact.address = req.body.address;

    await project.save();
    res.json(project);
  } catch (err) {
    next(err);
  }
});

// DELETE /:id/contacts/:contactId
router.delete('/:id/contacts/:contactId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const project = await Project.findByIdAndUpdate(
      req.params.id,
      { $pull: { contacts: { _id: req.params.contactId } } },
      { new: true },
    );
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    res.json(project);
  } catch (err) {
    next(err);
  }
});

// --- Stage ---

// PUT /:id/stage — set stage by index
router.put('/:id/stage', validate(stageIndexSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    const { stageIndex } = req.body;
    if (stageIndex < 0 || stageIndex >= project.stages.length) {
      res.status(400).json({ error: 'Invalid stage index' });
      return;
    }

    project.currentStage = stageIndex;
    updateStageStatuses(project.stages, stageIndex);

    await project.save();
    res.json(project);
  } catch (err) {
    next(err);
  }
});

// POST /:id/stage/advance — advance to next stage
router.post('/:id/stage/advance', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    const nextIndex = project.currentStage + 1;
    if (nextIndex >= project.stages.length) {
      res.status(400).json({ error: 'Already at the last stage' });
      return;
    }

    project.currentStage = nextIndex;
    updateStageStatuses(project.stages, nextIndex);

    await project.save();
    res.json(project);
  } catch (err) {
    next(err);
  }
});

export default router;
