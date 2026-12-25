import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { CurrentUser, Roles } from '../../../common/decorators';
import { AcademicMaterialType, RoleCode } from '../../../common/enums';
import type { AuthenticatedUser } from '../../../common/interfaces';
import { AcademicService } from '../academic.service';

function parseOptionalInt(value?: string): number | undefined {
  if (value === undefined || value === null || value.trim() === '') {
    return undefined;
  }
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : undefined;
}

@Controller(['student/academic', 'api/student/academic'])
@Roles(RoleCode.STUDENT)
export class StudentAcademicController {
  constructor(private readonly academicService: AcademicService) {}

  @Get('subjects')
  getMySubjects(@CurrentUser() user: AuthenticatedUser) {
    return this.academicService.getStudentSubjects(user);
  }

  @Get('timetable')
  getMyTimetable(@CurrentUser() user: AuthenticatedUser) {
    return this.academicService.getStudentTimetable(user);
  }

  @Get('attendance')
  getMyAttendance(@CurrentUser() user: AuthenticatedUser) {
    return this.academicService.getStudentAttendance(user);
  }

  @Get('materials')
  listMaterials(
    @CurrentUser() user: AuthenticatedUser,
    @Query('subjectId') subjectId?: string,
    @Query('materialType') materialType?: AcademicMaterialType,
  ) {
    return this.academicService.listMaterialsForStudent(user, {
      subjectId: parseOptionalInt(subjectId),
      materialType:
        materialType &&
        Object.values(AcademicMaterialType).includes(materialType)
          ? materialType
          : undefined,
    });
  }

  @Get('materials/:id/download')
  async downloadMaterial(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
    @Res() res: Response,
  ): Promise<void> {
    const fileInfo = await this.academicService.downloadMaterialForUser(user, id);
    res.setHeader('Content-Type', fileInfo.mimeType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${encodeURIComponent(fileInfo.fileName)}"`,
    );
    res.sendFile(fileInfo.absPath);
  }
}
