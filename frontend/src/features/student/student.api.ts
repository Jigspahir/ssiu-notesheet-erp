import { apiRequest } from '../../services/api-client';

export interface StudentPortalProfile {
  userId: number;
  fullName: string;
  enrollmentNo: string | null;
  email: string;
  phone: string | null;
  mobileNumber: string | null;
  semester: number | null;
  batchYear: string | null;
  program: string | null;
  isActive: boolean;
  university: {
    id: number;
    code: string;
    slug: string;
    name: string;
    shortName: string | null;
  } | null;
  institute: {
    id: number;
    code: string;
    name: string;
  } | null;
  department: {
    id: number;
    code: string;
    name: string;
  } | null;
  mentor: {
    id: number;
    fullName: string;
    email: string;
    designation: string | null;
    roleName: string | null;
    departmentName: string | null;
  } | null;
}

export const studentApi = {
  getDashboard(): Promise<StudentPortalProfile> {
    return apiRequest<StudentPortalProfile>('/student/dashboard');
  },

  getProfile(): Promise<StudentPortalProfile> {
    return apiRequest<StudentPortalProfile>('/student/profile');
  },
};
