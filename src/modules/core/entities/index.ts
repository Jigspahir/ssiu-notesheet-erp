import { AuditLog } from './audit-log.entity';
import { Course } from './course.entity';
import { Department } from './department.entity';
import { Role } from './role.entity';
import { Semester } from './semester.entity';
import { Subject } from './subject.entity';
import { University } from './university.entity';
import { UserAssignmentHistory } from './user-assignment-history.entity';
import { User } from './user.entity';

export {
  AuditLog,
  Course,
  Department,
  Role,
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
  AuditLog,
] as const;
