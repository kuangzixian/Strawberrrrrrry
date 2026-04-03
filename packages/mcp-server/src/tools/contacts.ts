import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import * as client from '../client.js';

export function registerContactTools(server: McpServer) {
  server.tool(
    'add_contact',
    'Add a contact to a project / 为项目添加联系人',
    {
      projectId: z.string().describe('Project ID'),
      name: z.string().describe('Contact name'),
      channelId: z.string().describe('Notification channel ID for this contact'),
      address: z.string().describe('Contact address (email, webhook URL, etc. depending on channel type)'),
    },
    async ({ projectId, ...data }) => {
      const result = await client.addProjectContact(projectId, data);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.tool(
    'update_contact',
    'Update a project contact / 更新项目联系人',
    {
      projectId: z.string().describe('Project ID'),
      contactId: z.string().describe('Contact ID'),
      name: z.string().optional().describe('New contact name'),
      channelId: z.string().optional().describe('New notification channel ID'),
      address: z.string().optional().describe('New contact address'),
    },
    async ({ projectId, contactId, ...data }) => {
      const result = await client.updateProjectContact(projectId, contactId, data);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.tool(
    'delete_contact',
    'Delete a contact from a project / 删除项目联系人',
    {
      projectId: z.string().describe('Project ID'),
      contactId: z.string().describe('Contact ID to delete'),
    },
    async ({ projectId, contactId }) => {
      const result = await client.deleteProjectContact(projectId, contactId);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );
}
