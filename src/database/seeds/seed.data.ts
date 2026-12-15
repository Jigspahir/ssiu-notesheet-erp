import { DepartmentType, RoleCode } from '../../common/enums';

export const SEED_UNIVERSITY = {
  code: 'SSIU',
  slug: 'ssiu',
  name: 'Swarrnim Startup & Innovation University',
  shortName: 'Swarrnim University',
  tagline: "India's First Startup University",
  domain: 'swarrnim.edu.in',
  address: 'Gandhinagar - Bhoyan Rathod, Gujarat, India',
  isActive: true,
} as const;

export interface SeedDepartment {
  code: string;
  name: string;
  type: DepartmentType;
  parentCode?: string;
}

export const SEED_DEPARTMENTS: readonly SeedDepartment[] = [
  {
    code: 'SSCIT',
    name: 'Swarrnim School of Computing & IT',
    type: DepartmentType.INSTITUTE,
  },
  {
    code: 'GEN_ADMIN',
    name: 'General Administration',
    type: DepartmentType.OFFICE,
    parentCode: 'SSCIT',
  },
  {
    code: 'CSE',
    name: 'Computer Science & Engineering',
    type: DepartmentType.DEPARTMENT,
    parentCode: 'SSCIT',
  },
  {
    code: 'RO',
    name: 'Registrar Office',
    type: DepartmentType.OFFICE,
  },
] as const;

export interface SeedCourse {
  code: string;
  name: string;
  departmentCode: string;
  durationYears: number;
  totalSemesters: number;
}

export const SEED_COURSES: readonly SeedCourse[] = [
  {
    code: 'BTECH_CSE',
    name: 'B.Tech in Computer Science & Engineering',
    departmentCode: 'CSE',
    durationYears: 4,
    totalSemesters: 8,
  },
  {
    code: 'MCA',
    name: 'Master of Computer Applications',
    departmentCode: 'CSE',
    durationYears: 2,
    totalSemesters: 4,
  },
] as const;

export interface SeedSemester {
  courseCode: string;
  semesterNumber: number;
  name: string;
  academicYear: string;
}

export const SEED_SEMESTERS: readonly SeedSemester[] = [
  {
    courseCode: 'BTECH_CSE',
    semesterNumber: 1,
    name: 'Semester 1',
    academicYear: '2026-27',
  },
  {
    courseCode: 'BTECH_CSE',
    semesterNumber: 2,
    name: 'Semester 2',
    academicYear: '2026-27',
  },
  {
    courseCode: 'MCA',
    semesterNumber: 1,
    name: 'Semester 1',
    academicYear: '2026-27',
  },
] as const;

export interface SeedSubject {
  code: string;
  name: string;
  departmentCode: string;
  courseCode: string;
  semesterNumber: number;
  credits: string;
}

export const SEED_SUBJECTS: readonly SeedSubject[] = [
  {
    code: 'CS101',
    name: 'Programming in C & Problem Solving',
    departmentCode: 'CSE',
    courseCode: 'BTECH_CSE',
    semesterNumber: 1,
    credits: '4.0',
  },
  {
    code: 'CS102',
    name: 'Discrete Mathematics',
    departmentCode: 'CSE',
    courseCode: 'BTECH_CSE',
    semesterNumber: 1,
    credits: '4.0',
  },
  {
    code: 'CS201',
    name: 'Data Structures & Algorithms',
    departmentCode: 'CSE',
    courseCode: 'BTECH_CSE',
    semesterNumber: 2,
    credits: '4.0',
  },
  {
    code: 'MCA101',
    name: 'Advanced Database Management Systems',
    departmentCode: 'CSE',
    courseCode: 'MCA',
    semesterNumber: 1,
    credits: '4.0',
  },
] as const;

export interface SeedUser {
  employeeCode: string;
  fullName: string;
  email: string;
  roleCode: RoleCode;
  departmentCode: string;
  designation: string;
  isSuperAdmin?: boolean;
  passwordEnv?: string;
}

export const SEED_USERS: readonly SeedUser[] = [
  {
    employeeCode: 'JMG-SADM-001',
    fullName: 'Jay Murlidhar Group Super Admin',
    email: (
      process.env.SUPER_ADMIN_EMAIL ?? 'superadmin@jaymurlidhargroup.co.in'
    )
      .trim()
      .toLowerCase(),
    roleCode: RoleCode.SUPER_ADMIN,
    departmentCode: 'GEN_ADMIN',
    designation: 'Platform SaaS Owner',
    isSuperAdmin: true,
    passwordEnv: process.env.SUPER_ADMIN_PASSWORD ?? 'SuperAdmin@2026',
  },
  {
    employeeCode: 'SSIU-ADM-001',
    fullName: 'ERP System Administrator',
    email: 'admin@swarrnim.edu.in',
    roleCode: RoleCode.ADMIN,
    departmentCode: 'GEN_ADMIN',
    designation: 'System Administrator',
  },
  {
    employeeCode: 'SSIU-FAC-001',
    fullName: 'Prof. Ananya Mehta',
    email: 'ananya.mehta@swarrnim.edu.in',
    roleCode: RoleCode.FACULTY,
    departmentCode: 'CSE',
    designation: 'Assistant Professor',
  },
  {
    employeeCode: 'SSIU-HOD-001',
    fullName: 'Dr. Rajesh Patel',
    email: 'rajesh.patel@swarrnim.edu.in',
    roleCode: RoleCode.HOD,
    departmentCode: 'CSE',
    designation: 'Head of Department (CSE)',
  },
  {
    employeeCode: 'SSIU-HOI-001',
    fullName: 'Dr. Vikram Desai',
    email: 'vikram.desai@swarrnim.edu.in',
    roleCode: RoleCode.HOI,
    departmentCode: 'SSCIT',
    designation: 'Principal / Head of Institute',
  },
  {
    employeeCode: 'SSIU-RO-001',
    fullName: 'Mr. Kiran Joshi',
    email: 'kiran.joshi@swarrnim.edu.in',
    roleCode: RoleCode.RO_OFFICE,
    departmentCode: 'RO',
    designation: 'Deputy Registrar',
  },
  {
    employeeCode: 'SSIU-VP-001',
    fullName: 'Dr. Arvind Shah',
    email: 'arvind.shah@swarrnim.edu.in',
    roleCode: RoleCode.VICE_PRESIDENT,
    departmentCode: 'GEN_ADMIN',
    designation: 'Vice President',
  },
] as const;
