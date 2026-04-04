import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import * as client from '../client.js';

export function registerDocumentTools(server: McpServer) {
  server.tool(
    'upload_document',
    'Upload a document to the knowledge base / 上传文档到知识库',
    {
      content: z.string().describe('Document content (text or base64-encoded binary)'),
      filename: z.string().describe('Filename with extension, e.g. "spec.pdf"'),
      projectId: z.string().optional().describe('Associated project ID (omit for global)'),
      title: z.string().optional().describe('Document title'),
      encoding: z.enum(['text', 'base64']).optional().describe('Content encoding (default: text)'),
    },
    async ({ content, filename, projectId, title, encoding }) => {
      const result = await client.uploadDocumentText({ content, filename, projectId, title, encoding });
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.tool(
    'list_documents',
    'List documents in the knowledge base / 列出知识库中的文档',
    {
      projectId: z.string().optional().describe('Filter by project ID'),
      docType: z.enum(['knowledge', 'skill']).optional().describe('Filter by type'),
      status: z.enum(['processing', 'ready', 'error']).optional().describe('Filter by status'),
    },
    async (params) => {
      const result = await client.getDocuments(params);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.tool(
    'get_document',
    'Get document details and chunks / 获取文档详情和切片',
    {
      documentId: z.string().describe('Document ID'),
    },
    async ({ documentId }) => {
      const result = await client.getDocument(documentId);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.tool(
    'search_knowledge',
    'Semantic search across the knowledge base / 语义搜索知识库',
    {
      query: z.string().describe('Natural language query'),
      projectId: z.string().optional().describe('Limit search to a project'),
      limit: z.number().optional().describe('Max results (default 5)'),
    },
    async (params) => {
      const result = await client.searchDocuments(params);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.tool(
    'delete_document',
    'Delete a document from the knowledge base / 删除知识库文档',
    {
      documentId: z.string().describe('Document ID to delete'),
    },
    async ({ documentId }) => {
      const result = await client.deleteDocument(documentId);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );
}
