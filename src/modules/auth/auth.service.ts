import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { DataSource, Repository } from 'typeorm';
import { TABLE_NAMES } from '../../common/constants';
import { AuditAction, RoleCode } from '../../common/enums';
import {
  AuthenticatedUser,
  JwtPayload,
  RequestMeta,
  TenantContext,
  TenantScope,
} from '../../common/interfaces';
import { resolveTenantScope, toAuthenticatedUser } from '../../common/utils';
import { AuditService } from '../audit-logs';
import { User } from '../core/entities';
import { LoginDto } from './dto/login.dto';

export interface LoginResult {
  accessToken: string;
  user: AuthenticatedUser;
  scope: TenantScope;
}

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly jwtService: JwtService,
    private readonly auditService: AuditService,
  ) {}

  async login(
    dto: LoginDto,
    meta?: RequestMeta,
    tenant?: TenantContext,
    isPlatformAdminHost = false,
  ): Promise<LoginResult> {
    const user = await this.validateCredentials(dto, tenant, isPlatformAdminHost);
    const now = new Date();

    await this.dataSource.transaction(async (manager) => {
      await manager.getRepository(User).update(
        { id: user.id },
        { lastLoginAt: now },
      );

      await this.auditService.log(
        {
          universityId: user.universityId,
          userId: user.id,
          action: AuditAction.LOGIN,
          tableName: TABLE_NAMES.USERS,
          recordId: user.id,
          oldValues: { lastLoginAt: user.lastLoginAt },
          newValues: {
            lastLoginAt: now,
            email: user.email,
            roleCode: user.role.code,
            universityCode: user.university.code,
          },
          ipAddress: meta?.ipAddress ?? null,
          userAgent: meta?.userAgent ?? null,
        },
        manager,
      );
    });

    const authUser = toAuthenticatedUser(user);
    const isPlatformSuperAdmin = authUser.role === RoleCode.SUPER_ADMIN;
    const activeTenantId = isPlatformSuperAdmin
      ? null
      : (tenant?.id ?? authUser.universityId);
    const tenantScope = resolveTenantScope({
      ...authUser,
      universityId: isPlatformSuperAdmin ? 0 : authUser.universityId,
    });
    const payload: JwtPayload = {
      sub: authUser.userId,
      role: authUser.role,
      universityId: authUser.universityId,
      tenantId: activeTenantId,
      departmentId: authUser.departmentId,
      email: authUser.email,
    };

    const accessToken = await this.jwtService.signAsync(payload);

    return {
      accessToken,
      user: authUser,
      scope: tenantScope,
    };
  }

  private async validateCredentials(
    dto: LoginDto,
    tenant?: TenantContext,
    isPlatformAdminHost = false,
  ): Promise<User> {
    const rawIdentifier = (dto.identifier ?? dto.email ?? '').trim();
    if (!rawIdentifier) {
      throw new UnauthorizedException(
        'Email or Enrollment Number and password are required',
      );
    }

    const query = this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .innerJoinAndSelect('user.role', 'role')
      .innerJoinAndSelect('user.university', 'university')
      .leftJoinAndSelect('user.institute', 'institute')
      .leftJoinAndSelect('user.department', 'department')
      .leftJoinAndSelect('user.office', 'office')
      .where(
        '(LOWER(user.email) = LOWER(:ident) OR (user.enrollmentNo IS NOT NULL AND LOWER(user.enrollmentNo) = LOWER(:ident)))',
        { ident: rawIdentifier },
      );

    if (tenant) {
      query.andWhere(
        '(university.id = :tenantUniversityId OR role.code = :superAdminRole)',
        {
          tenantUniversityId: tenant.id,
          superAdminRole: RoleCode.SUPER_ADMIN,
        },
      );
    }

    if (dto.universityCode?.trim()) {
      const codeUpper = dto.universityCode.trim().toUpperCase();
      if (tenant && codeUpper !== tenant.code.toUpperCase()) {
        throw new UnauthorizedException(
          'University code does not match this portal domain',
        );
      }
      query.andWhere('UPPER(university.code) = :universityCode', {
        universityCode: codeUpper,
      });
    }

    const matches = await query.getMany();
    if (matches.length === 0) {
      throw new UnauthorizedException('Invalid credentials');
    }

    let user = matches[0];
    if (matches.length > 1) {
      const tenantMatch = tenant
        ? matches.find((m) => m.universityId === tenant.id)
        : undefined;
      if (!tenantMatch) {
        throw new UnauthorizedException(
          'Multiple universities match this identifier; specify universityCode',
        );
      }
      user = tenantMatch;
    }

    const isPlatformSuperAdmin = user.role?.code === RoleCode.SUPER_ADMIN;

    if (isPlatformAdminHost && !isPlatformSuperAdmin) {
      throw new UnauthorizedException(
        'Only Platform Super Admins may sign in on the master admin portal.',
      );
    }

    if (tenant && !isPlatformSuperAdmin && user.universityId !== tenant.id) {
      throw new UnauthorizedException(
        'Your account does not belong to this university portal',
      );
    }
    if (!user.isActive) {
      throw new UnauthorizedException(
        'Account is deactivated. Please contact administration.',
      );
    }
    if (!user.university?.isActive || !user.role) {
      throw new UnauthorizedException('Account or university is inactive');
    }

    if (!user.passwordHash) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const passwordValid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    return user;
  }
}
