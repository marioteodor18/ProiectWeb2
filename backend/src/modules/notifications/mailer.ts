import nodemailer from 'nodemailer';
import { Prisma } from '@prisma/client';
import { env } from '../../config/env.js';

const transporter = nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: env.SMTP_PORT,
  secure: Boolean(env.SMTP_SECURE) || env.SMTP_PORT === 465,
  ...(env.SMTP_USER && env.SMTP_PASS
    ? {
        auth: {
          user: env.SMTP_USER,
          pass: env.SMTP_PASS,
        },
      }
    : {}),
});

export async function sendEmailSafely(to: string, subject: string, text: string): Promise<boolean> {
  if (env.NODE_ENV === 'test') {
    return false;
  }
  try {
    await transporter.sendMail({
      from: env.SMTP_FROM,
      to,
      subject,
      text,
    });
    return true;
  } catch (err) {
    console.warn('Email delivery skipped/failed (non-blocking):', (err as Error).message);
    return false;
  }
}

export async function createNotificationWithEmail(
  tx: Prisma.TransactionClient,
  params: {
    userId: string;
    email?: string;
    title: string;
    body: string;
    type: string;
    sendEmail?: boolean;
  }
): Promise<void> {
  let emailSent = false;
  if (params.sendEmail && params.email) {
    emailSent = await sendEmailSafely(params.email, params.title, params.body);
  }

  await tx.notification.create({
    data: {
      userId: params.userId,
      title: params.title,
      body: params.body,
      type: params.type,
      emailSent,
    },
  });
}
