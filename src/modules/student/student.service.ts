import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { AuthenticatedUser } from '../../common/interfaces';
import { User } from '../core/entities';

export interface StudentPortalProfile {
  userId: number;
  fullName: string;
  enrollmentNo: string | null;
  email: string;
  phone: string | null;
  mobileNumber: string | null;
  semester: number | null;
  batchYear: string | null;
  program: string | null;
  isActive: boolean;
  university: {
    id: number;
    code: string;
    slug: string;
    name: string;
    shortName: string | null;
  } | null;
  institute: {
    id: number;
    code: string;
    name: string;
  } | null;
  department: {
    id: number;
    code: string;
    name: string;
  } | null;
  mentor: {
    id: number;
    fullName: string;
    email: string;
    designation: string | null;
    roleName: string | null;
    departmentName: string | null;
  } | null;
}

@Injectable()
export class StudentService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  async getStudentPortalProfile(
    actor: AuthenticatedUser,
  ): Promise<StudentPortalProfile> {
    const user = await this.userRepository.findOne({
      where: { id: actor.userId, universityId: actor.universityId },
      relations: {
        university: true,
        institute: true,
        department: true,
        counselor: { role: true, department: true },
      },
    });

    if (!user) {
      throw new NotFoundException('Student profile record not found');
    }

    return {
      userId: user.id,
      fullName: user.fullName,
      enrollmentNo: user.enrollmentNo ?? null,
      email: user.email,
      phone: user.phone ?? user.mobileNumber ?? null,
      mobileNumber: user.mobileNumber ?? user.phone ?? null,
      semester: user.semester ?? null,
      batchYear: user.batchYear ?? null,
      program: user.program ?? null,
      isActive: Boolean(user.isActive),
      university: user.university
        ? {
            id: user.university.id,
            code: user.university.code,
            slug: user.university.slug,
            name: user.university.name,
            shortName: user.university.shortName ?? null,
          }
        : null,
      institute: user.institute
        ? {
            id: user.institute.id,
            code: user.institute.code,
            name: user.institute.name,
          }
        : null,
      department: user.department
        ? {
            id: user.department.id,
            code: user.department.code,
            name: user.department.name,
          }
        : null,
      mentor:
        user.counselor && user.counselor.isActive
          ? {
              id: user.counselor.id,
              fullName: user.counselor.fullName,
              email: user.counselor.email,
              designation: user.counselor.designation ?? null,
              roleName: user.counselor.role?.name ?? null,
              departmentName: user.counselor.department?.name ?? null,
            }
          : null,
    };
  }
}
