import OpenAI from 'openai';
import { AIConfig } from '../models/AIConfig.js';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { StageTemplate } from '../models/StageTemplate.js';
import { decrypt } from '../services/encryption.js';
import { getAllSummariesForContext } from './memory.js';
import { generateEmbedding, searchSimilarChunks } from './embedding.js';
import { Document as KBDocument } from '../models/Document.js';

export async function getAIClient(): Promise<{ client: OpenAI; model: string; systemPrompt?: string }> {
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
  const { client, model } = await getAIClient();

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

  const memorySummaries = await getAllSummariesForContext();

  // Semantic search for relevant knowledge base content
  let knowledgeContext = '';
  try {
    const queryEmbedding = await generateEmbedding(question);
    const searchResults = await searchSimilarChunks(queryEmbedding, { limit: 5, minScore: 0.3 });

    if (searchResults.length > 0) {
      const docIds = [...new Set(searchResults.map((r) => r.documentId))];
      const docs = await KBDocument.find({ _id: { $in: docIds } }).select('title docType skillRules').lean();
      const docMap = new Map(docs.map((d: any) => [String(d._id), d]));

      const knowledgeChunks = searchResults.filter((r) => docMap.get(r.documentId)?.docType === 'knowledge');
      const skillDocIds = [...new Set(searchResults.filter((r) => docMap.get(r.documentId)?.docType === 'skill').map((r) => r.documentId))];

      if (knowledgeChunks.length > 0) {
        knowledgeContext += '\n\n## 相关知识库内容\n以下是与当前问题相关的参考资料，回答时可以引用：\n\n';
        for (const chunk of knowledgeChunks) {
          const title = docMap.get(chunk.documentId)?.title || '未知文档';
          knowledgeContext += `### 来源：${title}\n${chunk.content.slice(0, 1000)}\n\n`;
        }
      }

      if (skillDocIds.length > 0) {
        const allRules: string[] = [];
        for (const id of skillDocIds) {
          const rules = docMap.get(id)?.skillRules || [];
          allRules.push(...rules);
        }
        if (allRules.length > 0) {
          knowledgeContext += '\n\n## 行为规则（来自 Skill 文档）\n以下规则必须遵守：\n';
          allRules.forEach((rule, i) => {
            knowledgeContext += `${i + 1}. ${rule}\n`;
          });
        }
      }
    }
  } catch {
    // Knowledge base search failure should not block Q&A
  }

  const currentTime = new Date().toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'long' });

  const defaultSystemPrompt = `你是 Strawberry PM 项目管理系统的个人助理。你的职责是根据系统中的真实数据回答用户的问题。

## 严格规则
1. **只根据下方提供的系统数据回答问题**，不要编造、猜测或补充任何数据中不存在的信息。
2. 如果数据中没有相关信息，直接回答"系统中没有找到相关信息"，不要自由发挥。
3. 回答要简洁、准确、有条理。
4. 涉及时间时，根据当前时间判断"明天"、"下周"等相对日期。
5. 项目备注（notes）、任务备注、提醒（reminders）中包含用户记录的重要信息，回答时务必检索这些内容。
6. 不要给出数据中没有依据的建议或推测。

## 当前时间
${currentTime}

## 系统数据
${context}

${memorySummaries}
${knowledgeContext}`;


  const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
    { role: 'system', content: defaultSystemPrompt },
    { role: 'user', content: question },
  ];

  const response = await client.chat.completions.create({
    model,
    messages,
  });

  return response.choices[0]?.message?.content || '无法获取回答';
}
