import mongoose, { Schema, Document } from 'mongoose';
import type { ITask } from '../types/index.js';
import { StageSchema, NoteSchema, ReminderSchema } from './Project.js';

export interface TaskDocument extends Omit<ITask, '_id'>, Document {}

const TaskSchema = new Schema({
  projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
  name: { type: String, required: true },
  description: { type: String },
  stages: [StageSchema],
  currentStage: { type: Number, default: 0 },
  notes: [NoteSchema],
  reminders: [ReminderSchema],
  status: { type: String, enum: ['pending', 'in_progress', 'completed'], default: 'pending' },
}, { timestamps: true });

TaskSchema.index({ projectId: 1, status: 1 });
TaskSchema.index({ projectId: 1, updatedAt: -1 });

export const Task = mongoose.model<TaskDocument>('Task', TaskSchema);
