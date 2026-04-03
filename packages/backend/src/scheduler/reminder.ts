import cron from 'node-cron';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { NotificationChannel } from '../models/NotificationChannel.js';
import { NotificationLog } from '../models/NotificationLog.js';
import { sendNotification } from '../services/notification.js';

async function processReminders(): Promise<void> {
  const now = new Date();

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

      for (const channelId of reminder.notifyChannels) {
        let success = false;
        let error: string | undefined;

        try {
          const channel = await NotificationChannel.findById(channelId);
          if (!channel) {
            error = `Channel ${channelId} not found`;
            throw new Error(error);
          }

          // Check contacts for matching channelId to get address
          const contact = project.contacts?.find(
            (c: any) => c.channelId?.toString() === channelId.toString(),
          );
          const to = contact?.address;

          await sendNotification(channel.toObject(), {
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
          channelType: success ? (await NotificationChannel.findById(channelId))?.type : undefined,
          success,
          error,
        });
      }

      // Update reminder status
      if (reminder.notifyChannels.length === 0 || true) {
        // Check if all channels succeeded by querying logs
        const logs = await NotificationLog.find({ reminderId: reminder._id });
        const allSuccess = logs.length > 0 && logs.every((l) => l.success);

        if (allSuccess) {
          reminder.notified = true;
        } else {
          reminder.retryCount = (reminder.retryCount || 0) + 1;
          if (reminder.retryCount >= 3) {
            (reminder as any).notified = 'failed';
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

      for (const channelId of reminder.notifyChannels) {
        let success = false;
        let error: string | undefined;

        try {
          const channel = await NotificationChannel.findById(channelId);
          if (!channel) {
            error = `Channel ${channelId} not found`;
            throw new Error(error);
          }

          await sendNotification(channel.toObject(), {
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
          channelType: success ? (await NotificationChannel.findById(channelId))?.type : undefined,
          success,
          error,
        });
      }

      // Update reminder status
      const logs = await NotificationLog.find({ reminderId: reminder._id });
      const allSuccess = logs.length > 0 && logs.every((l) => l.success);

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
      console.error('Reminder scheduler error:', err);
    }
  });

  console.log('Reminder scheduler started (every minute)');
}
