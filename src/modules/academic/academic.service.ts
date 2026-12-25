import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { DataSource, In, Repository } from 'typeorm';
import { TABLE_NAMES } from '../../common/constants';
import {
  AcademicCalendarEventType,
  AcademicDayOfWeek,
  AcademicMaterialType,
  AcademicSessionType,
  AcademicSubjectType,
  AccessScope,
  AttendanceStatus,
  BosSyllabusStatus,
  DepartmentType,
  ExtraLectureApprovalStatus,
  RoleCode,
  StudentEnrollmentStatus,
  TimetableStatus,
} from '../../common/enums';
import type { AuthenticatedUser } from '../../common/interfaces';
import {
  ACADEMIC_MODULE_DDL,
  applyAcademicGovernanceSchemaUpgrades,
} from './academic-schema.helper';
import { Department, User } from '../core/entities';
import { NotificationsService } from '../notifications';
import {
  CreateAcademicBatchDto,
  CreateAcademicMaterialDto,
  CreateAcademicSubjectDto,
  CreateBosSyllabusDto,
  CreateCalendarEventDto,
  CreateExtraLectureRequestDto,
  CreateTimetableSlotDto,
  EnrollStudentsDto,
  MarkAttendanceDto,
  PublishTimetableDto,
  ReviewExtraLectureRequestDto,
  UpdateAcademicBatchDto,
  UpdateAcademicSubjectDto,
  UpdateBosSyllabusDto,
  UpdateEnrollmentDto,
  UpdateTimetableSlotDto,
  UpsertWorkloadRuleDto,
} from './dto/academic.dto';
import {
  AcademicBatch,
  AcademicCalendarEvent,
  AcademicMaterial,
  AcademicSubject,
  AcademicTimetable,
  AttendanceAuditLog,
  AttendanceRecord,
  BosSyllabusVersion,
  ExtraLectureRequest,
  FacultyWorkloadRule,
  StudentEnrollment,
} from './entities';

const DAY_ORDER: Record<AcademicDayOfWeek, number> = {
  [AcademicDayOfWeek.MONDAY]: 1,
  [AcademicDayOfWeek.TUESDAY]: 2,
  [AcademicDayOfWeek.WEDNESDAY]: 3,
  [AcademicDayOfWeek.THURSDAY]: 4,
  [AcademicDayOfWeek.FRIDAY]: 5,
  [AcademicDayOfWeek.SATURDAY]: 6,
};

const ALLOWED_MATERIAL_EXTENSIONS = new Set([
  '.pdf',
  '.doc',
  '.docx',
  '.ppt',
  '.pptx',
  '.xls',
  '.xlsx',
  '.csv',
  '.txt',
  '.zip',
  '.png',
  '.jpg',
  '.jpeg',
]);

@Injectable()
export class AcademicService implements OnModuleInit {
  private readonly logger = new Logger(AcademicService.name);

  constructor(
    @InjectRepository(AcademicBatch)
    private readonly batchRepository: Repository<AcademicBatch>,
    @InjectRepository(StudentEnrollment)
    private readonly enrollmentRepository: Repository<StudentEnrollment>,
    @InjectRepository(AcademicSubject)
    private readonly subjectRepository: Repository<AcademicSubject>,
    @InjectRepository(AcademicTimetable)
    private readonly timetableRepository: Repository<AcademicTimetable>,
    @InjectRepository(AttendanceRecord)
    private readonly attendanceRepository: Repository<AttendanceRecord>,
    @InjectRepository(AcademicMaterial)
    private readonly materialRepository: Repository<AcademicMaterial>,
    @InjectRepository(AcademicCalendarEvent)
    private readonly calendarRepository: Repository<AcademicCalendarEvent>,
    @InjectRepository(BosSyllabusVersion)
    private readonly bosRepository: Repository<BosSyllabusVersion>,
    @InjectRepository(FacultyWorkloadRule)
    private readonly workloadRuleRepository: Repository<FacultyWorkloadRule>,
    @InjectRepository(AttendanceAuditLog)
    private readonly attendanceAuditRepository: Repository<AttendanceAuditLog>,
    @InjectRepository(ExtraLectureRequest)
    private readonly extraLectureRepository: Repository<ExtraLectureRequest>,
    @InjectRepository(Department)
    private readonly departmentRepository: Repository<Department>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly notificationsService: NotificationsService,
    private readonly dataSource: DataSource,
  ) {}

  async onModuleInit(): Promise<void> {
    try {
      for (const ddl of ACADEMIC_MODULE_DDL) {
        await this.dataSource.query(ddl);
      }
      const cols = (await this.dataSource.query(
        `SELECT COUNT(*) AS cnt
         FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE()
           AND TABLE_NAME = ?
           AND COLUMN_NAME = 'mentor_user_id'`,
        [TABLE_NAMES.STUDENT_ENROLLMENTS],
      )) as Array<{ cnt: string | number }>;
      if (Number(cols[0]?.cnt ?? 0) === 0) {
        await this.dataSource.query(
          `ALTER TABLE \`${TABLE_NAMES.STUDENT_ENROLLMENTS}\`
           ADD COLUMN \`mentor_user_id\` INT UNSIGNED NULL AFTER \`student_user_id\``,
        );
      }
      await applyAcademicGovernanceSchemaUpgrades(this.dataSource);
    } catch (err) {
      this.logger.warn(
        `Non-fatal AcademicModule table initialization warning: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  private getUploadRoot(): string {
    return path.resolve(
      process.env.ACADEMIC_UPLOAD_DIR?.trim() || './uploads/academic',
    );
  }

  private sanitizeOriginalName(name: string): string {
    return path.basename(name || 'material').replace(/[^a-zA-Z0-9._-]/g, '_');
  }

  private async resolveDepartmentInTenant(
    universityId: number,
    departmentId: number,
  ): Promise<Department> {
    const dept = await this.departmentRepository.findOne({
      where: { id: departmentId, universityId },
    });
    if (!dept) {
      throw new NotFoundException(
        `Organization unit #${departmentId} was not found in this university`,
      );
    }
    return dept;
  }

  private async resolveBatchInTenant(
    universityId: number,
    batchId: number,
  ): Promise<AcademicBatch> {
    const batch = await this.batchRepository.findOne({
      where: { id: batchId, universityId, isDeleted: false },
      relations: { department: true, institute: true },
    });
    if (!batch) {
      throw new NotFoundException(`Academic batch #${batchId} not found`);
    }
    return batch;
  }

  private async resolveSubjectInTenant(
    universityId: number,
    subjectId: number,
  ): Promise<AcademicSubject> {
    const subject = await this.subjectRepository.findOne({
      where: { id: subjectId, universityId, isDeleted: false },
      relations: { batch: true, facultyUser: true, department: true },
    });
    if (!subject) {
      throw new NotFoundException(`Academic subject #${subjectId} not found`);
    }
    return subject;
  }

  private async resolveStaffUserInTenant(
    universityId: number,
    userId: number,
  ): Promise<User> {
    const user = await this.userRepository.findOne({
      where: { id: userId, universityId, isSuperAdmin: false },
      relations: { role: true },
    });
    if (!user || !user.isActive) {
      throw new NotFoundException(`Active staff user #${userId} not found`);
    }
    if (user.role?.code === RoleCode.STUDENT) {
      throw new BadRequestException(
        'Cannot assign a student account as subject faculty',
      );
    }
    return user;
  }

  private assertFacultySubjectAccess(
    actor: AuthenticatedUser,
    subject: AcademicSubject,
  ): void {
    if (actor.role === RoleCode.ADMIN) {
      return;
    }
    if (actor.role === RoleCode.HOD) {
      if (
        actor.accessScope === AccessScope.DEPARTMENT &&
        actor.departmentId &&
        subject.departmentId &&
        subject.departmentId !== actor.departmentId &&
        subject.facultyUserId !== actor.userId
      ) {
        throw new ForbiddenException(
          'This subject belongs to a different department',
        );
      }
      return;
    }
    if (subject.facultyUserId !== actor.userId) {
      throw new ForbiddenException(
        'You are not assigned as faculty for this subject',
      );
    }
  }

  // ==================== ADMIN ENDPOINTS ====================

  async getAdminLookups(universityId: number): Promise<{
    orgUnits: Array<{
      id: number;
      code: string;
      name: string;
      type: string;
      parentId: number | null;
    }>;
    facultyUsers: Array<{
      id: number;
      fullName: string;
      email: string;
      roleCode: string | null;
      departmentId: number | null;
      departmentName: string | null;
    }>;
    students: Array<{
      id: number;
      fullName: string;
      email: string;
      enrollmentNo: string | null;
      semester: number | null;
      batchYear: string | null;
      departmentId: number | null;
      departmentName: string | null;
    }>;
  }> {
    const [orgUnits, allUsers] = await Promise.all([
      this.departmentRepository.find({
        where: { universityId, isActive: true },
        order: { type: 'ASC', name: 'ASC' },
      }),
      this.userRepository
        .createQueryBuilder('u')
        .leftJoinAndSelect('u.role', 'role')
        .leftJoinAndSelect('u.department', 'dept')
        .where('u.universityId = :universityId', { universityId })
        .andWhere('u.isActive = :isActive', { isActive: true })
        .andWhere('u.isSuperAdmin = :isSuperAdmin', { isSuperAdmin: false })
        .andWhere('(role.code IS NULL OR role.code != :superRole)', {
          superRole: RoleCode.SUPER_ADMIN,
        })
        .orderBy('u.fullName', 'ASC')
        .getMany(),
    ]);

    const facultyRoles = new Set<string>([
      RoleCode.FACULTY,
      RoleCode.HOD,
      RoleCode.HOI,
      RoleCode.ACADEMIC_HEAD,
    ]);

    return {
      orgUnits: orgUnits.map((u) => ({
        id: u.id,
        code: u.code,
        name: u.name,
        type: u.type,
        parentId: u.parentId ?? null,
      })),
      facultyUsers: allUsers
        .filter((u) => facultyRoles.has(u.role?.code ?? ''))
        .map((u) => ({
          id: u.id,
          fullName: u.fullName,
          email: u.email,
          roleCode: u.role?.code ?? null,
          departmentId: u.departmentId ?? null,
          departmentName: u.department?.name ?? null,
        })),
      students: allUsers
        .filter((u) => u.role?.code === RoleCode.STUDENT)
        .map((u) => ({
          id: u.id,
          fullName: u.fullName,
          email: u.email,
          enrollmentNo: u.enrollmentNo ?? null,
          semester: u.semester ?? null,
          batchYear: u.batchYear ?? null,
          departmentId: u.departmentId ?? null,
          departmentName: u.department?.name ?? null,
        })),
    };
  }

