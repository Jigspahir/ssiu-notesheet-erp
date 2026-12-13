import { NotesheetItemType, NotesheetStatus, RoleCode } from '../../../common/enums';
import { CreateNotesheetItemDto } from '../dto';
import { Notesheet, NotesheetItem } from '../entities';

export interface BuiltNotesheetItemRow {
  srNo: number;
  itemType: NotesheetItemType;
  itemDescription: string;
  qty: string;
  unitLabel: string | null;
  unitRate: string;
  expertName: string | null;
  expertDetails: string | null;
  honorariumAmount: string | null;
  travelDistanceKm: string | null;
  taRatePerKm: string | null;
  taAmount: string | null;
  totalAmount: string;
}

export interface FinancialBreakdownTotals {
  generalTotalA: number;
  honorariumTotalB: number;
  taTotalC: number;
  grandTotal: number;
}

export function toSafeNonNegativeNumber(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) {
    return 0;
  }
  return num;
}

export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Number(value.toFixed(2));
}

export function buildAndCalculateItems(items: CreateNotesheetItemDto[]): {
  builtItems: BuiltNotesheetItemRow[];
  breakdown: FinancialBreakdownTotals;
} {
  let generalTotalA = 0;
  let honorariumTotalB = 0;
  let taTotalC = 0;

  const builtItems: BuiltNotesheetItemRow[] = items.map((item, idx) => {
    const itemType = item.itemType ?? NotesheetItemType.GENERAL;
    const srNo = item.srNo ?? idx + 1;

    if (itemType === NotesheetItemType.EXPERT_TA) {
      const honorarium = roundMoney(
        toSafeNonNegativeNumber(item.honorariumAmount),
      );
      const distanceKm = roundMoney(
        toSafeNonNegativeNumber(item.travelDistanceKm),
      );
      const ratePerKm = roundMoney(toSafeNonNegativeNumber(item.taRatePerKm));
      const taAmount = roundMoney(distanceKm * ratePerKm);
      const lineTotal = roundMoney(honorarium + taAmount);
      const expertName =
        item.expertName?.trim() || item.itemDescription?.trim() || 'Expert';
      const expertDetails = item.expertDetails?.trim() || null;
      const composedDesc = (
        item.itemDescription?.trim() ||
        `${expertName}${expertDetails ? ` — ${expertDetails}` : ''}`
      ).slice(0, 500);

      honorariumTotalB = roundMoney(honorariumTotalB + honorarium);
      taTotalC = roundMoney(taTotalC + taAmount);

      return {
        srNo,
        itemType,
        itemDescription: composedDesc,
        qty: '1.00',
        unitLabel: 'Expert',
        unitRate: lineTotal.toFixed(2),
        expertName,
        expertDetails,
        honorariumAmount: honorarium.toFixed(2),
        travelDistanceKm: distanceKm.toFixed(2),
        taRatePerKm: ratePerKm.toFixed(2),
        taAmount: taAmount.toFixed(2),
        totalAmount: lineTotal.toFixed(2),
      };
    }

    const qty = roundMoney(toSafeNonNegativeNumber(item.qty ?? 1));
    const unitRate = roundMoney(toSafeNonNegativeNumber(item.unitRate));
    const lineTotal = roundMoney(qty * unitRate);
    generalTotalA = roundMoney(generalTotalA + lineTotal);

    return {
      srNo,
      itemType: NotesheetItemType.GENERAL,
      itemDescription: (item.itemDescription ?? '').trim(),
      qty: qty.toFixed(2),
      unitLabel: item.unitLabel?.trim() || null,
      unitRate: unitRate.toFixed(2),
      expertName: null,
      expertDetails: null,
      honorariumAmount: null,
      travelDistanceKm: null,
      taRatePerKm: null,
      taAmount: null,
      totalAmount: lineTotal.toFixed(2),
    };
  });

  return {
    builtItems,
    breakdown: {
      generalTotalA,
      honorariumTotalB,
      taTotalC,
      grandTotal: roundMoney(generalTotalA + honorariumTotalB + taTotalC),
    },
  };
}

export function computeBreakdownFromEntities(
  items: readonly NotesheetItem[],
): FinancialBreakdownTotals {
  let generalTotalA = 0;
  let honorariumTotalB = 0;
  let taTotalC = 0;

  for (const item of items) {
    if (item.itemType === NotesheetItemType.EXPERT_TA) {
      const honorarium = toSafeNonNegativeNumber(item.honorariumAmount);
      const ta =
        item.taAmount !== null && item.taAmount !== undefined
          ? toSafeNonNegativeNumber(item.taAmount)
          : roundMoney(
              toSafeNonNegativeNumber(item.travelDistanceKm) *
                toSafeNonNegativeNumber(item.taRatePerKm),
            );
      honorariumTotalB = roundMoney(honorariumTotalB + honorarium);
      taTotalC = roundMoney(taTotalC + ta);
    } else {
      const rowTotal =
        item.totalAmount !== null && item.totalAmount !== undefined
          ? toSafeNonNegativeNumber(item.totalAmount)
          : roundMoney(
              toSafeNonNegativeNumber(item.qty) *
                toSafeNonNegativeNumber(item.unitRate),
            );
      generalTotalA = roundMoney(generalTotalA + rowTotal);
    }
  }

  return {
    generalTotalA,
    honorariumTotalB,
    taTotalC,
    grandTotal: roundMoney(generalTotalA + honorariumTotalB + taTotalC),
  };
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
    notesheet.status === NotesheetStatus.APPROVED ||
    notesheet.status === NotesheetStatus.COMPLETED;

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
