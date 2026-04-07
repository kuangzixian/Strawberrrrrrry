import mongoose, { Schema, Document } from 'mongoose';
import type { IProject } from '../types/index.js';

export interface ProjectDocument extends Omit<IProject, '_id'>, Document {}

const StageSchema = new Schema({
  name: { type: String },
  order: { type: Number },
  status: { type: String, enum: ['pending', 'in_progress', 'completed'], default: 'pending' },
}, { _id: false });

const NoteSchema = new Schema({
  content: { type: String },
  source: { type: String, enum: ['user', 'ai_summary', 'ai_review'] },
  createdAt: { type: Date, default: Date.now },
});

const ReminderSchema = new Schema({
  title: { type: String },
  datetime: { type: Date },
  notifyChannels: [{ type: String }],
  notified: { type: Schema.Types.Mixed, default: false },
  retryCount: { type: Number, default: 0 },
});

const ContactSchema = new Schema({
  name: { type: String },
  channelId: { type: Schema.Types.ObjectId, ref: 'NotificationChannel' },
  address: { type: String },
});

const ProjectSchema = new Schema<ProjectDocument>({
  name: { type: String, required: true },
  description: { type: String },
  stageTemplateId: { type: Schema.Types.ObjectId, ref: 'StageTemplate' },
  stages: [StageSchema],
  currentStage: { type: Number, default: 0 },
  notes: [NoteSchema],
  reminders: [ReminderSchema],
  contacts: [ContactSchema],
  status: { type: String, enum: ['active', 'completed', 'archived'], default: 'active' },
}, { timestamps: true });

ProjectSchema.index({ status: 1, updatedAt: -1 });
ProjectSchema.index({ createdAt: -1 });

export const Project = mongoose.model<ProjectDocument>('Project', ProjectSchema);

// Export sub-schemas for reuse
export { StageSchema, NoteSchema, ReminderSchema };
