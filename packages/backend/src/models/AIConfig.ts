import mongoose, { Schema } from 'mongoose';
import { encrypt, decrypt } from '../services/encryption.js';

const AIConfigSchema = new Schema({
  baseURL: { type: String, required: true },
  apiKey: {
    type: String,
    required: true,
    set: (value: string) => encrypt(value),
    get: (value: string) => {
      try {
        return decrypt(value);
      } catch {
        return value;
      }
    },
  },
  model: { type: String, required: true },
  systemPrompt: { type: String },
  embeddingModel: { type: String, default: 'text-embedding-3-small' },
  embeddingDimensions: { type: Number, default: 1536 },
  isActive: { type: Boolean, default: true },
});

AIConfigSchema.set('toJSON', { getters: true });
AIConfigSchema.set('toObject', { getters: true });

AIConfigSchema.pre('save', async function () {
  if (this.isActive) {
    await mongoose.model('AIConfig').updateMany(
      { _id: { $ne: this._id } },
      { $set: { isActive: false } },
    );
  }
});

export const AIConfig = mongoose.model('AIConfig', AIConfigSchema);
