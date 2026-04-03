import mongoose, { Schema, Document } from 'mongoose';
import type { INotificationLog } from '../types/index.js';

export interface NotificationLogDocument extends Omit<INotificationLog, '_id'>, Document {}

const NotificationLogSchema = new Schema({
  reminderId: { type: Schema.Types.ObjectId },
  channelId: { type: Schema.Types.ObjectId },
  channelType: { type: String },
  success: { type: Boolean },
  error: { type: String },
  createdAt: { type: Date, default: Date.now },
});

export const NotificationLog = mongoose.model<NotificationLogDocument>('NotificationLog', NotificationLogSchema);
