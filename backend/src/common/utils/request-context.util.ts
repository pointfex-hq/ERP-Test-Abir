import { Request } from 'express';

export interface RequestContext {
  ipAddress: string | null;
  userAgent: string | null;
}

export function extractRequestContext(req?: Request): RequestContext {
  if (!req) {
    return { ipAddress: null, userAgent: null };
  }

  const forwarded = req.headers['x-forwarded-for'];
  let ip: string | null = null;
  if (typeof forwarded === 'string' && forwarded.trim().length > 0) {
    ip = forwarded.split(',')[0].trim();
  } else if (Array.isArray(forwarded) && forwarded.length > 0) {
    ip = forwarded[0].trim();
  } else if (req.ip) {
    ip = req.ip;
  }

  const rawUa = req.headers['user-agent'];
  const userAgent =
    typeof rawUa === 'string' && rawUa.trim().length > 0
      ? rawUa.trim().slice(0, 500)
      : null;

  return {
    ipAddress: ip ? ip.slice(0, 64) : null,
    userAgent,
  };
}
