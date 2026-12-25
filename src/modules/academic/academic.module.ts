import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Department, User } from '../core/entities';
import { NotificationsModule } from '../notifications';
import { AcademicService } from './academic.service';
import { AdminAcademicController } from './controllers/admin-academic.controller';
import { FacultyAcademicController } from './controllers/faculty-academic.controller';
import { StudentAcademicController } from './controllers/student-academic.controller';
import { ACADEMIC_ENTITIES } from './entities';

@Module({
  imports: [
    TypeOrmModule.forFeature([...ACADEMIC_ENTITIES, Department, User]),
    NotificationsModule,
  ],
  controllers: [
    AdminAcademicController,
    FacultyAcademicController,
    StudentAcademicController,
  ],
  providers: [AcademicService],
  exports: [AcademicService],
})
export class AcademicModule {}
