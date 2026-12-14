import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { METADATA_KEYS } from '../constants';
import type { AuthenticatedRequest, TenantContext } from '../interfaces';
import {
  isValidTenantSlugFormat,
  resolveTenantSlugFromRequest,
} from '../utils/tenant-slug.util';
import { University } from '../../modules/core/entities';

@Injectable()
export class TenantGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @InjectRepository(University)
    private readonly universityRepository: Repository<University>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const skipTenant = Boolean(
      this.reflector.getAllAndOverride<boolean>(
        METADATA_KEYS.SKIP_TENANT_CHECK,
        [context.getHandler(), context.getClass()],
      ),
    );

    const { slug } = resolveTenantSlugFromRequest(request);
    if (!isValidTenantSlugFormat(slug)) {
      if (skipTenant) {
        return true;
      }
      throw new BadRequestException(`Invalid university portal slug '${slug}'`);
    }

    const university = await this.universityRepository.findOne({
      where: { slug },
    });

    if (!university || !university.isActive) {
      if (skipTenant) {
        return true;
      }
      throw new NotFoundException(
        `University portal '${slug}' was not found or is inactive`,
      );
    }

    const tenant: TenantContext = {
      id: university.id,
      slug: university.slug,
      code: university.code,
      name: university.name,
      shortName: university.shortName,
      logoUrl: university.logoUrl,
      tagline: university.tagline,
      isActive: university.isActive,
    };
    request.tenant = tenant;

    return true;
  }
}
