import cron from 'node-cron';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { NotificationChannel } from '../models/NotificationChannel.js';
import { NotificationLog } from '../models/NotificationLog.js';
import { sendNotification } from '../services/notification.js';
import logger from '../logger.js';

async function processReminders(): Promise<void> {
  const now = new Date();

  // Pre-load all channels to avoid N+1 queries
  const allChannels = await NotificationChannel.find().lean();
  const channelMap = new Map(allChannels.map(c => [String(c._id), c]));

  // Query projects with due, un-notified reminders
  const projects = await Project.find({
    reminders: {
      $elemMatch: {
        datetime: { $lte: now },
        notified: false,
      },
    },
  });

  for (const project of projects) {
    for (const reminder of project.reminders) {
      if (reminder.notified !== false || new Date(reminder.datetime) > now) continue;

      const sentLogs: { success: boolean }[] = [];

      for (const channelId of reminder.notifyChannels) {
        let success = false;
        let error: string | undefined;

        try {
          const channel = channelMap.get(String(channelId));
          if (!channel) {
            error = `Channel ${channelId} not found`;
            throw new Error(error);
          }

          // Check contacts for matching channelId to get address
          const contact = project.contacts?.find(
            (c: { channelId?: { toString(): string }; address?: string }) => c.channelId?.toString() === String(channelId),
          );
          const to = contact?.address;

          await sendNotification(channel, {
            title: reminder.title,
            body: `Reminder: ${reminder.title} for ${project.name}`,
            to,
          });

          success = true;
        } catch (err) {
          error = (err as Error).message;
        }

        // Log
        await NotificationLog.create({
          reminderId: reminder._id,
          channelId,
          channelType: success ? channelMap.get(String(channelId))?.type : undefined,
          success,
          error,
        });

        sentLogs.push({ success });
      }

      // Update reminder status
      if (reminder.notifyChannels.length === 0) {
        // Check if all channels succeeded by querying logs
        const logs = await NotificationLog.find({ reminderId: reminder._id });
        const allSuccess = logs.length > 0 && logs.every((l) => l.success);

        if (allSuccess) {
          reminder.notified = true;
        } else {
          reminder.retryCount = (reminder.retryCount || 0) + 1;
          if (reminder.retryCount >= 3) {
            // Schema allows string | boolean for notified; Mongoose subdoc mutation requires cast
            (reminder.notified as any) = 'failed';
          }
        }
      } else {
        // Use the logs we just created — no extra DB query needed
        const allSuccess = sentLogs.length > 0 && sentLogs.every((l) => l.success);

        if (allSuccess) {
          reminder.notified = true;
        } else {
          reminder.retryCount = (reminder.retryCount || 0) + 1;
          if (reminder.retryCount >= 3) {
            // Schema allows string | boolean for notified; Mongoose subdoc mutation requires cast
            (reminder.notified as any) = 'failed';
          }
        }
      }
    }

    await project.save();
  }

  // Query tasks with due, un-notified reminders
  const tasks = await Task.find({
    reminders: {
      $elemMatch: {
        datetime: { $lte: now },
        notified: false,
      },
    },
  });

  for (const task of tasks) {
    for (const reminder of task.reminders) {
      if (reminder.notified !== false || new Date(reminder.datetime) > now) continue;

      const sentLogs: { success: boolean }[] = [];

      for (const channelId of reminder.notifyChannels) {
        let success = false;
        let error: string | undefined;

        try {
          const channel = channelMap.get(String(channelId));
          if (!channel) {
            error = `Channel ${channelId} not found`;
            throw new Error(error);
          }

          await sendNotification(channel, {
            title: reminder.title,
            body: `Reminder: ${reminder.title} for ${task.name}`,
          });

          success = true;
        } catch (err) {
          error = (err as Error).message;
        }

        await NotificationLog.create({
          reminderId: reminder._id,
          channelId,
          channelType: success ? channelMap.get(String(channelId))?.type : undefined,
          success,
          error,
        });

        sentLogs.push({ success });
      }

      // Use the logs we just created — no extra DB query needed
      const allSuccess = sentLogs.length > 0 && sentLogs.every((l) => l.success);

      if (allSuccess) {
        reminder.notified = true;
      } else {
        reminder.retryCount = (reminder.retryCount || 0) + 1;
        if (reminder.retryCount >= 3) {
          (reminder as any).notified = 'failed';
        }
      }
    }

    await task.save();
  }
}

export function startReminderScheduler(): void {
  cron.schedule('* * * * *', async () => {
    try {
      await processReminders();
    } catch (err) {
      logger.error({ err }, 'Reminder scheduler error');
    }
  });

  logger.info('Reminder scheduler started (every minute)');
}
