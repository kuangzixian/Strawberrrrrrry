import nodemailer from 'nodemailer';
import type { ChannelType } from '../types/index.js';

interface NotificationChannelInput {
  type: ChannelType;
  config: Record<string, any>;
}

export async function sendNotification(
  channel: NotificationChannelInput,
  message: { title: string; body: string; to?: string },
): Promise<void> {
  if (channel.type === 'email') {
    const transporter = nodemailer.createTransport(channel.config as nodemailer.TransportOptions);
    await transporter.sendMail({
      to: message.to || channel.config.to,
      subject: message.title,
      text: message.body,
    });
  } else if (channel.type === 'webhook') {
    const url = channel.config.url as string;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(channel.config.headers as Record<string, string> | undefined),
    };
    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        title: message.title,
        body: message.body,
        timestamp: new Date().toISOString(),
      }),
    });
    if (!res.ok) {
      throw new Error(`Webhook failed with status ${res.status}`);
    }
  } else {
    throw new Error(`Unsupported channel type: ${channel.type}`);
  }
}