  async listBatches(
    universityId: number,
    filters?: { departmentId?: number; search?: string },
  ) {
    const qb = this.batchRepository
      .createQueryBuilder('b')
      .leftJoinAndSelect('b.department', 'dept')
      .leftJoinAndSelect('b.institute', 'inst')
      .where('b.universityId = :universityId', { universityId })
      .andWhere('b.isDeleted = :isDeleted', { isDeleted: false })
      .orderBy('b.createdAt', 'DESC');

    if (filters?.departmentId) {
      qb.andWhere('b.departmentId = :departmentId', {
        departmentId: filters.departmentId,
      });
    }
    if (filters?.search?.trim()) {
      const needle = `%${filters.search.trim().toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(b.name) LIKE :needle OR LOWER(b.code) LIKE :needle OR LOWER(COALESCE(b.program_name, "")) LIKE :needle)',
        { needle },
      );
    }

    const batches = await qb.getMany();
    if (batches.length === 0) return [];

    const batchIds = batches.map((b) => b.id);
    const [enrollCounts, subjectCounts] = await Promise.all([
      this.enrollmentRepository
        .createQueryBuilder('e')
        .select('e.batchId', 'batchId')
        .addSelect('COUNT(e.id)', 'cnt')
        .where('e.universityId = :universityId', { universityId })
        .andWhere('e.batchId IN (:...batchIds)', { batchIds })
        .andWhere('e.isDeleted = :isDeleted', { isDeleted: false })
        .groupBy('e.batchId')
        .getRawMany<{ batchId: string; cnt: string }>(),
      this.subjectRepository
        .createQueryBuilder('s')
        .select('s.batchId', 'batchId')
        .addSelect('COUNT(s.id)', 'cnt')
        .where('s.universityId = :universityId', { universityId })
        .andWhere('s.batchId IN (:...batchIds)', { batchIds })
        .andWhere('s.isDeleted = :isDeleted', { isDeleted: false })
        .groupBy('s.batchId')
        .getRawMany<{ batchId: string; cnt: string }>(),
    ]);

    const enrollMap = new Map(
      enrollCounts.map((r) => [Number(r.batchId), Number(r.cnt)]),
    );
    const subjMap = new Map(
      subjectCounts.map((r) => [Number(r.batchId), Number(r.cnt)]),
    );

    return batches.map((b) => ({
      id: b.id,
      universityId: b.universityId,
      departmentId: b.departmentId,
      department: b.department
        ? { id: b.department.id, code: b.department.code, name: b.department.name }
        : null,
      instituteId: b.instituteId ?? null,
      institute: b.institute
        ? { id: b.institute.id, code: b.institute.code, name: b.institute.name }
        : null,
      code: b.code,
      name: b.name,
      programName: b.programName ?? null,
      batchYear: b.batchYear ?? null,
      semester: b.semester ?? null,
      division: b.division ?? null,
      academicYear: b.academicYear ?? null,
      isActive: Boolean(b.isActive),
      studentsCount: enrollMap.get(b.id) ?? 0,
      subjectsCount: subjMap.get(b.id) ?? 0,
      createdAt: b.createdAt,
    }));
  }

  async createBatch(universityId: number, dto: CreateAcademicBatchDto) {
    const dept = await this.resolveDepartmentInTenant(
      universityId,
      dto.departmentId,
    );
    const inst = dto.instituteId
      ? await this.resolveDepartmentInTenant(universityId, dto.instituteId)
      : dept.parentId
        ? await this.departmentRepository.findOne({
            where: { id: dept.parentId, universityId },
          })
        : null;

    const code = dto.code.trim().toUpperCase();
    const dup = await this.batchRepository.findOne({
      where: { universityId, code, isDeleted: false },
    });
    if (dup) {
      throw new ConflictException(`Batch code '${code}' already exists`);
    }

    const saved = await this.batchRepository.save(
      this.batchRepository.create({
        universityId,
        departmentId: dept.id,
        instituteId: inst?.id ?? null,
        code,
        name: dto.name.trim(),
        programName: dto.programName ?? null,
        batchYear: dto.batchYear ?? null,
        semester: dto.semester ?? null,
        division: dto.division ?? null,
        academicYear: dto.academicYear ?? null,
        isActive: dto.isActive ?? true,
        isDeleted: false,
      }),
    );

    const list = await this.listBatches(universityId);
    return list.find((b) => b.id === saved.id) ?? saved;
  }

  async updateBatch(
    universityId: number,
    id: number,
    dto: UpdateAcademicBatchDto,
  ) {
    const batch = await this.resolveBatchInTenant(universityId, id);

    if (dto.departmentId !== undefined) {
      const dept = await this.resolveDepartmentInTenant(
        universityId,
        dto.departmentId,
      );
      batch.departmentId = dept.id;
    }
    if (dto.instituteId !== undefined) {
      if (dto.instituteId === null) {
        batch.instituteId = null;
      } else {
        const inst = await this.resolveDepartmentInTenant(
          universityId,
          dto.instituteId,
        );
        batch.instituteId = inst.id;
      }
    }
    if (dto.code !== undefined) {
      const nextCode = dto.code.trim().toUpperCase();
      if (nextCode !== batch.code) {
        const dup = await this.batchRepository.findOne({
          where: { universityId, code: nextCode, isDeleted: false },
        });
        if (dup && dup.id !== batch.id) {
          throw new ConflictException(`Batch code '${nextCode}' already exists`);
        }
        batch.code = nextCode;
      }
    }
    if (dto.name !== undefined) batch.name = dto.name.trim();
    if (dto.programName !== undefined) batch.programName = dto.programName;
    if (dto.batchYear !== undefined) batch.batchYear = dto.batchYear;
    if (dto.semester !== undefined) batch.semester = dto.semester;
    if (dto.division !== undefined) batch.division = dto.division;
    if (dto.academicYear !== undefined) batch.academicYear = dto.academicYear;
    if (dto.isActive !== undefined) batch.isActive = dto.isActive;

    await this.batchRepository.save(batch);
    const list = await this.listBatches(universityId);
    return list.find((b) => b.id === batch.id) ?? batch;
  }

  async deleteBatch(universityId: number, id: number): Promise<{ ok: true }> {
    const batch = await this.resolveBatchInTenant(universityId, id);
    batch.isDeleted = true;
    batch.deletedAt = new Date();
    await this.batchRepository.save(batch);
    return { ok: true };
  }

  async listEnrollments(universityId: number, batchId?: number) {
    const qb = this.enrollmentRepository
      .createQueryBuilder('e')
      .innerJoinAndSelect('e.batch', 'batch')
      .innerJoinAndSelect('e.studentUser', 'stu')
      .leftJoinAndSelect('e.mentorUser', 'mentor')
      .where('e.universityId = :universityId', { universityId })
      .andWhere('e.isDeleted = :isDeleted', { isDeleted: false })
      .andWhere('batch.isDeleted = :batchDeleted', { batchDeleted: false })
      .orderBy('e.enrollmentNo', 'ASC')
      .addOrderBy('stu.fullName', 'ASC');

    if (batchId) {
      qb.andWhere('e.batchId = :batchId', { batchId });
    }

    const rows = await qb.getMany();
    return rows.map((e) => ({
      id: e.id,
      universityId: e.universityId,
      batchId: e.batchId,
      batch: { id: e.batch.id, code: e.batch.code, name: e.batch.name },
      studentUserId: e.studentUserId,
      student: {
        id: e.studentUser.id,
        fullName: e.studentUser.fullName,
        email: e.studentUser.email,
        enrollmentNo: e.studentUser.enrollmentNo ?? e.enrollmentNo,
        semester: e.studentUser.semester ?? null,
        isActive: Boolean(e.studentUser.isActive),
      },
      mentorUserId: e.mentorUserId ?? null,
      mentorUser: e.mentorUser
        ? {
            id: e.mentorUser.id,
            fullName: e.mentorUser.fullName,
            email: e.mentorUser.email,
          }
        : null,
      enrollmentNo: e.enrollmentNo,
      rollNo: e.rollNo ?? null,
      status: e.status,
      createdAt: e.createdAt,
    }));
  }

  async enrollStudents(universityId: number, dto: EnrollStudentsDto) {
    const batch = await this.resolveBatchInTenant(universityId, dto.batchId);
    const mentor = dto.mentorUserId
      ? await this.resolveStaffUserInTenant(universityId, dto.mentorUserId)
      : null;
    const uniqueIds = Array.from(new Set(dto.studentUserIds));

    const students = await this.userRepository
      .createQueryBuilder('u')
      .innerJoinAndSelect('u.role', 'role')
      .where('u.universityId = :universityId', { universityId })
      .andWhere('u.id IN (:...ids)', { ids: uniqueIds })
      .andWhere('role.code = :studentRole', { studentRole: RoleCode.STUDENT })
      .getMany();

    if (students.length === 0) {
      throw new BadRequestException('No matching active student accounts found');
    }

    let enrolledCount = 0;
    let skippedCount = 0;
    const explicitEnrollmentNo =
      uniqueIds.length === 1 && dto.enrollmentNo?.trim()
        ? dto.enrollmentNo.trim().toUpperCase()
        : null;

    for (const stu of students) {
      const existing = await this.enrollmentRepository.findOne({
        where: {
          universityId,
          batchId: batch.id,
          studentUserId: stu.id,
        },
        withDeleted: true,
      });

      const enrollmentNo =
        explicitEnrollmentNo ||
        stu.enrollmentNo?.trim().toUpperCase() ||
        `STU-${stu.id}`;

      if (existing) {
        if (!existing.isDeleted && existing.deletedAt === null) {
          skippedCount += 1;
          continue;
        }
        existing.isDeleted = false;
        existing.deletedAt = null;
        existing.status = StudentEnrollmentStatus.ACTIVE;
        existing.enrollmentNo = enrollmentNo;
        if (dto.mentorUserId !== undefined) {
          existing.mentorUserId = mentor?.id ?? null;
        }
        await this.enrollmentRepository.save(existing);
        enrolledCount += 1;
        continue;
      }

      await this.enrollmentRepository.save(
        this.enrollmentRepository.create({
          universityId,
          batchId: batch.id,
          studentUserId: stu.id,
          mentorUserId: mentor?.id ?? stu.counselorId ?? null,
          enrollmentNo,
          status: StudentEnrollmentStatus.ACTIVE,
          isDeleted: false,
        }),
      );
      enrolledCount += 1;
    }

    return {
      ok: true,
      batchId: batch.id,
      enrolledCount,
      skippedCount,
    };
  }

  async updateEnrollment(
    universityId: number,
    id: number,
    dto: UpdateEnrollmentDto,
  ) {
    const row = await this.enrollmentRepository.findOne({
      where: { id, universityId, isDeleted: false },
    });
    if (!row) {
      throw new NotFoundException(`Enrollment #${id} not found`);
    }
    if (dto.mentorUserId !== undefined) {
      if (dto.mentorUserId === null) {
        row.mentorUserId = null;
      } else {
        const mentor = await this.resolveStaffUserInTenant(
          universityId,
          dto.mentorUserId,
        );
        row.mentorUserId = mentor.id;
      }
    }
    if (dto.enrollmentNo !== undefined && dto.enrollmentNo?.trim()) {
      row.enrollmentNo = dto.enrollmentNo.trim().toUpperCase();
    }
    await this.enrollmentRepository.save(row);
    const all = await this.listEnrollments(universityId, row.batchId);
    return all.find((r) => r.id === row.id) ?? row;
  }

  async deleteEnrollment(
    universityId: number,
    id: number,
  ): Promise<{ ok: true }> {
    const row = await this.enrollmentRepository.findOne({
      where: { id, universityId, isDeleted: false },
    });
    if (!row) {
      throw new NotFoundException(`Enrollment #${id} not found`);
    }
    row.isDeleted = true;
    row.deletedAt = new Date();
    await this.enrollmentRepository.save(row);
    return { ok: true };
  }

