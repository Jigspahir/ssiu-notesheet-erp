import type {
  FundTransferDetails,
  Notesheet,
  NotesheetItem,
  RoleCode,
} from '../types/notesheet.types';

export interface FinancialBreakdown {
  generalTotalA: number;
  honorariumTotalB: number;
  taTotalC: number;
  grandTotal: number;
}

export const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;

export function toSafeNonNegativeNumber(value: unknown): number {
  if (value === null || value === undefined || value === '') {
    return 0;
  }
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) {
    return 0;
  }
  return num;
}

export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Number(value.toFixed(2));
}

export function computeExpertTaAmount(item: NotesheetItem): number {
  const km = toSafeNonNegativeNumber(item.travelDistanceKm);
  const ratePerKm = toSafeNonNegativeNumber(item.taRatePerKm);
  return roundMoney(km * ratePerKm);
}

export function computeItemRowTotal(item: NotesheetItem): number {
  if (item.itemType === 'EXPERT_TA') {
    const honorarium = toSafeNonNegativeNumber(item.honorariumAmount);
    const ta = computeExpertTaAmount(item);
    return roundMoney(honorarium + ta);
  }
  const qty = toSafeNonNegativeNumber(item.qty);
  const rate = toSafeNonNegativeNumber(item.unitRate);
  return roundMoney(qty * rate);
}

export function computeFinancialBreakdown(
  items: readonly NotesheetItem[],
): FinancialBreakdown {
  let generalTotalA = 0;
  let honorariumTotalB = 0;
  let taTotalC = 0;

  for (const item of items) {
    if (item.itemType === 'EXPERT_TA') {
      honorariumTotalB = roundMoney(
        honorariumTotalB + toSafeNonNegativeNumber(item.honorariumAmount),
      );
      taTotalC = roundMoney(taTotalC + computeExpertTaAmount(item));
    } else {
      generalTotalA = roundMoney(generalTotalA + computeItemRowTotal(item));
    }
  }

  return {
    generalTotalA,
    honorariumTotalB,
    taTotalC,
    grandTotal: roundMoney(generalTotalA + honorariumTotalB + taTotalC),
  };
}

export function computeItemsTotal(items: readonly NotesheetItem[]): number {
  return computeFinancialBreakdown(items).grandTotal;
}

export function isValidIfscCode(ifsc?: string | null): boolean {
  const normalized = (ifsc ?? '').trim().toUpperCase();
  if (!normalized) return true;
  return IFSC_REGEX.test(normalized);
}

export function hasFundTransferValues(
  details?: FundTransferDetails | null,
): boolean {
  if (!details) return false;
  return Boolean(
    details.beneficiaryName?.trim() ||
      details.accountNumber?.trim() ||
      details.bankBranchName?.trim() ||
      details.ifscCode?.trim() ||
      details.purpose?.trim() ||
      details.concernedPersonContact?.trim() ||
      details.policyRateReference?.trim(),
  );
}

export function normalizeFundTransferPayload(
  details?: FundTransferDetails | null,
): FundTransferDetails | null {
  if (!details) return null;
  const cleaned: FundTransferDetails = {
    beneficiaryName: details.beneficiaryName?.trim() || undefined,
    accountNumber: details.accountNumber?.trim() || undefined,
    accountType: details.accountType || undefined,
    bankBranchName: details.bankBranchName?.trim() || undefined,
    ifscCode: details.ifscCode?.trim().toUpperCase() || undefined,
    purpose: details.purpose?.trim() || undefined,
    concernedPersonContact: details.concernedPersonContact?.trim() || undefined,
    policyRateReference: details.policyRateReference?.trim() || undefined,
  };
  return hasFundTransferValues(cleaned) ? cleaned : null;
}

export interface FinancialValidationResult {
  itemsError?: string;
  fundTransferError?: string;
}

