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
  | 'OPEN'
  | 'IN_PROGRESS'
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
  enrollmentNo: string | null;
  designation: string | null;
  program: string | null;
  phone: string | null;
  mobileNumber: string | null;
  photoUrl: string | null;
  gender: string | null;
  bloodGroup: string | null;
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
  ticketCode: string;
  requestCategory: string;
  requestedDetails: string | null;
  reason: string | null;
  status: ProfileChangeRequestStatus;
  assignedToUserId: number | null;
  assignedToUser?: {
    id: number;
    fullName: string;
    email: string;
  } | null;
  resolutionNote: string | null;
  adminNotes: string | null;
  assignedAt: string | null;
  reviewedAt: string | null;
  resolvedAt: string | null;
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

export function getProfileCategoryLabel(category: string | null | undefined): string {
  if (!category) return PROFILE_CHANGE_CATEGORY_LABELS.OTHER;
  return (
    (PROFILE_CHANGE_CATEGORY_LABELS as Record<string, string>)[category] ??
    category
  );
}

export const PROFILE_CHANGE_STATUS_META: Record<
  ProfileChangeRequestStatus,
  { label: string; tone: 'amber' | 'blue' | 'emerald' | 'rose' }
> = {
  OPEN: { label: 'Open', tone: 'amber' },
  IN_PROGRESS: { label: 'In Progress', tone: 'blue' },
  RESOLVED: { label: 'Resolved', tone: 'emerald' },
  REJECTED: { label: 'Rejected', tone: 'rose' },
};

export const profileApi = {
  getMyProfile(): Promise<MyProfileResponse> {
    return apiRequest<MyProfileResponse>('/users/me/profile');
  },

  listMyChangeRequests(): Promise<MyProfileChangeRequestItem[]> {
    return apiRequest<MyProfileChangeRequestItem[]>(
      '/users/me/change-requests',
    );
  },

  createChangeRequest(payload: {
    requestCategory: ProfileChangeRequestCategory;
    requestedDetails: string;
    reason: string;
  }): Promise<MyProfileChangeRequestItem> {
    return apiRequest<MyProfileChangeRequestItem>(
      '/users/me/change-requests',
      {
        method: 'POST',
        body: payload,
      },
    );
  },

  changeOwnPassword(payload: {
    currentPassword: string;
    newPassword: string;
  }): Promise<{ ok: true; message: string }> {
    return apiRequest<{ ok: true; message: string }>('/auth/change-password', {
      method: 'POST',
      body: payload,
    });
  },
};
