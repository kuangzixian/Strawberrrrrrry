import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import * as client from '../client.js';

export function registerChannelTools(server: McpServer) {
  server.tool(
    'list_channels',
    'List all notification channels / 列出所有通知渠道',
    {},
    async () => {
      const result = await client.getChannels();
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.tool(
    'create_channel',
    'Create a new notification channel / 创建通知渠道',
    {
      name: z.string().describe('Channel name'),
      type: z.string().describe('Channel type: webhook | email'),
      config: z
        .object({
          url: z.string().optional().describe('Webhook URL (for webhook type)'),
          email: z.string().optional().describe('Email address (for email type)'),
        })
        .passthrough()
        .describe('Channel-specific configuration'),
    },
    async (params) => {
      const result = await client.createChannel(params);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.tool(
    'update_channel',
    'Update an existing notification channel / 更新通知渠道',
    {
      id: z.string().describe('Channel ID'),
      name: z.string().optional().describe('New channel name'),
      type: z.string().optional().describe('New channel type'),
      config: z
        .object({
          url: z.string().optional(),
          email: z.string().optional(),
        })
        .passthrough()
        .optional()
        .describe('New channel configuration'),
    },
    async ({ id, ...data }) => {
      const result = await client.updateChannel(id, data);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.tool(
    'delete_channel',
    'Delete a notification channel / 删除通知渠道',
    {
      id: z.string().describe('Channel ID'),
    },
    async ({ id }) => {
      await client.deleteChannel(id);
      return { content: [{ type: 'text' as const, text: 'Channel deleted successfully.' }] };
    },
  );

  server.tool(
    'test_channel',
    'Send a test notification through a channel / 测试通知渠道',
    {
      id: z.string().describe('Channel ID to test'),
    },
    async ({ id }) => {
      const result = await client.testChannel(id);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );
}
