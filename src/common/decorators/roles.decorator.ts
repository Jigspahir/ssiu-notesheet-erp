import { SetMetadata } from '@nestjs/common';
import { METADATA_KEYS } from '../constants';
import { RoleCode } from '../enums';

export const Roles = (...roles: RoleCode[]) =>
  SetMetadata(METADATA_KEYS.ROLES, roles);
