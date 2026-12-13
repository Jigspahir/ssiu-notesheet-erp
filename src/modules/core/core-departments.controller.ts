import { Controller, Get, Query } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CurrentTenantScope } from '../../common/decorators';
import { DepartmentType } from '../../common/enums';
import type { TenantScope } from '../../common/interfaces';
import { Department } from './entities';

@Controller('departments')
export class CoreDepartmentsController {
  constructor(
    @InjectRepository(Department)
    private readonly departmentRepository: Repository<Department>,
  ) {}

  @Get()
  listActiveUnits(
    @CurrentTenantScope() scope: TenantScope,
    @Query('type') type?: DepartmentType,
  ): Promise<Department[]> {
    const qb = this.departmentRepository
      .createQueryBuilder('dept')
      .leftJoinAndSelect('dept.parent', 'parent')
      .where('dept.universityId = :universityId', {
        universityId: scope.universityId,
      })
      .andWhere('dept.isActive = :isActive', { isActive: true });

    if (type && Object.values(DepartmentType).includes(type)) {
      qb.andWhere('dept.type = :type', { type });
    }

    return qb.orderBy('dept.type', 'ASC').addOrderBy('dept.name', 'ASC').getMany();
  }
}
