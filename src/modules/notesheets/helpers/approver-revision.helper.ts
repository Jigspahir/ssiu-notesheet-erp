import { EntityManager } from 'typeorm';
import { BudgetStatus } from '../../../common/enums';
import { TenantScope } from '../../../common/interfaces';
import { ApproverRevisionDto, FundTransferDetailsDto } from '../dto';
import {
  FundTransferDetails,
  Notesheet,
  NotesheetItem,
  NotesheetRevisionChangeField,
  NotesheetRevisionChangeSummary,
} from '../entities';
import { buildAndCalculateItems } from './financial-calculation.helper';
import { normalizeOptionalHttpsUrl } from './attachment-validation.helper';

function normalizeStr(val: string | null | undefined): string {
  return (val ?? '').trim();
}

function summarizeText(val: string | null | undefined, maxLen = 110): string {
  const cleaned = normalizeStr(val).replace(/\s+/g, ' ');
  if (!cleaned) return '—';
  return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen - 1)}…` : cleaned;
}

function formatMoneyStr(val: string | number | null | undefined): string {
  if (val === null || val === undefined || val === '') return '—';
  const num = Number(val);
  return Number.isFinite(num) ? `Rs. ${num.toFixed(2)}` : String(val);
}

function canonicalItemList(items: readonly NotesheetItem[]) {
  return [...items]
    .sort((a, b) => a.srNo - b.srNo)
    .map((i) => ({
      itemType: i.itemType,
      itemDescription: normalizeStr(i.itemDescription),
      qty: Number(i.qty ?? 0).toFixed(2),
      unitLabel: normalizeStr(i.unitLabel),
      unitRate: Number(i.unitRate ?? 0).toFixed(2),
      expertName: normalizeStr(i.expertName),
      expertDetails: normalizeStr(i.expertDetails),
      honorariumAmount:
        i.honorariumAmount !== null && i.honorariumAmount !== undefined
          ? Number(i.honorariumAmount).toFixed(2)
          : '',
      travelDistanceKm:
        i.travelDistanceKm !== null && i.travelDistanceKm !== undefined
          ? Number(i.travelDistanceKm).toFixed(2)
          : '',
      taRatePerKm:
        i.taRatePerKm !== null && i.taRatePerKm !== undefined
          ? Number(i.taRatePerKm).toFixed(2)
          : '',
      totalAmount: Number(i.totalAmount ?? 0).toFixed(2),
    }));
}

function normalizeFundTransfer(
  raw: FundTransferDetailsDto | FundTransferDetails | null | undefined,
): FundTransferDetails | null {
  if (!raw) return null;
  const cleaned: FundTransferDetails = {
    beneficiaryName: raw.beneficiaryName?.trim() || null,
    accountNumber: raw.accountNumber?.trim() || null,
    accountType: raw.accountType || null,
    bankBranchName: raw.bankBranchName?.trim() || null,
    ifscCode: raw.ifscCode?.trim().toUpperCase() || null,
    purpose: raw.purpose?.trim() || null,
    concernedPersonContact: raw.concernedPersonContact?.trim() || null,
    policyRateReference: raw.policyRateReference?.trim() || null,
  };
  return Object.values(cleaned).some((v) => v !== null && v !== '')
    ? cleaned
    : null;
}

function canonicalFundTransfer(ft: FundTransferDetails | null | undefined) {
  const n = normalizeFundTransfer(ft);
  if (!n) return null;
  return {
    beneficiaryName: n.beneficiaryName ?? null,
    accountNumber: n.accountNumber ?? null,
    accountType: n.accountType ?? null,
    bankBranchName: n.bankBranchName ?? null,
    ifscCode: n.ifscCode ?? null,
    purpose: n.purpose ?? null,
    concernedPersonContact: n.concernedPersonContact ?? null,
    policyRateReference: n.policyRateReference ?? null,
  };
}

export async function applyApproverRevisionsAndBuildDiff(params: {
  manager: EntityManager;
  notesheet: Notesheet;
  scope: TenantScope;
  revisions?: ApproverRevisionDto;
  sanctionedAmountInput?: number;
  isFinalApproval: boolean;
}): Promise<{
  hasRevisions: boolean;
  newVersion: number;
  changeSummary: NotesheetRevisionChangeSummary | null;
}> {
  const {
    manager,
    notesheet,
    scope,
    revisions,
    sanctionedAmountInput,
    isFinalApproval,
  } = params;

  const changedFields: NotesheetRevisionChangeField[] = [];
  const itemRepo = manager.getRepository(NotesheetItem);
  const existingItems = await itemRepo.find({
    where: { notesheetId: notesheet.id, universityId: scope.universityId },
    order: { srNo: 'ASC' },
  });

  if (revisions) {
    if (
      revisions.subject !== undefined &&
      normalizeStr(revisions.subject) !== normalizeStr(notesheet.subject)
    ) {
      changedFields.push({
        field: 'subject',
        label: 'Subject',
        before: summarizeText(notesheet.subject),
        after: summarizeText(revisions.subject),
      });
      notesheet.subject = revisions.subject.trim();
    }

    if (
      revisions.description !== undefined &&
      normalizeStr(revisions.description) !== normalizeStr(notesheet.description)
    ) {
      changedFields.push({
        field: 'description',
        label: 'Proposal Summary',
        before: summarizeText(notesheet.description),
        after: summarizeText(revisions.description),
      });
      notesheet.description = revisions.description.trim();
    }

    if (
      revisions.detailedJustification !== undefined &&
      normalizeStr(revisions.detailedJustification) !==
        normalizeStr(notesheet.detailedJustification)
    ) {
      changedFields.push({
        field: 'detailedJustification',
        label: 'Detailed Justification',
        before: summarizeText(notesheet.detailedJustification),
        after: summarizeText(revisions.detailedJustification),
      });
      notesheet.detailedJustification = revisions.detailedJustification.trim();
    }

    if (
      revisions.requestedAction !== undefined &&
      normalizeStr(revisions.requestedAction) !==
        normalizeStr(notesheet.requestedAction)
    ) {
      changedFields.push({
        field: 'requestedAction',
        label: 'Requested Action',
        before: summarizeText(notesheet.requestedAction),
        after: summarizeText(revisions.requestedAction),
      });
      notesheet.requestedAction = revisions.requestedAction?.trim() || null;
    }

    if (
      revisions.routingNotes !== undefined &&
      normalizeStr(revisions.routingNotes) !== normalizeStr(notesheet.routingNotes)
    ) {
      changedFields.push({
        field: 'routingNotes',
        label: 'Routing Notes',
        before: summarizeText(notesheet.routingNotes),
        after: summarizeText(revisions.routingNotes),
      });
      notesheet.routingNotes = revisions.routingNotes?.trim() || null;
    }

    if (
      revisions.attachmentUrl !== undefined &&
      normalizeStr(revisions.attachmentUrl) !==
        normalizeStr(notesheet.attachmentUrl)
    ) {
      const normalizedUrl = normalizeOptionalHttpsUrl(revisions.attachmentUrl);
      changedFields.push({
        field: 'attachmentUrl',
        label: 'External Attachment Link',
        before: summarizeText(notesheet.attachmentUrl, 60),
        after: summarizeText(normalizedUrl, 60),
      });
      notesheet.attachmentUrl = normalizedUrl;
    }

    if (
      revisions.attachmentTitle !== undefined &&
      normalizeStr(revisions.attachmentTitle) !==
        normalizeStr(notesheet.attachmentTitle)
    ) {
      notesheet.attachmentTitle = notesheet.attachmentUrl
        ? (revisions.attachmentTitle?.trim() || null)
        : null;
    }

    const prevHasFinancial = Boolean(notesheet.hasFinancialExpenditure);
    const nextHasFinancial =
      revisions.hasFinancialExpenditure !== undefined
        ? Boolean(revisions.hasFinancialExpenditure)
        : prevHasFinancial;

    if (nextHasFinancial !== prevHasFinancial) {
      changedFields.push({
        field: 'hasFinancialExpenditure',
        label: 'Financial Expenditure',
        before: prevHasFinancial ? 'YES' : 'NO',
        after: nextHasFinancial ? 'YES' : 'NO',
      });
      notesheet.hasFinancialExpenditure = nextHasFinancial;
    }

    if (!nextHasFinancial) {
      if (existingItems.length > 0) {
        changedFields.push({
          field: 'items',
          label: 'Line Items',
          before: `${existingItems.length} row(s)`,
          after: 'Cleared (Non-Financial)',
        });
        await itemRepo.softDelete({
          notesheetId: notesheet.id,
          universityId: scope.universityId,
        });
      }
      if (notesheet.requestedAmount !== null) {
        changedFields.push({
          field: 'requestedAmount',
          label: 'Requested Total',
          before: formatMoneyStr(notesheet.requestedAmount),
          after: 'Not Applicable',
        });
      }
      notesheet.requestedAmount = null;
      notesheet.budgetHead = null;
      notesheet.expenseCategory = null;
      notesheet.expensePurpose = null;
      notesheet.payeeName = null;
      notesheet.budgetStatus = BudgetStatus.NOT_APPLICABLE;
      notesheet.paymentStatus = 'NOT_APPLICABLE' as any;
      notesheet.fundTransferDetails = null;
    } else {
      if (
        revisions.budgetHead !== undefined &&
        normalizeStr(revisions.budgetHead) !== normalizeStr(notesheet.budgetHead)
      ) {
        changedFields.push({
          field: 'budgetHead',
          label: 'Budget Head',
          before: normalizeStr(notesheet.budgetHead) || '—',
          after: normalizeStr(revisions.budgetHead) || '—',
        });
        notesheet.budgetHead = revisions.budgetHead?.trim() || null;
      }

      if (
        revisions.expenseCategory !== undefined &&
        normalizeStr(revisions.expenseCategory) !==
          normalizeStr(notesheet.expenseCategory)
      ) {
        changedFields.push({
          field: 'expenseCategory',
          label: 'Expense Category',
          before: normalizeStr(notesheet.expenseCategory) || '—',
          after: normalizeStr(revisions.expenseCategory) || '—',
        });
        notesheet.expenseCategory = revisions.expenseCategory?.trim() || null;
      }

      if (
        revisions.expensePurpose !== undefined &&
        normalizeStr(revisions.expensePurpose) !==
          normalizeStr(notesheet.expensePurpose)
      ) {
        changedFields.push({
          field: 'expensePurpose',
          label: 'Expense Purpose',
          before: normalizeStr(notesheet.expensePurpose) || '—',
          after: normalizeStr(revisions.expensePurpose) || '—',
        });
        notesheet.expensePurpose = revisions.expensePurpose?.trim() || null;
      }

      if (
        revisions.payeeName !== undefined &&
        normalizeStr(revisions.payeeName) !== normalizeStr(notesheet.payeeName)
      ) {
        changedFields.push({
          field: 'payeeName',
          label: 'Payee / Beneficiary',
          before: normalizeStr(notesheet.payeeName) || '—',
          after: normalizeStr(revisions.payeeName) || '—',
        });
        notesheet.payeeName = revisions.payeeName?.trim() || null;
      }

      if (
        revisions.budgetStatus !== undefined &&
        revisions.budgetStatus !== notesheet.budgetStatus
      ) {
        changedFields.push({
          field: 'budgetStatus',
          label: 'Budget Status',
          before: notesheet.budgetStatus,
          after: revisions.budgetStatus,
        });
        notesheet.budgetStatus = revisions.budgetStatus;
      }

      if (revisions.fundTransferDetails !== undefined) {
        const beforeFt = canonicalFundTransfer(notesheet.fundTransferDetails);
        const afterFt = canonicalFundTransfer(revisions.fundTransferDetails);
        if (JSON.stringify(beforeFt) !== JSON.stringify(afterFt)) {
          changedFields.push({
            field: 'fundTransferDetails',
            label: 'Fund Transfer Details',
            before: beforeFt?.beneficiaryName ?? (beforeFt ? 'Configured' : 'None'),
            after: afterFt?.beneficiaryName ?? (afterFt ? 'Updated' : 'Cleared'),
          });
          notesheet.fundTransferDetails = afterFt;
        }
      }

      if (revisions.items !== undefined) {
        const { builtItems, breakdown } = buildAndCalculateItems(revisions.items);
        const prevCanonical = canonicalItemList(existingItems);
        const nextCanonical = canonicalItemList(
          builtItems as unknown as NotesheetItem[],
        );

        if (JSON.stringify(prevCanonical) !== JSON.stringify(nextCanonical)) {
          const prevAmount = notesheet.requestedAmount;
          const nextAmountStr = breakdown.grandTotal.toFixed(2);
          changedFields.push({
            field: 'items',
            label: 'Line Items / Breakdown',
            before: `${existingItems.length} row(s)`,
            after: `${builtItems.length} row(s)`,
          });
          if (Number(prevAmount ?? 0).toFixed(2) !== nextAmountStr) {
            changedFields.push({
              field: 'requestedAmount',
              label: 'Revised Amount Total',
              before: formatMoneyStr(prevAmount),
              after: formatMoneyStr(nextAmountStr),
            });
          }

          await itemRepo.softDelete({
            notesheetId: notesheet.id,
            universityId: scope.universityId,
          });
          if (builtItems.length > 0) {
            await itemRepo.save(
              builtItems.map((item) =>
                itemRepo.create({
                  ...item,
                  universityId: scope.universityId,
                  notesheetId: notesheet.id,
                }),
              ),
            );
          }
          notesheet.requestedAmount = nextAmountStr;
        }
      } else if (
        revisions.requestedAmount !== undefined &&
        revisions.requestedAmount !== null &&
        existingItems.length === 0
      ) {
        const prevAmt = Number(notesheet.requestedAmount ?? 0).toFixed(2);
        const nextAmt = revisions.requestedAmount.toFixed(2);
        if (prevAmt !== nextAmt) {
          changedFields.push({
            field: 'requestedAmount',
            label: 'Revised Amount Total',
            before: formatMoneyStr(notesheet.requestedAmount),
            after: formatMoneyStr(nextAmt),
          });
          notesheet.requestedAmount = nextAmt;
        }
      }
    }
  }

  // Also record explicit sanctioned-amount revision when VP modifies final sanctioned figure.
  if (
    isFinalApproval &&
    notesheet.hasFinancialExpenditure &&
    sanctionedAmountInput !== undefined
  ) {
    const baseline = Number(notesheet.requestedAmount ?? 0).toFixed(2);
    const nextSanctioned = sanctionedAmountInput.toFixed(2);
    if (nextSanctioned !== baseline) {
      changedFields.push({
        field: 'sanctionedAmount',
        label: 'Final Sanctioned Amount',
        before: formatMoneyStr(notesheet.requestedAmount),
        after: formatMoneyStr(nextSanctioned),
      });
    }
  }

  if (changedFields.length === 0) {
    return {
      hasRevisions: false,
      newVersion: notesheet.version,
      changeSummary: null,
    };
  }

  const previousVersion = notesheet.version;
  const newVersion = previousVersion + 1;

  return {
    hasRevisions: true,
    newVersion,
    changeSummary: {
      previousVersion,
      newVersion,
      changedFields,
    },
  };
}
