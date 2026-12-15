import { Module } from '@nestjs/common';
import { AuditLogsModule } from '../audit-logs';
import { CoreModule } from '../core/core.module';
import { TenantsController } from './tenants.controller';
import { TenantDomainProvisioningService } from './tenant-domain-provisioning.service';
import { TenantsService } from './tenants.service';

@Module({
  imports: [CoreModule, AuditLogsModule],
  controllers: [TenantsController],
  providers: [TenantsService, TenantDomainProvisioningService],
  exports: [TenantsService],
})
export class TenantsModule {}
