import 'reflect-metadata';
import * as bcrypt from 'bcrypt';
import { EntityManager } from 'typeorm';
import { ROLE_DEFINITIONS } from '../../common/constants';
import { RoleCode } from '../../common/enums';
import {
  Course,
  Department,
  Role,
  Semester,
  Subject,
  University,
  User,
} from '../../modules/core/entities';
import { AppDataSource } from '../data-source';
import {
  SEED_COURSES,
  SEED_DEPARTMENTS,
  SEED_SEMESTERS,
  SEED_SUBJECTS,
  SEED_UNIVERSITY,
  SEED_USERS,
} from './seed.data';

async function upsertUniversity(manager: EntityManager): Promise<University> {
  const repo = manager.getRepository(University);
  const existing = await repo.findOne({ where: { code: SEED_UNIVERSITY.code } });
  if (existing) {
    return existing;
  }
  return repo.save(repo.create({ ...SEED_UNIVERSITY }));
}

async function upsertRoles(
  manager: EntityManager,
  universityId: number,
): Promise<Map<RoleCode, Role>> {
  const repo = manager.getRepository(Role);
  const roleMap = new Map<RoleCode, Role>();

  for (const def of ROLE_DEFINITIONS) {
    let role = await repo.findOne({
      where: { universityId, code: def.code },
    });
    if (!role) {
      role = await repo.save(
        repo.create({
          universityId,
          code: def.code,
          name: def.name,
          description: def.description,
          hierarchyLevel: def.hierarchyLevel,
          isSystem: def.isSystem,
        }),
      );
    }
    roleMap.set(def.code, role);
  }

  return roleMap;
}

async function upsertDepartments(
  manager: EntityManager,
  universityId: number,
): Promise<Map<string, Department>> {
  const repo = manager.getRepository(Department);
  const deptMap = new Map<string, Department>();

  // First pass creates root nodes, second pass creates child departments/offices.
  const ordered = [
    ...SEED_DEPARTMENTS.filter((d) => !d.parentCode),
    ...SEED_DEPARTMENTS.filter((d) => Boolean(d.parentCode)),
  ];

  for (const item of ordered) {
    let dept = await repo.findOne({
      where: { universityId, code: item.code },
    });
    if (!dept) {
      const parentId = item.parentCode
        ? (deptMap.get(item.parentCode)?.id ?? null)
        : null;
      dept = await repo.save(
        repo.create({
          universityId,
          parentId,
          code: item.code,
          name: item.name,
          type: item.type,
          isActive: true,
        }),
      );
    }
    deptMap.set(item.code, dept);
  }

  return deptMap;
}

async function upsertCourses(
  manager: EntityManager,
  universityId: number,
  deptMap: Map<string, Department>,
): Promise<Map<string, Course>> {
  const repo = manager.getRepository(Course);
  const courseMap = new Map<string, Course>();

  for (const item of SEED_COURSES) {
    let course = await repo.findOne({
      where: { universityId, code: item.code },
    });
    if (!course) {
      const department = deptMap.get(item.departmentCode);
      if (!department) {
        throw new Error(`Missing department '${item.departmentCode}' for course '${item.code}'`);
      }
      course = await repo.save(
        repo.create({
          universityId,
          departmentId: department.id,
          code: item.code,
          name: item.name,
          durationYears: item.durationYears,
          totalSemesters: item.totalSemesters,
          isActive: true,
        }),
      );
    }
    courseMap.set(item.code, course);
  }

  return courseMap;
}

async function upsertSemesters(
  manager: EntityManager,
  universityId: number,
  courseMap: Map<string, Course>,
): Promise<Map<string, Semester>> {
  const repo = manager.getRepository(Semester);
  const semesterMap = new Map<string, Semester>();

  for (const item of SEED_SEMESTERS) {
    const course = courseMap.get(item.courseCode);
    if (!course) {
      throw new Error(`Missing course '${item.courseCode}' for semester ${item.semesterNumber}`);
    }

    let semester = await repo.findOne({
      where: {
        universityId,
        courseId: course.id,
        semesterNumber: item.semesterNumber,
      },
    });
    if (!semester) {
      semester = await repo.save(
        repo.create({
          universityId,
          courseId: course.id,
          semesterNumber: item.semesterNumber,
          name: item.name,
          academicYear: item.academicYear,
          isActive: true,
        }),
      );
    }
    semesterMap.set(`${item.courseCode}:${item.semesterNumber}`, semester);
  }

  return semesterMap;
}

async function upsertSubjects(
  manager: EntityManager,
  universityId: number,
  deptMap: Map<string, Department>,
  courseMap: Map<string, Course>,
  semesterMap: Map<string, Semester>,
): Promise<void> {
  const repo = manager.getRepository(Subject);

  for (const item of SEED_SUBJECTS) {
    const existing = await repo.findOne({
      where: { universityId, code: item.code },
    });
    if (existing) {
      continue;
    }

    const department = deptMap.get(item.departmentCode);
    const course = courseMap.get(item.courseCode);
    const semester = semesterMap.get(`${item.courseCode}:${item.semesterNumber}`);

    if (!department || !course || !semester) {
      throw new Error(`Missing academic parent reference for subject '${item.code}'`);
    }

    await repo.save(
      repo.create({
        universityId,
        departmentId: department.id,
        courseId: course.id,
        semesterId: semester.id,
        code: item.code,
        name: item.name,
        credits: item.credits,
        isActive: true,
      }),
    );
  }
}

async function upsertUsers(
  manager: EntityManager,
  universityId: number,
  roleMap: Map<RoleCode, Role>,
  deptMap: Map<string, Department>,
): Promise<void> {
  const repo = manager.getRepository(User);
  const defaultPassword = process.env.SEED_DEFAULT_PASSWORD ?? 'Password@123';
  const passwordHash = await bcrypt.hash(defaultPassword, 10);

  for (const item of SEED_USERS) {
    const existing = await repo.findOne({
      where: { universityId, email: item.email },
    });
    if (existing) {
      continue;
    }

    const role = roleMap.get(item.roleCode);
    const department = deptMap.get(item.departmentCode);
    if (!role || !department) {
      throw new Error(`Missing role or department for user '${item.email}'`);
    }

    const userPasswordHash = item.passwordEnv
      ? await bcrypt.hash(item.passwordEnv, 10)
      : passwordHash;

    await repo.save(
      repo.create({
        universityId,
        roleId: role.id,
        departmentId: department.id,
        employeeCode: item.employeeCode,
        fullName: item.fullName,
        email: item.email,
        passwordHash: userPasswordHash,
        designation: item.designation,
        isActive: true,
        isSuperAdmin: Boolean(item.isSuperAdmin),
      }),
    );
  }
}

export async function runSeed(): Promise<void> {
  await AppDataSource.initialize();

  try {
    await AppDataSource.transaction(async (manager) => {
      const university = await upsertUniversity(manager);
      const roleMap = await upsertRoles(manager, university.id);
      const deptMap = await upsertDepartments(manager, university.id);
      const courseMap = await upsertCourses(manager, university.id, deptMap);
      const semesterMap = await upsertSemesters(manager, university.id, courseMap);
      await upsertSubjects(manager, university.id, deptMap, courseMap, semesterMap);
      await upsertUsers(manager, university.id, roleMap, deptMap);
    });

    console.log('Seed completed successfully.');
  } finally {
    await AppDataSource.destroy();
  }
}

if (require.main === module) {
  runSeed().catch((error: unknown) => {
    console.error('Seed failed:', error);
    process.exit(1);
  });
}
