import OpenAI from 'openai';
import { AIConfig } from '../models/AIConfig.js';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { decrypt } from '../services/encryption.js';

async function getAIClient(): Promise<{ client: OpenAI; model: string; systemPrompt?: string }> {
  const config = await AIConfig.findOne({ isActive: true });
  if (!config) {
    throw new Error('AI not configured');
  }

  // Get the raw (encrypted) apiKey from the document
  // The model has a getter that auto-decrypts, so config.apiKey is already decrypted
  const apiKey = config.apiKey;

  const client = new OpenAI({
    baseURL: config.baseURL,
    apiKey,
  });

  return { client, model: config.model, systemPrompt: config.systemPrompt ?? undefined };
}

export async function generateSummary(projectId: string): Promise<string> {
  const { client, model } = await getAIClient();

  const project = await Project.findById(projectId);
  if (!project) {
    throw new Error('Project not found');
  }

  const tasks = await Task.find({ projectId });

  const projectData = JSON.stringify({
    project: project.toObject(),
    tasks: tasks.map((t) => t.toObject()),
  }, null, 2);

  const prompt = `请总结这个项目的当前状态，包括各阶段进展、任务完成情况和关键备注。\n\nProject data:\n${projectData}`;

  const response = await client.chat.completions.create({
    model,
    messages: [{ role: 'user', content: prompt }],
  });

  const text = response.choices[0]?.message?.content || '';

  // Save as note on project
  project.notes.push({
    content: text,
    source: 'ai_summary',
    createdAt: new Date(),
  } as any);
  await project.save();

  return text;
}

export async function generateReview(projectId: string): Promise<string> {
  const { client, model } = await getAIClient();

  const project = await Project.findById(projectId);
  if (!project) {
    throw new Error('Project not found');
  }

  const tasks = await Task.find({ projectId });

  const projectData = JSON.stringify({
    project: project.toObject(),
    tasks: tasks.map((t) => t.toObject()),
  }, null, 2);

  const prompt = `请复盘这个项目的进展，识别风险并给出可执行的建议。\n\nProject data:\n${projectData}`;

  const response = await client.chat.completions.create({
    model,
    messages: [{ role: 'user', content: prompt }],
  });

  const text = response.choices[0]?.message?.content || '';

  // Save as note on project
  project.notes.push({
    content: text,
    source: 'ai_review',
    createdAt: new Date(),
  } as any);
  await project.save();

  return text;
}
