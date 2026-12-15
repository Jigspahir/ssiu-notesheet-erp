import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NextFunction, Request, Response } from 'express';
import { AppModule } from './app.module';

function resolveCorsOrigin():
  | boolean
  | ((
      origin: string | undefined,
      callback: (err: Error | null, allow?: boolean) => void,
    ) => void) {
  const raw =
    process.env.CORS_ORIGIN ??
    process.env.APP_PUBLIC_URL ??
    'http://localhost:5173';
  const configured = raw
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return (origin, callback) => {
    if (!origin) {
      callback(null, true);
      return;
    }

    let parsedOrigin: URL;
    try {
      parsedOrigin = new URL(origin);
    } catch {
      callback(null, false);
      return;
    }

    const originHostname = parsedOrigin.hostname.toLowerCase();
    const originProtocol = parsedOrigin.protocol.toLowerCase();

    if (
      originHostname === 'localhost' ||
      originHostname === '127.0.0.1' ||
      originHostname.endsWith('.localhost')
    ) {
      callback(null, true);
      return;
    }

    // Explicitly permit HTTPS tenant portals under *.erp.jaymurlidhargroup.co.in
    if (
      originProtocol === 'https:' &&
      (originHostname === 'erp.jaymurlidhargroup.co.in' ||
        originHostname.endsWith('.erp.jaymurlidhargroup.co.in'))
    ) {
      callback(null, true);
      return;
    }

    const allowed = configured.some((entry) => {
      if (entry === '*') return true;
      if (entry === origin) return true;
      if (entry.includes('*.')) {
        const pattern = new RegExp(
          `^${entry.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\\\*/g, '[a-z0-9-]+')}$`,
          'i',
        );
        return pattern.test(origin);
      }
      try {
        const entryHost = new URL(entry).hostname.toLowerCase();
        // Allow tenant subdomains on configured root/erp domains (e.g. parul.jaymurlidhargroup.co.in)
        const baseDomain = entryHost.startsWith('erp.')
          ? entryHost.slice(4)
          : entryHost;
        return (
          originHostname === entryHost ||
          originHostname.endsWith(`.${baseDomain}`)
        );
      } catch {
        return false;
      }
    });

    callback(null, allowed);
  };
}

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Cache-Control', 'private, no-store');
    next();
  });
  app.enableCors({
    origin: resolveCorsOrigin(),
    credentials: true,
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Tenant-Slug'],
    exposedHeaders: ['Content-Disposition'],
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
    }),
  );

  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port);
}

void bootstrap();
