import { Memory, MemorySummary } from '../models/Memory.js';
import { getAIClient } from './ai.js';

export async function generateMemorySummary(
  category: string,
  projectId?: string,
): Promise<string> {
  const filter: Record<string, any> = { category };
  filter.projectId = projectId || null;

  const memories = await Memory.find(filter).lean();

  if (memories.length === 0) {
    // No memories — clear the summary
    await MemorySummary.findOneAndUpdate(
      { category, projectId: projectId || null },
      { summary: '', memoryCount: 0, stale: false, lastGeneratedAt: new Date() },
      { upsert: true },
    );
    return '';
  }

  const { client, model } = await getAIClient();

  const memoriesText = memories
    .map((m, i) => `${i + 1}. [${m.source}] ${m.content}`)
    .join('\n');

  const response = await client.chat.completions.create({
    model,
    messages: [
      {
        role: 'system',
        content: '你是一个记忆摘要生成器。请将以下记忆条目总结为简洁的摘要，保留所有关键信息，不要遗漏。用中文回答，不超过 500 字。',
      },
      {
        role: 'user',
        content: `分类: ${category}\n\n记忆条目:\n${memoriesText}`,
      },
    ],
  });

  const summary = response.choices[0]?.message?.content || '';

  await MemorySummary.findOneAndUpdate(
    { category, projectId: projectId || null },
    {
      summary,
      memoryCount: memories.length,
      stale: false,
      lastGeneratedAt: new Date(),
    },
    { upsert: true },
  );

  return summary;
}

export async function markSummaryStale(category: string, projectId?: string): Promise<void> {
  await MemorySummary.updateMany(
    { category, projectId: projectId || null },
    { $set: { stale: true } },
  );
}

export async function getAllSummariesForContext(): Promise<string> {
  const summaries = await MemorySummary.find({ summary: { $ne: '' } }).lean();

  if (summaries.length === 0) return '';

  const globalSummaries = summaries.filter((s) => !s.projectId);
  const projectSummaries = summaries.filter((s) => s.projectId);

  let text = '## 用户记忆摘要\n以下是系统中存储的用户记忆摘要，回答问题时应参考这些信息：\n\n';

  const categoryLabels: Record<string, string> = {
    preference: '偏好',
    rule: '规则',
    fact: '事实',
    decision: '决策',
  };

  for (const s of globalSummaries) {
    text += `### 全局${categoryLabels[s.category] || s.category}\n${s.summary}${s.stale ? '（可能已过时）' : ''}\n\n`;
  }

  // Group project summaries by projectId
  const byProject = new Map<string, typeof projectSummaries>();
  for (const s of projectSummaries) {
    const pid = String(s.projectId);
    if (!byProject.has(pid)) byProject.set(pid, []);
    byProject.get(pid)!.push(s);
  }

  for (const [pid, items] of byProject) {
    text += `### 项目 ${pid} 相关记忆\n`;
    for (const s of items) {
      text += `- ${categoryLabels[s.category] || s.category}: ${s.summary}${s.stale ? '（可能已过时）' : ''}\n`;
    }
    text += '\n';
  }

  return text;
}
