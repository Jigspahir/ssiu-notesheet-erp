import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Public, SkipTenantCheck } from './common/decorators';

@Controller(['health', 'api/health'])
@SkipTenantCheck()
export class HealthController {
  constructor(private readonly dataSource: DataSource) {}

  @Public()
  @Get()
  check(): { ok: true; status: 'ok'; timestamp: string } {
    return {
      ok: true,
      status: 'ok',
      timestamp: new Date().toISOString(),
    };
  }

  @Public()
  @Get('db')
  async checkDatabase(): Promise<{
    ok: true;
    status: 'ok';
    database: 'connected';
    timestamp: string;
  }> {
    try {
      await this.dataSource.query('SELECT 1');
      return {
        ok: true,
        status: 'ok',
        database: 'connected',
        timestamp: new Date().toISOString(),
      };
    } catch {
      throw new ServiceUnavailableException('Database connection failed');
    }
  }
}
