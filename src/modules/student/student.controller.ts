import { Controller, Get } from '@nestjs/common';
import { CurrentUser, Roles } from '../../common/decorators';
import { RoleCode } from '../../common/enums';
import type { AuthenticatedUser } from '../../common/interfaces';
import { StudentPortalProfile, StudentService } from './student.service';

@Controller('student')
@Roles(RoleCode.STUDENT)
export class StudentController {
  constructor(private readonly studentService: StudentService) {}

  @Get('dashboard')
  getDashboard(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<StudentPortalProfile> {
    return this.studentService.getStudentPortalProfile(user);
  }

  @Get('profile')
  getProfile(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<StudentPortalProfile> {
    return this.studentService.getStudentPortalProfile(user);
  }
}
