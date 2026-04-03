import mongoose, { Schema, Document } from 'mongoose';

export interface ChatMessage {
  role: 'user' | 'ai';
  content: string;
  createdAt: Date;
}

export interface ChatSessionDocument extends Document {
  title: string;
  messages: ChatMessage[];
  createdAt: Date;
  updatedAt: Date;
}

const ChatMessageSchema = new Schema({
  role: { type: String, enum: ['user', 'ai'], required: true },
  content: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },
}, { _id: false });

const ChatSessionSchema = new Schema({
  title: { type: String, required: true },
  messages: [ChatMessageSchema],
}, { timestamps: true });

export const ChatSession = mongoose.model<ChatSessionDocument>('ChatSession', ChatSessionSchema);
