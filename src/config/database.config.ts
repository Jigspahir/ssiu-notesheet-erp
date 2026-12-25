import { DataSourceOptions } from 'typeorm';
import { ACADEMIC_ENTITIES } from '../modules/academic/entities';
import { CORE_ENTITIES } from '../modules/core/entities';
import { NOTESHEET_ENTITIES } from '../modules/notesheets/entities';

export const ALL_ENTITIES = [
  ...CORE_ENTITIES,
  ...NOTESHEET_ENTITIES,
  ...ACADEMIC_ENTITIES,
];

export function buildTypeOrmOptions(): DataSourceOptions {
  const isProd = process.env.NODE_ENV === 'production';
  const useSsl = process.env.DB_SSL === 'true';
  const allowPublicKeyRetrieval =
    process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL !== undefined
      ? process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === 'true'
      : !isProd;

  return {
    type: 'mysql',
    host: process.env.DB_HOST ?? '127.0.0.1',
    port: Number(process.env.DB_PORT ?? 3306),
    username: process.env.DB_USERNAME ?? process.env.DB_USER ?? 'root',
    password: process.env.DB_PASSWORD ?? 'password',
    database: process.env.DB_NAME ?? 'university_erp',
    entities: ALL_ENTITIES,
    migrations: [__dirname + '/../database/migrations/*{.ts,.js}'],
    synchronize: process.env.DB_SYNCHRONIZE === 'true' && !isProd,
    logging: process.env.DB_LOGGING === 'true',
    charset: 'utf8mb4',
    timezone: 'Z',
    ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
    extra: {
      allowPublicKeyRetrieval,
      ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
    },
  };
}
