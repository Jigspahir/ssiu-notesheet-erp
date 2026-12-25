import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { CurrentUser, Roles } from '../../../common/decorators';
import { AcademicMaterialType, RoleCode } from '../../../common/enums';
import type { AuthenticatedUser } from '../../../common/interfaces';
import { AcademicService } from '../academic.service';
import {
  CreateAcademicMaterialDto,
  MarkAttendanceDto,
} from '../dto/academic.dto';

function parseOptionalInt(value?: string): number | undefined {
  if (value === undefined || value === null || value.trim() === '') {
    return undefined;
  }
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : undefined;
}

@Controller(['faculty/academic', 'api/faculty/academic'])
@Roles(RoleCode.FACULTY, RoleCode.HOD)
export class FacultyAcademicController {
  constructor(private readonly academicService: AcademicService) {}

  @Get('subjects')
  listSubjects(@CurrentUser() user: AuthenticatedUser) {
    return this.academicService.listFacultySubjects(user);
  }

  @Get('attendance/sheet')
  getAttendanceSheet(
    @CurrentUser() user: AuthenticatedUser,
    @Query('subjectId', ParseIntPipe) subjectId: number,
    @Query('attendanceDate') attendanceDate?: string,
    @Query('sessionSlot') sessionSlot?: string,
  ) {
    const dateValue =
      attendanceDate?.trim() ||
      new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date());
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateValue)) {
      throw new BadRequestException('attendanceDate must be YYYY-MM-DD');
    }
    return this.academicService.getFacultyAttendanceSheet(user, {
      subjectId,
      attendanceDate: dateValue,
      sessionSlot,
    });
  }

  @Post('attendance')
  markAttendance(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: MarkAttendanceDto,
  ) {
    return this.academicService.markAttendance(user, dto);
  }

  @Get('attendance/report')
  getAttendanceReport(
    @CurrentUser() user: AuthenticatedUser,
    @Query('subjectId') subjectId?: string,
    @Query('batchId') batchId?: string,
    @Query('threshold') threshold?: string,
    @Query('onlyLow') onlyLow?: string,
  ) {
    return this.academicService.getLowAttendanceReport(user, {
      subjectId: parseOptionalInt(subjectId),
      batchId: parseOptionalInt(batchId),
      threshold: parseOptionalInt(threshold),
      onlyLow: onlyLow === 'true' || onlyLow === '1',
    });
  }

  @Get('attendance/audit-logs')
  getAttendanceAuditLogs(
    @CurrentUser() user: AuthenticatedUser,
    @Query('subjectId') subjectId?: string,
  ) {
    return this.academicService.listAttendanceAuditLogs(user, {
      subjectId: parseOptionalInt(subjectId),
    });
  }

  @Get('materials')
  listMaterials(
    @CurrentUser() user: AuthenticatedUser,
    @Query('subjectId') subjectId?: string,
    @Query('materialType') materialType?: AcademicMaterialType,
  ) {
    return this.academicService.listMaterialsForFaculty(user, {
      subjectId: parseOptionalInt(subjectId),
      materialType:
        materialType &&
        Object.values(AcademicMaterialType).includes(materialType)
          ? materialType
          : undefined,
    });
  }

  @Post('materials')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 15 * 1024 * 1024 },
    }),
  )
  createMaterial(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateAcademicMaterialDto,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    return this.academicService.createMaterialForFaculty(user, dto, file);
  }

  @Delete('materials/:id')
  deleteMaterial(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.academicService.deleteMaterialForFaculty(user, id);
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