  async listSubjects(
    universityId: number,
    filters?: { batchId?: number; facultyUserId?: number; search?: string },
  ) {
    const qb = this.subjectRepository
      .createQueryBuilder('s')
      .innerJoinAndSelect('s.batch', 'batch')
      .leftJoinAndSelect('s.department', 'dept')
      .leftJoinAndSelect('s.facultyUser', 'faculty')
      .where('s.universityId = :universityId', { universityId })
      .andWhere('s.isDeleted = :isDeleted', { isDeleted: false })
      .andWhere('batch.isDeleted = :batchDeleted', { batchDeleted: false })
      .orderBy('s.name', 'ASC');

    if (filters?.batchId) {
      qb.andWhere('s.batchId = :batchId', { batchId: filters.batchId });
    }
    if (filters?.facultyUserId) {
      qb.andWhere('s.facultyUserId = :facultyUserId', {
        facultyUserId: filters.facultyUserId,
      });
    }
    if (filters?.search?.trim()) {
      const needle = `%${filters.search.trim().toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(s.name) LIKE :needle OR LOWER(s.code) LIKE :needle OR LOWER(batch.name) LIKE :needle)',
        { needle },
      );
    }

    const rows = await qb.getMany();
    return rows.map((s) => ({
      id: s.id,
      universityId: s.universityId,
      batchId: s.batchId,
      batch: {
        id: s.batch.id,
        code: s.batch.code,
        name: s.batch.name,
        semester: s.batch.semester ?? null,
        division: s.batch.division ?? null,
      },
      departmentId: s.departmentId ?? null,
      department: s.department
        ? { id: s.department.id, code: s.department.code, name: s.department.name }
        : null,
      facultyUserId: s.facultyUserId ?? null,
      facultyUser: s.facultyUser
        ? {
            id: s.facultyUser.id,
            fullName: s.facultyUser.fullName,
            email: s.facultyUser.email,
          }
        : null,
      code: s.code,
      name: s.name,
      subjectType: s.subjectType,
      credits: Number(s.credits ?? 4),
      semester: s.semester ?? s.batch.semester ?? null,
      isActive: Boolean(s.isActive),
      createdAt: s.createdAt,
    }));
  }

  async createSubject(universityId: number, dto: CreateAcademicSubjectDto) {
    const batch = await this.resolveBatchInTenant(universityId, dto.batchId);
    const faculty = dto.facultyUserId
      ? await this.resolveStaffUserInTenant(universityId, dto.facultyUserId)
      : null;

    const code = dto.code.trim().toUpperCase();
    const dup = await this.subjectRepository.findOne({
      where: { universityId, batchId: batch.id, code, isDeleted: false },
    });
    if (dup) {
      throw new ConflictException(
        `Subject '${code}' already exists in batch '${batch.code}'`,
      );
    }

    const saved = await this.subjectRepository.save(
      this.subjectRepository.create({
        universityId,
        batchId: batch.id,
        departmentId: dto.departmentId ?? batch.departmentId,
        facultyUserId: faculty?.id ?? null,
        code,
        name: dto.name.trim(),
        subjectType: dto.subjectType ?? AcademicSubjectType.THEORY,
        credits: Number(dto.credits ?? 4).toFixed(1),
        semester: dto.semester ?? batch.semester ?? null,
        isActive: dto.isActive ?? true,
        isDeleted: false,
      }),
    );

    const list = await this.listSubjects(universityId, { batchId: batch.id });
    return list.find((s) => s.id === saved.id) ?? saved;
  }

  async updateSubject(
    universityId: number,
    id: number,
    dto: UpdateAcademicSubjectDto,
  ) {
    const subject = await this.resolveSubjectInTenant(universityId, id);

    if (dto.batchId !== undefined) {
      const batch = await this.resolveBatchInTenant(universityId, dto.batchId);
      subject.batchId = batch.id;
    }
    if (dto.departmentId !== undefined) {
      if (dto.departmentId === null) {
        subject.departmentId = null;
      } else {
        const dept = await this.resolveDepartmentInTenant(
          universityId,
          dto.departmentId,
        );
        subject.departmentId = dept.id;
      }
    }
    if (dto.facultyUserId !== undefined) {
      if (dto.facultyUserId === null) {
        subject.facultyUserId = null;
      } else {
        const faculty = await this.resolveStaffUserInTenant(
          universityId,
          dto.facultyUserId,
        );
        subject.facultyUserId = faculty.id;
      }
    }
    if (dto.code !== undefined) {
      const nextCode = dto.code.trim().toUpperCase();
      if (nextCode !== subject.code) {
        const dup = await this.subjectRepository.findOne({
          where: {
            universityId,
            batchId: subject.batchId,
            code: nextCode,
            isDeleted: false,
          },
        });
        if (dup && dup.id !== subject.id) {
          throw new ConflictException(
            `Subject '${nextCode}' already exists in this batch`,
          );
        }
        subject.code = nextCode;
      }
    }
    if (dto.name !== undefined) subject.name = dto.name.trim();
    if (dto.subjectType !== undefined) subject.subjectType = dto.subjectType;
    if (dto.credits !== undefined) {
      subject.credits = Number(dto.credits).toFixed(1);
    }
    if (dto.semester !== undefined) subject.semester = dto.semester;
    if (dto.isActive !== undefined) subject.isActive = dto.isActive;

    await this.subjectRepository.save(subject);
    const list = await this.listSubjects(universityId);
    return list.find((s) => s.id === subject.id) ?? subject;
  }

  async deleteSubject(universityId: number, id: number): Promise<{ ok: true }> {
    const subject = await this.resolveSubjectInTenant(universityId, id);
    subject.isDeleted = true;
    subject.deletedAt = new Date();
    await this.subjectRepository.save(subject);
    return { ok: true };
  }

  private parseMinutes(hhmm: string): number {
    const [hh, mm] = hhmm.split(':').map((p) => Number(p));
    return (hh || 0) * 60 + (mm || 0);
  }

  private timesOverlap(s1: string, e1: string, s2: string, e2: string): boolean {
    const a1 = this.parseMinutes(s1);
    const b1 = this.parseMinutes(e1);
    const a2 = this.parseMinutes(s2);
    const b2 = this.parseMinutes(e2);
    return a1 < b2 && a2 < b1;
  }

  private normalizeRoomCode(room?: string | null): string | null {
    const trimmed = room?.trim();
    return trimmed ? trimmed.toUpperCase() : null;
  }

  private getWeekdayFromDate(ymd: string): AcademicDayOfWeek | 'SUNDAY' {
    const dt = new Date(`${ymd}T12:00:00Z`);
    const dayIdx = dt.getUTCDay();
    const map: Record<number, AcademicDayOfWeek | 'SUNDAY'> = {
      0: 'SUNDAY',
      1: AcademicDayOfWeek.MONDAY,
      2: AcademicDayOfWeek.TUESDAY,
      3: AcademicDayOfWeek.WEDNESDAY,
      4: AcademicDayOfWeek.THURSDAY,
      5: AcademicDayOfWeek.FRIDAY,
      6: AcademicDayOfWeek.SATURDAY,
    };
    return map[dayIdx] ?? 'SUNDAY';
  }

  private async detectTimetableClashes(
    universityId: number,
    candidate: {
      excludeSlotId?: number;
      batchId: number;
      dayOfWeek: AcademicDayOfWeek;
      startTime: string;
      endTime: string;
      facultyUserId: number | null;
      roomCode: string | null;
    },
  ): Promise<void> {
    const daySlots = await this.timetableRepository.find({
      where: {
        universityId,
        dayOfWeek: candidate.dayOfWeek,
        isDeleted: false,
        isActive: true,
      },
      relations: { batch: true, subject: true, facultyUser: true },
    });

    const normRoom = this.normalizeRoomCode(candidate.roomCode);

    for (const existing of daySlots) {
      if (candidate.excludeSlotId && existing.id === candidate.excludeSlotId) {
        continue;
      }
      if (existing.batch?.isDeleted || existing.subject?.isDeleted) {
        continue;
      }
      if (
        !this.timesOverlap(
          candidate.startTime,
          candidate.endTime,
          existing.startTime,
          existing.endTime,
        )
      ) {
        continue;
      }

      if (existing.batchId === candidate.batchId) {
        throw new ConflictException(
          `Batch clash: ${existing.batch?.code ?? 'Batch'} already has ${existing.subject?.code ?? 'a class'} (${existing.startTime}–${existing.endTime}) on ${candidate.dayOfWeek}`,
        );
      }

      const existingFacultyId =
        existing.facultyUserId ?? existing.subject?.facultyUserId ?? null;
      if (
        candidate.facultyUserId &&
        existingFacultyId &&
        candidate.facultyUserId === existingFacultyId
      ) {
        throw new ConflictException(
          `Faculty clash: ${existing.facultyUser?.fullName ?? 'Assigned faculty'} is already scheduled for ${existing.batch?.code ?? 'another batch'} (${existing.subject?.code ?? ''}, ${existing.startTime}–${existing.endTime}) on ${candidate.dayOfWeek}`,
        );
      }

      const existingRoom = this.normalizeRoomCode(
        existing.roomCode ?? existing.roomNo,
      );
      if (normRoom && existingRoom && normRoom === existingRoom) {
        throw new ConflictException(
          `Room clash: Room ${normRoom} is already occupied by ${existing.batch?.code ?? 'another batch'} (${existing.subject?.code ?? ''}, ${existing.startTime}–${existing.endTime}) on ${candidate.dayOfWeek}`,
        );
      }
    }
  }

  private async evaluateFacultyWorkload(
    universityId: number,
    facultyUserId: number,
    dayOfWeek?: AcademicDayOfWeek,
  ): Promise<{
    facultyUserId: number;
    facultyName: string;
    weeklyHours: number;
    maxWeeklyHours: number;
    dailyHours: number;
    maxDailyHours: number;
    exceedsLimit: boolean;
    warning: string | null;
  }> {
    const [faculty, slots, rules] = await Promise.all([
      this.userRepository.findOne({
        where: { id: facultyUserId, universityId },
        relations: { role: true },
      }),
      this.timetableRepository.find({
        where: {
          universityId,
          facultyUserId,
          isDeleted: false,
          isActive: true,
        },
      }),
      this.workloadRuleRepository.find({
        where: { universityId, isDeleted: false, isActive: true },
      }),
    ]);

    const roleCode = faculty?.role?.code ?? null;
    const matchedRule =
      rules.find((r) => r.facultyUserId === facultyUserId) ??
      rules.find((r) => !r.facultyUserId && r.roleCode === roleCode) ??
      rules.find((r) => !r.facultyUserId && !r.roleCode);

    const maxWeeklyHours = Number(matchedRule?.maxWeeklyHours ?? 18);
    const maxDailyHours = Number(matchedRule?.maxDailyHours ?? 6);

    let totalMinutes = 0;
    let dayMinutes = 0;
    for (const slot of slots) {
      const dur = Math.max(
        0,
        this.parseMinutes(slot.endTime) - this.parseMinutes(slot.startTime),
      );
      totalMinutes += dur;
      if (dayOfWeek && slot.dayOfWeek === dayOfWeek) {
        dayMinutes += dur;
      }
    }

    const weeklyHours = Math.round((totalMinutes / 60) * 100) / 100;
    const dailyHours = Math.round((dayMinutes / 60) * 100) / 100;
    const exceedsWeekly = weeklyHours > maxWeeklyHours;
    const exceedsDaily = Boolean(dayOfWeek) && dailyHours > maxDailyHours;
    const facultyName = faculty?.fullName ?? `Faculty #${facultyUserId}`;

    let warning: string | null = null;
    if (exceedsWeekly && exceedsDaily) {
      warning = `Workload limit warning: ${facultyName} is scheduled for ${weeklyHours}h/week (limit ${maxWeeklyHours}h) and ${dailyHours}h on ${dayOfWeek} (limit ${maxDailyHours}h).`;
    } else if (exceedsWeekly) {
      warning = `Workload limit warning: ${facultyName} is scheduled for ${weeklyHours}h/week (weekly limit ${maxWeeklyHours}h).`;
    } else if (exceedsDaily) {
      warning = `Workload limit warning: ${facultyName} has ${dailyHours}h on ${dayOfWeek} (daily limit ${maxDailyHours}h).`;
    }

    return {
      facultyUserId,
      facultyName,
      weeklyHours,
      maxWeeklyHours,
      dailyHours,
      maxDailyHours,
      exceedsLimit: exceedsWeekly || exceedsDaily,
      warning,
    };
  }

  private async notifyTimetableUpdatedForBatch(
    universityId: number,
    batchId: number,
    batchCode: string,
    batchName: string,
    version: number,
  ): Promise<number> {
    const [enrollments, batchSlots] = await Promise.all([
      this.enrollmentRepository.find({
        where: { universityId, batchId, isDeleted: false },
      }),
      this.timetableRepository.find({
        where: {
          universityId,
          batchId,
          isDeleted: false,
          isActive: true,
          status: TimetableStatus.PUBLISHED,
        },
      }),
    ]);

    const studentIds = enrollments.map((e) => e.studentUserId);
    const facultyIds = batchSlots
      .map((s) => s.facultyUserId)
      .filter((id): id is number => Boolean(id));

    await Promise.all([
      this.notificationsService.notifyUsers({
        universityId,
        userIds: studentIds,
        type: 'TIMETABLE_UPDATED',
        title: `Timetable Updated (${batchCode} v${version})`,
        message: `Published weekly timetable v${version} is now live for ${batchName}. Check your updated class schedule.`,
        targetUrl: '/student/academic/timetable',
      }),
      this.notificationsService.notifyUsers({
        universityId,
        userIds: facultyIds,
        type: 'TIMETABLE_UPDATED',
        title: `Timetable Updated (${batchCode} v${version})`,
        message: `Published timetable v${version} for ${batchName} includes your scheduled sessions.`,
        targetUrl: '/faculty/academic/attendance',
      }),
    ]);

    return studentIds.length;
  }

  async listTimetable(
    universityId: number,
    filters?: { batchId?: number; dayOfWeek?: AcademicDayOfWeek },
  ) {
    const qb = this.timetableRepository
      .createQueryBuilder('tt')
      .innerJoinAndSelect('tt.batch', 'batch')
      .innerJoinAndSelect('tt.subject', 'subject')
      .leftJoinAndSelect('tt.facultyUser', 'faculty')
      .where('tt.universityId = :universityId', { universityId })
      .andWhere('tt.isDeleted = :isDeleted', { isDeleted: false })
      .andWhere('batch.isDeleted = :batchDeleted', { batchDeleted: false })
      .andWhere('subject.isDeleted = :subjDeleted', { subjDeleted: false })
      .orderBy('tt.startTime', 'ASC');

    if (filters?.batchId) {
      qb.andWhere('tt.batchId = :batchId', { batchId: filters.batchId });
    }
    if (filters?.dayOfWeek) {
      qb.andWhere('tt.dayOfWeek = :dayOfWeek', {
        dayOfWeek: filters.dayOfWeek,
      });
    }

    const rows = await qb.getMany();
    rows.sort(
      (a, b) =>
        (DAY_ORDER[a.dayOfWeek] ?? 99) - (DAY_ORDER[b.dayOfWeek] ?? 99) ||
        a.startTime.localeCompare(b.startTime),
    );

    return rows.map((t) => ({
      id: t.id,
      universityId: t.universityId,
      batchId: t.batchId,
      batch: { id: t.batch.id, code: t.batch.code, name: t.batch.name },
      subjectId: t.subjectId,
      subject: {
        id: t.subject.id,
        code: t.subject.code,
        name: t.subject.name,
        subjectType: t.subject.subjectType,
      },
      facultyUserId: t.facultyUserId ?? t.subject.facultyUserId ?? null,
      facultyUser: t.facultyUser
        ? {
            id: t.facultyUser.id,
            fullName: t.facultyUser.fullName,
            email: t.facultyUser.email,
          }
        : null,
      dayOfWeek: t.dayOfWeek,
      startTime: t.startTime,
      endTime: t.endTime,
      roomNo: t.roomCode ?? t.roomNo ?? null,
      roomCode: t.roomCode ?? t.roomNo ?? null,
      sessionType: t.slotType ?? t.sessionType,
      slotType: t.slotType ?? t.sessionType,
      version: Number(t.version ?? 1),
      status: t.status ?? TimetableStatus.PUBLISHED,
      isActive: Boolean(t.isActive),
    }));
  }

  async createTimetableSlot(universityId: number, dto: CreateTimetableSlotDto) {
    if (dto.startTime >= dto.endTime) {
      throw new BadRequestException('End time must be after start time');
    }
    const [batch, subject] = await Promise.all([
      this.resolveBatchInTenant(universityId, dto.batchId),
      this.resolveSubjectInTenant(universityId, dto.subjectId),
    ]);
    if (subject.batchId !== batch.id) {
      throw new BadRequestException(
        'Selected subject does not belong to the selected batch',
      );
    }

    const facultyId = dto.facultyUserId ?? subject.facultyUserId ?? null;
    if (facultyId) {
      await this.resolveStaffUserInTenant(universityId, facultyId);
    }

    const roomCode = this.normalizeRoomCode(dto.roomCode ?? dto.roomNo);
    const slotType =
      dto.slotType ?? dto.sessionType ?? AcademicSessionType.LECTURE;
    const status = dto.status ?? TimetableStatus.DRAFT;

    await this.detectTimetableClashes(universityId, {
      batchId: batch.id,
      dayOfWeek: dto.dayOfWeek,
      startTime: dto.startTime,
      endTime: dto.endTime,
      facultyUserId: facultyId,
      roomCode,
    });

    const maxVerRow = await this.timetableRepository
      .createQueryBuilder('tt')
      .select('COALESCE(MAX(tt.version), 0)', 'maxVer')
      .where('tt.universityId = :universityId', { universityId })
      .andWhere('tt.batchId = :batchId', { batchId: batch.id })
      .andWhere('tt.isDeleted = :isDeleted', { isDeleted: false })
      .getRawOne<{ maxVer: string }>();

    const currentMaxVer = Number(maxVerRow?.maxVer ?? 0);
    const version =
      status === TimetableStatus.PUBLISHED
        ? Math.max(1, currentMaxVer)
        : Math.max(1, currentMaxVer);

    const saved = await this.timetableRepository.save(
      this.timetableRepository.create({
        universityId,
        batchId: batch.id,
        subjectId: subject.id,
        facultyUserId: facultyId,
        dayOfWeek: dto.dayOfWeek,
        startTime: dto.startTime,
        endTime: dto.endTime,
        roomNo: roomCode,
        roomCode,
        sessionType: slotType,
        slotType,
        version,
        status,
        isActive: true,
        isDeleted: false,
      }),
    );

    const workload = facultyId
      ? await this.evaluateFacultyWorkload(universityId, facultyId, dto.dayOfWeek)
      : null;

    if (status === TimetableStatus.PUBLISHED) {
      await this.notifyTimetableUpdatedForBatch(
        universityId,
        batch.id,
        batch.code,
        batch.name,
        version,
      );
    }

    const list = await this.listTimetable(universityId, { batchId: batch.id });
    const row = list.find((item) => item.id === saved.id) ?? saved;
    return {
      ...row,
      workloadWarning: workload?.warning ?? null,
      facultyWorkload: workload,
    };
  }

  async updateTimetableSlot(
    universityId: number,
    id: number,
    dto: UpdateTimetableSlotDto,
  ) {
    const slot = await this.timetableRepository.findOne({
      where: { id, universityId, isDeleted: false },
      relations: { batch: true },
    });
    if (!slot) {
      throw new NotFoundException(`Timetable slot #${id} not found`);
    }

    if (dto.subjectId !== undefined) {
      const subject = await this.resolveSubjectInTenant(
        universityId,
        dto.subjectId,
      );
      if (subject.batchId !== slot.batchId) {
        throw new BadRequestException(
          'Selected subject does not belong to this batch',
        );
      }
      slot.subjectId = subject.id;
    }
    if (dto.facultyUserId !== undefined) {
      if (dto.facultyUserId === null) {
        slot.facultyUserId = null;
      } else {
        await this.resolveStaffUserInTenant(universityId, dto.facultyUserId);
        slot.facultyUserId = dto.facultyUserId;
      }
    }
    if (dto.dayOfWeek !== undefined) slot.dayOfWeek = dto.dayOfWeek;
    if (dto.startTime !== undefined) slot.startTime = dto.startTime;
    if (dto.endTime !== undefined) slot.endTime = dto.endTime;
    if (slot.startTime >= slot.endTime) {
      throw new BadRequestException('End time must be after start time');
    }
    if (dto.roomCode !== undefined || dto.roomNo !== undefined) {
      const roomCode = this.normalizeRoomCode(dto.roomCode ?? dto.roomNo);
      slot.roomCode = roomCode;
      slot.roomNo = roomCode;
    }
    if (dto.slotType !== undefined || dto.sessionType !== undefined) {
      const slotType = (dto.slotType ?? dto.sessionType)!;
      slot.slotType = slotType;
      slot.sessionType = slotType;
    }
    if (dto.status !== undefined) slot.status = dto.status;
    if (dto.isActive !== undefined) slot.isActive = dto.isActive;

    if (slot.isActive) {
      await this.detectTimetableClashes(universityId, {
        excludeSlotId: slot.id,
        batchId: slot.batchId,
        dayOfWeek: slot.dayOfWeek,
        startTime: slot.startTime,
        endTime: slot.endTime,
        facultyUserId: slot.facultyUserId,
        roomCode: slot.roomCode ?? slot.roomNo,
      });
    }

    await this.timetableRepository.save(slot);
    const workload = slot.facultyUserId
      ? await this.evaluateFacultyWorkload(
          universityId,
          slot.facultyUserId,
          slot.dayOfWeek,
        )
      : null;

    if (slot.status === TimetableStatus.PUBLISHED) {
      await this.notifyTimetableUpdatedForBatch(
        universityId,
        slot.batchId,
        slot.batch?.code ?? `BATCH-${slot.batchId}`,
        slot.batch?.name ?? 'Batch',
        Number(slot.version ?? 1),
      );
    }

    const list = await this.listTimetable(universityId, {
      batchId: slot.batchId,
    });
    const row = list.find((item) => item.id === slot.id) ?? slot;
    return {
      ...row,
      workloadWarning: workload?.warning ?? null,
      facultyWorkload: workload,
    };
  }

  async publishBatchTimetable(universityId: number, dto: PublishTimetableDto) {
    const batch = await this.resolveBatchInTenant(universityId, dto.batchId);
    const slots = await this.timetableRepository.find({
      where: {
        universityId,
        batchId: batch.id,
        isDeleted: false,
        isActive: true,
      },
    });
    if (slots.length === 0) {
      throw new BadRequestException(
        `No active timetable slots found for batch ${batch.code}`,
      );
    }

    for (const slot of slots) {
      await this.detectTimetableClashes(universityId, {
        excludeSlotId: slot.id,
        batchId: slot.batchId,
        dayOfWeek: slot.dayOfWeek,
        startTime: slot.startTime,
        endTime: slot.endTime,
        facultyUserId: slot.facultyUserId,
        roomCode: slot.roomCode ?? slot.roomNo,
      });
    }

    const maxPublishedVer = slots
      .filter((s) => s.status === TimetableStatus.PUBLISHED)
      .reduce((acc, s) => Math.max(acc, Number(s.version ?? 0)), 0);
    const nextVersion = maxPublishedVer + 1;

    await this.timetableRepository.update(
      { universityId, batchId: batch.id, isDeleted: false, isActive: true },
      { status: TimetableStatus.PUBLISHED, version: nextVersion },
    );

    const uniqueFacultyIds = Array.from(
      new Set(
        slots
          .map((s) => s.facultyUserId)
          .filter((id): id is number => Boolean(id)),
      ),
    );
    const workloadChecks = await Promise.all(
      uniqueFacultyIds.map((fid) =>
        this.evaluateFacultyWorkload(universityId, fid),
      ),
    );
    const workloadWarnings = workloadChecks
      .map((w) => w.warning)
      .filter((w): w is string => Boolean(w));

    const notifiedStudentsCount = await this.notifyTimetableUpdatedForBatch(
      universityId,
      batch.id,
      batch.code,
      batch.name,
      nextVersion,
    );

    return {
      ok: true,
      batchId: batch.id,
      batchCode: batch.code,
      version: nextVersion,
      publishedCount: slots.length,
      notifiedStudentsCount,
      workloadWarnings,
    };
  }

  async deleteTimetableSlot(
    universityId: number,
    id: number,
  ): Promise<{ ok: true }> {
    const slot = await this.timetableRepository.findOne({
      where: { id, universityId, isDeleted: false },
    });
    if (!slot) {
      throw new NotFoundException(`Timetable slot #${id} not found`);
    }
    slot.isDeleted = true;
    slot.deletedAt = new Date();
    await this.timetableRepository.save(slot);
    return { ok: true };
  }

  // ==================== ADMIN GOVERNANCE (CALENDAR, BOS, WORKLOAD, AUDITS) ====================

  async listCalendarEvents(universityId: number) {
    const rows = await this.calendarRepository.find({
      where: { universityId, isDeleted: false },
      relations: { department: true },
      order: { startDate: 'ASC', id: 'ASC' },
    });
    return rows.map((ev) => ({
      id: ev.id,
      universityId: ev.universityId,
      departmentId: ev.departmentId ?? null,
      department: ev.department
        ? { id: ev.department.id, code: ev.department.code, name: ev.department.name }
        : null,
      title: ev.title,
      eventType: ev.eventType,
      startDate: String(ev.startDate).slice(0, 10),
      endDate: String(ev.endDate).slice(0, 10),
      blocksAttendance: Boolean(ev.blocksAttendance),
      description: ev.description ?? null,
    }));
  }

  async createCalendarEvent(universityId: number, dto: CreateCalendarEventDto) {
    if (dto.startDate > dto.endDate) {
      throw new BadRequestException('endDate must be on or after startDate');
    }
    if (dto.departmentId) {
      await this.resolveDepartmentInTenant(universityId, dto.departmentId);
    }
    const defaultBlocks =
      dto.eventType === AcademicCalendarEventType.HOLIDAY ||
      dto.eventType === AcademicCalendarEventType.EXAM ||
      dto.eventType === AcademicCalendarEventType.VACATION;

    const saved = await this.calendarRepository.save(
      this.calendarRepository.create({
        universityId,
        departmentId: dto.departmentId ?? null,
        title: dto.title.trim(),
        eventType: dto.eventType,
        startDate: dto.startDate,
        endDate: dto.endDate,
        blocksAttendance: dto.blocksAttendance ?? defaultBlocks,
        description: dto.description ?? null,
        isDeleted: false,
      }),
    );
    const list = await this.listCalendarEvents(universityId);
    return list.find((e) => e.id === saved.id) ?? saved;
  }

  async deleteCalendarEvent(
    universityId: number,
    id: number,
  ): Promise<{ ok: true }> {
    const row = await this.calendarRepository.findOne({
      where: { id, universityId, isDeleted: false },
    });
    if (!row) {
      throw new NotFoundException(`Calendar event #${id} not found`);
    }
    row.isDeleted = true;
    row.deletedAt = new Date();
    await this.calendarRepository.save(row);
    return { ok: true };
  }

  async listBosSyllabi(universityId: number, subjectId?: number) {
    const qb = this.bosRepository
      .createQueryBuilder('bos')
      .innerJoinAndSelect('bos.subject', 'subj')
      .leftJoinAndSelect('bos.department', 'dept')
      .where('bos.universityId = :universityId', { universityId })
      .andWhere('bos.isDeleted = :isDeleted', { isDeleted: false })
      .andWhere('subj.isDeleted = :subjDeleted', { subjDeleted: false })
      .orderBy('bos.createdAt', 'DESC');

    if (subjectId) {
      qb.andWhere('bos.subjectId = :subjectId', { subjectId });
    }
    const rows = await qb.getMany();
    return rows.map((b) => ({
      id: b.id,
      subjectId: b.subjectId,
      subject: { id: b.subject.id, code: b.subject.code, name: b.subject.name },
      departmentId: b.departmentId ?? null,
      departmentName: b.department?.name ?? null,
      versionCode: b.versionCode,
      effectiveAcademicYear: b.effectiveAcademicYear,
      syllabusSummary: b.syllabusSummary ?? null,
      documentUrl: b.documentUrl ?? null,
      approvedDate: b.approvedDate ? String(b.approvedDate).slice(0, 10) : null,
      approvedByName: b.approvedByName ?? null,
      status: b.status,
      createdAt: b.createdAt,
    }));
  }

  async createBosSyllabus(universityId: number, dto: CreateBosSyllabusDto) {
    const subject = await this.resolveSubjectInTenant(universityId, dto.subjectId);
    const saved = await this.bosRepository.save(
      this.bosRepository.create({
        universityId,
        subjectId: subject.id,
        departmentId: dto.departmentId ?? subject.departmentId ?? null,
        versionCode: dto.versionCode.trim(),
        effectiveAcademicYear: dto.effectiveAcademicYear.trim(),
        syllabusSummary: dto.syllabusSummary ?? null,
        documentUrl: dto.documentUrl ?? null,
        approvedDate: dto.approvedDate ?? null,
        approvedByName: dto.approvedByName ?? null,
        status: dto.status ?? BosSyllabusStatus.DRAFT,
        isDeleted: false,
      }),
    );
    const list = await this.listBosSyllabi(universityId, subject.id);
    return list.find((item) => item.id === saved.id) ?? saved;
  }

  async updateBosSyllabus(
    universityId: number,
    id: number,
    dto: UpdateBosSyllabusDto,
  ) {
    const row = await this.bosRepository.findOne({
      where: { id, universityId, isDeleted: false },
    });
    if (!row) {
      throw new NotFoundException(`BoS syllabus version #${id} not found`);
    }
    if (dto.status !== undefined) row.status = dto.status;
    if (dto.syllabusSummary !== undefined) {
      row.syllabusSummary = dto.syllabusSummary;
    }
    if (dto.approvedDate !== undefined) row.approvedDate = dto.approvedDate;
    if (dto.approvedByName !== undefined) {
      row.approvedByName = dto.approvedByName;
    }
    await this.bosRepository.save(row);
    const list = await this.listBosSyllabi(universityId, row.subjectId);
    return list.find((item) => item.id === row.id) ?? row;
  }

  async deleteBosSyllabus(
    universityId: number,
    id: number,
  ): Promise<{ ok: true }> {
    const row = await this.bosRepository.findOne({
      where: { id, universityId, isDeleted: false },
    });
    if (!row) {
      throw new NotFoundException(`BoS syllabus version #${id} not found`);
    }
    row.isDeleted = true;
    row.deletedAt = new Date();
    await this.bosRepository.save(row);
    return { ok: true };
  }

  async listWorkloadRules(universityId: number) {
    const rules = await this.workloadRuleRepository.find({
      where: { universityId, isDeleted: false, isActive: true },
      relations: { facultyUser: true },
      order: { id: 'ASC' },
    });
    return rules.map((r) => ({
      id: r.id,
      roleCode: r.roleCode ?? null,
      facultyUserId: r.facultyUserId ?? null,
      facultyUser: r.facultyUser
        ? {
            id: r.facultyUser.id,
            fullName: r.facultyUser.fullName,
            email: r.facultyUser.email,
          }
        : null,
      maxWeeklyHours: Number(r.maxWeeklyHours),
      maxDailyHours: Number(r.maxDailyHours),
    }));
  }

  async upsertWorkloadRule(universityId: number, dto: UpsertWorkloadRuleDto) {
    if (dto.facultyUserId) {
      await this.resolveStaffUserInTenant(universityId, dto.facultyUserId);
    }
    const existing = await this.workloadRuleRepository.findOne({
      where: {
        universityId,
        facultyUserId: dto.facultyUserId ?? null,
        roleCode: dto.facultyUserId ? null : (dto.roleCode ?? null),
        isDeleted: false,
      } as never,
    });
    if (existing) {
      existing.maxWeeklyHours = Number(dto.maxWeeklyHours).toFixed(2);
      existing.maxDailyHours = Number(dto.maxDailyHours ?? 6).toFixed(2);
      existing.isActive = true;
      await this.workloadRuleRepository.save(existing);
    } else {
      await this.workloadRuleRepository.save(
        this.workloadRuleRepository.create({
          universityId,
          roleCode: dto.facultyUserId ? null : (dto.roleCode ?? null),
          facultyUserId: dto.facultyUserId ?? null,
          maxWeeklyHours: Number(dto.maxWeeklyHours).toFixed(2),
          maxDailyHours: Number(dto.maxDailyHours ?? 6).toFixed(2),
          isActive: true,
          isDeleted: false,
        }),
      );
    }
    return this.getFacultyWorkloadSummary(universityId);
  }

  async deleteWorkloadRule(
    universityId: number,
    id: number,
  ): Promise<{ ok: true }> {
    const row = await this.workloadRuleRepository.findOne({
      where: { id, universityId, isDeleted: false },
    });
    if (!row) {
      throw new NotFoundException(`Workload rule #${id} not found`);
    }
    row.isDeleted = true;
    row.deletedAt = new Date();
    await this.workloadRuleRepository.save(row);
    return { ok: true };
  }

  async getFacultyWorkloadSummary(universityId: number) {
    const [rules, slots, lookups] = await Promise.all([
      this.listWorkloadRules(universityId),
      this.timetableRepository.find({
        where: { universityId, isDeleted: false, isActive: true },
      }),
      this.getAdminLookups(universityId),
    ]);

    const hoursByFaculty = new Map<number, number>();
    for (const s of slots) {
      if (!s.facultyUserId) continue;
      const hrs =
        Math.max(
          0,
          this.parseMinutes(s.endTime) - this.parseMinutes(s.startTime),
        ) / 60;
      hoursByFaculty.set(
        s.facultyUserId,
        (hoursByFaculty.get(s.facultyUserId) ?? 0) + hrs,
      );
    }

    const facultySummaries = lookups.facultyUsers.map((f) => {
      const rule =
        rules.find((r) => r.facultyUserId === f.id) ??
        rules.find((r) => !r.facultyUserId && r.roleCode === f.roleCode) ??
        rules.find((r) => !r.facultyUserId && !r.roleCode);
      const maxWeeklyHours = rule?.maxWeeklyHours ?? 18;
      const weeklyHours =
        Math.round((hoursByFaculty.get(f.id) ?? 0) * 100) / 100;
      return {
        facultyUserId: f.id,
        fullName: f.fullName,
        email: f.email,
        roleCode: f.roleCode,
        weeklyHours,
        maxWeeklyHours,
        exceedsLimit: weeklyHours > maxWeeklyHours,
      };
    });

    return { rules, facultySummaries };
  }

  async listAttendanceAuditLogs(
    actor: AuthenticatedUser,
    filters?: { subjectId?: number },
  ) {
    const qb = this.attendanceAuditRepository
      .createQueryBuilder('log')
      .innerJoinAndSelect('log.subject', 'subj')
      .innerJoinAndSelect('log.batch', 'batch')
      .leftJoinAndSelect('log.actorUser', 'actor')
      .where('log.universityId = :universityId', {
        universityId: actor.universityId,
      })
      .andWhere('log.isDeleted = :isDeleted', { isDeleted: false })
      .orderBy('log.createdAt', 'DESC')
      .take(100);

    if (filters?.subjectId) {
      qb.andWhere('log.subjectId = :subjectId', {
        subjectId: filters.subjectId,
      });
    }
    if (actor.role === RoleCode.FACULTY) {
      qb.andWhere('subj.facultyUserId = :facultyId', {
        facultyId: actor.userId,
      });
    } else if (
      actor.role === RoleCode.HOD &&
      actor.accessScope === AccessScope.DEPARTMENT &&
      actor.departmentId
    ) {
      qb.andWhere(
        '(subj.departmentId = :deptId OR batch.departmentId = :deptId OR subj.facultyUserId = :facultyId)',
        { deptId: actor.departmentId, facultyId: actor.userId },
      );
    } else if (
      actor.role === RoleCode.HOI &&
      (actor.accessScope === AccessScope.INSTITUTE || actor.instituteId) &&
      actor.instituteId
    ) {
      qb.andWhere('batch.instituteId = :instId', { instId: actor.instituteId });
    }

    const rows = await qb.getMany();
    return rows.map((r) => ({
      id: r.id,
      subjectId: r.subjectId,
      subjectCode: r.subject.code,
      subjectName: r.subject.name,
      batchName: r.batch.name,
      attendanceDate: String(r.attendanceDate).slice(0, 10),
      sessionSlot: r.sessionSlot,
      action: r.action,
      isExtraLecture: Boolean(r.isExtraLecture),
      extraReason: r.extraReason ?? null,
      totalStudents: r.totalStudents,
      presentCount: r.presentCount,
      absentCount: r.absentCount,
      odCount: r.odCount,
      actorName: r.actorUser?.fullName ?? 'Faculty',
      createdAt: r.createdAt,
    }));
  }

  private async evaluateAttendanceDateRules(
    universityId: number,
    subject: AcademicSubject,
    attendanceDate: string,
    sessionSlot: string,
  ): Promise<{
    weekday: AcademicDayOfWeek | 'SUNDAY';
    dayOfWeek: number;
    isSunday: boolean;
    allowSundayOverride: boolean;
    allow_sunday_override: boolean;
    blocksAttendance: boolean;
    blockingEvent: {
      title: string;
      eventType: AcademicCalendarEventType;
      blocksAttendance: boolean;
    } | null;
    matchedSlot: {
      id: number;
      dayOfWeek: AcademicDayOfWeek;
      startTime: string;
      endTime: string;
      roomNo: string | null;
      slotType: AcademicSessionType;
      version: number;
    } | null;
    nextRegularSlot: {
      date: string;
      dayOfWeek: AcademicDayOfWeek;
      startTime: string;
      endTime: string;
      roomNo: string | null;
      slotType: AcademicSessionType;
    } | null;
    isUnscheduledDay: boolean;
    requiresExtraLecture: boolean;
    message: string | null;
  }> {
    const weekday = this.getWeekdayFromDate(attendanceDate);
    const isSunday = weekday === 'SUNDAY';
    const dayOfWeekMap: Record<AcademicDayOfWeek | 'SUNDAY', number> = {
      SUNDAY: 0,
      [AcademicDayOfWeek.MONDAY]: 1,
      [AcademicDayOfWeek.TUESDAY]: 2,
      [AcademicDayOfWeek.WEDNESDAY]: 3,
      [AcademicDayOfWeek.THURSDAY]: 4,
      [AcademicDayOfWeek.FRIDAY]: 5,
      [AcademicDayOfWeek.SATURDAY]: 6,
    };
    const dayOfWeek = dayOfWeekMap[weekday] ?? 0;
    const effectiveDeptId =
      subject.departmentId ?? subject.batch?.departmentId ?? null;

    const [events, publishedBatchSlots] = await Promise.all([
      this.calendarRepository
        .createQueryBuilder('ev')
        .where('ev.universityId = :universityId', { universityId })
        .andWhere('ev.isDeleted = :isDeleted', { isDeleted: false })
        .andWhere('ev.startDate <= :attendanceDate', { attendanceDate })
        .andWhere('ev.endDate >= :attendanceDate', { attendanceDate })
        .andWhere(
          effectiveDeptId
            ? '(ev.departmentId IS NULL OR ev.departmentId = :deptId)'
            : 'ev.departmentId IS NULL',
          effectiveDeptId ? { deptId: effectiveDeptId } : {},
        )
        .getMany(),
      this.timetableRepository.find({
        where: {
          universityId,
          batchId: subject.batchId,
          status: TimetableStatus.PUBLISHED,
          isActive: true,
          isDeleted: false,
        },
      }),
    ]);

    const hasWorkingSaturdayOverride =
      weekday === AcademicDayOfWeek.SATURDAY &&
      events.some(
        (ev) => ev.eventType === AcademicCalendarEventType.WORKING_SATURDAY,
      );

    const hasSundaySpecialOverride =
      isSunday &&
      events.some(
        (ev) =>
          !ev.blocksAttendance &&
          (ev.eventType === AcademicCalendarEventType.SUNDAY_WORKING ||
            (ev.eventType === AcademicCalendarEventType.EVENT &&
              /\bsunday\b/i.test(ev.title))),
      );
    const allowSundayOverride = isSunday ? hasSundaySpecialOverride : false;

    const normalizedSlot = sessionSlot?.trim().toUpperCase() || 'LECTURE';
    const matchingSlotRow =
      weekday === 'SUNDAY'
        ? null
        : (publishedBatchSlots.find(
            (slot) =>
              slot.subjectId === subject.id &&
              slot.dayOfWeek === weekday &&
              (slot.slotType ?? slot.sessionType) === normalizedSlot,
          ) ??
          publishedBatchSlots.find(
            (slot) => slot.subjectId === subject.id && slot.dayOfWeek === weekday,
          ) ??
          null);

    const matchedSlot = matchingSlotRow
      ? {
          id: matchingSlotRow.id,
          dayOfWeek: matchingSlotRow.dayOfWeek,
          startTime: matchingSlotRow.startTime,
          endTime: matchingSlotRow.endTime,
          roomNo: matchingSlotRow.roomCode ?? matchingSlotRow.roomNo ?? null,
          slotType: matchingSlotRow.slotType ?? matchingSlotRow.sessionType,
          version: Number(matchingSlotRow.version ?? 1),
        }
      : null;

    const subjectSlots = publishedBatchSlots.filter(
      (slot) => slot.subjectId === subject.id,
    );
    let nextRegularSlot: {
      date: string;
      dayOfWeek: AcademicDayOfWeek;
      startTime: string;
      endTime: string;
      roomNo: string | null;
      slotType: AcademicSessionType;
    } | null = null;

    if (!matchingSlotRow && subjectSlots.length > 0) {
      const baseDate = new Date(`${attendanceDate}T00:00:00Z`);
      if (!Number.isNaN(baseDate.getTime())) {
        const jsDayToEnum: Record<number, AcademicDayOfWeek | null> = {
          0: null,
          1: AcademicDayOfWeek.MONDAY,
          2: AcademicDayOfWeek.TUESDAY,
          3: AcademicDayOfWeek.WEDNESDAY,
          4: AcademicDayOfWeek.THURSDAY,
          5: AcademicDayOfWeek.FRIDAY,
          6: AcademicDayOfWeek.SATURDAY,
        };
        for (let offset = 1; offset <= 7; offset += 1) {
          const candidate = new Date(baseDate.getTime() + offset * 86400000);
          const dayEnum = jsDayToEnum[candidate.getUTCDay()];
          if (!dayEnum) continue;
          const slotForDay =
            subjectSlots.find(
              (slot) =>
                slot.dayOfWeek === dayEnum &&
                (slot.slotType ?? slot.sessionType) === normalizedSlot,
            ) ?? subjectSlots.find((slot) => slot.dayOfWeek === dayEnum);
          if (slotForDay) {
            nextRegularSlot = {
              date: candidate.toISOString().slice(0, 10),
              dayOfWeek: slotForDay.dayOfWeek,
              startTime: slotForDay.startTime,
              endTime: slotForDay.endTime,
              roomNo: slotForDay.roomCode ?? slotForDay.roomNo ?? null,
              slotType: slotForDay.slotType ?? slotForDay.sessionType,
            };
            break;
          }
        }
      }
    }

    const blocking = events.find(
      (ev) =>
        Boolean(ev.blocksAttendance) &&
        !(
          (hasWorkingSaturdayOverride || hasSundaySpecialOverride) &&
          ev.eventType === AcademicCalendarEventType.HOLIDAY
        ),
    );

    if (blocking) {
      return {
        weekday,
        dayOfWeek,
        isSunday,
        allowSundayOverride,
        allow_sunday_override: allowSundayOverride,
        blocksAttendance: true,
        blockingEvent: {
          title: blocking.title,
          eventType: blocking.eventType,
          blocksAttendance: true,
        },
        matchedSlot,
        nextRegularSlot,
        isUnscheduledDay: false,
        requiresExtraLecture: true,
        message: isSunday && !allowSundayOverride
          ? `Sunday weekly off (${blocking.eventType}: ${blocking.title}) — overrides require an HOI/ADMIN calendar override.`
          : `Blocked by Academic Calendar (${blocking.eventType}: ${blocking.title}). Request Two-Step Extra Lecture Approval (Faculty → HOD → HOI) to record attendance.`,
      };
    }

    if (weekday === 'SUNDAY') {
      return {
        weekday,
        dayOfWeek: 0,
        isSunday: true,
        allowSundayOverride,
        allow_sunday_override: allowSundayOverride,
        blocksAttendance: false,
        blockingEvent: null,
        matchedSlot: null,
        nextRegularSlot,
        isUnscheduledDay: true,
        requiresExtraLecture: true,
        message: allowSundayOverride
          ? 'Special Sunday override active — enter a reason and request HOD/HOI Extra Lecture Approval.'
          : 'Sunday weekly off — extra lecture overrides require an explicit HOI/ADMIN calendar override.',
      };
    }

    if (
      publishedBatchSlots.length > 0 &&
      !hasWorkingSaturdayOverride &&
      !matchingSlotRow
    ) {
      return {
        weekday,
        dayOfWeek,
        isSunday: false,
        allowSundayOverride: false,
        allow_sunday_override: false,
        blocksAttendance: false,
        blockingEvent: null,
        matchedSlot: null,
        nextRegularSlot,
        isUnscheduledDay: true,
        requiresExtraLecture: true,
        message: `${subject.code} is not scheduled on ${weekday} in the published timetable. Request Extra Lecture Approval with a reason to proceed.`,
      };
    }

    return {
      weekday,
      dayOfWeek,
      isSunday: false,
      allowSundayOverride: false,
      allow_sunday_override: false,
      blocksAttendance: false,
      blockingEvent: null,
      matchedSlot,
      nextRegularSlot: null,
      isUnscheduledDay: false,
      requiresExtraLecture: false,
      message: null,
    };
  }

  // ==================== FACULTY / HOD ENDPOINTS ====================

  async listFacultySubjects(actor: AuthenticatedUser) {
    const qb = this.subjectRepository
      .createQueryBuilder('s')
      .innerJoinAndSelect('s.batch', 'batch')
      .leftJoinAndSelect('s.department', 'dept')
      .leftJoinAndSelect('s.facultyUser', 'faculty')
      .where('s.universityId = :universityId', {
        universityId: actor.universityId,
      })
      .andWhere('s.isDeleted = :isDeleted', { isDeleted: false })
      .andWhere('batch.isDeleted = :batchDeleted', { batchDeleted: false })
      .andWhere('s.isActive = :isActive', { isActive: true })
      .orderBy('s.name', 'ASC');

    if (actor.role === RoleCode.HOD) {
      if (actor.accessScope === AccessScope.DEPARTMENT && actor.departmentId) {
        qb.andWhere(
          '(s.departmentId = :deptId OR batch.departmentId = :deptId OR s.facultyUserId = :facultyId)',
          { deptId: actor.departmentId, facultyId: actor.userId },
        );
      } else {
        qb.andWhere('s.facultyUserId = :facultyId', { facultyId: actor.userId });
      }
    } else if (actor.role !== RoleCode.ADMIN) {
      qb.andWhere('s.facultyUserId = :facultyId', { facultyId: actor.userId });
    }

    const subjects = await qb.getMany();
    if (subjects.length === 0) return [];

    const batchIds = Array.from(new Set(subjects.map((s) => s.batchId)));
    const enrollCounts = await this.enrollmentRepository
      .createQueryBuilder('e')
      .select('e.batchId', 'batchId')
      .addSelect('COUNT(e.id)', 'cnt')
      .where('e.universityId = :universityId', {
        universityId: actor.universityId,
      })
      .andWhere('e.batchId IN (:...batchIds)', { batchIds })
      .andWhere('e.isDeleted = :isDeleted', { isDeleted: false })
      .groupBy('e.batchId')
      .getRawMany<{ batchId: string; cnt: string }>();

    const enrollMap = new Map(
      enrollCounts.map((r) => [Number(r.batchId), Number(r.cnt)]),
    );

    return subjects.map((s) => ({
      id: s.id,
      code: s.code,
      name: s.name,
      subjectType: s.subjectType,
      credits: Number(s.credits ?? 4),
      semester: s.semester ?? s.batch.semester ?? null,
      batchId: s.batchId,
      batch: {
        id: s.batch.id,
        code: s.batch.code,
        name: s.batch.name,
        division: s.batch.division ?? null,
      },
      department: s.department
        ? { id: s.department.id, code: s.department.code, name: s.department.name }
        : null,
      facultyUser: s.facultyUser
        ? {
            id: s.facultyUser.id,
            fullName: s.facultyUser.fullName,
            email: s.facultyUser.email,
          }
        : null,
      enrolledStudentsCount: enrollMap.get(s.batchId) ?? 0,
    }));
  }

  private rethrowOrWrapInternal(context: string, err: unknown): never {
    if (err instanceof HttpException) {
      throw err;
    }
    this.logger.error(
      `${context} failed: ${err instanceof Error ? err.message : String(err)}`,
      err instanceof Error ? err.stack : undefined,
    );
    throw new InternalServerErrorException(
      `${context} failed. Please check server logs or try again.`,
    );
  }

  async getFacultyAttendanceSheet(
    actor: AuthenticatedUser,
    params: { subjectId: number; attendanceDate: string; sessionSlot?: string },
  ) {
    try {
      const subject = await this.resolveSubjectInTenant(
        actor.universityId,
        params.subjectId,
      );
      this.assertFacultySubjectAccess(actor, subject);

      const sessionSlot = params.sessionSlot?.trim() || 'LECTURE';
      const [ruleCheck, enrollments, existingRecords, latestExtraRequests] =
        await Promise.all([
          this.evaluateAttendanceDateRules(
            actor.universityId,
            subject,
            params.attendanceDate,
            sessionSlot,
          ),
          this.enrollmentRepository
            .createQueryBuilder('e')
            .innerJoinAndSelect('e.studentUser', 'stu')
            .where('e.universityId = :universityId', {
              universityId: actor.universityId,
            })
            .andWhere('e.batchId = :batchId', { batchId: subject.batchId })
            .andWhere('e.isDeleted = :isDeleted', { isDeleted: false })
            .andWhere('stu.isActive = :isActive', { isActive: true })
            .orderBy('e.enrollmentNo', 'ASC')
            .addOrderBy('stu.fullName', 'ASC')
            .getMany(),
          this.attendanceRepository.find({
            where: {
              universityId: actor.universityId,
              subjectId: subject.id,
              attendanceDate: params.attendanceDate,
              sessionSlot,
              isDeleted: false,
            },
          }),
          this.extraLectureRepository.find({
            where: {
              universityId: actor.universityId,
              subjectId: subject.id,
              attendanceDate: params.attendanceDate,
              sessionSlot,
              isDeleted: false,
            },
            relations: { hodUser: true, hoiUser: true },
            order: { id: 'DESC' },
            take: 1,
          }),
        ]);

      const existingMap = new Map(
        existingRecords.map((r) => [r.studentUserId, r]),
      );

      const existingExtraRecord = existingRecords.find((r) => r.isExtraLecture);
      const activeExtraRequest = latestExtraRequests[0] ?? null;

      return {
        subject: {
          id: subject.id,
          code: subject.code,
          name: subject.name,
          batchId: subject.batchId,
          batchName: subject.batch?.name ?? '',
        },
        attendanceDate: params.attendanceDate,
        sessionSlot,
        alreadyMarked: existingRecords.length > 0,
        existingExtraLecture: Boolean(existingExtraRecord),
        existingExtraReason: existingExtraRecord?.extraReason ?? null,
        activeExtraRequest: activeExtraRequest
          ? {
              id: activeExtraRequest.id,
              status: activeExtraRequest.status,
              reason: activeExtraRequest.reason,
              hodRemarks: activeExtraRequest.hodRemarks ?? null,
              hoiRemarks: activeExtraRequest.hoiRemarks ?? null,
              rejectionReason:
                activeExtraRequest.status === ExtraLectureApprovalStatus.REJECTED
                  ? (activeExtraRequest.hoiRemarks ??
                      activeExtraRequest.hodRemarks ??
                      null)
                  : null,
              hodReviewerName: activeExtraRequest.hodUser?.fullName ?? null,
              hoiReviewerName: activeExtraRequest.hoiUser?.fullName ?? null,
            }
          : null,
        matchedSlot: ruleCheck.matchedSlot,
        nextRegularSlot: ruleCheck.nextRegularSlot,
        allow_sunday_override: ruleCheck.allow_sunday_override,
        validationRule: ruleCheck,
        students: enrollments.map((e) => {
          const rec = existingMap.get(e.studentUserId);
          return {
            studentUserId: e.studentUserId,
            fullName: e.studentUser.fullName,
            email: e.studentUser.email,
            enrollmentNo: e.studentUser.enrollmentNo ?? e.enrollmentNo,
            rollNo: e.rollNo ?? null,
            status: rec?.status ?? null,
            remarks: rec?.remarks ?? null,
          };
        }),
      };
    } catch (err) {
      this.rethrowOrWrapInternal('Loading attendance sheet', err);
    }
  }

  async markAttendance(actor: AuthenticatedUser, dto: MarkAttendanceDto) {
    try {
      const subject = await this.resolveSubjectInTenant(
        actor.universityId,
        dto.subjectId,
      );
      this.assertFacultySubjectAccess(actor, subject);

    const sessionSlot = dto.sessionSlot?.trim() || 'LECTURE';
    const ruleCheck = await this.evaluateAttendanceDateRules(
      actor.universityId,
      subject,
      dto.attendanceDate,
      sessionSlot,
    );

    let isExtraLecture = Boolean(dto.isExtraLecture);
    let extraReason = (dto.overrideReason ?? dto.extraReason)?.trim() || null;

    if (ruleCheck.requiresExtraLecture) {
      const approvedReq = await this.extraLectureRepository.findOne({
        where: {
          universityId: actor.universityId,
          subjectId: subject.id,
          attendanceDate: dto.attendanceDate,
          sessionSlot,
          status: ExtraLectureApprovalStatus.APPROVED,
          isDeleted: false,
        },
        order: { id: 'DESC' },
      });
      if (!approvedReq) {
        if (ruleCheck.isSunday && !ruleCheck.allowSundayOverride) {
          throw new ConflictException(
            'Extra lecture override requests are disabled on Sunday unless an explicit HOI/ADMIN special schedule or calendar override is active.',
          );
        }
        if (isExtraLecture && extraReason) {
          const created = await this.submitExtraLectureRequest(actor, {
            subjectId: subject.id,
            attendanceDate: dto.attendanceDate,
            sessionSlot,
            reason: extraReason,
            records: dto.records,
          });
          return {
            ok: true as const,
            pendingApproval: true,
            status: ExtraLectureApprovalStatus.PENDING_HOD,
            requestId: created.id,
            request: created,
          };
        }
        throw new ConflictException(
          ruleCheck.message ||
            'Calendar or timetable lock is active. Direct override saving is disabled — submit an Extra Lecture Approval request (Faculty → HOD → HOI) first.',
        );
      }
      isExtraLecture = true;
      extraReason = approvedReq.reason;
    }

    if (isExtraLecture && !extraReason) {
      throw new BadRequestException(
        'Please provide a reason when marking attendance as an Extra Lecture.',
      );
    }

    const enrollments = await this.enrollmentRepository.find({
      where: {
        universityId: actor.universityId,
        batchId: subject.batchId,
        isDeleted: false,
      },
    });
    const enrolledIds = new Set(enrollments.map((e) => e.studentUserId));

    const validRecords = dto.records.filter((r) =>
      enrolledIds.has(r.studentUserId),
    );
    if (validRecords.length === 0) {
      throw new BadRequestException(
        'None of the provided students are actively enrolled in this batch',
      );
    }

    let presentCount = 0;
    let absentCount = 0;
    let odCount = 0;
    for (const item of validRecords) {
      if (item.status === AttendanceStatus.PRESENT) presentCount += 1;
      else if (item.status === AttendanceStatus.ABSENT) absentCount += 1;
      else odCount += 1;
    }

    await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(AttendanceRecord);
      const auditRepo = manager.getRepository(AttendanceAuditLog);

      const existingRows = await repo.find({
        where: {
          universityId: actor.universityId,
          subjectId: subject.id,
          attendanceDate: dto.attendanceDate,
          sessionSlot,
        },
        withDeleted: true,
      });
      const existingByStudent = new Map(
        existingRows.map((row) => [row.studentUserId, row]),
      );
      const hadActiveExisting = existingRows.some((r) => !r.isDeleted);

      for (const item of validRecords) {
        const existing = existingByStudent.get(item.studentUserId);
        if (existing) {
          existing.isDeleted = false;
          existing.deletedAt = null;
          existing.batchId = subject.batchId;
          existing.status = item.status;
          existing.remarks = item.remarks ?? null;
          existing.markedByUserId = actor.userId;
          existing.isExtraLecture = isExtraLecture;
          existing.extraReason = extraReason;
          await repo.save(existing);
        } else {
          await repo.save(
            repo.create({
              universityId: actor.universityId,
              batchId: subject.batchId,
              subjectId: subject.id,
              studentUserId: item.studentUserId,
              markedByUserId: actor.userId,
              attendanceDate: dto.attendanceDate,
              sessionSlot,
              status: item.status,
              remarks: item.remarks ?? null,
              isExtraLecture,
              extraReason,
              isDeleted: false,
            }),
          );
        }
      }

      await auditRepo.save(
        auditRepo.create({
          universityId: actor.universityId,
          batchId: subject.batchId,
          subjectId: subject.id,
          attendanceDate: dto.attendanceDate,
          sessionSlot,
          actorUserId: actor.userId,
          action: isExtraLecture
            ? 'EXTRA_LECTURE_MARKED'
            : hadActiveExisting
              ? 'UPDATED'
              : 'MARKED',
          isExtraLecture,
          extraReason,
          totalStudents: validRecords.length,
          presentCount,
          absentCount,
          odCount,
          detailsJson: JSON.stringify({
            weekday: ruleCheck.weekday,
            blockingEvent: ruleCheck.blockingEvent,
          }),
          isDeleted: false,
        }),
      );
    });

    return {
      ok: true,
      subjectId: subject.id,
      attendanceDate: dto.attendanceDate,
      sessionSlot,
      isExtraLecture,
      savedCount: validRecords.length,
    };
    } catch (err) {
      this.rethrowOrWrapInternal('Saving attendance', err);
    }
  }

  // ==================== TWO-STEP EXTRA LECTURE APPROVAL (FACULTY -> HOD -> HOI) ====================

  private async resolveSubjectOrgHierarchy(
    universityId: number,
    subject: AcademicSubject,
    actorDepartmentId?: number | null,
    actorInstituteId?: number | null,
  ): Promise<{ departmentId: number | null; instituteId: number | null }> {
    const departmentId =
      subject.departmentId ??
      subject.batch?.departmentId ??
      actorDepartmentId ??
      null;
    let instituteId = subject.batch?.instituteId ?? null;
    if (!instituteId && departmentId) {
      const dept = await this.departmentRepository.findOne({
        where: { id: departmentId, universityId },
      });
      if (dept) {
        instituteId =
          dept.parentId ??
          (dept.type === DepartmentType.INSTITUTE ? dept.id : null);
      }
    }
    if (!instituteId) {
      instituteId = actorInstituteId ?? null;
    }
    return { departmentId, instituteId };
  }

  private async findScopedApprovers(
    universityId: number,
    targetRole: RoleCode.HOD | RoleCode.HOI,
    departmentId: number | null,
    instituteId: number | null,
  ): Promise<number[]> {
    const candidates = await this.userRepository
      .createQueryBuilder('u')
      .innerJoinAndSelect('u.role', 'role')
      .where('u.universityId = :universityId', { universityId })
      .andWhere('u.isActive = :isActive', { isActive: true })
      .andWhere('role.code = :roleCode', { roleCode: targetRole })
      .getMany();

    return candidates
      .filter((u) => {
        if (
          u.accessScope === AccessScope.ALL_UNIVERSITY ||
          u.accessScope === AccessScope.ALL_ACADEMIC
        ) {
          return true;
        }
        if (targetRole === RoleCode.HOD) {
          if (u.accessScope === AccessScope.DEPARTMENT && departmentId) {
            return u.departmentId === departmentId;
          }
          if (u.accessScope === AccessScope.INSTITUTE && instituteId) {
            return u.instituteId === instituteId;
          }
          return true;
        }
        if (u.accessScope === AccessScope.INSTITUTE) {
          return Boolean(u.instituteId && instituteId && u.instituteId === instituteId);
        }
        if (u.accessScope === AccessScope.DEPARTMENT && departmentId) {
          return u.departmentId === departmentId;
        }
        return true;
      })
      .map((u) => u.id);
  }

  private mapExtraLectureRequestDto(
    req: ExtraLectureRequest,
    actor: AuthenticatedUser,
  ) {
    const matchesHodScope =
      actor.role === RoleCode.HOD &&
      req.status === ExtraLectureApprovalStatus.PENDING_HOD &&
      !(
        actor.accessScope === AccessScope.DEPARTMENT &&
        actor.departmentId &&
        req.departmentId &&
        actor.departmentId !== req.departmentId
      ) &&
      !(
        actor.accessScope === AccessScope.INSTITUTE &&
        actor.instituteId &&
        req.instituteId &&
        actor.instituteId !== req.instituteId
      );

    const matchesHoiScope =
      actor.role === RoleCode.HOI &&
      req.status === ExtraLectureApprovalStatus.PENDING_HOI &&
      !(
        (actor.accessScope === AccessScope.INSTITUTE || actor.instituteId) &&
        actor.instituteId &&
        req.instituteId &&
        actor.instituteId !== req.instituteId
      ) &&
      !(
        actor.accessScope === AccessScope.DEPARTMENT &&
        actor.departmentId &&
        req.departmentId &&
        actor.departmentId !== req.departmentId
      );

    let parsedRecordsCount = 0;
    const rawPayload: unknown = req.attendancePayload;
    if (Array.isArray(rawPayload)) {
      parsedRecordsCount = rawPayload.length;
    } else if (typeof rawPayload === 'string') {
      try {
        const parsed = JSON.parse(rawPayload) as unknown;
        if (Array.isArray(parsed)) parsedRecordsCount = parsed.length;
      } catch {
        parsedRecordsCount = 0;
      }
    }

    const isRejected = req.status === ExtraLectureApprovalStatus.REJECTED;
    const rejectedByName = isRejected
      ? (req.hoiUser?.fullName ?? req.hodUser?.fullName ?? null)
      : null;
    const rejectionReason = isRejected
      ? (req.hoiRemarks ?? req.hodRemarks ?? null)
      : null;
    const rejectedAt = isRejected
      ? (req.hoiReviewedAt ?? req.hodReviewedAt ?? null)
      : null;

    return {
      id: req.id,
      universityId: req.universityId,
      instituteId: req.instituteId ?? null,
      instituteName: req.institute?.name ?? null,
      departmentId: req.departmentId ?? null,
      departmentName: req.department?.name ?? null,
      batchId: req.batchId,
      batchCode: req.batch?.code ?? '',
      batchName: req.batch?.name ?? '',
      subjectId: req.subjectId,
      subjectCode: req.subject?.code ?? '',
      subjectName: req.subject?.name ?? '',
      facultyUserId: req.facultyUserId,
      facultyName: req.facultyUser?.fullName ?? '',
      facultyEmail: req.facultyUser?.email ?? '',
      attendanceDate: String(req.attendanceDate).slice(0, 10),
      sessionSlot: req.sessionSlot,
      lockType: req.timetableId ? 'CALENDAR_LOCK' : 'CALENDAR_OR_SCHEDULE_LOCK',
      reason: req.reason,
      status: req.status,
      hasAttendanceDraft: parsedRecordsCount > 0,
      draftStudentsCount: parsedRecordsCount,
      hodUserId: req.hodUserId ?? null,
      hodReviewerName: req.hodUser?.fullName ?? null,
      hodRemarks: req.hodRemarks ?? null,
      hodReviewedAt: req.hodReviewedAt ?? null,
      hoiUserId: req.hoiUserId ?? null,
      hoiReviewerName: req.hoiUser?.fullName ?? null,
      hoiRemarks: req.hoiRemarks ?? null,
      hoiReviewedAt: req.hoiReviewedAt ?? null,
      rejectedByName,
      rejectionReason,
      rejectedAt,
      canApproveAsHod: matchesHodScope,
      canApproveAsHoi: matchesHoiScope,
      createdAt: req.createdAt,
    };
  }

  async submitExtraLectureRequest(
    actor: AuthenticatedUser,
    dto: CreateExtraLectureRequestDto,
  ) {
    try {
      const subject = await this.resolveSubjectInTenant(
        actor.universityId,
        dto.subjectId,
      );
      this.assertFacultySubjectAccess(actor, subject);

      const sessionSlot = dto.sessionSlot?.trim() || 'LECTURE';
      const reason = dto.reason.trim();
      if (!reason) {
        throw new BadRequestException('Reason is required.');
      }

      const existingPending = await this.extraLectureRepository.findOne({
        where: {
          universityId: actor.universityId,
          subjectId: subject.id,
          attendanceDate: dto.attendanceDate,
          sessionSlot,
          status: In([
            ExtraLectureApprovalStatus.PENDING_HOD,
            ExtraLectureApprovalStatus.PENDING_HOI,
          ]),
          isDeleted: false,
        },
      });
      if (existingPending) {
        throw new ConflictException(
          `An extra lecture approval request (#${existingPending.id}, status: ${existingPending.status}) is already active for this session.`,
        );
      }

      const [ruleCheck, hierarchy, enrollments] = await Promise.all([
        this.evaluateAttendanceDateRules(
          actor.universityId,
          subject,
          dto.attendanceDate,
          sessionSlot,
        ),
        this.resolveSubjectOrgHierarchy(
          actor.universityId,
          subject,
          actor.departmentId,
          actor.instituteId,
        ),
        this.enrollmentRepository.find({
          where: {
            universityId: actor.universityId,
            batchId: subject.batchId,
            isDeleted: false,
          },
        }),
      ]);

      const enrolledIds = new Set(enrollments.map((e) => e.studentUserId));
      if (ruleCheck.isSunday && !ruleCheck.allowSundayOverride) {
        throw new ConflictException(
          'Extra lecture approval requests are disabled on Sunday unless an explicit HOI/ADMIN special schedule or calendar override is active.',
        );
      }
      const filteredRecords = (dto.records ?? []).filter((r) =>
        enrolledIds.has(r.studentUserId),
      );

      const lockType = ruleCheck.blockingEvent
        ? `CALENDAR_${ruleCheck.blockingEvent.eventType}`
        : ruleCheck.isUnscheduledDay
          ? 'UNSCHEDULED_DAY'
          : 'EXTRA_LECTURE';

      const saved = await this.dataSource.transaction(async (manager) => {
        const reqRepo = manager.getRepository(ExtraLectureRequest);
        const auditRepo = manager.getRepository(AttendanceAuditLog);

        const created = await reqRepo.save(
          reqRepo.create({
            universityId: actor.universityId,
            instituteId: hierarchy.instituteId,
            departmentId: hierarchy.departmentId,
            batchId: subject.batchId,
            subjectId: subject.id,
            timetableId: ruleCheck.matchedSlot?.id ?? null,
            facultyUserId: actor.userId,
            attendanceDate: dto.attendanceDate,
            sessionSlot,
            reason,
            attendancePayload: filteredRecords,
            status: ExtraLectureApprovalStatus.PENDING_HOD,
            isDeleted: false,
          }),
        );

        await auditRepo.save(
          auditRepo.create({
            universityId: actor.universityId,
            batchId: subject.batchId,
            subjectId: subject.id,
            attendanceDate: dto.attendanceDate,
            sessionSlot,
            actorUserId: actor.userId,
            action: 'EXTRA_REQUEST_SUBMITTED',
            isExtraLecture: true,
            extraReason: reason,
            totalStudents: filteredRecords.length,
            presentCount: filteredRecords.filter(
              (r) => r.status === AttendanceStatus.PRESENT,
            ).length,
            absentCount: filteredRecords.filter(
              (r) => r.status === AttendanceStatus.ABSENT,
            ).length,
            odCount: filteredRecords.filter(
              (r) => r.status === AttendanceStatus.OD,
            ).length,
            detailsJson: JSON.stringify({
              requestId: created.id,
              status: ExtraLectureApprovalStatus.PENDING_HOD,
              lockType,
            }),
            isDeleted: false,
          }),
        );

        return created;
      });

      const hodIds = await this.findScopedApprovers(
        actor.universityId,
        RoleCode.HOD,
        hierarchy.departmentId,
        hierarchy.instituteId,
      );
      await this.notificationsService.notifyUsers({
        universityId: actor.universityId,
        userIds: hodIds,
        excludeUserId: actor.userId,
        type: 'EXTRA_LECTURE_APPROVAL',
        title: `Extra Lecture Request (${subject.code})`,
        message: `${actor.fullName} requested extra-lecture approval for ${subject.code} on ${dto.attendanceDate}: "${reason}".`,
        targetUrl: '/faculty/academic/approvals',
      });

      const loaded = await this.extraLectureRepository.findOne({
        where: { id: saved.id, universityId: actor.universityId, isDeleted: false },
        relations: {
          subject: true,
          batch: true,
          department: true,
          institute: true,
          facultyUser: true,
          hodUser: true,
          hoiUser: true,
        },
      });
      return loaded ? this.mapExtraLectureRequestDto(loaded, actor) : saved;
    } catch (err) {
      this.rethrowOrWrapInternal('Submitting extra lecture request', err);
    }
  }

  async listExtraLectureRequests(
    actor: AuthenticatedUser,
    statusFilter?: ExtraLectureApprovalStatus,
  ) {
    try {
      const qb = this.extraLectureRepository
        .createQueryBuilder('req')
        .innerJoinAndSelect('req.subject', 'subj')
        .innerJoinAndSelect('req.batch', 'batch')
        .innerJoinAndSelect('req.facultyUser', 'faculty')
        .leftJoinAndSelect('req.department', 'dept')
        .leftJoinAndSelect('req.institute', 'inst')
        .leftJoinAndSelect('req.hodUser', 'hod')
        .leftJoinAndSelect('req.hoiUser', 'hoi')
        .where('req.universityId = :universityId', {
          universityId: actor.universityId,
        })
        .andWhere('req.isDeleted = :isDeleted', { isDeleted: false })
        .orderBy('req.createdAt', 'DESC');

      if (statusFilter) {
        qb.andWhere('req.status = :status', { status: statusFilter });
      }

      if (actor.role === RoleCode.FACULTY) {
        qb.andWhere('req.facultyUserId = :facultyId', {
          facultyId: actor.userId,
        });
      } else if (actor.role === RoleCode.HOD) {
        if (actor.accessScope === AccessScope.DEPARTMENT && actor.departmentId) {
          qb.andWhere(
            '(req.departmentId = :deptId OR req.facultyUserId = :facultyId)',
            { deptId: actor.departmentId, facultyId: actor.userId },
          );
        } else if (
          actor.accessScope === AccessScope.INSTITUTE &&
          actor.instituteId
        ) {
          qb.andWhere(
            '(req.instituteId = :instId OR req.facultyUserId = :facultyId)',
            { instId: actor.instituteId, facultyId: actor.userId },
          );
        }
      } else if (actor.role === RoleCode.HOI) {
        if (
          (actor.accessScope === AccessScope.INSTITUTE || actor.instituteId) &&
          actor.instituteId
        ) {
          qb.andWhere('req.instituteId = :instId', { instId: actor.instituteId });
        } else if (
          actor.accessScope === AccessScope.DEPARTMENT &&
          actor.departmentId
        ) {
          qb.andWhere('req.departmentId = :deptId', { deptId: actor.departmentId });
        }
      }

      const rows = await qb.getMany();
      return rows.map((row) => this.mapExtraLectureRequestDto(row, actor));
    } catch (err) {
      this.rethrowOrWrapInternal('Listing extra lecture requests', err);
    }
  }

  async reviewExtraLectureRequest(
    actor: AuthenticatedUser,
    id: number,
    dto: ReviewExtraLectureRequestDto,
  ) {
    try {
      const req = await this.extraLectureRepository.findOne({
        where: { id, universityId: actor.universityId, isDeleted: false },
        relations: {
          subject: true,
          batch: true,
          department: true,
          institute: true,
          facultyUser: true,
        },
      });
      if (!req) {
        throw new NotFoundException(`Extra lecture request #${id} not found`);
      }

      if (actor.role === RoleCode.HOD) {
        if (req.status !== ExtraLectureApprovalStatus.PENDING_HOD) {
          throw new ConflictException(
            `Request #${id} is in status '${req.status}' and cannot be reviewed by HOD.`,
          );
        }
        if (
          actor.accessScope === AccessScope.DEPARTMENT &&
          actor.departmentId &&
          req.departmentId &&
          actor.departmentId !== req.departmentId
        ) {
          throw new ForbiddenException(
            'HOD access is restricted to your assigned department.',
          );
        }
        if (
          actor.accessScope === AccessScope.INSTITUTE &&
          actor.instituteId &&
          req.instituteId &&
          actor.instituteId !== req.instituteId
        ) {
          throw new ForbiddenException(
            'HOD access is restricted to your assigned institute.',
          );
        }
      } else if (actor.role === RoleCode.HOI) {
        if (req.status !== ExtraLectureApprovalStatus.PENDING_HOI) {
          throw new ConflictException(
            `Request #${id} is in status '${req.status}'. HOD approval is required before HOI sign-off.`,
          );
        }
        if (
          (actor.accessScope === AccessScope.INSTITUTE || actor.instituteId) &&
          actor.instituteId &&
          req.instituteId &&
          actor.instituteId !== req.instituteId
        ) {
          throw new ForbiddenException(
            'HOI access is restricted to your assigned institute.',
          );
        }
        if (
          actor.accessScope === AccessScope.DEPARTMENT &&
          actor.departmentId &&
          req.departmentId &&
          actor.departmentId !== req.departmentId
        ) {
          throw new ForbiddenException(
            'HOI access is restricted to your assigned department.',
          );
        }
      } else {
        throw new ForbiddenException(
          'Only HOD or HOI can review extra lecture requests.',
        );
      }

      const now = new Date();
      const remarks = dto.remarks?.trim() || null;

      await this.dataSource.transaction(async (manager) => {
        const reqRepo = manager.getRepository(ExtraLectureRequest);
        const attRepo = manager.getRepository(AttendanceRecord);
        const auditRepo = manager.getRepository(AttendanceAuditLog);

        if (dto.action === 'REJECT') {
          const rejectionText = remarks || `Rejected by ${actor.role}`;
          req.status = ExtraLectureApprovalStatus.REJECTED;
          if (actor.role === RoleCode.HOD) {
            req.hodUserId = actor.userId;
            req.hodRemarks = rejectionText;
            req.hodReviewedAt = now;
          } else {
            req.hoiUserId = actor.userId;
            req.hoiRemarks = rejectionText;
            req.hoiReviewedAt = now;
          }
          await reqRepo.save(req);

          await auditRepo.save(
            auditRepo.create({
              universityId: actor.universityId,
              batchId: req.batchId,
              subjectId: req.subjectId,
              attendanceDate: String(req.attendanceDate).slice(0, 10),
              sessionSlot: req.sessionSlot,
              actorUserId: actor.userId,
              action: 'EXTRA_REQUEST_REJECTED',
              isExtraLecture: true,
              extraReason: rejectionText,
              totalStudents: 0,
              presentCount: 0,
              absentCount: 0,
              odCount: 0,
              detailsJson: JSON.stringify({
                requestId: req.id,
                rejectedByRole: actor.role,
                remarks: rejectionText,
              }),
              isDeleted: false,
            }),
          );
          return;
        }

        if (actor.role === RoleCode.HOD) {
          req.status = ExtraLectureApprovalStatus.PENDING_HOI;
          req.hodUserId = actor.userId;
          req.hodRemarks = remarks;
          req.hodReviewedAt = now;
          await reqRepo.save(req);

          await auditRepo.save(
            auditRepo.create({
              universityId: actor.universityId,
              batchId: req.batchId,
              subjectId: req.subjectId,
              attendanceDate: String(req.attendanceDate).slice(0, 10),
              sessionSlot: req.sessionSlot,
              actorUserId: actor.userId,
              action: 'EXTRA_REQUEST_HOD_APPROVED',
              isExtraLecture: true,
              extraReason: req.reason,
              totalStudents: 0,
              presentCount: 0,
              absentCount: 0,
              odCount: 0,
              detailsJson: JSON.stringify({
                requestId: req.id,
                nextStatus: ExtraLectureApprovalStatus.PENDING_HOI,
                hodRemarks: remarks,
              }),
              isDeleted: false,
            }),
          );
          return;
        }

        // HOI Final Approval -> APPROVED (+ auto-commit draft attendance payload if included)
        req.status = ExtraLectureApprovalStatus.APPROVED;
        req.hoiUserId = actor.userId;
        req.hoiRemarks = remarks;
        req.hoiReviewedAt = now;
        await reqRepo.save(req);

        await auditRepo.save(
          auditRepo.create({
            universityId: actor.universityId,
            batchId: req.batchId,
            subjectId: req.subjectId,
            attendanceDate: String(req.attendanceDate).slice(0, 10),
            sessionSlot: req.sessionSlot,
            actorUserId: actor.userId,
            action: 'EXTRA_REQUEST_HOI_APPROVED',
            isExtraLecture: true,
            extraReason: req.reason,
            totalStudents: 0,
            presentCount: 0,
            absentCount: 0,
            odCount: 0,
            detailsJson: JSON.stringify({
              requestId: req.id,
              nextStatus: ExtraLectureApprovalStatus.APPROVED,
              hoiRemarks: remarks,
            }),
            isDeleted: false,
          }),
        );

        if (req.attendancePayload) {
          let draftItems: Array<{
            studentUserId: number;
            status: AttendanceStatus;
            remarks?: string | null;
          }> = [];
          const rawPayload: unknown = req.attendancePayload;
          if (Array.isArray(rawPayload)) {
            draftItems = rawPayload as typeof draftItems;
          } else if (typeof rawPayload === 'string') {
            try {
              const parsed = JSON.parse(rawPayload) as unknown;
              if (Array.isArray(parsed)) {
                draftItems = parsed as typeof draftItems;
              }
            } catch {
              draftItems = [];
            }
          }

          if (draftItems.length > 0) {
            const dateStr = String(req.attendanceDate).slice(0, 10);
            const existingRows = await attRepo.find({
              where: {
                universityId: actor.universityId,
                subjectId: req.subjectId,
                attendanceDate: dateStr,
                sessionSlot: req.sessionSlot,
              },
              withDeleted: true,
            });
            const existingMap = new Map(
              existingRows.map((row) => [row.studentUserId, row]),
            );

            let presentCount = 0;
            let absentCount = 0;
            let odCount = 0;

            for (const item of draftItems) {
              if (item.status === AttendanceStatus.PRESENT) presentCount += 1;
              else if (item.status === AttendanceStatus.ABSENT) absentCount += 1;
              else odCount += 1;

              const existing = existingMap.get(item.studentUserId);
              if (existing) {
                existing.isDeleted = false;
                existing.deletedAt = null;
                existing.batchId = req.batchId;
                existing.status = item.status;
                existing.remarks = item.remarks ?? null;
                existing.markedByUserId = req.facultyUserId;
                existing.isExtraLecture = true;
                existing.extraReason = req.reason;
                await attRepo.save(existing);
              } else {
                await attRepo.save(
                  attRepo.create({
                    universityId: actor.universityId,
                    batchId: req.batchId,
                    subjectId: req.subjectId,
                    studentUserId: item.studentUserId,
                    markedByUserId: req.facultyUserId,
                    attendanceDate: dateStr,
                    sessionSlot: req.sessionSlot,
                    status: item.status,
                    remarks: item.remarks ?? null,
                    isExtraLecture: true,
                    extraReason: req.reason,
                    isDeleted: false,
                  }),
                );
              }
            }

            await auditRepo.save(
              auditRepo.create({
                universityId: actor.universityId,
                batchId: req.batchId,
                subjectId: req.subjectId,
                attendanceDate: dateStr,
                sessionSlot: req.sessionSlot,
                actorUserId: actor.userId,
                action: 'EXTRA_LECTURE_MARKED',
                isExtraLecture: true,
                extraReason: req.reason,
                totalStudents: draftItems.length,
                presentCount,
                absentCount,
                odCount,
                detailsJson: JSON.stringify({
                  committedFromRequestId: req.id,
                  approvedByHoiId: actor.userId,
                }),
                isDeleted: false,
              }),
            );
          }
        }
      });

      if (dto.action === 'APPROVE' && actor.role === RoleCode.HOD) {
        const hoiIds = await this.findScopedApprovers(
          actor.universityId,
          RoleCode.HOI,
          req.departmentId,
          req.instituteId,
        );
        await this.notificationsService.notifyUsers({
          universityId: actor.universityId,
          userIds: hoiIds,
          excludeUserId: actor.userId,
          type: 'EXTRA_LECTURE_APPROVAL',
          title: `HOI Approval Needed (${req.subject?.code ?? ''})`,
          message: `HOD approved extra lecture request #${req.id} for ${req.subject?.code ?? ''} on ${String(req.attendanceDate).slice(0, 10)}. Awaiting HOI final sign-off.`,
          targetUrl: '/faculty/academic/approvals',
        });
      } else {
        await this.notificationsService.notifyUsers({
          universityId: actor.universityId,
          userIds: [req.facultyUserId],
          excludeUserId: actor.userId,
          type:
            dto.action === 'APPROVE'
              ? 'EXTRA_LECTURE_APPROVED'
              : 'EXTRA_LECTURE_REJECTED',
          title:
            dto.action === 'APPROVE'
              ? `Extra Lecture Approved (${req.subject?.code ?? ''})`
              : `Extra Lecture Rejected (${req.subject?.code ?? ''})`,
          message:
            dto.action === 'APPROVE'
              ? `HOI approved your extra lecture request for ${req.subject?.code ?? ''} on ${String(req.attendanceDate).slice(0, 10)}.`
              : `Your extra lecture request for ${req.subject?.code ?? ''} on ${String(req.attendanceDate).slice(0, 10)} was rejected${remarks ? `: "${remarks}"` : '.'}`,
          targetUrl: '/faculty/academic/attendance',
        });
      }

      const updated = await this.extraLectureRepository.findOne({
        where: { id: req.id, universityId: actor.universityId, isDeleted: false },
        relations: {
          subject: true,
          batch: true,
          department: true,
          institute: true,
          facultyUser: true,
          hodUser: true,
          hoiUser: true,
        },
      });
      return updated ? this.mapExtraLectureRequestDto(updated, actor) : req;
    } catch (err) {
      this.rethrowOrWrapInternal('Reviewing extra lecture request', err);
    }
  }

  async getLowAttendanceReport(
    actor: AuthenticatedUser,
    filters?: {
      subjectId?: number;
      batchId?: number;
      threshold?: number;
      onlyLow?: boolean;
    },
  ) {
    const threshold = Math.min(
      100,
      Math.max(1, Number(filters?.threshold ?? 75)),
    );
    const subjects = await this.listFacultySubjects(actor);
    const filteredSubjects = subjects.filter((s) => {
      if (filters?.subjectId && s.id !== filters.subjectId) return false;
      if (filters?.batchId && s.batchId !== filters.batchId) return false;
      return true;
    });

    if (filteredSubjects.length === 0) {
      return {
        threshold,
        hasSessions: false,
        totalEntries: 0,
        lowCount: 0,
        rows: [],
      };
    }

    const subjectIds = filteredSubjects.map((s) => s.id);
    const batchIds = Array.from(
      new Set(filteredSubjects.map((s) => s.batchId)),
    );

    const [enrollments, aggRows] = await Promise.all([
      this.enrollmentRepository
        .createQueryBuilder('e')
        .innerJoinAndSelect('e.studentUser', 'stu')
        .where('e.universityId = :universityId', {
          universityId: actor.universityId,
        })
        .andWhere('e.batchId IN (:...batchIds)', { batchIds })
        .andWhere('e.isDeleted = :isDeleted', { isDeleted: false })
        .andWhere('stu.isActive = :isActive', { isActive: true })
        .orderBy('e.enrollmentNo', 'ASC')
        .getMany(),
      this.dataSource.query(
        `SELECT subject_id AS subjectId,
                student_user_id AS studentUserId,
                COUNT(*) AS totalClasses,
                SUM(CASE WHEN status = 'PRESENT' THEN 1 ELSE 0 END) AS presentCount,
                SUM(CASE WHEN status = 'OD' THEN 1 ELSE 0 END) AS odCount,
                SUM(CASE WHEN status = 'ABSENT' THEN 1 ELSE 0 END) AS absentCount
         FROM \`${TABLE_NAMES.ATTENDANCE_RECORDS}\`
         WHERE university_id = ?
           AND subject_id IN (${subjectIds.map(() => '?').join(', ')})
           AND is_deleted = 0
         GROUP BY subject_id, student_user_id`,
        [actor.universityId, ...subjectIds],
      ) as Promise<
        Array<{
          subjectId: number;
          studentUserId: number;
          totalClasses: string | number;
          presentCount: string | number;
          odCount: string | number;
          absentCount: string | number;
        }>
      >,
    ]);

    const enrollmentsByBatch = new Map<number, StudentEnrollment[]>();
    for (const enr of enrollments) {
      const list = enrollmentsByBatch.get(enr.batchId) ?? [];
      list.push(enr);
      enrollmentsByBatch.set(enr.batchId, list);
    }

    const statsMap = new Map<
      string,
      {
        totalClasses: number;
        presentCount: number;
        odCount: number;
        absentCount: number;
      }
    >();
    for (const row of aggRows) {
      statsMap.set(`${row.subjectId}:${row.studentUserId}`, {
        totalClasses: Number(row.totalClasses ?? 0),
        presentCount: Number(row.presentCount ?? 0),
        odCount: Number(row.odCount ?? 0),
        absentCount: Number(row.absentCount ?? 0),
      });
    }

    const rows: Array<{
      subjectId: number;
      subjectCode: string;
      subjectName: string;
      batchId: number;
      batchName: string;
      studentUserId: number;
      studentName: string;
      enrollmentNo: string;
      totalClasses: number;
      presentCount: number;
      odCount: number;
      absentCount: number;
      attendedCount: number;
      percentage: number;
      isLow: boolean;
    }> = [];

    for (const subj of filteredSubjects) {
      const batchStudents = enrollmentsByBatch.get(subj.batchId) ?? [];
      for (const enr of batchStudents) {
        const st = statsMap.get(`${subj.id}:${enr.studentUserId}`) ?? {
          totalClasses: 0,
          presentCount: 0,
          odCount: 0,
          absentCount: 0,
        };
        const attendedCount = st.presentCount + st.odCount;
        const percentage =
          st.totalClasses > 0
            ? Math.round((attendedCount / st.totalClasses) * 1000) / 10
            : 100;
        const isLow = st.totalClasses > 0 && percentage < threshold;

        if (filters?.onlyLow && !isLow) {
          continue;
        }

        rows.push({
          subjectId: subj.id,
          subjectCode: subj.code,
          subjectName: subj.name,
          batchId: subj.batchId,
          batchName: subj.batch.name,
          studentUserId: enr.studentUserId,
          studentName: enr.studentUser.fullName,
          enrollmentNo: enr.studentUser.enrollmentNo ?? enr.enrollmentNo,
          totalClasses: st.totalClasses,
          presentCount: st.presentCount,
          odCount: st.odCount,
          absentCount: st.absentCount,
          attendedCount,
          percentage,
          isLow,
        });
      }
    }

    rows.sort((a, b) => Number(b.isLow) - Number(a.isLow) || a.percentage - b.percentage);

    const hasSessions = aggRows.some((r) => Number(r.totalClasses ?? 0) > 0);
    return {
      threshold,
      hasSessions,
      totalEntries: rows.length,
      lowCount: rows.filter((r) => r.isLow).length,
      rows,
    };
  }

  async listMaterialsForFaculty(
    actor: AuthenticatedUser,
    filters?: { subjectId?: number; materialType?: AcademicMaterialType },
  ) {
    const subjects = await this.listFacultySubjects(actor);
    const subjectIds = subjects
      .filter((s) => !filters?.subjectId || s.id === filters.subjectId)
      .map((s) => s.id);
    if (subjectIds.length === 0) return [];

    const qb = this.materialRepository
      .createQueryBuilder('m')
      .innerJoinAndSelect('m.subject', 'subj')
      .innerJoinAndSelect('m.batch', 'batch')
      .leftJoinAndSelect('m.uploadedByUser', 'uploader')
      .where('m.universityId = :universityId', {
        universityId: actor.universityId,
      })
      .andWhere('m.subjectId IN (:...subjectIds)', { subjectIds })
      .andWhere('m.isDeleted = :isDeleted', { isDeleted: false })
      .andWhere('subj.isDeleted = :subjDeleted', { subjDeleted: false })
      .orderBy('m.createdAt', 'DESC');

    if (filters?.materialType) {
      qb.andWhere('m.materialType = :materialType', {
        materialType: filters.materialType,
      });
    }

    const items = await qb.getMany();
    return items.map((m) => ({
      id: m.id,
      subjectId: m.subjectId,
      subjectCode: m.subject.code,
      subjectName: m.subject.name,
      batchName: m.batch.name,
      subject: { id: m.subject.id, code: m.subject.code, name: m.subject.name },
      batchId: m.batchId,
      batch: { id: m.batch.id, code: m.batch.code, name: m.batch.name },
      materialType: m.materialType,
      title: m.title,
      description: m.description ?? null,
      dueDate: m.dueDate ? String(m.dueDate).slice(0, 10) : null,
      fileName: m.fileName ?? null,
      mimeType: m.mimeType ?? null,
      fileSize: m.fileSize ?? null,
      fileUrl: m.fileUrl ?? null,
      hasDownloadableFile: Boolean(m.storagePath),
      uploadedByName: m.uploadedByUser?.fullName ?? 'Faculty',
      uploadedBy: m.uploadedByUser
        ? { id: m.uploadedByUser.id, fullName: m.uploadedByUser.fullName }
        : null,
      createdAt: m.createdAt,
    }));
  }

  async createMaterialForFaculty(
    actor: AuthenticatedUser,
    dto: CreateAcademicMaterialDto,
    file?: Express.Multer.File,
  ) {
    const subject = await this.resolveSubjectInTenant(
      actor.universityId,
      dto.subjectId,
    );
    this.assertFacultySubjectAccess(actor, subject);

    if (!file && !dto.fileUrl) {
      throw new BadRequestException(
        'Upload a file or provide a valid http(s) resource link',
      );
    }

    let storagePath: string | null = null;
    let fileName: string | null = null;
    let mimeType: string | null = null;
    let fileSize: number | null = null;

    if (file) {
      const ext = path.extname(file.originalname || '').toLowerCase();
      if (ext && !ALLOWED_MATERIAL_EXTENSIONS.has(ext)) {
        throw new BadRequestException(
          `Unsupported file type '${ext}'. Allowed: PDF, Office docs, CSV, TXT, ZIP, PNG, JPG.`,
        );
      }

      const uploadRoot = this.getUploadRoot();
      const relDir = path.join(String(actor.universityId), String(subject.id));
      const absDir = path.join(uploadRoot, relDir);
      await fs.mkdir(absDir, { recursive: true });

      const safeName = this.sanitizeOriginalName(file.originalname);
      const storedName = `${Date.now()}_${randomUUID().slice(0, 8)}_${safeName}`;
      const absPath = path.join(absDir, storedName);
      await fs.writeFile(absPath, file.buffer);

      storagePath = path.join(relDir, storedName);
      fileName = safeName;
      mimeType = file.mimetype || 'application/octet-stream';
      fileSize = file.size;
    }

    const saved = await this.materialRepository.save(
      this.materialRepository.create({
        universityId: actor.universityId,
        batchId: subject.batchId,
        subjectId: subject.id,
        uploadedByUserId: actor.userId,
        materialType: dto.materialType ?? AcademicMaterialType.NOTE,
        title: dto.title.trim(),
        description: dto.description ?? null,
        dueDate: dto.dueDate ?? null,
        fileName,
        mimeType,
        fileSize,
        storagePath,
        fileUrl: dto.fileUrl ?? null,
        isDeleted: false,
      }),
    );

    const list = await this.listMaterialsForFaculty(actor, {
      subjectId: subject.id,
    });
    return list.find((m) => m.id === saved.id) ?? saved;
  }

  async deleteMaterialForFaculty(
    actor: AuthenticatedUser,
    id: number,
  ): Promise<{ ok: true }> {
    const material = await this.materialRepository.findOne({
      where: { id, universityId: actor.universityId, isDeleted: false },
      relations: { subject: true },
    });
    if (!material) {
      throw new NotFoundException(`Academic material #${id} not found`);
    }
    this.assertFacultySubjectAccess(actor, material.subject);

    material.isDeleted = true;
    material.deletedAt = new Date();
    await this.materialRepository.save(material);
    return { ok: true };
  }

  async downloadMaterialForUser(
    actor: AuthenticatedUser,
    materialId: number,
  ): Promise<{ absPath: string; fileName: string; mimeType: string }> {
    const material = await this.materialRepository.findOne({
      where: {
        id: materialId,
        universityId: actor.universityId,
        isDeleted: false,
      },
      relations: { subject: true },
    });
    if (!material) {
      throw new NotFoundException(`Academic material #${materialId} not found`);
    }

    if (actor.role === RoleCode.STUDENT) {
      const enrolled = await this.enrollmentRepository.findOne({
        where: {
          universityId: actor.universityId,
          batchId: material.batchId,
          studentUserId: actor.userId,
          isDeleted: false,
        },
      });
      if (!enrolled) {
        throw new ForbiddenException(
          'You are not enrolled in this batch to download this material',
        );
      }
    } else if (actor.role === RoleCode.FACULTY || actor.role === RoleCode.HOD) {
      this.assertFacultySubjectAccess(actor, material.subject);
    }

    if (!material.storagePath) {
      throw new BadRequestException(
        'This material only contains an external URL and has no stored file',
      );
    }

    const uploadRoot = this.getUploadRoot();
    const absPath = path.resolve(uploadRoot, material.storagePath);
    if (!absPath.startsWith(`${uploadRoot}${path.sep}`)) {
      throw new ForbiddenException('Invalid file storage path');
    }

    try {
      await fs.access(absPath);
    } catch {
      throw new NotFoundException('Uploaded material file is unavailable on disk');
    }

    return {
      absPath,
      fileName: material.fileName || 'study-material',
      mimeType: material.mimeType || 'application/octet-stream',
    };
  }

  // ==================== STUDENT ENDPOINTS ====================

  private async getStudentActiveBatchIds(
    actor: AuthenticatedUser,
  ): Promise<AcademicBatch[]> {
    const enrollments = await this.enrollmentRepository
      .createQueryBuilder('e')
      .innerJoinAndSelect('e.batch', 'batch')
      .leftJoinAndSelect('batch.department', 'dept')
      .where('e.universityId = :universityId', {
        universityId: actor.universityId,
      })
      .andWhere('e.studentUserId = :studentUserId', {
        studentUserId: actor.userId,
      })
      .andWhere('e.isDeleted = :isDeleted', { isDeleted: false })
      .andWhere('batch.isDeleted = :batchDeleted', { batchDeleted: false })
      .andWhere('batch.isActive = :isActive', { isActive: true })
      .getMany();

    return enrollments.map((e) => e.batch);
  }

  async getStudentSubjects(actor: AuthenticatedUser) {
    const batches = await this.getStudentActiveBatchIds(actor);
    if (batches.length === 0) {
      return { batches: [], subjects: [] };
    }

    const batchIds = batches.map((b) => b.id);
    const subjects = await this.subjectRepository
      .createQueryBuilder('s')
      .innerJoinAndSelect('s.batch', 'batch')
      .leftJoinAndSelect('s.facultyUser', 'faculty')
      .leftJoinAndSelect('s.department', 'dept')
      .where('s.universityId = :universityId', {
        universityId: actor.universityId,
      })
      .andWhere('s.batchId IN (:...batchIds)', { batchIds })
      .andWhere('s.isDeleted = :isDeleted', { isDeleted: false })
      .andWhere('s.isActive = :isActive', { isActive: true })
      .orderBy('s.name', 'ASC')
      .getMany();

    return {
      batches: batches.map((b) => ({
        id: b.id,
        code: b.code,
        name: b.name,
        programName: b.programName ?? null,
        semester: b.semester ?? null,
        division: b.division ?? null,
        academicYear: b.academicYear ?? null,
        departmentName: b.department?.name ?? null,
      })),
      subjects: subjects.map((s) => ({
        id: s.id,
        code: s.code,
        name: s.name,
        subjectType: s.subjectType,
        credits: Number(s.credits ?? 4),
        semester: s.semester ?? s.batch.semester ?? null,
        batchId: s.batchId,
        batchName: s.batch.name,
        facultyName: s.facultyUser?.fullName ?? 'TBA',
        facultyEmail: s.facultyUser?.email ?? null,
      })),
    };
  }

  async getStudentTimetable(actor: AuthenticatedUser) {
    const batches = await this.getStudentActiveBatchIds(actor);
    if (batches.length === 0) {
      return { batches: [], publishedVersion: 0, slots: [] };
    }

    const batchIds = batches.map((b) => b.id);
    const allPublished = await this.timetableRepository
      .createQueryBuilder('tt')
      .innerJoinAndSelect('tt.batch', 'batch')
      .innerJoinAndSelect('tt.subject', 'subject')
      .leftJoinAndSelect('tt.facultyUser', 'faculty')
      .where('tt.universityId = :universityId', {
        universityId: actor.universityId,
      })
      .andWhere('tt.batchId IN (:...batchIds)', { batchIds })
      .andWhere('tt.status = :status', { status: TimetableStatus.PUBLISHED })
      .andWhere('tt.isDeleted = :isDeleted', { isDeleted: false })
      .andWhere('tt.isActive = :isActive', { isActive: true })
      .andWhere('subject.isDeleted = :subjDeleted', { subjDeleted: false })
      .getMany();

    const maxVerByBatch = new Map<number, number>();
    for (const row of allPublished) {
      const ver = Number(row.version ?? 1);
      maxVerByBatch.set(
        row.batchId,
        Math.max(maxVerByBatch.get(row.batchId) ?? 0, ver),
      );
    }

    const slots = allPublished.filter(
      (row) => Number(row.version ?? 1) === (maxVerByBatch.get(row.batchId) ?? 1),
    );

    slots.sort(
      (a, b) =>
        (DAY_ORDER[a.dayOfWeek] ?? 99) - (DAY_ORDER[b.dayOfWeek] ?? 99) ||
        a.startTime.localeCompare(b.startTime),
    );

    const publishedVersion = Array.from(maxVerByBatch.values()).reduce(
      (acc, v) => Math.max(acc, v),
      0,
    );

    return {
      publishedVersion,
      batches: batches.map((b) => ({
        id: b.id,
        code: b.code,
        name: b.name,
        publishedVersion: maxVerByBatch.get(b.id) ?? 0,
      })),
      slots: slots.map((t) => ({
        id: t.id,
        dayOfWeek: t.dayOfWeek,
        startTime: t.startTime,
        endTime: t.endTime,
        roomNo: t.roomCode ?? t.roomNo ?? null,
        roomCode: t.roomCode ?? t.roomNo ?? null,
        sessionType: t.slotType ?? t.sessionType,
        slotType: t.slotType ?? t.sessionType,
        version: Number(t.version ?? 1),
        status: t.status,
        batchName: t.batch.name,
        subjectId: t.subjectId,
        subjectCode: t.subject.code,
        subjectName: t.subject.name,
        facultyName: t.facultyUser?.fullName ?? 'TBA',
      })),
    };
  }

  async getStudentAttendance(actor: AuthenticatedUser) {
    const { subjects } = await this.getStudentSubjects(actor);
    if (subjects.length === 0) {
      return {
        overallPercentage: 100,
        totalClasses: 0,
        attendedClasses: 0,
        subjects: [],
        recentLogs: [],
      };
    }

    const subjectIds = subjects.map((s) => s.id);
    const [aggRows, recentLogs] = await Promise.all([
      this.dataSource.query(
        `SELECT subject_id AS subjectId,
                COUNT(*) AS totalClasses,
                SUM(CASE WHEN status = 'PRESENT' THEN 1 ELSE 0 END) AS presentCount,
                SUM(CASE WHEN status = 'OD' THEN 1 ELSE 0 END) AS odCount,
                SUM(CASE WHEN status = 'ABSENT' THEN 1 ELSE 0 END) AS absentCount
         FROM \`${TABLE_NAMES.ATTENDANCE_RECORDS}\`
         WHERE university_id = ?
           AND student_user_id = ?
           AND subject_id IN (${subjectIds.map(() => '?').join(', ')})
           AND is_deleted = 0
         GROUP BY subject_id`,
        [actor.universityId, actor.userId, ...subjectIds],
      ) as Promise<
        Array<{
          subjectId: number;
          totalClasses: string | number;
          presentCount: string | number;
          odCount: string | number;
          absentCount: string | number;
        }>
      >,
      this.attendanceRepository.find({
        where: {
          universityId: actor.universityId,
          studentUserId: actor.userId,
          subjectId: In(subjectIds),
          isDeleted: false,
        },
        relations: { subject: true },
        order: { attendanceDate: 'DESC', id: 'DESC' },
        take: 40,
      }),
    ]);

    const aggMap = new Map(
      aggRows.map((r) => [
        Number(r.subjectId),
        {
          totalClasses: Number(r.totalClasses ?? 0),
          presentCount: Number(r.presentCount ?? 0),
          odCount: Number(r.odCount ?? 0),
          absentCount: Number(r.absentCount ?? 0),
        },
      ]),
    );

    let overallTotal = 0;
    let overallAttended = 0;

    const subjectStats = subjects.map((s) => {
      const st = aggMap.get(s.id) ?? {
        totalClasses: 0,
        presentCount: 0,
        odCount: 0,
        absentCount: 0,
      };
      const attended = st.presentCount + st.odCount;
      overallTotal += st.totalClasses;
      overallAttended += attended;
      const percentage =
        st.totalClasses > 0
          ? Math.round((attended / st.totalClasses) * 1000) / 10
          : 100;

      return {
        subjectId: s.id,
        code: s.code,
        name: s.name,
        facultyName: s.facultyName,
        totalClasses: st.totalClasses,
        presentCount: st.presentCount,
        odCount: st.odCount,
        absentCount: st.absentCount,
        attendedCount: attended,
        percentage,
        belowThreshold: st.totalClasses > 0 && percentage < 75,
      };
    });

    const overallPercentage =
      overallTotal > 0
        ? Math.round((overallAttended / overallTotal) * 1000) / 10
        : 100;

    return {
      overallPercentage,
      totalClasses: overallTotal,
      attendedClasses: overallAttended,
      subjects: subjectStats,
      recentLogs: recentLogs.map((log) => ({
        id: log.id,
        subjectId: log.subjectId,
        subjectCode: log.subject?.code ?? '',
        subjectName: log.subject?.name ?? '',
        attendanceDate: String(log.attendanceDate).slice(0, 10),
        sessionSlot: log.sessionSlot,
        status: log.status,
        remarks: log.remarks ?? null,
      })),
    };
  }

  async listMaterialsForStudent(
    actor: AuthenticatedUser,
    filters?: { subjectId?: number; materialType?: AcademicMaterialType },
  ) {
    const batches = await this.getStudentActiveBatchIds(actor);
    if (batches.length === 0) return [];

    const batchIds = batches.map((b) => b.id);
    const qb = this.materialRepository
      .createQueryBuilder('m')
      .innerJoinAndSelect('m.subject', 'subj')
      .innerJoinAndSelect('m.batch', 'batch')
      .leftJoinAndSelect('m.uploadedByUser', 'uploader')
      .where('m.universityId = :universityId', {
        universityId: actor.universityId,
      })
      .andWhere('m.batchId IN (:...batchIds)', { batchIds })
      .andWhere('m.isDeleted = :isDeleted', { isDeleted: false })
      .andWhere('subj.isDeleted = :subjDeleted', { subjDeleted: false })
      .orderBy('m.createdAt', 'DESC');

    if (filters?.subjectId) {
      qb.andWhere('m.subjectId = :subjectId', { subjectId: filters.subjectId });
    }
    if (filters?.materialType) {
      qb.andWhere('m.materialType = :materialType', {
        materialType: filters.materialType,
      });
    }

    const items = await qb.getMany();
    return items.map((m) => ({
      id: m.id,
      subjectId: m.subjectId,
      subjectCode: m.subject.code,
      subjectName: m.subject.name,
      batchName: m.batch.name,
      materialType: m.materialType,
      title: m.title,
      description: m.description ?? null,
      dueDate: m.dueDate ? String(m.dueDate).slice(0, 10) : null,
      fileName: m.fileName ?? null,
      fileSize: m.fileSize ?? null,
      fileUrl: m.fileUrl ?? null,
      hasDownloadableFile: Boolean(m.storagePath),
      uploadedByName: m.uploadedByUser?.fullName ?? 'Faculty',
      createdAt: m.createdAt,
    }));
  }
}
