import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import * as client from '../client.js';

export function registerMemoryTools(server: McpServer) {
  server.tool(
    'read_memories',
    'Read memories with optional filters / 读取记忆，支持按分类和项目筛选',
    {
      category: z.enum(['preference', 'rule', 'fact', 'decision']).optional().describe('Filter by category'),
      projectId: z.string().optional().describe('Filter by project ID (omit for global)'),
      page: z.number().optional().describe('Page number (default 1)'),
      limit: z.number().optional().describe('Items per page (default 20)'),
    },
    async (params) => {
      const result = await client.getMemories(params);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.tool(
    'read_memory_summary',
    'Get AI-generated summary for a memory category / 获取某个记忆分类的摘要',
    {
      category: z.enum(['preference', 'rule', 'fact', 'decision']).describe('Memory category'),
      projectId: z.string().optional().describe('Project ID (omit for global summary)'),
    },
    async (params) => {
      const result = await client.getMemorySummaries(params);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.tool(
    'add_memory',
    'Add a new memory (as AI source) / 新增一条记忆',
    {
      content: z.string().describe('Memory content (max 2000 chars)'),
      category: z.enum(['preference', 'rule', 'fact', 'decision']).describe('Memory category'),
      projectId: z.string().optional().describe('Associated project ID (omit for global)'),
      confidence: z.number().min(0).max(1).optional().describe('Confidence score 0-1 (default 0.8)'),
    },
    async ({ content, category, projectId, confidence }) => {
      const result = await client.createMemory({
        content,
        category,
        projectId,
        source: 'ai',
        confidence,
      });
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.tool(
    'update_memory',
    'Update an existing memory / 更新已有记忆',
    {
      memoryId: z.string().describe('Memory ID to update'),
      content: z.string().optional().describe('New content'),
      category: z.enum(['preference', 'rule', 'fact', 'decision']).optional().describe('New category'),
      confidence: z.number().min(0).max(1).optional().describe('New confidence score'),
    },
    async ({ memoryId, ...data }) => {
      const result = await client.updateMemory(memoryId, data);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.tool(
    'delete_memory',
    'Delete a memory / 删除一条记忆',
    {
      memoryId: z.string().describe('Memory ID to delete'),
    },
    async ({ memoryId }) => {
      const result = await client.deleteMemory(memoryId);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );
}
