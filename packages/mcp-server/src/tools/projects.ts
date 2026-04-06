import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import * as client from '../client.js';

export function registerProjectTools(server: McpServer) {
  server.tool(
    'list_projects',
    'List all projects with optional pagination and status filter / 列出所有项目',
    {
      page: z.number().optional().describe('Page number (default 1)'),
      limit: z.number().optional().describe('Items per page (default 20)'),
      status: z.string().optional().describe('Filter by status: active | completed | archived'),
    },
    async (params) => {
      const result = await client.getProjects(params);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.tool(
    'get_project',
    'Get a single project by ID / 获取项目详情',
    {
      id: z.string().describe('Project ID'),
    },
    async ({ id }) => {
      const result = await client.getProject(id);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.tool(
    'create_project',
    'Create a new project / 创建新项目',
    {
      name: z.string().describe('Project name'),
      description: z.string().optional().describe('Project description'),
      stageTemplateId: z.string().optional().describe('Stage template ID to use for project stages'),
    },
    async (params) => {
      const result = await client.createProject(params);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.tool(
    'update_project',
    'Update an existing project / 更新项目',
    {
      id: z.string().describe('Project ID'),
      name: z.string().optional().describe('New project name'),
      description: z.string().optional().describe('New project description'),
      status: z.string().optional().describe('New status: active | completed | archived'),
    },
    async ({ id, ...data }) => {
      const result = await client.updateProject(id, data);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.tool(
    'delete_project',
    'Delete a project by ID / 删除项目',
    {
      id: z.string().describe('Project ID'),
    },
    async ({ id }) => {
      await client.deleteProject(id);
      return { content: [{ type: 'text' as const, text: 'Project deleted successfully.' }] };
    },
  );

  server.tool(
    'import_project_from_document',
    'Analyze a document and create a project from it / 从文档分析并创建项目',
    {
      content: z.string().describe('Document content (text or base64)'),
      filename: z.string().describe('Filename with extension, e.g. "plan.md"'),
      encoding: z.enum(['text', 'base64']).optional().describe('Content encoding (default: text)'),
    },
    async ({ content, filename, encoding }) => {
      const { analysis } = await client.importAnalyzeText({ content, filename, encoding });
      const project = await client.importConfirm(analysis);
      return { content: [{ type: 'text' as const, text: JSON.stringify({ analysis, project }, null, 2) }] };
    },
  );
}
