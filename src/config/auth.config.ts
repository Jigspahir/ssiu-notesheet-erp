import { ConfigService } from '@nestjs/config';

const DEV_FALLBACK_JWT_SECRET = 'dev-only-university-erp-jwt-secret-change-me';

export function getJwtSecret(configService: ConfigService): string {
  const configured = configService.get<string>('JWT_SECRET');
  if (configured && configured.trim().length > 0) {
    return configured;
  }

  if (configService.get<string>('NODE_ENV') === 'production') {
    throw new Error('JWT_SECRET must be configured in production');
  }

  return DEV_FALLBACK_JWT_SECRET;
}

export function getJwtExpiresIn(configService: ConfigService): string {
  return configService.get<string>('JWT_EXPIRES_IN') ?? '8h';
}
