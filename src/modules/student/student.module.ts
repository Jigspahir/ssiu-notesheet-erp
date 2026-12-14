import { Module } from '@nestjs/common';
import { CoreModule } from '../core/core.module';
import { StudentController } from './student.controller';
import { StudentService } from './student.service';

@Module({
  imports: [CoreModule],
  controllers: [StudentController],
  providers: [StudentService],
})
export class StudentModule {}
