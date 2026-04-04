import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';

import { registerProjectTools } from './tools/projects.js';
import { registerTaskTools } from './tools/tasks.js';
import { registerNoteTools } from './tools/notes.js';
import { registerReminderTools } from './tools/reminders.js';
import { registerStageTools } from './tools/stages.js';
import { registerContactTools } from './tools/contacts.js';
import { registerChannelTools } from './tools/channels.js';
import { registerAITools } from './tools/ai.js';
import { registerMemoryTools } from './tools/memories.js';
import { registerDocumentTools } from './tools/documents.js';

const server = new McpServer({
  name: 'strawberry-pm',
  version: '1.0.0',
});

// Register all tool groups
registerProjectTools(server);
registerTaskTools(server);
registerNoteTools(server);
registerReminderTools(server);
registerStageTools(server);
registerContactTools(server);
registerChannelTools(server);
registerAITools(server);
registerMemoryTools(server);
registerDocumentTools(server);

// Start the server with stdio transport
const transport = new StdioServerTransport();
await server.connect(transport);

console.error('Strawberry PM MCP server is running on stdio');
