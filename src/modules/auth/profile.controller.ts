import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Post,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { CurrentUser } from '../../common/decorators';
import { RoleCode } from '../../common/enums';
import type { AuthenticatedUser } from '../../common/interfaces';
import { extractRequestMeta } from '../../common/utils';
import { CreateProfileChangeRequestDto } from './dto/profile.dto';
import {
  MyProfileChangeRequestItem,
  MyProfileResponse,
  ProfileService,
} from './profile.service';

@Controller()
export class ProfileController {
  constructor(private readonly profileService: ProfileService) {}

  @Get(['users/me/profile', 'profile'])
  getMyProfile(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<MyProfileResponse> {
    return this.profileService.getMyProfile(user);
  }

  @Get(['users/me/change-requests', 'profile/change-requests'])
  listMyChangeRequests(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<MyProfileChangeRequestItem[]> {
    if (user.role === RoleCode.STUDENT) {
      throw new ForbiddenException(
        'Student profiles are read-only and managed by the Administration Office',
      );
    }
    return this.profileService.listMyChangeRequests(user);
  }

  @Post(['users/me/change-requests', 'profile/change-requests'])
  createChangeRequest(
    @Body() dto: CreateProfileChangeRequestDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<MyProfileChangeRequestItem> {
    if (user.role === RoleCode.STUDENT) {
      throw new ForbiddenException(
        'Student profiles are read-only and managed by the Administration Office',
      );
    }
    return this.profileService.createChangeRequest(
      user,
      dto,
      extractRequestMeta(req),
    );
  }
}
