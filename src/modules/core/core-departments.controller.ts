import { Controller, Get, Query } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CurrentTenantScope, CurrentUser, Roles } from '../../common/decorators';
import { DepartmentType, RoleCode } from '../../common/enums';
import type { AuthenticatedUser, TenantScope } from '../../common/interfaces';
import { Department, User } from './entities';

export interface CoInitiatorDirectoryItem {
  id: number;
  fullName: string;
  email: string;
  designation: string | null;
  roleCode: RoleCode | null;
  roleName: string | null;
  instituteId: number | null;
  departmentId: number | null;
  departmentCode: string | null;
  departmentName: string | null;
}

@Controller('departments')
@Roles(
  RoleCode.FACULTY,
  RoleCode.HOD,
  RoleCode.HOI,
  RoleCode.RO_OFFICE,
  RoleCode.VICE_PRESIDENT,
  RoleCode.ACADEMIC_HEAD,
  RoleCode.ACCOUNTS,
  RoleCode.ADMIN,
)
export class CoreDepartmentsController {
  constructor(
    @InjectRepository(Department)
    private readonly departmentRepository: Repository<Department>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  @Get()
  listActiveUnits(
    @CurrentTenantScope() scope: TenantScope,
    @Query('type') type?: DepartmentType,
  ): Promise<Department[]> {
    const qb = this.departmentRepository
      .createQueryBuilder('dept')
      .leftJoin('dept.parent', 'parent')
      .select([
        'dept.id',
        'dept.universityId',
        'dept.parentId',
        'dept.code',
        'dept.name',
        'dept.type',
        'dept.isActive',
        'dept.allowDirectRegistrar',
        'parent.id',
        'parent.code',
        'parent.name',
        'parent.type',
      ])
      .where('dept.universityId = :universityId', {
        universityId: scope.universityId,
      })
      .andWhere('dept.isActive = :isActive', { isActive: true });

    if (type && Object.values(DepartmentType).includes(type)) {
      qb.andWhere('dept.type = :type', { type });
    }

    return qb.orderBy('dept.type', 'ASC').addOrderBy('dept.name', 'ASC').getMany();
  }

  @Get('co-initiators')
  async listCoInitiators(
    @CurrentUser() actor: AuthenticatedUser,
    @CurrentTenantScope() scope: TenantScope,
  ): Promise<CoInitiatorDirectoryItem[]> {
    const users = await this.userRepository
      .createQueryBuilder('u')
      .leftJoin('u.role', 'role')
      .leftJoin('u.department', 'department')
      .select([
        'u.id',
        'u.fullName',
        'u.email',
        'u.designation',
        'u.instituteId',
        'u.departmentId',
        'role.code',
        'role.name',
        'department.code',
        'department.name',
      ])
      .where('u.universityId = :universityId', {
        universityId: scope.universityId,
      })
      .andWhere('u.isActive = :isActive', { isActive: true })
      .andWhere('u.isSuperAdmin = :isSuperAdmin', { isSuperAdmin: false })
      .andWhere('u.id != :actorUserId', { actorUserId: actor.userId })
      .andWhere('role.code NOT IN (:...excludedRoles)', {
        excludedRoles: [
          RoleCode.SUPER_ADMIN,
          RoleCode.ADMIN,
          RoleCode.STUDENT,
        ],
      })
      .orderBy('u.fullName', 'ASC')
      .getMany();

    return users.map((u) => ({
      id: u.id,
      fullName: u.fullName,
      email: u.email,
      designation: u.designation ?? null,
      roleCode: u.role?.code ?? null,
      roleName: u.role?.name ?? null,
      instituteId: u.instituteId ?? null,
      departmentId: u.departmentId ?? null,
      departmentCode: u.department?.code ?? null,
      departmentName: u.department?.name ?? null,
    }));
  }
}
