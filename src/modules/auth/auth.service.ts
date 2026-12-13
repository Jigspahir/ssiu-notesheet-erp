import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { DataSource, Repository } from 'typeorm';
import { TABLE_NAMES } from '../../common/constants';
import { AuditAction } from '../../common/enums';
import {
  AuthenticatedUser,
  JwtPayload,
  RequestMeta,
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

  async login(dto: LoginDto, meta?: RequestMeta): Promise<LoginResult> {
    const user = await this.validateCredentials(dto);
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
    const tenantScope = resolveTenantScope(authUser);
    const payload: JwtPayload = {
      sub: authUser.userId,
      role: authUser.role,
      universityId: authUser.universityId,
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

  private async validateCredentials(dto: LoginDto): Promise<User> {
    const query = this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .innerJoinAndSelect('user.role', 'role')
      .innerJoinAndSelect('user.university', 'university')
      .leftJoinAndSelect('user.institute', 'institute')
      .leftJoinAndSelect('user.department', 'department')
      .leftJoinAndSelect('user.office', 'office')
      .where('LOWER(user.email) = LOWER(:email)', { email: dto.email.trim() });

    if (dto.universityCode?.trim()) {
      query.andWhere('university.code = :universityCode', {
        universityCode: dto.universityCode.trim(),
      });
    }

    const matches = await query.getMany();
    if (matches.length === 0) {
      throw new UnauthorizedException('Invalid email or password');
    }
    if (matches.length > 1) {
      throw new UnauthorizedException(
        'Multiple universities match this email; specify universityCode',
      );
    }

    const user = matches[0];
    if (!user.isActive || !user.university?.isActive || !user.role) {
      throw new UnauthorizedException('Account or university is inactive');
    }

    if (!user.passwordHash) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const passwordValid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordValid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    return user;
  }
}
