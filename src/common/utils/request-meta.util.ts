import type { Request } from 'express';
import type { RequestMeta } from '../interfaces';

export function extractRequestMeta(req: Request): RequestMeta {
  const userAgentHeader = req.headers['user-agent'];
  return {
    ipAddress: req.ip ? req.ip.slice(0, 45) : null,
    userAgent:
      typeof userAgentHeader === 'string'
        ? userAgentHeader.slice(0, 500)
        : null,
  };
}
