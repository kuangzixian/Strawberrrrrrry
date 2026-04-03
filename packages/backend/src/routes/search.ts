import { Router, Request, Response, NextFunction } from 'express';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';

const router = Router();

// GET /api/v1/search?q=keyword
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const q = (req.query.q as string || '').trim();
    if (!q) {
      return res.json({ projects: [], tasks: [], notes: [] });
    }

    const regex = new RegExp(q, 'i');

    // Search projects by name/description
    const projects = await Project.find({
      $or: [{ name: regex }, { description: regex }],
    })
      .select('name description status currentStage stages')
      .limit(20)
      .lean();

    // Search tasks by name/description
    const tasks = await Task.find({
      $or: [{ name: regex }, { description: regex }],
    })
      .select('name description status projectId')
      .limit(20)
      .lean();

    // Search notes inside projects
    const projectsWithNotes = await Project.find({
      'notes.content': regex,
    })
      .select('name notes')
      .limit(20)
      .lean();

    const notes: Array<{
      _id: string;
      content: string;
      source: string;
      createdAt: string;
      projectId: string;
      projectName: string;
      taskId?: string;
    }> = [];

    for (const p of projectsWithNotes) {
      for (const n of p.notes || []) {
        if (regex.test(n.content)) {
          notes.push({
            _id: String(n._id),
            content: n.content.length > 100 ? n.content.slice(0, 100) + '...' : n.content,
            source: n.source,
            createdAt: String(n.createdAt),
            projectId: String(p._id),
            projectName: p.name,
          });
        }
      }
    }

    // Search notes inside tasks
    const tasksWithNotes = await Task.find({
      'notes.content': regex,
    })
      .select('name notes projectId')
      .limit(20)
      .lean();

    for (const t of tasksWithNotes) {
      for (const n of t.notes || []) {
        if (regex.test(n.content)) {
          notes.push({
            _id: String(n._id),
            content: n.content.length > 100 ? n.content.slice(0, 100) + '...' : n.content,
            source: n.source,
            createdAt: String(n.createdAt),
            projectId: String(t.projectId),
            projectName: '',
            taskId: String(t._id),
          });
        }
      }
    }

    res.json({
      projects: projects.map((p) => ({ ...p, _id: String(p._id) })),
      tasks: tasks.map((t) => ({ ...t, _id: String(t._id), projectId: String(t.projectId) })),
      notes: notes.slice(0, 20),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
