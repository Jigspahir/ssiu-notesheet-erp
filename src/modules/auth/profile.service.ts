import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { TABLE_NAMES } from '../../common/constants';
import { AccessScope, AuditAction, DepartmentType, RoleCode } from '../../common/enums';
import { AuthenticatedUser, RequestMeta } from '../../common/interfaces';
import { getDefaultAccessScopeForRole } from '../../common/utils';
import { AuditService } from '../audit-logs';
import {
  Department,
  ProfileChangeRequest,
  ProfileChangeRequestCategory,
  ProfileChangeRequestStatus,
  User,
} from '../core/entities';
import { CreateProfileChangeRequestDto } from './dto/profile.dto';

export interface UserProfileUnitSummary {
  id: number;
  code: string;
  name: string;
  type: DepartmentType;
}

export interface MyProfileData {
  userId: number;
  fullName: string;
  email: string;
  employeeCode: string | null;
  designation: string | null;
  phone: string | null;
  accessScope: AccessScope;
  assignmentEffectiveFrom: Date | null;
  isActive: boolean;
  lastLoginAt: Date | null;
  role: {
    id: number;
    code: RoleCode;
    name: string;
  } | null;
  university: {
    id: number;
    code: string;
    name: string;
  } | null;
  institute: UserProfileUnitSummary | null;
  department: UserProfileUnitSummary | null;
  office: UserProfileUnitSummary | null;
}

export interface MyProfileChangeRequestItem {
  id: number;
  requestCategory: ProfileChangeRequestCategory;
  requestedDetails: string;
  reason: string;
  status: ProfileChangeRequestStatus;
  adminNotes: string | null;
  reviewedAt: Date | null;
  createdAt: Date;
}

export interface MyProfileResponse {
  profile: MyProfileData;
  changeRequests: MyProfileChangeRequestItem[];
}

function toUnitSummary(unit: Department | null | undefined): UserProfileUnitSummary | null {
  return unit
    ? { id: unit.id, code: unit.code, name: unit.name, type: unit.type }
    : null;
}

@Injectable()
export class ProfileService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(ProfileChangeRequest)
    private readonly changeRequestRepository: Repository<ProfileChangeRequest>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
  ) {}

  async getMyProfile(actor: AuthenticatedUser): Promise<MyProfileResponse> {
    const [user, requests] = await Promise.all([
      this.userRepository.findOne({
        where: { id: actor.userId, universityId: actor.universityId },
        relations: {
          role: true,
          university: true,
          institute: true,
          department: true,
          office: true,
        },
      }),
      this.changeRequestRepository.find({
        where: { userId: actor.userId, universityId: actor.universityId },
        order: { createdAt: 'DESC', id: 'DESC' },
        take: 25,
      }),
    ]);

    if (!user || !user.role) {
      throw new NotFoundException('User profile was not found');
    }

    return {
      profile: {
        userId: user.id,
        fullName: user.fullName,
        email: user.email,
        employeeCode: user.employeeCode,
        designation: user.designation,
        phone: user.phone,
        accessScope: user.accessScope ?? getDefaultAccessScopeForRole(user.role.code),
        assignmentEffectiveFrom: user.assignmentEffectiveFrom ?? user.createdAt ?? null,
        isActive: user.isActive,
        lastLoginAt: user.lastLoginAt,
        role: {
          id: user.role.id,
          code: user.role.code,
          name: user.role.name,
        },
        university: user.university
          ? {
              id: user.university.id,
              code: user.university.code,
              name: user.university.name,
            }
          : null,
        institute: toUnitSummary(user.institute),
        department: toUnitSummary(user.department),
        office: toUnitSummary(user.office),
      },
      changeRequests: requests.map((r) => ({
        id: r.id,
        requestCategory: r.requestCategory,
        requestedDetails: r.requestedDetails,
        reason: r.reason,
        status: r.status,
        adminNotes: r.adminNotes,
        reviewedAt: r.reviewedAt,
        createdAt: r.createdAt,
      })),
    };
  }

  async createChangeRequest(
    actor: AuthenticatedUser,
    dto: CreateProfileChangeRequestDto,
    meta?: RequestMeta,
  ): Promise<MyProfileChangeRequestItem> {
    const saved = await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(ProfileChangeRequest);
      const created = await repo.save(
        repo.create({
          universityId: actor.universityId,
          userId: actor.userId,
          requestCategory: dto.requestCategory,
          requestedDetails: dto.requestedDetails.trim(),
          reason: dto.reason.trim(),
          status: ProfileChangeRequestStatus.PENDING,
        }),
      );

      await this.auditService.log(
        {
          universityId: actor.universityId,
          userId: actor.userId,
          action: AuditAction.CREATE,
          tableName: TABLE_NAMES.PROFILE_CHANGE_REQUESTS,
          recordId: created.id,
          newValues: {
            userId: actor.userId,
            userEmail: actor.email,
            roleCode: actor.role,
            requestCategory: created.requestCategory,
            requestedDetails: created.requestedDetails,
            reason: created.reason,
            status: created.status,
          },
          ipAddress: meta?.ipAddress ?? null,
          userAgent: meta?.userAgent ?? null,
        },
        manager,
      );

      return created;
    });

    return {
      id: saved.id,
      requestCategory: saved.requestCategory,
      requestedDetails: saved.requestedDetails,
      reason: saved.reason,
      status: saved.status,
      adminNotes: saved.adminNotes,
      reviewedAt: saved.reviewedAt,
      createdAt: saved.createdAt,
    };
  }
}
