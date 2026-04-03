import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import * as client from '../client.js';

export function registerTaskTools(server: McpServer) {
  server.tool(
    'list_tasks',
    'List tasks for a project with optional pagination and status filter / 列出项目下的任务',
    {
      projectId: z.string().describe('Parent project ID'),
      page: z.number().optional().describe('Page number (default 1)'),
      limit: z.number().optional().describe('Items per page (default 20)'),
      status: z.string().optional().describe('Filter by status: pending | in_progress | completed'),
    },
    async ({ projectId, ...params }) => {
      const result = await client.getTasks(projectId, params);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.tool(
    'get_task',
    'Get a single task by ID / 获取任务详情',
    {
      id: z.string().describe('Task ID'),
    },
    async ({ id }) => {
      const result = await client.getTask(id);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.tool(
    'create_task',
    'Create a new task under a project / 在项目下创建新任务',
    {
      projectId: z.string().describe('Parent project ID'),
      name: z.string().describe('Task name'),
      description: z.string().optional().describe('Task description'),
    },
    async ({ projectId, ...data }) => {
      const result = await client.createTask(projectId, data);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.tool(
    'update_task',
    'Update an existing task / 更新任务',
    {
      id: z.string().describe('Task ID'),
      name: z.string().optional().describe('New task name'),
      description: z.string().optional().describe('New task description'),
      status: z.string().optional().describe('New status: pending | in_progress | completed'),
    },
    async ({ id, ...data }) => {
      const result = await client.updateTask(id, data);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.tool(
    'delete_task',
    'Delete a task by ID / 删除任务',
    {
      id: z.string().describe('Task ID'),
    },
    async ({ id }) => {
      await client.deleteTask(id);
      return { content: [{ type: 'text' as const, text: 'Task deleted successfully.' }] };
    },
  );
}
