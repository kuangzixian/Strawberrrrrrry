# Notification System

## Purpose

Multi-channel notification system that alerts users when project/task reminders are due.

## Requirements

### Channels

- REQ-NT-001: System MUST support email notifications via SMTP (nodemailer).
- REQ-NT-002: System MUST support webhook notifications (POST to configured URL) for DingTalk, Feishu, Slack, etc.
- REQ-NT-003: System MAY support MCP notification in a future iteration. For now, AI assistants can poll for due reminders via MCP tools.
- REQ-NT-004: System MUST allow users to configure multiple notification channels with name, type (email/webhook), and type-specific config.
- REQ-NT-005: System MUST allow enabling/disabling individual channels.
- REQ-NT-006: System MUST provide a test notification endpoint per channel.

### Reminder Processing

- REQ-NT-010: System MUST poll for due reminders every 60 seconds using node-cron.
- REQ-NT-011: When a reminder is due (datetime <= now AND notified == false), system MUST send notifications to all linked channels.
- REQ-NT-012: After successful notification, system MUST mark reminder as notified=true.
- REQ-NT-013: On notification failure, system MUST retry up to 3 times with 60-second intervals. After 3 failures, mark reminder as notified='failed'.
- REQ-NT-014: System MUST log all notification delivery attempts with timestamp, channel, and success/failure result.

## Scenarios

### Email notification on due reminder

```gherkin
Given a reminder "Design review" due at "2026-04-10 10:00"
And the reminder is linked to channel "Email" with SMTP configured
When the cron job runs at 10:00
Then an email is sent to the configured address
And the reminder is marked as notified=true
```

### Webhook notification

```gherkin
Given a reminder "Sprint demo" due at "2026-04-15 14:00"
And the reminder is linked to channel "DingTalk Webhook"
When the cron job runs at 14:00
Then a POST request is sent to the webhook URL with reminder details
And the reminder is marked as notified=true
```

### Test notification

```gherkin
Given a configured channel "Slack Webhook"
When user triggers test notification
Then the system sends a test message via the channel
And returns success/failure status
```

### Notification failure and retry

```gherkin
Given a reminder "Design review" due at "2026-04-10 10:00"
And the reminder is linked to channel "Email" with SMTP configured
When the cron job runs and email delivery fails
Then the system retries after 60 seconds
And retries up to 3 times total
When all 3 retries fail
Then the reminder is marked as notified='failed'
And the failure is logged
```
