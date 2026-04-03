# 🍓 Strawberry 项目管理系统

一个本地优先、开源的项目管理系统，支持 AI 辅助总结复盘、MCP 集成和多渠道通知。

## 功能特性

- 📋 项目与任务管理，自定义阶段模板
- 📝 项目备注和时间提醒
- 🔔 多渠道通知（邮件、Webhook）
- 🤖 AI 总结复盘与建议（支持 OpenAI/Kimi/GLM/DeepSeek 等兼容接口）
- 🔧 MCP 服务，让 AI 助手直接操作系统
- 🐳 Docker Compose 一键部署

## 快速开始

### Docker Compose（推荐）

```bash
git clone <repo-url>
cd Strawberrrrrrry

# 生成加密密钥
echo "ENCRYPTION_KEY=$(openssl rand -hex 32)" > .env

# 启动所有服务
docker compose up --build
```

访问 http://localhost:3000

### 开发环境

需要先安装 MongoDB 并启动。

```bash
# 后端
cd packages/backend
npm install
npm run dev

# 前端（另一个终端）
cd packages/frontend
npm install
npm run dev
```

### MCP 配置

在 AI 助手中添加 MCP 服务器配置：

```json
{
  "mcpServers": {
    "strawberry-pm": {
      "command": "npx",
      "args": ["tsx", "<项目路径>/packages/mcp-server/src/index.ts"],
      "env": {
        "BACKEND_URL": "http://localhost:4000/api/v1"
      }
    }
  }
}
```

## 技术栈

| 层 | 技术 |
|---|---|
| 前端 | React 18 + Vite + TypeScript + Ant Design |
| 后端 | Node.js + Express + TypeScript + Mongoose |
| 数据库 | MongoDB |
| MCP | @modelcontextprotocol/sdk |
| AI | OpenAI 兼容接口 |
| 部署 | Docker Compose |

## API 概览

所有 API 在 `/api/v1/` 下：

- `GET/POST /projects` — 项目列表/创建
- `GET/PUT/DELETE /projects/:id` — 项目详情/更新/删除
- `POST/DELETE /projects/:id/notes` — 备注管理
- `POST/PUT/DELETE /projects/:id/reminders` — 提醒管理
- `POST/PUT/DELETE /projects/:id/contacts` — 联系人管理
- `PUT /projects/:id/stage` — 设置阶段
- `GET/POST /projects/:projectId/tasks` — 任务列表/创建
- `GET/PUT/DELETE /tasks/:id` — 任务详情/更新/删除
- `GET/POST/PUT/DELETE /templates` — 阶段模板
- `GET/POST/PUT/DELETE /channels` — 通知渠道
- `GET/PUT /ai/config` — AI 配置
- `POST /ai/summary/:projectId` — AI 总结
- `POST /ai/review/:projectId` — AI 复盘

## 许可证

MIT
