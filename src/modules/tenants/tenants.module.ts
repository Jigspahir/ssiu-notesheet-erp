import { Module } from '@nestjs/common';
import { AuditLogsModule } from '../audit-logs';
import { CoreModule } from '../core/core.module';
import { TenantsController } from './tenants.controller';
import { TenantsService } from './tenants.service';

@Module({
  imports: [CoreModule, AuditLogsModule],
  controllers: [TenantsController],
  providers: [TenantsService],
  exports: [TenantsService],
})
export class TenantsModule {}
