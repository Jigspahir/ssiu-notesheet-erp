import { Brackets, SelectQueryBuilder, WhereExpressionBuilder } from 'typeorm';
import { TABLE_NAMES } from '../../../common/constants';
import { AccessScope, DepartmentType } from '../../../common/enums';
import { getDefaultAccessScopeForRole } from '../../../common/utils';
import { UserAssignmentHistory } from '../../core/entities';
import { Notesheet } from '../entities';

export interface PriorAssignmentWindow {
  startAt: Date | null;
  endAt: Date;
  accessScope: AccessScope;
  instituteId: number | null;
  departmentId: number | null;
  officeId: number | null;
}

const ACADEMIC_UNIT_TYPES: readonly DepartmentType[] = [
  DepartmentType.INSTITUTE,
  DepartmentType.DEPARTMENT,
];

export function resolvePriorAssignmentWindows(
  historyRows: UserAssignmentHistory[],
  currentEffectiveFrom: Date | null,
): PriorAssignmentWindow[] {
  if (!historyRows || historyRows.length === 0) {
    return [];
  }

  const sorted = [...historyRows].sort((a, b) => {
    const diff = a.effectiveFrom.getTime() - b.effectiveFrom.getTime();
    return diff !== 0 ? diff : a.id - b.id;
  });

  const windows: PriorAssignmentWindow[] = [];

  // For accounts created prior to user_assignment_history tracking, the first
  // recorded transfer carries their initial pre-history assignment in old_*.
  const first = sorted[0];
  if (first.oldRoleCode !== null) {
    windows.push({
      startAt: null,
      endAt: first.effectiveFrom,
      accessScope:
        first.oldAccessScope ?? getDefaultAccessScopeForRole(first.oldRoleCode),
      instituteId: first.oldInstituteId ?? null,
      departmentId: first.oldDepartmentId ?? null,
      officeId: first.oldOfficeId ?? null,
    });
  }

  for (let i = 0; i < sorted.length; i += 1) {
    const row = sorted[i];
    const nextRow = sorted[i + 1];
    const endAt = nextRow ? nextRow.effectiveFrom : currentEffectiveFrom;

    if (!endAt) {
      continue;
    }

    const isSuperseded =
      Boolean(nextRow) ||
      endAt.getTime() > row.effectiveFrom.getTime();

    if (!isSuperseded) {
      continue;
    }

    const scope =
      row.newAccessScope ??
      (row.newRoleCode
        ? getDefaultAccessScopeForRole(row.newRoleCode)
        : AccessScope.DEPARTMENT);

    windows.push({
      startAt: row.effectiveFrom,
      endAt,
      accessScope: scope,
      instituteId: row.newInstituteId ?? null,
      departmentId: row.newDepartmentId ?? null,
      officeId: row.newOfficeId ?? null,
    });
  }

  return windows;
}

export function matchesPriorWindow(
  notesheet: Pick<
    Notesheet,
    | 'instituteId'
    | 'departmentId'
    | 'createdAt'
    | 'submittedAt'
    | 'institute'
    | 'department'
    | 'history'
  >,
  win: PriorAssignmentWindow,
): boolean {
  let scopeMatches = false;
  switch (win.accessScope) {
    case AccessScope.ALL_UNIVERSITY:
      scopeMatches = true;
      break;
    case AccessScope.ALL_ACADEMIC: {
      const deptType = notesheet.department?.type ?? null;
      const instType = notesheet.institute?.type ?? null;
      scopeMatches =
        (deptType !== null && ACADEMIC_UNIT_TYPES.includes(deptType)) ||
        (instType !== null && ACADEMIC_UNIT_TYPES.includes(instType));
      break;
    }
    case AccessScope.INSTITUTE: {
      const targetInst = win.instituteId ?? win.departmentId;
      scopeMatches =
        Boolean(targetInst) &&
        (notesheet.instituteId === targetInst ||
          notesheet.departmentId === targetInst ||
          (win.departmentId !== null && notesheet.departmentId === win.departmentId));
      break;
    }
    case AccessScope.OFFICE_BRANCH: {
      const targetOffice = win.officeId ?? win.departmentId;
      scopeMatches = Boolean(targetOffice) && notesheet.departmentId === targetOffice;
      break;
    }
    case AccessScope.DEPARTMENT:
    default: {
      const targetDept = win.departmentId ?? win.officeId;
      scopeMatches = Boolean(targetDept) && notesheet.departmentId === targetDept;
      break;
    }
  }

  if (!scopeMatches) {
    return false;
  }

  const endMs = win.endAt.getTime();
  const createdMs = notesheet.createdAt.getTime();
  const submittedMs = notesheet.submittedAt
    ? notesheet.submittedAt.getTime()
    : null;

  const beforeEnd =
    createdMs < endMs || (submittedMs !== null && submittedMs < endMs);
  if (!beforeEnd) {
    return false;
  }

  if (!win.startAt) {
    return true;
  }

  const startMs = win.startAt.getTime();
  if (createdMs >= startMs || (submittedMs !== null && submittedMs >= startMs)) {
    return true;
  }

  return Boolean(
    notesheet.history?.some(
      (h) => h.actedAt.getTime() >= startMs && h.actedAt.getTime() < endMs,
    ),
  );
}

