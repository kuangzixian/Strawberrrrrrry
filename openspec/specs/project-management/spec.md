# Project Management

## Purpose

Core project and task management with customizable stage pipelines and embedded notes/reminders.

## Requirements

### Projects

- REQ-PM-001: System MUST support creating projects with name, description, and optional stage template.
- REQ-PM-002: System MUST allow customizing stages per project after creation (add, remove, reorder, rename).
- REQ-PM-003: System MUST track current stage and allow advancing (currentStage + 1) or setting to any stage index. Backward movement is allowed.
- REQ-PM-004: System MUST support project statuses: active, completed, archived.
- REQ-PM-005: System MUST support adding free-text notes to projects with timestamps. Notes have a `source` field: 'user', 'ai_summary', or 'ai_review'.
- REQ-PM-006: System MUST support adding time-based reminders to projects with associated notification channels.
- REQ-PM-007: System MUST support project-level contacts for notifications, with CRUD API endpoints.
- REQ-PM-008: When a project is deleted, all its tasks MUST be deleted (cascade delete).
- REQ-PM-009: When a project is archived, all its tasks MUST be set to status "completed" if not already.

### Tasks

- REQ-PM-010: System MUST support creating tasks under a project.
- REQ-PM-011: Tasks MUST have their own stage pipeline, copied from project stages at creation time (copy-on-create). Changes to project stages after task creation do not affect existing tasks.
- REQ-PM-012: Tasks MUST support full CRUD for notes and reminders (add, update, delete), symmetrical with project sub-resource APIs.
- REQ-PM-013: Tasks MUST have statuses: pending, in_progress, completed.
- REQ-PM-014: Task listing MUST support pagination and filtering by status.

### Stage Templates

- REQ-PM-020: System MUST support creating reusable stage templates with ordered stage names.
- REQ-PM-021: System SHOULD provide built-in default templates (e.g., "Software Development", "General").
- REQ-PM-022: System MUST allow selecting a template when creating a project, which populates initial stages.
- REQ-PM-023: System MUST allow editing and deleting user-created templates.

## Scenarios

### Create project from template

```gherkin
Given a stage template "Software Dev" with stages ["Requirements", "Design", "Development", "Testing", "Release"]
When user creates a project "My App" using template "Software Dev"
Then the project is created with status "active"
And the project has 5 stages matching the template
And currentStage is 0
```

### Add note to project

```gherkin
Given an existing project "My App"
When user adds a note with content "Kickoff meeting completed"
Then the note is saved with current timestamp
And the note appears in the project's notes list
```

### Add reminder to project

```gherkin
Given an existing project "My App"
And a notification channel "Email - Team" exists
When user adds a reminder "Design review deadline" at "2026-04-10 10:00" linked to channel "Email - Team"
Then the reminder is saved with notified=false
And the reminder will trigger notification at the specified time
```

### Create task under project

```gherkin
Given an existing project "My App" with stages ["Requirements", "Design", "Development"]
When user creates a task "Implement login" under "My App"
Then the task receives a copy of the project's stages
And task status is "pending"
```

### Advance project stage

```gherkin
Given a project "My App" with currentStage=1 and stages ["Requirements", "Design", "Development"]
When user advances the project stage
Then currentStage becomes 2
And stage at index 2 status becomes "in_progress"
```

### Set project stage backward

```gherkin
Given a project "My App" with currentStage=2
When user sets stage to index 1
Then currentStage becomes 1
```

### Delete project cascades to tasks

```gherkin
Given a project "My App" with 3 tasks
When user deletes project "My App"
Then all 3 tasks are also deleted
```

### Archive project completes tasks

```gherkin
Given a project "My App" with tasks in status "pending" and "in_progress"
When user archives project "My App"
Then project status becomes "archived"
And all tasks status becomes "completed"
```

### Modify project stages does not affect existing tasks

```gherkin
Given a project "My App" with stages ["A", "B", "C"]
And a task "Task1" was created under "My App" with copied stages ["A", "B", "C"]
When user adds stage "D" to project "My App"
Then task "Task1" still has stages ["A", "B", "C"]
```
