import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  AuditLog,
  Department,
  ProfileChangeRequest,
  Role,
  University,
  User,
  UserAssignmentHistory,
} from '../core/entities';
import { Notesheet, NotesheetHistory } from '../notesheets/entities';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      User,
      UserAssignmentHistory,
      ProfileChangeRequest,
      Role,
      Department,
      University,
      AuditLog,
      Notesheet,
      NotesheetHistory,
    ]),
  ],
  controllers: [AdminController],
  providers: [AdminService],
})
export class AdminModule {}
