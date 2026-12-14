import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import {
  JwtAuthGuard,
  RolesGuard,
  ScopeGuard,
  TenantGuard,
} from './common/guards';
import { DatabaseModule } from './database/database.module';
import { AdminModule } from './modules/admin';
import { AuditLogsModule } from './modules/audit-logs';
import { AuthModule } from './modules/auth';
import { CoreModule } from './modules/core/core.module';
import { NotesheetsModule } from './modules/notesheets/notesheets.module';
import { NotificationsModule } from './modules/notifications';
import { StudentModule } from './modules/student';
import { TenantsModule } from './modules/tenants';
import { HealthController } from './health.controller';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env.local', '.env'],
    }),
    DatabaseModule,
    AuditLogsModule,
    NotificationsModule,
    CoreModule,
    TenantsModule,
    AuthModule,
    StudentModule,
    NotesheetsModule,
    AdminModule,
  ],
  controllers: [HealthController],
  providers: [
    {
      provide: APP_GUARD,
      useClass: TenantGuard,
    },
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
    {
      provide: APP_GUARD,
      useClass: ScopeGuard,
    },
  ],
})
export class AppModule {}