export function validateNotesheetFinancials(params: {
  hasFinancialExpenditure: boolean;
  items: readonly NotesheetItem[];
  directRequestedAmount?: number | string | null;
  includeFundTransfer: boolean;
  fundTransferDetails: FundTransferDetails;
}): FinancialValidationResult {
  const result: FinancialValidationResult = {};
  if (!params.hasFinancialExpenditure) {
    return result;
  }

  const validItems = params.items.filter((item) =>
    item.itemType === 'EXPERT_TA'
      ? Boolean(item.expertName?.trim() || item.itemDescription?.trim())
      : Boolean(item.itemDescription?.trim()),
  );

  const directNumeric = Number(params.directRequestedAmount ?? 0);
  if (
    params.directRequestedAmount !== undefined &&
    params.directRequestedAmount !== null &&
    String(params.directRequestedAmount).trim() !== '' &&
    (!Number.isFinite(directNumeric) || directNumeric < 0)
  ) {
    result.itemsError = 'Requested amount cannot be negative.';
  } else if (validItems.length === 0 && !(directNumeric > 0)) {
    result.itemsError =
      'Add at least one General Item / Expert + TA row OR enter a Requested Amount > 0.';
  } else {
    for (const item of validItems) {
      if (item.itemType === 'EXPERT_TA') {
        if (
          Number(item.honorariumAmount) < 0 ||
          Number(item.travelDistanceKm) < 0 ||
          Number(item.taRatePerKm) < 0
        ) {
          result.itemsError =
            'Honorarium, distance, and TA rate cannot be negative.';
          break;
        }
      } else {
        if (Number(item.qty) <= 0 || Number(item.unitRate) < 0) {
          result.itemsError =
            'General item quantity must be > 0 and unit rate cannot be negative.';
          break;
        }
      }
    }
  }

  if (params.includeFundTransfer && hasFundTransferValues(params.fundTransferDetails)) {
    const ifsc = params.fundTransferDetails.ifscCode?.trim().toUpperCase();
    if (ifsc && !isValidIfscCode(ifsc)) {
      result.fundTransferError =
        'IFSC Code must be 11 characters (e.g., SBIN0001234).';
    }
    const acct = params.fundTransferDetails.accountNumber?.trim();
    if (acct && !/^[A-Za-z0-9-]{6,34}$/.test(acct)) {
      result.fundTransferError =
        'Account Number must be 6-34 alphanumeric characters.';
    }
  }

  return result;
}

export interface FinancialComparisonSummary {
  originalRequestedAmount: number;
  hasRevisedAmount: boolean;
  revisedAmount: number | null;
  revisedByName: string | null;
  revisedByRole: RoleCode | null;
  revisedVersion: number | null;
  isFinalSanctioned: boolean;
  finalSanctionedAmount: number | null;
  sanctionedDiffersFromRequested: boolean;
}

function parseMoneyFromSummaryValue(val: unknown): number | null {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? roundMoney(val) : null;
  }
  if (typeof val === 'string') {
    const cleaned = val.replace(/[^0-9.-]/g, '');
    if (!cleaned) return null;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? roundMoney(parsed) : null;
  }
  return null;
}

export function buildFinancialComparisonSummary(
  notesheet: Notesheet,
): FinancialComparisonSummary {
  const history = [...(notesheet.history ?? [])].sort(
    (a, b) =>
      new Date(a.actedAt).getTime() - new Date(b.actedAt).getTime() ||
      a.id - b.id,
  );

  let earliestOriginal: number | null = null;
  let latestRevisionEntry: (typeof history)[number] | null = null;

  for (const entry of history) {
    const reqChange = entry.changeSummary?.changedFields?.find(
      (c) => c.field === 'requestedAmount',
    );
    if (reqChange) {
      if (earliestOriginal === null) {
        earliestOriginal = parseMoneyFromSummaryValue(reqChange.before);
      }
      latestRevisionEntry = entry;
    }
  }

  const currentRequested = roundMoney(
    toSafeNonNegativeNumber(notesheet.requestedAmount),
  );
  const originalRequestedAmount =
    earliestOriginal !== null ? earliestOriginal : currentRequested;

  const hasRevisedAmount = latestRevisionEntry !== null;
  const revisedAmount = hasRevisedAmount ? currentRequested : null;

  const isFinalSanctioned =
    notesheet.status === 'APPROVED' || notesheet.status === 'COMPLETED';

  const finalSanctionedAmount = isFinalSanctioned
    ? roundMoney(
        toSafeNonNegativeNumber(
          notesheet.sanctionedAmount ?? notesheet.requestedAmount,
        ),
      )
    : null;

  const sanctionedDiffersFromRequested =
    isFinalSanctioned &&
    finalSanctionedAmount !== null &&
    finalSanctionedAmount !== originalRequestedAmount;

  return {
    originalRequestedAmount,
    hasRevisedAmount,
    revisedAmount,
    revisedByName:
      latestRevisionEntry?.actedByUser?.fullName ??
      (latestRevisionEntry ? `User #${latestRevisionEntry.actedBy}` : null),
    revisedByRole:
      latestRevisionEntry?.fromRole ??
      latestRevisionEntry?.actedByUser?.role?.code ??
      null,
    revisedVersion: latestRevisionEntry?.version ?? null,
    isFinalSanctioned,
    finalSanctionedAmount,
    sanctionedDiffersFromRequested,
  };
}
