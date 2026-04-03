# MCP Server

## Purpose

Model Context Protocol server exposing full system capabilities to AI assistants via stdio transport.

## Requirements

### General

- REQ-MCP-001: MCP server MUST use stdio transport for local AI assistant communication.
- REQ-MCP-002: MCP server MUST expose every operation available in the REST API as an MCP tool.
- REQ-MCP-003: MCP tools MUST call the backend API internally (not bypass to database directly).
- REQ-MCP-004: Each tool MUST have clear name, description, and input schema for AI discoverability.

### Tool Categories

- REQ-MCP-010: MUST provide project tools: create_project, list_projects, get_project, update_project, delete_project.
- REQ-MCP-011: MUST provide task tools: create_task, list_tasks, get_task, update_task, delete_task.
- REQ-MCP-012: MUST provide note tools: add_note, delete_note (for projects and tasks).
- REQ-MCP-013: MUST provide reminder tools: add_reminder, update_reminder, delete_reminder.
- REQ-MCP-014: MUST provide stage tools: set_stage, advance_stage, list_templates, create_template, update_template, delete_template.
- REQ-MCP-015: MUST provide contact tools: add_contact, update_contact, delete_contact.
- REQ-MCP-016: MUST provide channel tools: list_channels, create_channel, update_channel, delete_channel, test_channel.
- REQ-MCP-017: MUST provide AI tools: get_ai_config, set_ai_config, summarize_project, review_project.

## Scenarios

### AI assistant creates a project

```gherkin
Given the MCP server is running and connected to an AI assistant
When the assistant calls tool "create_project" with name "New Campaign" and template "Marketing"
Then the backend API creates the project
And the tool returns the created project data
```

### AI assistant triggers project review

```gherkin
Given a project "My App" exists
When the assistant calls tool "review_project" with projectId
Then the backend calls the AI API for review
And the tool returns the review text
```
