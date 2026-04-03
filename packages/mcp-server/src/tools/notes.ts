import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import * as client from '../client.js';

export function registerNoteTools(server: McpServer) {
  server.tool(
    'add_project_note',
    'Add a note to a project / 为项目添加备注',
    {
      projectId: z.string().describe('Project ID'),
      content: z.string().describe('Note content'),
    },
    async ({ projectId, content }) => {
      const result = await client.addProjectNote(projectId, content);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.tool(
    'delete_project_note',
    'Delete a note from a project / 删除项目备注',
    {
      projectId: z.string().describe('Project ID'),
      noteId: z.string().describe('Note ID to delete'),
    },
    async ({ projectId, noteId }) => {
      const result = await client.deleteProjectNote(projectId, noteId);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.tool(
    'add_task_note',
    'Add a note to a task / 为任务添加备注',
    {
      taskId: z.string().describe('Task ID'),
      content: z.string().describe('Note content'),
    },
    async ({ taskId, content }) => {
      const result = await client.addTaskNote(taskId, content);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.tool(
    'delete_task_note',
    'Delete a note from a task / 删除任务备注',
    {
      taskId: z.string().describe('Task ID'),
      noteId: z.string().describe('Note ID to delete'),
    },
    async ({ taskId, noteId }) => {
      const result = await client.deleteTaskNote(taskId, noteId);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );
}