export function applyPriorWindowsFilter(
  qb: SelectQueryBuilder<Notesheet>,
  windows: PriorAssignmentWindow[],
): void {
  if (windows.length === 0) {
    qb.andWhere('1 = 0');
    return;
  }

  qb.andWhere(
    new Brackets((outerQb) => {
      windows.forEach((win, idx) => {
        const prefix = `pw${idx}`;
        const clause = (subQb: WhereExpressionBuilder) => {
          // Date window bounds
          subQb.where(
            `(notesheet.createdAt < :${prefix}End OR notesheet.submittedAt < :${prefix}End)`,
            { [`${prefix}End`]: win.endAt },
          );

          if (win.startAt) {
            subQb.andWhere(
              `(notesheet.createdAt >= :${prefix}Start
                OR notesheet.submittedAt >= :${prefix}Start
                OR EXISTS (
                  SELECT 1 FROM \`${TABLE_NAMES.NOTESHEET_HISTORY}\` h_${prefix}
                  WHERE h_${prefix}.notesheet_id = notesheet.id
                    AND h_${prefix}.acted_at >= :${prefix}Start
                    AND h_${prefix}.acted_at < :${prefix}End
                ))`,
              {
                [`${prefix}Start`]: win.startAt,
                [`${prefix}End`]: win.endAt,
              },
            );
          }

          // Unit / scope bounds
          if (win.accessScope === AccessScope.ALL_ACADEMIC) {
            subQb.andWhere(
              `(department.type IN (:...${prefix}AcadTypes) OR institute.type IN (:...${prefix}AcadTypes))`,
              { [`${prefix}AcadTypes`]: ACADEMIC_UNIT_TYPES },
            );
          } else if (win.accessScope === AccessScope.INSTITUTE) {
            const targetInst = win.instituteId ?? win.departmentId;
            if (targetInst) {
              subQb.andWhere(
                `(notesheet.instituteId = :${prefix}InstId OR notesheet.departmentId = :${prefix}InstId)`,
                { [`${prefix}InstId`]: targetInst },
              );
            } else {
              subQb.andWhere('1 = 0');
            }
          } else if (win.accessScope === AccessScope.OFFICE_BRANCH) {
            const targetOffice = win.officeId ?? win.departmentId;
            if (targetOffice) {
              subQb.andWhere(`notesheet.departmentId = :${prefix}OfficeId`, {
                [`${prefix}OfficeId`]: targetOffice,
              });
            } else {
              subQb.andWhere('1 = 0');
            }
          } else if (win.accessScope === AccessScope.DEPARTMENT) {
            const targetDept = win.departmentId ?? win.officeId;
            if (targetDept) {
              subQb.andWhere(`notesheet.departmentId = :${prefix}DeptId`, {
                [`${prefix}DeptId`]: targetDept,
              });
            } else {
              subQb.andWhere('1 = 0');
            }
          }
        };

        if (idx === 0) {
          outerQb.where(new Brackets(clause));
        } else {
          outerQb.orWhere(new Brackets(clause));
        }
      });
    }),
  );
}
