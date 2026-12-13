import nodemailer from 'nodemailer';
import { config } from '../config/env.js';

let transporter;
if (config.smtpEnabled) {
  transporter = nodemailer.createTransport({
    host: config.SMTP_HOST,
    port: config.SMTP_PORT,
    secure: config.SMTP_SECURE,
    auth: config.SMTP_USER ? { user: config.SMTP_USER, pass: config.SMTP_PASS } : undefined,
  });
}

export const emailDeliveryMode = config.smtpEnabled ? 'smtp' : config.isProduction ? 'disabled' : 'console';

/**
 * Sends the password-reset email.
 * Without SMTP in development, the link is printed to the backend console (honest dev fallback).
 * Without SMTP in production, reset emails cannot be delivered — the API reports this.
 */
export const sendPasswordResetEmail = async ({ to, name, resetUrl, minutes }) => {
  if (transporter) {
    await transporter.sendMail({
      from: config.MAIL_FROM,
      to,
      subject: 'Reset your College Bazaar password',
      text: `Hi ${name},\n\nUse this link to reset your College Bazaar password. It expires in ${minutes} minutes and can be used once:\n\n${resetUrl}\n\nIf you did not request this, you can ignore this email.`,
      html: `<p>Hi ${name},</p><p>Use the button below to reset your College Bazaar password. The link expires in ${minutes} minutes and can be used once.</p><p><a href="${resetUrl}" style="background:#5B3CC4;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">Reset password</a></p><p>If you did not request this, you can ignore this email.</p>`,
    });
    return 'smtp';
  }
  if (!config.isProduction) {
    if (!config.isTest) {
      console.log('\n──────── [DEV] Password reset link (SMTP not configured) ────────');
      console.log(`  For: ${to}`);
      console.log(`  ${resetUrl}`);
      console.log(`  Expires in ${minutes} minutes.`);
      console.log('──────────────────────────────────────────────────────────────────\n');
    }
    return 'console';
  }
  return 'disabled';
};
