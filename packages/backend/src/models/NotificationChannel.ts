import mongoose, { Schema, Document } from 'mongoose';
import type { INotificationChannel } from '../types/index.js';

export interface NotificationChannelDocument extends Omit<INotificationChannel, '_id'>, Document {}

const NotificationChannelSchema = new Schema<NotificationChannelDocument>({
  name: { type: String, required: true },
  type: { type: String, enum: ['email', 'webhook'], required: true },
  config: { type: Schema.Types.Mixed, required: true },
  enabled: { type: Boolean, default: true },
  createdAt: { type: Date, default: Date.now },
});

export const NotificationChannel = mongoose.model<NotificationChannelDocument>('NotificationChannel', NotificationChannelSchema);
