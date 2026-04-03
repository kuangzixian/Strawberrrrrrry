import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import * as client from '../client.js';

export function registerReminderTools(server: McpServer) {
  // ── Project Reminders ───────────────────────────────────────

  server.tool(
    'add_project_reminder',
    'Add a reminder to a project / 为项目添加提醒',
    {
      projectId: z.string().describe('Project ID'),
      title: z.string().describe('Reminder title'),
      datetime: z.string().describe('Reminder datetime in ISO 8601 format, e.g. 2025-03-15T10:00:00Z'),
      notifyChannels: z.array(z.string()).describe('Array of notification channel IDs'),
    },
    async ({ projectId, ...data }) => {
      const result = await client.addProjectReminder(projectId, data);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.tool(
    'update_project_reminder',
    'Update a project reminder / 更新项目提醒',
    {
      projectId: z.string().describe('Project ID'),
      reminderId: z.string().describe('Reminder ID'),
      title: z.string().optional().describe('New reminder title'),
      datetime: z.string().optional().describe('New datetime in ISO 8601 format'),
      notifyChannels: z.array(z.string()).optional().describe('New array of notification channel IDs'),
    },
    async ({ projectId, reminderId, ...data }) => {
      const result = await client.updateProjectReminder(projectId, reminderId, data);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.tool(
    'delete_project_reminder',
    'Delete a project reminder / 删除项目提醒',
    {
      projectId: z.string().describe('Project ID'),
      reminderId: z.string().describe('Reminder ID to delete'),
    },
    async ({ projectId, reminderId }) => {
      const result = await client.deleteProjectReminder(projectId, reminderId);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  // ── Task Reminders ──────────────────────────────────────────

  server.tool(
    'add_task_reminder',
    'Add a reminder to a task / 为任务添加提醒',
    {
      taskId: z.string().describe('Task ID'),
      title: z.string().describe('Reminder title'),
      datetime: z.string().describe('Reminder datetime in ISO 8601 format'),
      notifyChannels: z.array(z.string()).describe('Array of notification channel IDs'),
    },
    async ({ taskId, ...data }) => {
      const result = await client.addTaskReminder(taskId, data);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.tool(
    'update_task_reminder',
    'Update a task reminder / 更新任务提醒',
    {
      taskId: z.string().describe('Task ID'),
      reminderId: z.string().describe('Reminder ID'),
      title: z.string().optional().describe('New reminder title'),
      datetime: z.string().optional().describe('New datetime in ISO 8601 format'),
      notifyChannels: z.array(z.string()).optional().describe('New array of notification channel IDs'),
    },
    async ({ taskId, reminderId, ...data }) => {
      const result = await client.updateTaskReminder(taskId, reminderId, data);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.tool(
    'delete_task_reminder',
    'Delete a task reminder / 删除任务提醒',
    {
      taskId: z.string().describe('Task ID'),
      reminderId: z.string().describe('Reminder ID to delete'),
    },
    async ({ taskId, reminderId }) => {
      const result = await client.deleteTaskReminder(taskId, reminderId);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );
}
