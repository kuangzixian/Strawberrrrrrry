import mongoose, { Schema } from 'mongoose';

const DOC_TYPES = ['knowledge', 'skill'] as const;
const DOC_STATUSES = ['processing', 'ready', 'error'] as const;
const DOC_SOURCES = ['web', 'mcp'] as const;

const DocumentSchema = new Schema(
  {
    title: { type: String, required: true },
    originalName: { type: String, required: true },
    mimeType: { type: String, required: true },
    fileSize: { type: Number, required: true },
    filePath: { type: String, required: true },
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', default: null },
    docType: { type: String, required: true, enum: DOC_TYPES, default: 'knowledge' },
    status: { type: String, required: true, enum: DOC_STATUSES, default: 'processing' },
    summary: { type: String, default: '' },
    skillRules: [{ type: String }],
    errorMessage: { type: String, default: null },
    source: { type: String, required: true, enum: DOC_SOURCES },
    chunkCount: { type: Number, default: 0 },
  },
  { timestamps: true },
);

DocumentSchema.index({ projectId: 1 });
DocumentSchema.index({ docType: 1, status: 1 });

const DocumentChunkSchema = new Schema(
  {
    documentId: { type: Schema.Types.ObjectId, ref: 'Document', required: true, index: true },
    content: { type: String, required: true },
    chunkIndex: { type: Number, required: true },
    embedding: { type: [Number], required: true },
    metadata: {
      page: { type: Number },
      section: { type: String },
    },
  },
  { timestamps: true },
);

export const DOC_TYPE_VALUES = DOC_TYPES;
export const Document = mongoose.model('Document', DocumentSchema);
export const DocumentChunk = mongoose.model('DocumentChunk', DocumentChunkSchema);
