import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { getJwtSecret } from '../../config/auth.config';
import { RoleCode } from '../enums';
import { AuthenticatedRequest, JwtPayload } from '../interfaces';
import { isRoutePublic, toAuthenticatedUser } from '../utils';
import { User } from '../../modules/core/entities';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const isPublic = isRoutePublic(this.reflector, context);

    if (isPublic) {
      try {
        await this.attachUserFromRequest(request);
      } catch {
        delete (request as Partial<AuthenticatedRequest>).user;
      }
      return true;
    }

    const attached = await this.attachUserFromRequest(request);
    if (!attached) {
      throw new UnauthorizedException('Authentication token is missing');
    }

    return true;
  }

  private async attachUserFromRequest(
    request: AuthenticatedRequest,
  ): Promise<boolean> {
    const token = this.extractBearerToken(request);
    if (!token) {
      return false;
    }

    const payload = await this.verifyToken(token);
    const user = await this.userRepository.findOne({
      where: { id: payload.sub },
      relations: {
        role: true,
        university: true,
        institute: true,
        department: true,
        office: true,
      },
    });

    if (
      !user ||
      !user.isActive ||
      !user.role ||
      !user.university ||
      payload.universityId !== user.universityId
    ) {
      throw new UnauthorizedException('User account is inactive or unavailable');
    }

    const isPlatformSuperAdmin = user.role.code === RoleCode.SUPER_ADMIN;

    if (!isPlatformSuperAdmin && !user.university.isActive) {
      throw new UnauthorizedException(
        `University portal '${user.university.name}' is currently suspended. Please contact platform administration.`,
      );
    }

    if (
      !isPlatformSuperAdmin &&
      ((request.tenant && request.tenant.id !== user.universityId) ||
        (payload.tenantId !== undefined && payload.tenantId !== user.universityId))
    ) {
      throw new UnauthorizedException(
        'Session does not belong to this university portal',
      );
    }

    if (
      isPlatformSuperAdmin &&
      request.tenant &&
      payload.tenantId !== undefined &&
      payload.tenantId !== null &&
      payload.tenantId !== request.tenant.id
    ) {
      throw new UnauthorizedException(
        'Session does not belong to this university portal',
      );
    }

    const authUser = toAuthenticatedUser(user);
    if (payload.impersonatedBy) {
      authUser.impersonatedBy = Number(payload.impersonatedBy);
      authUser.impersonatedByEmail = payload.impersonatedByEmail ?? null;
      authUser.impersonatedByName = payload.impersonatedByName ?? null;
    }
    request.user = authUser;
    return true;
  }

  private extractBearerToken(request: AuthenticatedRequest): string | null {
    const authHeader = request.headers?.authorization;
    if (!authHeader || typeof authHeader !== 'string') {
      return null;
    }

    const [scheme, token] = authHeader.split(' ');
    if (!scheme || scheme.toLowerCase() !== 'bearer' || !token) {
      return null;
    }

    return token.trim();
  }

  private async verifyToken(token: string): Promise<JwtPayload> {
    const secret = getJwtSecret(this.configService);

    try {
      return await this.jwtService.verifyAsync<JwtPayload>(token, { secret });
    } catch {
      throw new UnauthorizedException('Invalid or expired authentication token');
    }
  }
}
