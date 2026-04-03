import mongoose, { Schema, Document } from 'mongoose';
import type { IStageTemplate } from '../types/index.js';

export interface StageTemplateDocument extends Omit<IStageTemplate, '_id'>, Document {}

const StageTemplateSchema = new Schema<StageTemplateDocument>({
  name: { type: String, required: true },
  stages: [{
    name: { type: String },
    order: { type: Number },
  }],
  isDefault: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
});

export const StageTemplate = mongoose.model<StageTemplateDocument>('StageTemplate', StageTemplateSchema);
