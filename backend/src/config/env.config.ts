export interface EnvConfig {
  nodeEnv: string;
  port: number;
  corsOrigin: string;
  frontendUrl: string;
  jwtSecret: string;
  jwtExpiresIn: string;
  seedCeoEmail: string;
  googleClientId: string;
  googleClientSecret: string;
  googleCallbackUrl: string;
  resendApiKey: string;
  resendFromEmail: string;
  invitationExpiryHours: number;
  invitationResendCooldownSeconds: number;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  smtpUser: string;
  smtpPass: string;
  smtpFrom: string;
  otpSecret: string;
  otpExpiryMinutes: number;
  otpResendCooldownSeconds: number;
  otpMaxAttempts: number;
}

export function validateEnv(config: Record<string, unknown>): Record<string, unknown> {
  const requiredVars = ['DATABASE_URL', 'JWT_SECRET'];
  for (const key of requiredVars) {
    const val = config[key];
    if (typeof val !== 'string' || val.trim().length === 0) {
      throw new Error(`Missing required environment variable: ${key}`);
    }
  }
  return config;
}

export function getEnvConfig(): EnvConfig {
  const corsOrigin = process.env.CORS_ORIGIN || 'http://localhost:5173';
  const defaultFrontendUrl =
    corsOrigin
      .split(',')
      .map((o) => o.trim().replace(/\/+$/, ''))
      .find(Boolean) || 'http://localhost:5173';
  const port = Number(process.env.PORT) || 3000;

  return {
    nodeEnv: process.env.NODE_ENV || 'development',
    port,
    corsOrigin,
    frontendUrl: (process.env.FRONTEND_URL || defaultFrontendUrl).trim().replace(/\/+$/, ''),
    jwtSecret: process.env.JWT_SECRET as string,
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1d',
    seedCeoEmail: (process.env.SEED_CEO_EMAIL || '').trim().toLowerCase(),
    googleClientId: (process.env.GOOGLE_CLIENT_ID || '').trim(),
    googleClientSecret: (process.env.GOOGLE_CLIENT_SECRET || '').trim(),
    googleCallbackUrl: (
      process.env.GOOGLE_CALLBACK_URL ||
      `http://localhost:${port}/api/auth/google/callback`
    ).trim(),
    resendApiKey: (process.env.RESEND_API_KEY || '').trim(),
    resendFromEmail: (
      process.env.RESEND_FROM_EMAIL ||
      process.env.SMTP_FROM ||
      'Pointfex ERP <onboarding@resend.dev>'
    ).trim(),
    invitationExpiryHours: Math.max(
      1,
      Number(process.env.INVITATION_EXPIRY_HOURS) || 24,
    ),
    invitationResendCooldownSeconds: Math.max(
      10,
      Number(process.env.INVITATION_RESEND_COOLDOWN_SECONDS) || 60,
    ),
    smtpHost: (process.env.SMTP_HOST || '').trim(),
    smtpPort: Number(process.env.SMTP_PORT) || 587,
    smtpSecure: (process.env.SMTP_SECURE || '').trim().toLowerCase() === 'true',
    smtpUser: (process.env.SMTP_USER || '').trim(),
    smtpPass: process.env.SMTP_PASS || '',
    smtpFrom: (
      process.env.SMTP_FROM ||
      process.env.SMTP_USER ||
      'Pointfex ERP <no-reply@pointfex.com>'
    ).trim(),
    otpSecret: (process.env.OTP_SECRET || process.env.JWT_SECRET || '').trim(),
    otpExpiryMinutes: Math.max(1, Number(process.env.OTP_EXPIRY_MINUTES) || 5),
    otpResendCooldownSeconds: Math.max(
      10,
      Number(process.env.OTP_RESEND_COOLDOWN_SECONDS) || 60,
    ),
    otpMaxAttempts: Math.max(1, Number(process.env.OTP_MAX_ATTEMPTS) || 5),
  };
}
