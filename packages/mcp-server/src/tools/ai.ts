import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import * as client from '../client.js';

export function registerAITools(server: McpServer) {
  server.tool(
    'get_ai_config',
    'Get the current AI configuration / 获取 AI 配置',
    {},
    async () => {
      const result = await client.getAIConfig();
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.tool(
    'set_ai_config',
    'Update AI configuration (provider, model, API key, etc.) / 更新 AI 配置',
    {
      provider: z.string().optional().describe('AI provider, e.g. openai, anthropic'),
      model: z.string().optional().describe('Model name, e.g. gpt-4o, claude-3-opus'),
      apiKey: z.string().optional().describe('API key for the AI provider'),
      baseURL: z.string().optional().describe('Custom API base URL'),
    },
    async (data) => {
      const result = await client.updateAIConfig(data);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.tool(
    'summarize_project',
    'Generate an AI summary for a project / 使用 AI 生成项目摘要',
    {
      projectId: z.string().describe('Project ID to summarize'),
    },
    async ({ projectId }) => {
      const result = await client.generateSummary(projectId);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.tool(
    'review_project',
    'Generate an AI review / risk analysis for a project / 使用 AI 生成项目评审',
    {
      projectId: z.string().describe('Project ID to review'),
    },
    async ({ projectId }) => {
      const result = await client.generateReview(projectId);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );
}
