export interface ParsedCsvRow {
  rowNumber: number;
  enrollmentNo: string;
  fullName: string;
  email: string;
  phone?: string;
  instituteCode?: string;
  departmentCode?: string;
  semester?: string;
  batchYear?: string;
  mentorEmail?: string;
  password: string;
}

function parseCsvLine(line: string, delimiter = ','): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < line.length && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function normalizeHeader(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
}

export function parseStudentImportCsv(buffer: Buffer): ParsedCsvRow[] {
  const rawText = buffer.toString('utf8').replace(/^\uFEFF/, '');
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);

  if (lines.length === 0) {
    return [];
  }

  const headerLine = lines[0];
  const delimiter = headerLine.includes('\t') && !headerLine.includes(',') ? '\t' : ',';
  const headers = parseCsvLine(headerLine, delimiter).map(normalizeHeader);

  const findIndex = (...candidates: string[]): number =>
    headers.findIndex((h) => candidates.includes(h));

  const idxEnrollment = findIndex('enrollment_no', 'enrollmentno', 'enrollment');
  const idxFullName = findIndex('full_name', 'fullname', 'name', 'student_name');
  const idxEmail = findIndex('email', 'official_email');
  const idxPhone = findIndex('phone', 'mobile', 'mobile_number');
  const idxInstitute = findIndex('institute_code', 'institutecode', 'institute');
  const idxDepartment = findIndex('department_code', 'departmentcode', 'department');
  const idxSemester = findIndex('semester', 'sem');
  const idxBatchYear = findIndex('batch_year', 'batchyear', 'batch');
  const idxMentor = findIndex('mentor_email', 'mentoremail', 'counselor_email');
  const idxPassword = findIndex('password', 'temp_password');

  const rows: ParsedCsvRow[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cells = parseCsvLine(lines[i], delimiter);
    if (cells.every((c) => c.trim() === '')) continue;

    const pick = (idx: number): string =>
      idx >= 0 && idx < cells.length ? (cells[idx] ?? '').trim() : '';

    rows.push({
      rowNumber: i + 1,
      enrollmentNo: pick(idxEnrollment),
      fullName: pick(idxFullName),
      email: pick(idxEmail),
      phone: pick(idxPhone) || undefined,
      instituteCode: pick(idxInstitute) || undefined,
      departmentCode: pick(idxDepartment) || undefined,
      semester: pick(idxSemester) || undefined,
      batchYear: pick(idxBatchYear) || undefined,
      mentorEmail: pick(idxMentor) || undefined,
      password: pick(idxPassword),
    });
  }

  return rows;
}

export interface ParsedStaffUserCsvRow {
  rowNumber: number;
  fullName: string;
  email: string;
  roleCode?: string;
  employeeCode?: string;
  instituteCode?: string;
  departmentCode?: string;
  officeCode?: string;
  designation?: string;
  phone?: string;
  password?: string;
}

export function parseStaffUserImportCsv(buffer: Buffer): ParsedStaffUserCsvRow[] {
  const rawText = buffer.toString('utf8').replace(/^\uFEFF/, '');
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);

  if (lines.length === 0) {
    return [];
  }

  const headerLine = lines[0];
  const delimiter = headerLine.includes('\t') && !headerLine.includes(',') ? '\t' : ',';
  const headers = parseCsvLine(headerLine, delimiter).map(normalizeHeader);

  const findIndex = (...candidates: string[]): number =>
    headers.findIndex((h) => candidates.includes(h));

  const idxFullName = findIndex('full_name', 'fullname', 'name', 'user_name');
  const idxEmail = findIndex('email', 'official_email', 'userid', 'user_id');
  const idxRole = findIndex('role_code', 'rolecode', 'role');
  const idxEmpCode = findIndex('employee_code', 'employeecode', 'emp_code');
  const idxInstitute = findIndex('institute_code', 'institutecode', 'institute');
  const idxDepartment = findIndex('department_code', 'departmentcode', 'department', 'dept');
  const idxOffice = findIndex('office_code', 'officecode', 'office');
  const idxDesignation = findIndex('designation', 'title');
  const idxPhone = findIndex('phone', 'mobile', 'mobile_number');
  const idxPassword = findIndex('password', 'temp_password', 'temporary_password');

  const rows: ParsedStaffUserCsvRow[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cells = parseCsvLine(lines[i], delimiter);
    if (cells.every((c) => c.trim() === '')) continue;

    const pick = (idx: number): string =>
      idx >= 0 && idx < cells.length ? (cells[idx] ?? '').trim() : '';

    rows.push({
      rowNumber: i + 1,
      fullName: pick(idxFullName),
      email: pick(idxEmail),
      roleCode: pick(idxRole) || undefined,
      employeeCode: pick(idxEmpCode) || undefined,
      instituteCode: pick(idxInstitute) || undefined,
      departmentCode: pick(idxDepartment) || undefined,
      officeCode: pick(idxOffice) || undefined,
      designation: pick(idxDesignation) || undefined,
      phone: pick(idxPhone) || undefined,
      password: pick(idxPassword) || undefined,
    });
  }

  return rows;
}
