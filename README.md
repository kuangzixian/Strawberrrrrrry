# Strawberry - 项目管理系统

一个本地优先、开源的项目管理系统，支持 AI 智能问答与复盘、MCP 集成和多渠道通知。

## 功能特性

- **项目与任务管理** — 自定义阶段模板，看板式泳道视图
- **备注与提醒** — 项目/任务级备注，定时提醒通知
- **多渠道通知** — 邮件（SMTP）、Webhook（钉钉/飞书/Slack 等）
- **AI 智能助手** — 基于项目数据的智能问答、总结复盘（支持 OpenAI/Kimi/GLM/DeepSeek 等兼容接口）
- **MCP 服务** — 40+ 工具，让 AI 助手直接操作项目系统
- **用户认证** — 昵称 + 密码登录，JWT 鉴权
- **移动端适配** — 响应式布局，手机端底部导航
- **Docker 一键部署** — docker compose up 即可运行

## 快速开始

### 环境要求

- Node.js >= 20
- MongoDB >= 7
- Docker（可选，推荐）

### Docker Compose 部署（推荐）

```bash
git clone https://github.com/kuangzixian/Strawberrrrrrry.git
cd Strawberrrrrrry

# 生成环境变量
cat > .env << EOF
ENCRYPTION_KEY=$(openssl rand -hex 32)
JWT_SECRET=$(openssl rand -hex 32)
EOF

# 启动所有服务
docker compose up --build
```

访问 http://localhost:3000 ，注册账号即可使用。

### 本地开发

```bash
# 1. 创建 .env 文件
cp .env.example .env
# 编辑 .env，填入 ENCRYPTION_KEY 和 JWT_SECRET（用 openssl rand -hex 32 生成）

# 2. 启动后端
cd packages/backend
npm install
npm run dev

# 3. 启动前端（新终端）
cd packages/frontend
npm install
npm run dev
```

- 前端: http://localhost:3000
- 后端: http://localhost:4000

### 环境变量说明

| 变量 | 必填 | 说明 |
|---|---|---|
| `MONGODB_URI` | 否 | MongoDB 连接地址，默认 `mongodb://localhost:27017/strawberry` |
| `PORT` | 否 | 后端端口，默认 `4000` |
| `ENCRYPTION_KEY` | **是** | AES-256 加密密钥，用于加密 AI API Key（`openssl rand -hex 32`） |
| `JWT_SECRET` | **是** | JWT 签名密钥，用于用户认证（`openssl rand -hex 32`） |

## AI 配置

系统支持所有 OpenAI 兼容接口，在 **设置** 页面配置：

| 服务商 | Base URL | 模型示例 |
|---|---|---|
| OpenAI | `https://api.openai.com/v1` | `gpt-4o-mini` |
| Kimi (月之暗面) | `https://api.moonshot.cn/v1` | `moonshot-v1-8k` |
| GLM (智谱) | `https://open.bigmodel.cn/api/paas/v4` | `glm-4-flash` |
| DeepSeek | `https://api.deepseek.com` | `deepseek-chat` |

## MCP 配置

在 Claude Code、OpenClaw 等 AI 助手中添加配置：

```json
{
  "mcpServers": {
    "strawberry-pm": {
      "command": "npx",
      "args": ["tsx", "/path/to/Strawberrrrrrry/packages/mcp-server/src/index.ts"],
      "env": {
        "BACKEND_URL": "http://localhost:4000/api/v1"
      }
    }
  }
}
```

提供 40+ 工具覆盖全部功能：项目/任务 CRUD、备注、提醒、阶段管理、通知渠道、AI 总结复盘。

## 技术栈

| 层 | 技术 |
|---|---|
| 前端 | React 18 + Vite + TypeScript + Ant Design |
| 后端 | Node.js + Express + TypeScript + Mongoose |
| 数据库 | MongoDB 7 |
| 认证 | JWT + bcrypt |
| MCP | @modelcontextprotocol/sdk |
| AI | OpenAI 兼容接口 |
| 部署 | Docker Compose |

## 项目结构

```
Strawberrrrrrry/
├── packages/
│   ├── backend/          # Express API 服务
│   │   ├── src/
│   │   │   ├── models/   # Mongoose 数据模型
│   │   │   ├── routes/   # API 路由
│   │   │   ├── services/ # 业务逻辑（AI、通知、加密）
│   │   │   ├── middleware/# 认证、校验中间件
│   │   │   └── scheduler/ # 定时提醒任务
│   │   └── Dockerfile
│   ├── frontend/         # React 前端
│   │   ├── src/
│   │   │   ├── pages/    # 页面组件
│   │   │   ├── components/# 复用组件
│   │   │   └── services/ # API 调用层
│   │   └── Dockerfile
│   └── mcp-server/       # MCP 服务
│       └── src/tools/    # 40+ MCP 工具定义
├── docker-compose.yml
└── .env.example
```

## API 概览

所有 API 在 `/api/v1/` 下，需要 Bearer Token 认证（除 auth 和 health）。

### 认证
- `POST /auth/register` — 注册（nickname + password）
- `POST /auth/login` — 登录，返回 JWT token

### 项目管理
- `GET/POST /projects` — 列表（分页+筛选）/ 创建
- `GET/PUT/DELETE /projects/:id` — 详情 / 更新 / 删除（级联删除任务）
- `POST/DELETE /projects/:id/notes` — 备注
- `POST/PUT/DELETE /projects/:id/reminders` — 提醒
- `POST/PUT/DELETE /projects/:id/contacts` — 联系人
- `PUT /projects/:id/stage` — 设置阶段
- `POST /projects/:id/stage/advance` — 推进阶段

### 任务
- `GET/POST /projects/:projectId/tasks` — 列表 / 创建
- `GET/PUT/DELETE /tasks/:id` — 详情 / 更新 / 删除

### AI
- `GET/PUT /ai/config` — 配置
- `POST /ai/ask` — 智能问答
- `POST /ai/summary/:projectId` — 项目总结
- `POST /ai/review/:projectId` — 项目复盘
- `GET/DELETE /ai/chat/sessions` — 对话历史

### 其他
- `GET/POST/PUT/DELETE /templates` — 阶段模板
- `GET/POST/PUT/DELETE /channels` — 通知渠道
- `GET /search?q=keyword` — 全局搜索

## 许可证

MIT
