import { AuditLog } from './audit-log.entity';
import { Course } from './course.entity';
import { Department } from './department.entity';
import { NotesheetCategory } from './notesheet-category.entity';
import { Notification } from './notification.entity';
import {
  ProfileChangeRequest,
  ProfileChangeRequestCategory,
  ProfileChangeRequestStatus,
} from './profile-change-request.entity';
import { Role } from './role.entity';
import { SaasInvoice } from './saas-invoice.entity';
import { Semester } from './semester.entity';
import { Subject } from './subject.entity';
import { University } from './university.entity';
import { UserAssignmentHistory } from './user-assignment-history.entity';
import { User } from './user.entity';

export {
  AuditLog,
  Course,
  Department,
  NotesheetCategory,
  Notification,
  ProfileChangeRequest,
  ProfileChangeRequestCategory,
  ProfileChangeRequestStatus,
  Role,
  SaasInvoice,
  Semester,
  Subject,
  University,
  User,
  UserAssignmentHistory,
};

export const CORE_ENTITIES = [
  University,
  Role,
  Department,
  Course,
  Semester,
  Subject,
  User,
  UserAssignmentHistory,
  ProfileChangeRequest,
  Notification,
  AuditLog,
  SaasInvoice,
  NotesheetCategory,
] as const;
