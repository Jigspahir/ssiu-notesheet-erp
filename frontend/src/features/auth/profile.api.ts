import { apiRequest } from '../../services/api-client';
import type {
  AccessScope,
  DepartmentType,
  RoleCode,
} from '../../types/notesheet.types';

export type ProfileChangeRequestCategory =
  | 'PERSONAL_DETAILS'
  | 'ORGANIZATIONAL_UNIT'
  | 'ROLE_SCOPE'
  | 'CONTACT_INFO'
  | 'OTHER';

export type ProfileChangeRequestStatus =
  | 'PENDING'
  | 'IN_REVIEW'
  | 'RESOLVED'
  | 'REJECTED';

export interface MyProfileUnitSummary {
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
  assignmentEffectiveFrom: string | null;
  isActive: boolean;
  lastLoginAt: string | null;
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
  institute: MyProfileUnitSummary | null;
  department: MyProfileUnitSummary | null;
  office: MyProfileUnitSummary | null;
}

export interface MyProfileChangeRequestItem {
  id: number;
  requestCategory: ProfileChangeRequestCategory;
  requestedDetails: string;
  reason: string;
  status: ProfileChangeRequestStatus;
  adminNotes: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface MyProfileResponse {
  profile: MyProfileData;
  changeRequests: MyProfileChangeRequestItem[];
}

export const PROFILE_CHANGE_CATEGORY_LABELS: Record<
  ProfileChangeRequestCategory,
  string
> = {
  PERSONAL_DETAILS: 'Personal / Employee Details',
  ORGANIZATIONAL_UNIT: 'Institute / Department / Office Assignment',
  ROLE_SCOPE: 'Role / Access Scope',
  CONTACT_INFO: 'Contact / Designation',
  OTHER: 'Other Request',
};

export const PROFILE_CHANGE_STATUS_META: Record<
  ProfileChangeRequestStatus,
  { label: string; tone: 'amber' | 'blue' | 'emerald' | 'rose' }
> = {
  PENDING: { label: 'Pending Review', tone: 'amber' },
  IN_REVIEW: { label: 'In Review', tone: 'blue' },
  RESOLVED: { label: 'Resolved', tone: 'emerald' },
  REJECTED: { label: 'Dismissed', tone: 'rose' },
};

export const profileApi = {
  getMyProfile(): Promise<MyProfileResponse> {
    return apiRequest<MyProfileResponse>('/profile');
  },

  createChangeRequest(payload: {
    requestCategory: ProfileChangeRequestCategory;
    requestedDetails: string;
    reason: string;
  }): Promise<MyProfileChangeRequestItem> {
    return apiRequest<MyProfileChangeRequestItem>('/profile/change-requests', {
      method: 'POST',
      body: payload,
    });
  },
};
