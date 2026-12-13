import { Body, Controller, Get, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { CurrentUser } from '../../common/decorators';
import type { AuthenticatedUser } from '../../common/interfaces';
import { extractRequestMeta } from '../../common/utils';
import { CreateProfileChangeRequestDto } from './dto/profile.dto';
import {
  MyProfileChangeRequestItem,
  MyProfileResponse,
  ProfileService,
} from './profile.service';

@Controller('profile')
export class ProfileController {
  constructor(private readonly profileService: ProfileService) {}

  @Get()
  getMyProfile(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<MyProfileResponse> {
    return this.profileService.getMyProfile(user);
  }

  @Post('change-requests')
  createChangeRequest(
    @Body() dto: CreateProfileChangeRequestDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<MyProfileChangeRequestItem> {
    return this.profileService.createChangeRequest(
      user,
      dto,
      extractRequestMeta(req),
    );
  }
}
