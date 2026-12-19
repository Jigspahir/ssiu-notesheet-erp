import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule, JwtModuleOptions } from '@nestjs/jwt';
import { getJwtSecret } from '../../config/auth.config';
import { AuditLogsModule } from '../audit-logs';
import { CoreModule } from '../core/core.module';
import { SaasInvoicePdfService } from './saas-invoice-pdf.service';
import { TenantsController } from './tenants.controller';
import { TenantDomainProvisioningService } from './tenant-domain-provisioning.service';
import { TenantsService } from './tenants.service';

@Module({
  imports: [
    CoreModule,
    AuditLogsModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService): JwtModuleOptions => ({
        secret: getJwtSecret(configService),
        signOptions: {
          expiresIn: '30m',
        },
      }),
    }),
  ],
  controllers: [TenantsController],
  providers: [
    TenantsService,
    TenantDomainProvisioningService,
    SaasInvoicePdfService,
  ],
  exports: [TenantsService],
})
export class TenantsModule {}
