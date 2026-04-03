import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { Task } from '../models/Task.js';
import { Project } from '../models/Project.js';
import { validate } from '../middleware/validate.js';

// --- Zod Schemas ---

const createTaskSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
});

const updateTaskSchema = z.object({
  name: z.string().min(1).optional(),
  description: z.string().optional(),
  status: z.enum(['pending', 'in_progress', 'completed']).optional(),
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

// ============================================================
// projectTaskRoutes — mounted at /api/v1/projects
// ============================================================

export const projectTaskRoutes = Router();

// GET /:projectId/tasks — list tasks for project with pagination + optional status filter
projectTaskRoutes.get('/:projectId/tasks', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.max(1, parseInt(req.query.limit as string) || 20);
    const skip = (page - 1) * limit;

    const filter: Record<string, any> = { projectId: req.params.projectId };
    if (req.query.status) {
      filter.status = req.query.status;
    }

    const [data, total] = await Promise.all([
      Task.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Task.countDocuments(filter),
    ]);

    res.json({ data, total, page, limit });
  } catch (err) {
    next(err);
  }
});

// POST /:projectId/tasks — create task, copying stages from parent project
projectTaskRoutes.post('/:projectId/tasks', validate(createTaskSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const project = await Project.findById(req.params.projectId);
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    const stages = project.stages.map((s: any) => ({
      name: s.name,
      order: s.order,
      status: 'pending',
    }));

    const task = await Task.create({
      projectId: req.params.projectId as any,
      name: req.body.name,
      description: req.body.description,
      stages,
      currentStage: 0,
      status: 'pending',
    });

    res.status(201).json(task);
  } catch (err) {
    next(err);
  }
});

// ============================================================
// taskRoutes — mounted at /api/v1/tasks
// ============================================================

export const taskRoutes = Router();

// GET /:id — get task by id
taskRoutes.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }
    res.json(task);
  } catch (err) {
    next(err);
  }
});

// PUT /:id — update task fields
taskRoutes.put('/:id', validate(updateTaskSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }

    const { name, description, status } = req.body;
    if (name !== undefined) task.name = name;
    if (description !== undefined) task.description = description;
    if (status !== undefined) task.status = status;

    await task.save();
    res.json(task);
  } catch (err) {
    next(err);
  }
});

// DELETE /:id — delete task
taskRoutes.delete('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }
    await Task.findByIdAndDelete(req.params.id);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

// --- Notes sub-resource ---

// POST /:id/notes
taskRoutes.post('/:id/notes', validate(noteSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }

    task.notes.push({
      content: req.body.content,
      source: 'user',
      createdAt: new Date(),
    } as any);

    await task.save();
    res.status(201).json(task);
  } catch (err) {
    next(err);
  }
});

// DELETE /:id/notes/:noteId
taskRoutes.delete('/:id/notes/:noteId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const task = await Task.findByIdAndUpdate(
      req.params.id,
      { $pull: { notes: { _id: req.params.noteId } } },
      { new: true },
    );
    if (!task) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }
    res.json(task);
  } catch (err) {
    next(err);
  }
});

// --- Reminders sub-resource ---

// POST /:id/reminders
taskRoutes.post('/:id/reminders', validate(reminderSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }

    task.reminders.push({
      title: req.body.title,
      datetime: new Date(req.body.datetime),
      notifyChannels: req.body.notifyChannels,
      notified: false,
      retryCount: 0,
    } as any);

    await task.save();
    res.status(201).json(task);
  } catch (err) {
    next(err);
  }
});

// PUT /:id/reminders/:reminderId
taskRoutes.put('/:id/reminders/:reminderId', validate(updateReminderSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }

    const reminder = (task.reminders as any).id(req.params.reminderId);
    if (!reminder) {
      res.status(404).json({ error: 'Reminder not found' });
      return;
    }

    if (req.body.title !== undefined) reminder.title = req.body.title;
    if (req.body.datetime !== undefined) reminder.datetime = new Date(req.body.datetime);
    if (req.body.notifyChannels !== undefined) reminder.notifyChannels = req.body.notifyChannels;

    await task.save();
    res.json(task);
  } catch (err) {
    next(err);
  }
});

// DELETE /:id/reminders/:reminderId
taskRoutes.delete('/:id/reminders/:reminderId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const task = await Task.findByIdAndUpdate(
      req.params.id,
      { $pull: { reminders: { _id: req.params.reminderId } } },
      { new: true },
    );
    if (!task) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }
    res.json(task);
  } catch (err) {
    next(err);
  }
});

// --- Stage ---

// PUT /:id/stage — set stage by index
taskRoutes.put('/:id/stage', validate(stageIndexSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }

    const { stageIndex } = req.body;
    if (stageIndex < 0 || stageIndex >= task.stages.length) {
      res.status(400).json({ error: 'Invalid stage index' });
      return;
    }

    task.currentStage = stageIndex;
    updateStageStatuses(task.stages, stageIndex);

    await task.save();
    res.json(task);
  } catch (err) {
    next(err);
  }
});

// POST /:id/stage/advance — advance to next stage
taskRoutes.post('/:id/stage/advance', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }

    const nextIndex = task.currentStage + 1;
    if (nextIndex >= task.stages.length) {
      res.status(400).json({ error: 'Already at the last stage' });
      return;
    }

    task.currentStage = nextIndex;
    updateStageStatuses(task.stages, nextIndex);

    await task.save();
    res.json(task);
  } catch (err) {
    next(err);
  }
});
