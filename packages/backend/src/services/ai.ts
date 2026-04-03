import OpenAI from 'openai';
import { AIConfig } from '../models/AIConfig.js';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { StageTemplate } from '../models/StageTemplate.js';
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

export async function askQuestion(question: string): Promise<string> {
  const { client, model, systemPrompt } = await getAIClient();

  // Gather all data from the database as context
  const projects = await Project.find().lean();
  const tasks = await Task.find().lean();
  const templates = await StageTemplate.find().lean();

  const context = JSON.stringify({
    projects: projects.map((p) => ({
      _id: p._id,
      name: p.name,
      description: p.description,
      status: p.status,
      stages: p.stages,
      currentStage: p.currentStage,
      notes: p.notes,
      reminders: p.reminders,
      contacts: p.contacts,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
    })),
    tasks: tasks.map((t) => ({
      _id: t._id,
      projectId: t.projectId,
      name: t.name,
      description: t.description,
      status: t.status,
      stages: t.stages,
      currentStage: t.currentStage,
      notes: t.notes,
      reminders: t.reminders,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
    })),
    templates: templates.map((t) => ({
      _id: t._id,
      name: t.name,
      stages: t.stages,
    })),
  }, null, 2);

  const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
    {
      role: 'system',
      content: systemPrompt || `你是 Strawberry PM 项目管理系统的AI助手。用户会问你关于项目、任务、进度等问题。
请根据下面提供的系统数据来回答用户的问题。回答要简洁、准确。
如果数据中没有相关信息，请如实告知。

当前系统数据：
${context}`,
    },
    { role: 'user', content: question },
  ];

  // If user provided custom systemPrompt, add context as a separate system message
  if (systemPrompt) {
    messages.splice(1, 0, {
      role: 'system',
      content: `当前系统数据：\n${context}`,
    });
  }

  const response = await client.chat.completions.create({
    model,
    messages,
  });

  return response.choices[0]?.message?.content || '无法获取回答';
}
