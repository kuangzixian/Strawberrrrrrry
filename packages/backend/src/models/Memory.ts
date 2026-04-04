import mongoose, { Schema, Types } from 'mongoose';

const CATEGORIES = ['preference', 'rule', 'fact', 'decision'] as const;

const MemorySchema = new Schema(
  {
    content: { type: String, required: true, maxlength: 2000 },
    category: { type: String, required: true, enum: CATEGORIES },
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', default: null },
    source: { type: String, required: true, enum: ['ai', 'user'] },
    confidence: { type: Number, required: true, default: 1, min: 0, max: 1 },
    verified: { type: Boolean, default: false },
    lastVerifiedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

MemorySchema.index({ category: 1, projectId: 1 });
MemorySchema.index({ verified: 1 });

const MemorySummarySchema = new Schema(
  {
    category: { type: String, required: true, enum: CATEGORIES },
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', default: null },
    summary: { type: String, required: true },
    memoryCount: { type: Number, required: true, default: 0 },
    stale: { type: Boolean, default: true },
    lastGeneratedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

MemorySummarySchema.index({ category: 1, projectId: 1 }, { unique: true });

export const MEMORY_CATEGORIES = CATEGORIES;
export const Memory = mongoose.model('Memory', MemorySchema);
export const MemorySummary = mongoose.model('MemorySummary', MemorySummarySchema);
