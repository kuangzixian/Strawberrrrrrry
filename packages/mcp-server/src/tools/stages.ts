import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import * as client from '../client.js';

export function registerStageTools(server: McpServer) {
  // ── Project Stages ──────────────────────────────────────────

  server.tool(
    'set_project_stage',
    'Set a project to a specific stage by index / 设置项目阶段',
    {
      projectId: z.string().describe('Project ID'),
      stageIndex: z.number().describe('Zero-based stage index to set'),
    },
    async ({ projectId, stageIndex }) => {
      const result = await client.setProjectStage(projectId, stageIndex);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.tool(
    'advance_project_stage',
    'Advance a project to the next stage / 推进项目到下一阶段',
    {
      projectId: z.string().describe('Project ID'),
    },
    async ({ projectId }) => {
      const result = await client.advanceProjectStage(projectId);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  // ── Task Stages ─────────────────────────────────────────────

  server.tool(
    'set_task_stage',
    'Set a task to a specific stage by index / 设置任务阶段',
    {
      taskId: z.string().describe('Task ID'),
      stageIndex: z.number().describe('Zero-based stage index to set'),
    },
    async ({ taskId, stageIndex }) => {
      const result = await client.setTaskStage(taskId, stageIndex);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.tool(
    'advance_task_stage',
    'Advance a task to the next stage / 推进任务到下一阶段',
    {
      taskId: z.string().describe('Task ID'),
    },
    async ({ taskId }) => {
      const result = await client.advanceTaskStage(taskId);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  // ── Stage Templates ─────────────────────────────────────────

  server.tool(
    'list_templates',
    'List all stage templates / 列出所有阶段模板',
    {},
    async () => {
      const result = await client.getTemplates();
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.tool(
    'create_template',
    'Create a new stage template / 创建阶段模板',
    {
      name: z.string().describe('Template name'),
      stages: z
        .array(
          z.object({
            name: z.string().describe('Stage name'),
            order: z.number().describe('Stage order (0-based)'),
          }),
        )
        .describe('Array of stage definitions'),
    },
    async (params) => {
      const result = await client.createTemplate(params);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.tool(
    'update_template',
    'Update an existing stage template / 更新阶段模板',
    {
      id: z.string().describe('Template ID'),
      name: z.string().optional().describe('New template name'),
      stages: z
        .array(
          z.object({
            name: z.string().describe('Stage name'),
            order: z.number().describe('Stage order'),
          }),
        )
        .optional()
        .describe('New array of stage definitions'),
    },
    async ({ id, ...data }) => {
      const result = await client.updateTemplate(id, data);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.tool(
    'delete_template',
    'Delete a stage template / 删除阶段模板',
    {
      id: z.string().describe('Template ID'),
    },
    async ({ id }) => {
      await client.deleteTemplate(id);
      return { content: [{ type: 'text' as const, text: 'Template deleted successfully.' }] };
    },
  );
}
