import {
  BadGatewayException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import { Resend } from 'resend';
import { getEnvConfig } from '../config/env.config';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  private async deliverEmail(params: {
    to: string;
    subject: string;
    text: string;
    html: string;
  }): Promise<void> {
    const env = getEnvConfig();

    if (env.resendApiKey) {
      const resend = new Resend(env.resendApiKey);
      const { data, error } = await resend.emails.send({
        from: env.resendFromEmail,
        to: [params.to],
        subject: params.subject,
        text: params.text,
        html: params.html,
      });

      if (error || !data?.id) {
        const reason = error?.message || 'Resend rejected the email request.';
        this.logger.error(`Resend email delivery failed to ${params.to}: ${reason}`);
        throw new BadGatewayException(
          `Failed to send email via Resend: ${reason}`,
        );
      }
      return;
    }

    if (env.smtpHost && env.smtpUser && env.smtpPass) {
      const transporter = nodemailer.createTransport({
        host: env.smtpHost,
        port: env.smtpPort,
        secure: env.smtpSecure,
        auth: {
          user: env.smtpUser,
          pass: env.smtpPass,
        },
      });

      await transporter.sendMail({
        from: env.smtpFrom,
        to: params.to,
        subject: params.subject,
        text: params.text,
        html: params.html,
      });
      return;
    }

    this.logger.warn(
      `No email provider configured (RESEND_API_KEY or SMTP_* missing). Cannot send email to ${params.to}.`,
    );
    throw new InternalServerErrorException(
      'Email delivery provider is not configured on this server.',
    );
  }

  async sendPasswordResetOtp(params: {
    to: string;
    recipientName: string;
    otp: string;
    expiresInMinutes: number;
  }): Promise<void> {
    const safeName = escapeHtml(params.recipientName);
    const safeOtp = escapeHtml(params.otp);

    await this.deliverEmail({
      to: params.to,
      subject: 'Pointfex ERP — Password Reset Verification Code',
      text: [
        `Hello ${params.recipientName},`,
        '',
        `Your Pointfex ERP password reset verification code is: ${params.otp}`,
        '',
        `This code expires in ${params.expiresInMinutes} minutes and can only be used once.`,
        'If you did not request a password reset, you can safely ignore this email.',
      ].join('\n'),
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; padding: 28px; border: 1px solid #e5e7eb; border-radius: 16px; background: #ffffff; color: #111827;">
          <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 20px;">
            <span style="display: inline-block; width: 32px; height: 32px; line-height: 32px; text-align: center; border-radius: 8px; background: #f59e0b; color: #111317; font-weight: 800;">P</span>
            <strong style="font-size: 16px; color: #111317;">Pointfex ERP</strong>
          </div>
          <h2 style="margin: 0 0 8px; font-size: 18px;">Password Reset Verification Code</h2>
          <p style="margin: 0 0 16px; font-size: 14px; color: #4b5563;">Hello ${safeName}, use the 6-digit verification code below to reset your ERP password:</p>
          <div style="margin: 20px 0; padding: 16px; text-align: center; border-radius: 12px; background: #111317; color: #f59e0b; font-size: 28px; font-weight: 700; letter-spacing: 6px;">
            ${safeOtp}
          </div>
          <p style="margin: 0 0 8px; font-size: 13px; color: #4b5563;">This code expires in <strong>${params.expiresInMinutes} minutes</strong> and can only be used once.</p>
          <p style="margin: 0; font-size: 12px; color: #9ca3af;">If you did not request this, you can safely ignore this message.</p>
        </div>
      `,
    });
  }

  async sendEmployeeInvitation(params: {
    to: string;
    recipientName: string;
    invitationUrl: string;
    expiresInHours: number;
  }): Promise<void> {
    const safeName = escapeHtml(params.recipientName);
    const safeUrl = escapeHtml(params.invitationUrl);

    await this.deliverEmail({
      to: params.to,
      subject: 'Welcome to Pointfex ERP — Activate Your Account',
      text: [
        `Hello ${params.recipientName},`,
        '',
        'Welcome to Pointfex!',
        'You have been invited to join the Pointfex ERP platform.',
        '',
        'Open the link below to activate your account and set your ERP password:',
        params.invitationUrl,
        '',
        `This invitation link will expire in ${params.expiresInHours} hours and can only be used once.`,
        'If you did not expect this invitation, please contact your Pointfex administrator.',
      ].join('\n'),
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 540px; margin: 0 auto; padding: 28px; border: 1px solid #e5e7eb; border-radius: 16px; background: #ffffff; color: #111827;">
          <div style="padding: 16px 20px; border-radius: 12px; background: #111317; color: #ffffff; margin-bottom: 22px;">
            <span style="display: inline-block; width: 30px; height: 30px; line-height: 30px; text-align: center; border-radius: 8px; background: #f59e0b; color: #111317; font-weight: 800; margin-right: 10px; vertical-align: middle;">P</span>
            <span style="font-size: 16px; font-weight: 700; vertical-align: middle;">Pointfex ERP</span>
          </div>

          <h1 style="margin: 0 0 10px; font-size: 20px; color: #111827;">Welcome to Pointfex, ${safeName}!</h1>
          <p style="margin: 0 0 14px; font-size: 14px; line-height: 1.6; color: #4b5563;">
            You have been invited to join the <strong>Pointfex ERP</strong> platform.
            Click the button below to activate your account and set your ERP password.
          </p>

          <div style="margin: 24px 0;">
            <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" style="display: inline-block; padding: 12px 24px; border-radius: 10px; background: #111317; color: #f59e0b; text-decoration: none; font-size: 14px; font-weight: 700;">
              Accept Invitation &amp; Set Password
            </a>
          </div>

          <div style="padding: 12px 14px; border-radius: 10px; background: #fffbeb; border: 1px solid #fde68a; font-size: 13px; color: #92400e; margin-bottom: 18px;">
            <strong>Expiration Notice:</strong> This invitation link expires in <strong>${params.expiresInHours} hours</strong> and can only be used once.
          </div>

          <p style="margin: 0 0 6px; font-size: 12px; color: #6b7280;">
            If the button above doesn&apos;t work, copy and paste this URL into your browser:
          </p>
          <p style="margin: 0 0 16px; font-size: 12px; word-break: break-all; color: #374151;">
            <a href="${safeUrl}" style="color: #b45309;">${safeUrl}</a>
          </p>

          <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 16px 0;" />
          <p style="margin: 0; font-size: 11px; color: #9ca3af;">
            Sent by Pointfex Enterprise Resource Portal. Do not share this personal activation link with anyone.
          </p>
        </div>
      `,
    });
  }
}
