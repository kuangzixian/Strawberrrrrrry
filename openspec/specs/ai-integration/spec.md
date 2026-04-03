# AI Integration

## Purpose

AI-powered project summaries, reviews, and recommendations via OpenAI-compatible API.

## Requirements

### Configuration

- REQ-AI-001: System MUST allow configuring AI via baseURL, apiKey, and model name.
- REQ-AI-002: System MUST store API keys encrypted at rest (aes-256-gcm).
- REQ-AI-003: System MUST support any OpenAI-compatible API (OpenAI, Kimi, GLM, DeepSeek, etc.).
- REQ-AI-004: System SHOULD allow optional system prompt override.

### Capabilities

- REQ-AI-010: System MUST provide project summary — aggregates stages, tasks, notes, and reminders into a structured overview.
- REQ-AI-011: System MUST provide project review — analyzes progress, identifies risks, and gives actionable recommendations.
- REQ-AI-012: AI responses MUST be stored as notes with `source: 'ai_summary'` or `source: 'ai_review'` for historical reference.
- REQ-AI-013: System SHOULD include task-level details in AI context for comprehensive analysis.
- REQ-AI-014: On AI endpoint failure (unreachable, timeout, error response), system MUST return the error to the caller and MUST NOT store a note.

## Scenarios

### Generate project summary

```gherkin
Given a project "My App" with 3 tasks, 5 notes, and stages at "Development"
And AI config is set to baseURL "https://api.openai.com/v1" with a valid key
When user requests project summary
Then the system sends project context to the AI API
And returns a structured summary
And saves the summary as a note on the project
```

### Switch AI provider

```gherkin
Given AI config currently points to OpenAI
When user updates baseURL to "https://api.moonshot.cn/v1" and apiKey to a Kimi key
Then subsequent AI calls use the Kimi API
And no other configuration changes are needed
```

### AI endpoint unreachable

```gherkin
Given AI config has an invalid baseURL
When user requests project summary
Then the system returns an error message indicating the AI service is unreachable
And no note is created on the project
```
