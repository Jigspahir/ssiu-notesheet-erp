import { ArrowRight, Edit3, FileText, Loader2, Paperclip, Wallet } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { getNotesheetTemplateConfig } from '../../../config/notesheet-templates.config';
import { ROLE_LABELS, WORKFLOW_CHAIN } from '../../../constants/notesheet.constants';
import { Badge, Modal } from '../../../shared/components';
import type {
  BudgetStatus,
  FundTransferDetails,
  Notesheet,
  NotesheetAttachment,
  NotesheetItem,
  RoleCode,
  WorkflowAction,
} from '../../../types/notesheet.types';
import {
  computeItemsTotal,
  hasFundTransferValues,
  normalizeFundTransferPayload,
  validateNotesheetFinancials,
} from '../../../utils/financial-calculations';
import {
  formatCurrencyINR,
  numberToIndianWords,
} from '../../../utils/formatters';
import {
  notesheetsApi,
  toItemPayloads,
  type WorkflowActionPayload,
} from '../api/notesheets.api';
import {
  AttachmentsSection,
  type PendingLinkEntry,
  type PendingLocalFile,
} from './AttachmentsSection';
import { FinancialExpenditureSection } from './FinancialExpenditureSection';

interface WorkflowActionModalProps {
  open: boolean;
  action: WorkflowAction | null;
  actorRole: RoleCode;
  hasFinancialExpenditure: boolean;
  requestedAmount: string | null;
  notesheet?: Notesheet | null;
  initialRemarks?: string;
  initialSanctionedAmount?: string;
  onClose: () => void;
  onConfirm: (payload: WorkflowActionPayload) => Promise<void>;
  onInwardRecorded?: (updated: Notesheet) => void;
}

const ACTION_CONFIG: Record<
  WorkflowAction,
  {
    title: string;
    buttonLabel: string;
    buttonClass: string;
    requiresRemarks: boolean;
    helperText: string;
  }
> = {
  APPROVE: {
    title: 'Endorse & Forward Notesheet',
    buttonLabel: 'Endorse & Forward',
    buttonClass: 'bg-emerald-600 hover:bg-emerald-700 text-white',
    requiresRemarks: false,
    helperText:
      'Endorses this notesheet and forwards it to the next authority (stays In Review). Only the Vice President grants Final Approval.',
  },
  FORWARD: {
    title: 'Forward Notesheet',
    buttonLabel: 'Confirm Forward',
    buttonClass: 'bg-blue-600 hover:bg-blue-700 text-white',
    requiresRemarks: false,
    helperText: 'Forwards the notesheet to the next reviewer.',
  },
  RETURN: {
    title: 'Return Notesheet (1 Step Back)',
    buttonLabel: 'Return 1 Step Back',
    buttonClass: 'bg-amber-600 hover:bg-amber-700 text-white',
    requiresRemarks: true,
    helperText:
      'Sends the notesheet one step backward for revision or clarification.',
  },
  REJECT: {
    title: 'Reject Notesheet (1 Step Back)',
    buttonLabel: 'Reject 1 Step Back',
    buttonClass: 'bg-rose-600 hover:bg-rose-700 text-white',
    requiresRemarks: true,
    helperText:
      'Marks the notesheet as rejected at this stage and returns it one step back.',
  },
  HOLD: {
    title: 'Put Notesheet On Hold',
    buttonLabel: 'Confirm Hold',
    buttonClass: 'bg-amber-600 hover:bg-amber-700 text-white',
    requiresRemarks: true,
    helperText:
      'Pauses movement at the current step. Remarks explaining the hold reason are mandatory.',
  },
  RESUBMIT: {
    title: 'Resubmit Revised Notesheet',
    buttonLabel: 'Resubmit Official Notesheet',
    buttonClass: 'bg-blue-600 hover:bg-blue-700 text-white',
    requiresRemarks: false,
    helperText:
      'Increments document version (e.g. v1 → v2) while preserving the original Outward Number.',
  },
  SEND_TO_DEPARTMENT_CHAIN: {
    title: 'Send to Department Chain (HOD/HOI)',
    buttonLabel: 'Send to Department Chain',
    buttonClass: 'bg-indigo-600 hover:bg-indigo-700 text-white',
    requiresRemarks: true,
    helperText:
      'Converts this Direct-to-Registrar notesheet into Standard Flow and routes it to the Department Head (HOD) for departmental review.',
  },
};

type RevisionTab = 'details' | 'financial' | 'enclosures';

export function WorkflowActionModal({
  open,
  action,
  actorRole,
  hasFinancialExpenditure,
  requestedAmount,
  notesheet,
  initialRemarks = '',
  initialSanctionedAmount,
  onClose,
  onConfirm,
  onInwardRecorded,
}: WorkflowActionModalProps) {
  const [remarks, setRemarks] = useState('');
  const [sanctionedAmount, setSanctionedAmount] = useState('');
  const [sanctionedManuallyEdited, setSanctionedManuallyEdited] = useState(false);
  const [generatedInwardNumber, setGeneratedInwardNumber] = useState<string | null>(
    null,
  );
  const [manualInwardInput, setManualInwardInput] = useState('');
  const [generatingInward, setGeneratingInward] = useState(false);

  const [reviseEnabled, setReviseEnabled] = useState(false);
  const [revisionTab, setRevisionTab] = useState<RevisionTab>('details');
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [hydratedNotesheet, setHydratedNotesheet] = useState<Notesheet | null>(
    null,
  );

  // Revision fields
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [detailedJustification, setDetailedJustification] = useState('');
  const [requestedAction, setRequestedAction] = useState('');
  const [revFinancial, setRevFinancial] = useState(false);
  const [revItems, setRevItems] = useState<NotesheetItem[]>([]);
  const [revRequestedAmount, setRevRequestedAmount] = useState('');
  const [revBudgetHead, setRevBudgetHead] = useState('');
  const [revExpenseCategory, setRevExpenseCategory] = useState('');
  const [revExpensePurpose, setRevExpensePurpose] = useState('');
  const [revPayeeName, setRevPayeeName] = useState('');
  const [revBudgetStatus, setRevBudgetStatus] = useState<BudgetStatus>(
    'SUBJECT_TO_ALLOCATION',
  );
  const [revIncludeFundTransfer, setRevIncludeFundTransfer] = useState(false);
  const [revFundTransferDetails, setRevFundTransferDetails] =
    useState<FundTransferDetails>({});
  const [existingAttachments, setExistingAttachments] = useState<
    NotesheetAttachment[]
  >([]);
  const [pendingFiles, setPendingFiles] = useState<PendingLocalFile[]>([]);
  const [pendingLinks, setPendingLinks] = useState<PendingLinkEntry[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hydrateRevisionForm = (ns: Notesheet) => {
    setHydratedNotesheet(ns);
    setSubject(ns.subject ?? '');
    setDescription(ns.description ?? '');
    setDetailedJustification(ns.detailedJustification ?? '');
    setRequestedAction(ns.requestedAction ?? '');
    setRevFinancial(Boolean(ns.hasFinancialExpenditure));
    setRevItems(
      (ns.items ?? []).map((item, idx) => ({
        ...item,
        srNo: item.srNo ?? idx + 1,
        itemType: item.itemType ?? 'GENERAL',
      })),
    );
    setRevRequestedAmount(ns.requestedAmount ?? '');
    setRevBudgetHead(ns.budgetHead ?? '');
    setRevExpenseCategory(ns.expenseCategory ?? '');
    setRevExpensePurpose(ns.expensePurpose ?? '');
    setRevPayeeName(ns.payeeName ?? '');
    setRevBudgetStatus(ns.budgetStatus ?? 'SUBJECT_TO_ALLOCATION');
    setRevIncludeFundTransfer(hasFundTransferValues(ns.fundTransferDetails));
    setRevFundTransferDetails(ns.fundTransferDetails ?? {});
    setExistingAttachments(ns.attachments ?? []);
  };

  useEffect(() => {
    if (!open) {
      setReviseEnabled(false);
      setRevisionTab('details');
      setLoadingDetail(false);
      setPendingFiles([]);
      setPendingLinks([]);
      setError(null);
      setSanctionedManuallyEdited(false);
      setGeneratedInwardNumber(null);
      setManualInwardInput('');
      setGeneratingInward(false);
      return;
    }
    setRemarks(initialRemarks);
    setError(null);
    setReviseEnabled(false);
    setRevisionTab('details');
    setLoadingDetail(false);
    setPendingFiles([]);
    setPendingLinks([]);
    setSanctionedManuallyEdited(false);
    setGeneratedInwardNumber(notesheet?.inwardNumber ?? null);
    setManualInwardInput('');
    setGeneratingInward(false);
    setSanctionedAmount(initialSanctionedAmount ?? requestedAmount ?? '');

    if (notesheet) {
      hydrateRevisionForm(notesheet);
    } else {
      setHydratedNotesheet(null);
    }
  }, [open, requestedAmount, initialRemarks, initialSanctionedAmount, notesheet]);

  useEffect(() => {
    if (!open || !reviseEnabled || !notesheet) {
      setLoadingDetail(false);
      return;
    }
    const needsFetch =
      notesheet.description === undefined ||
      notesheet.items === undefined ||
      notesheet.attachments === undefined;
    if (!needsFetch) return;

    let active = true;
    setLoadingDetail(true);
    notesheetsApi
      .getById(notesheet.id)
      .then((full) => {
        if (!active) return;
        hydrateRevisionForm(full);
        if (!sanctionedManuallyEdited && full.requestedAmount) {
          setSanctionedAmount(full.requestedAmount);
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load full notesheet details for revision',
        );
      })
      .finally(() => {
        if (active) setLoadingDetail(false);
      });

    return () => {
      active = false;
    };
  }, [open, reviseEnabled, notesheet, sanctionedManuallyEdited]);

  const activeTemplate = useMemo(
    () =>
      getNotesheetTemplateConfig(
        hydratedNotesheet?.notesheetType ?? notesheet?.notesheetType,
      ),
    [hydratedNotesheet?.notesheetType, notesheet?.notesheetType],
  );

  if (!action) return null;
  const config = ACTION_CONFIG[action];
  const canReviseOnAction =
    Boolean(notesheet) && (action === 'APPROVE' || action === 'FORWARD');
  const isVicePresidentFinal =
    actorRole === 'VICE_PRESIDENT' && action === 'APPROVE';
  const isRoInwardApproval = actorRole === 'RO_OFFICE' && action === 'APPROVE';
  const effectiveInwardNumber =
    generatedInwardNumber ?? notesheet?.inwardNumber ?? null;

  const currentIdx = WORKFLOW_CHAIN.indexOf(actorRole);
  const nextAuthorityRole =
    currentIdx >= 0 && currentIdx < WORKFLOW_CHAIN.length - 1
      ? WORKFLOW_CHAIN[currentIdx + 1]
      : null;

  const handleGenerateInwardNow = async () => {
    if (!notesheet) return;
    setError(null);
    setGeneratingInward(true);
    try {
      const updated = await notesheetsApi.recordRoInward(notesheet.id);
      setGeneratedInwardNumber(updated.inwardNumber);
      setManualInwardInput('');
      onInwardRecorded?.(updated);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to generate R.O Inward Number',
      );
    } finally {
      setGeneratingInward(false);
    }
  };

  const effectiveFinancial = reviseEnabled
    ? revFinancial
    : hasFinancialExpenditure;

  const revisedItemsTotal = reviseEnabled
    ? revFinancial
      ? revItems.length > 0
        ? computeItemsTotal(revItems)
        : Number(revRequestedAmount || 0) || 0
      : 0
    : Number(requestedAmount ?? 0) || 0;

  const syncPendingEnclosures = async (targetNotesheetId: number) => {
    if (pendingFiles.length > 0) {
      const grouped = new Map<string, PendingLocalFile[]>();
      for (const item of pendingFiles) {
        const list = grouped.get(item.category) ?? [];
        list.push(item);
        grouped.set(item.category, list);
      }
      for (const [category, group] of grouped.entries()) {
        await notesheetsApi.uploadFiles(
          targetNotesheetId,
          group.map((g) => g.file),
          {
            category: category as PendingLocalFile['category'],
            title: group.length === 1 ? group[0].title : undefined,
          },
        );
        const doneIds = new Set(group.map((g) => g.tempId));
        setPendingFiles((prev) => prev.filter((f) => !doneIds.has(f.tempId)));
      }
    }

    for (const link of pendingLinks) {
      await notesheetsApi.addLinkAttachment(targetNotesheetId, {
        title: link.title,
        category: link.category,
        fileUrl: link.fileUrl,
      });
      setPendingLinks((prev) => prev.filter((l) => l.tempId !== link.tempId));
    }
  };

  const handleSubmit = async () => {
    setError(null);
    if (config.requiresRemarks && !remarks.trim()) {
      setError('Remarks are mandatory for this action.');
      return;
    }

    const trimmedManualInward = manualInwardInput.trim().toUpperCase();
    if (isRoInwardApproval && !effectiveInwardNumber && !trimmedManualInward) {
      setError(
        'R.O Inward Number is required before forwarding to Vice President. Click "Generate R.O Inward No." or enter an R.O inward number first.',
      );
      return;
    }
    if (
      trimmedManualInward &&
      !/^[A-Z0-9/_-]{3,64}$/.test(trimmedManualInward)
    ) {
      setError(
        'Manual R.O Inward Number must be 3-64 characters (letters, numbers, hyphens, underscores, or slashes only).',
      );
      return;
    }

    if (reviseEnabled) {
      if (!subject.trim()) {
        setRevisionTab('details');
        setError('Subject cannot be empty when revising details.');
        return;
      }
      if (!description.trim() || !detailedJustification.trim()) {
        setRevisionTab('details');
        setError(
          'Proposal summary and detailed justification cannot be empty.',
        );
        return;
      }
      const finErrs = validateNotesheetFinancials({
        hasFinancialExpenditure: revFinancial,
        items: revItems,
        directRequestedAmount: revRequestedAmount,
        includeFundTransfer: revIncludeFundTransfer,
        fundTransferDetails: revFundTransferDetails,
      });
      if (finErrs.itemsError || finErrs.fundTransferError) {
        setRevisionTab('financial');
        setError(finErrs.itemsError ?? finErrs.fundTransferError ?? null);
        return;
      }
    }

    const trimmedSanctioned = sanctionedAmount.trim();
    const parsedSanctioned =
      isVicePresidentFinal && effectiveFinancial && trimmedSanctioned !== ''
        ? Number(trimmedSanctioned)
        : undefined;

    if (
      parsedSanctioned !== undefined &&
      (!Number.isFinite(parsedSanctioned) || parsedSanctioned < 0)
    ) {
      setError('Final sanctioned amount must be a valid non-negative number.');
      return;
    }

    if (
      parsedSanctioned !== undefined &&
      Math.round(parsedSanctioned * 100) !== parsedSanctioned * 100 &&
      !/^\d+(\.\d{1,2})?$/.test(trimmedSanctioned)
    ) {
      setError('Final sanctioned amount supports up to 2 decimal places.');
      return;
    }

    setSubmitting(true);
    try {
      if (reviseEnabled && notesheet) {
        await syncPendingEnclosures(notesheet.id);
      }

      await onConfirm({
        action,
        targetRole:
          (action === 'APPROVE' || action === 'FORWARD') &&
          !isVicePresidentFinal &&
          nextAuthorityRole
            ? nextAuthorityRole
            : undefined,
        roInwardNumber:
          isRoInwardApproval && !effectiveInwardNumber && trimmedManualInward
            ? trimmedManualInward
            : undefined,
        autoGenerateInward: isRoInwardApproval ? false : undefined,
        remarks: remarks.trim() || undefined,
        sanctionedAmount:
          parsedSanctioned !== undefined
            ? Number(parsedSanctioned.toFixed(2))
            : undefined,
        revisions: reviseEnabled
          ? {
              subject: subject.trim(),
              description: description.trim(),
              detailedJustification: detailedJustification.trim(),
              requestedAction: requestedAction.trim() || null,
              hasFinancialExpenditure: revFinancial,
              requestedAmount: revFinancial ? revisedItemsTotal : null,
              budgetHead: revFinancial ? revBudgetHead.trim() || null : null,
              expenseCategory: revFinancial
                ? revExpenseCategory.trim() || null
                : null,
              expensePurpose: revFinancial
                ? revExpensePurpose.trim() || null
                : null,
              payeeName: revFinancial ? revPayeeName.trim() || null : null,
              budgetStatus: revFinancial ? revBudgetStatus : 'NOT_APPLICABLE',
              fundTransferDetails:
                revFinancial && revIncludeFundTransfer
                  ? normalizeFundTransferPayload(revFundTransferDetails)
                  : null,
              items: revFinancial ? toItemPayloads(revItems) : [],
            }
          : undefined,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        isVicePresidentFinal
          ? 'Final Executive Sanction & Approval'
          : config.title
      }
      subtitle={
        isVicePresidentFinal
          ? 'Granting final approval marks this notesheet as Approved / Sanctioned and permanently locks its details and final sanctioned amount.'
          : config.helperText
      }
      maxWidthClass={reviseEnabled ? 'max-w-4xl' : 'max-w-lg'}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={submitting || loadingDetail}
            onClick={handleSubmit}
            className={`rounded-lg px-4 py-2 text-xs font-semibold shadow-xs disabled:opacity-50 ${config.buttonClass}`}
          >
            {submitting
              ? 'Processing...'
              : reviseEnabled
                ? isVicePresidentFinal
                  ? 'Save Revisions & Grant Final Sanction'
                  : 'Save Revisions & Endorse'
                : isVicePresidentFinal
                  ? 'Grant Final Approval & Lock'
                  : config.buttonLabel}
          </button>
        </>
      }
    >
      <div className="space-y-3.5">
        {/* Forward To Next Authority / Final Authority Indicator */}
        {(action === 'APPROVE' || action === 'FORWARD') && (
          <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-slate-700">
                {isVicePresidentFinal
                  ? 'Sanction Scope:'
                  : 'Next Authority (Locked by Routing Policy):'}
              </span>
              {isVicePresidentFinal ? (
                <Badge tone="emerald" size="xs">
                  Vice President (Final Sanction &rarr; Routed to R.O Follow-Up)
                </Badge>
              ) : (
                <div className="inline-flex items-center gap-1.5">
                  <span className="font-semibold text-slate-700">
                    {ROLE_LABELS[actorRole]}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                  <select
                    aria-label="Next routing authority"
                    disabled
                    value={nextAuthorityRole ?? ''}
                    className="cursor-not-allowed rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11.5px] font-semibold text-blue-800"
                  >
                    {nextAuthorityRole && (
                      <option value={nextAuthorityRole}>
                        {ROLE_LABELS[nextAuthorityRole]} ({nextAuthorityRole})
                      </option>
                    )}
                  </select>
                </div>
              )}
            </div>
            {(actorRole === 'FACULTY' ||
              actorRole === 'HOD' ||
              actorRole === 'HOI') && (
              <p className="text-[11px] text-slate-600">
                University Routing Policy: Direct bypass to{' '}
                <strong>Vice President</strong> is disabled. Notesheets must
                progress sequentially through{' '}
                <strong>Registrar Office (RO_OFFICE)</strong>.
              </p>
            )}
          </div>
        )}

        {isRoInwardApproval && (
          <div className="space-y-2 rounded-lg border border-purple-200 bg-purple-50/70 p-3 text-xs text-purple-950">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold">
                R.O Inward Entry (Required Before Vice President)
              </span>
              {effectiveInwardNumber ? (
                <Badge tone="emerald" size="xs">
                  Inwarded: {effectiveInwardNumber}
                </Badge>
              ) : (
                <Badge tone="amber" size="xs">
                  Inward Pending (R.O)
                </Badge>
              )}
            </div>

            {effectiveInwardNumber ? (
              <p className="text-[11px] text-purple-900">
                Recorded R.O Inward Number:{' '}
                <strong className="font-mono">{effectiveInwardNumber}</strong>.
                Ready to forward to Vice President for Final Sanction.
              </p>
            ) : (
              <div className="space-y-2">
                <p className="text-[11px] text-purple-900">
                  Generate the atomic R.O Inward Number or enter a manual R.O
                  Inward Number before forwarding to the Vice President.
                </p>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <button
                    type="button"
                    disabled={generatingInward || !notesheet}
                    onClick={handleGenerateInwardNow}
                    className="inline-flex shrink-0 items-center justify-center gap-1 rounded-md bg-purple-700 px-3 py-1.5 text-[11.5px] font-semibold text-white hover:bg-purple-800 disabled:opacity-50"
                  >
                    {generatingInward ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Generating...
                      </>
                    ) : (
                      'Generate R.O Inward No.'
                    )}
                  </button>
                  <span className="text-center text-[10.5px] font-medium text-purple-700 uppercase">
                    or
                  </span>
                  <input
                    type="text"
                    value={manualInwardInput}
                    onChange={(e) => {
                      setManualInwardInput(e.target.value.toUpperCase());
                      setError(null);
                    }}
                    placeholder="Enter manual R.O Inward No."
                    className="w-full rounded-md border border-purple-300 bg-white px-2.5 py-1.5 font-mono text-[11.5px] uppercase focus:border-purple-600 focus:outline-none"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* Purpose & Payee Context (for financial review clarity) */}
        {effectiveFinancial &&
          ((reviseEnabled ? revExpensePurpose : (hydratedNotesheet?.expensePurpose ?? notesheet?.expensePurpose)) ||
            (reviseEnabled ? revPayeeName : (hydratedNotesheet?.payeeName ?? notesheet?.payeeName))) && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11.5px] text-slate-700">
              {(reviseEnabled ? revPayeeName : (hydratedNotesheet?.payeeName ?? notesheet?.payeeName)) && (
                <div>
                  <span className="font-semibold text-slate-800">Payee:</span>{' '}
                  {reviseEnabled
                    ? revPayeeName
                    : (hydratedNotesheet?.payeeName ?? notesheet?.payeeName)}
                </div>
              )}
              {(reviseEnabled ? revExpensePurpose : (hydratedNotesheet?.expensePurpose ?? notesheet?.expensePurpose)) && (
                <div>
                  <span className="font-semibold text-slate-800">Purpose:</span>{' '}
                  {reviseEnabled
                    ? revExpensePurpose
                    : (hydratedNotesheet?.expensePurpose ?? notesheet?.expensePurpose)}
                </div>
              )}
            </div>
          )}

        {/* Sanctioned / Revised Amount Box */}
        {isVicePresidentFinal && effectiveFinancial && (() => {
          const trimmed = sanctionedAmount.trim();
          const num = trimmed === '' ? null : Number(trimmed);
          const isValidAmount =
            num === null || (Number.isFinite(num) && num >= 0);
          return (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-3">
              <label className="mb-1 block text-xs font-semibold text-slate-800">
                Final Sanctioned Amount (Rs.)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={sanctionedAmount}
                onChange={(e) => {
                  setSanctionedManuallyEdited(true);
                  setSanctionedAmount(e.target.value);
                  setError(null);
                }}
                placeholder="0.00"
                className={`w-full rounded-lg border bg-white px-3 py-1.5 text-sm font-semibold tabular-nums focus:outline-none ${
                  isValidAmount
                    ? 'border-slate-300 focus:border-blue-500'
                    : 'border-rose-400 focus:border-rose-500'
                }`}
              />
              {trimmed !== '' && (
                isValidAmount ? (
                  <p className="mt-1 text-[11px] font-medium text-emerald-800">
                    {formatCurrencyINR(sanctionedAmount)} &mdash;{' '}
                    {numberToIndianWords(sanctionedAmount)}
                  </p>
                ) : (
                  <p className="mt-1 text-[11px] font-medium text-rose-600">
                    Enter a valid non-negative amount (&ge; 0).
                  </p>
                )
              )}
            </div>
          );
        })()}

        {/* Optional Toggle: Revise / Modify Notesheet Details & Amount */}
        {canReviseOnAction && (
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Edit3 className="h-4 w-4 text-blue-600" />
                <div>
                  <p className="text-xs font-bold text-slate-900">
                    Revise / Modify Notesheet Details &amp; Amount (Optional)
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Leave off for standard approval; turn on to edit content, line
                    items, TA, or enclosures (bumps document version).
                  </p>
                </div>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-800">
                <input
                  type="checkbox"
                  checked={reviseEnabled}
                  onChange={(e) => setReviseEnabled(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                {reviseEnabled ? 'Editing Enabled' : 'Enable Revision'}
              </label>
            </div>

            {reviseEnabled && (
              <div className="mt-3 space-y-3 border-t border-slate-200 pt-3">
                {loadingDetail ? (
                  <div className="flex items-center justify-center py-8 text-xs text-slate-500">
                    <Loader2 className="mr-2 h-4 w-4 animate-spin text-blue-600" />
                    Loading full notesheet details...
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
                        <button
                          type="button"
                          onClick={() => setRevisionTab('details')}
                          className={`inline-flex items-center gap-1 rounded-md px-3 py-1 text-[11.5px] font-semibold transition ${
                            revisionTab === 'details'
                              ? 'bg-blue-600 text-white'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <FileText className="h-3.5 w-3.5" />
                          Details &amp; Justification
                        </button>
                        <button
                          type="button"
                          onClick={() => setRevisionTab('financial')}
                          className={`inline-flex items-center gap-1 rounded-md px-3 py-1 text-[11.5px] font-semibold transition ${
                            revisionTab === 'financial'
                              ? 'bg-blue-600 text-white'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <Wallet className="h-3.5 w-3.5" />
                          Financial &amp; Items
                        </button>
                        <button
                          type="button"
                          onClick={() => setRevisionTab('enclosures')}
                          className={`inline-flex items-center gap-1 rounded-md px-3 py-1 text-[11.5px] font-semibold transition ${
                            revisionTab === 'enclosures'
                              ? 'bg-blue-600 text-white'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <Paperclip className="h-3.5 w-3.5" />
                          Enclosures (
                          {existingAttachments.length +
                            pendingFiles.length +
                            pendingLinks.length}
                          )
                        </button>
                      </div>

                      {revFinancial && (
                        <span className="text-[11px] font-semibold text-emerald-800">
                          Revised Total: {formatCurrencyINR(revisedItemsTotal)}
                        </span>
                      )}
                    </div>

                    {revisionTab === 'details' && (
                      <div className="space-y-2.5 rounded-lg border border-slate-200 bg-white p-3">
                        <div>
                          <label className="mb-1 block text-[11.5px] font-semibold text-slate-700">
                            Subject / Title <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="text"
                            value={subject}
                            onChange={(e) => setSubject(e.target.value)}
                            className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11.5px] font-semibold text-slate-700">
                            Proposal / Requirement Summary{' '}
                            <span className="text-rose-500">*</span>
                          </label>
                          <textarea
                            rows={2}
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11.5px] font-semibold text-slate-700">
                            Detailed Note &amp; Justification{' '}
                            <span className="text-rose-500">*</span>
                          </label>
                          <textarea
                            rows={3}
                            value={detailedJustification}
                            onChange={(e) =>
                              setDetailedJustification(e.target.value)
                            }
                            className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11.5px] font-semibold text-slate-700">
                            Requested Action / Sanction Sought
                          </label>
                          <input
                            type="text"
                            value={requestedAction}
                            onChange={(e) => setRequestedAction(e.target.value)}
                            className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                          />
                        </div>
                      </div>
                    )}

                    {revisionTab === 'financial' && (
                      <FinancialExpenditureSection
                        hasFinancialExpenditure={revFinancial}
                        onToggleFinancial={(enabled) => {
                          setRevFinancial(enabled);
                          if (isVicePresidentFinal && !sanctionedManuallyEdited) {
                            setSanctionedAmount(
                              enabled
                                ? computeItemsTotal(revItems).toFixed(2)
                                : '',
                            );
                          }
                        }}
                        items={revItems}
                        onChangeItems={(nextItems) => {
                          setRevItems(nextItems);
                          if (isVicePresidentFinal && !sanctionedManuallyEdited) {
                            const nextVal =
                              nextItems.length > 0
                                ? computeItemsTotal(nextItems)
                                : Number(revRequestedAmount || 0) || 0;
                            setSanctionedAmount(nextVal.toFixed(2));
                          }
                        }}
                        requestedAmount={revRequestedAmount}
                        onChangeRequestedAmount={(val) => {
                          setRevRequestedAmount(val);
                          if (
                            isVicePresidentFinal &&
                            !sanctionedManuallyEdited &&
                            revItems.length === 0
                          ) {
                            const numeric = Number(val || 0);
                            setSanctionedAmount(
                              Number.isFinite(numeric) && numeric >= 0
                                ? numeric.toFixed(2)
                                : '',
                            );
                          }
                        }}
                        budgetHead={revBudgetHead}
                        onChangeBudgetHead={setRevBudgetHead}
                        expenseCategory={revExpenseCategory}
                        onChangeExpenseCategory={setRevExpenseCategory}
                        expensePurpose={revExpensePurpose}
                        onChangeExpensePurpose={setRevExpensePurpose}
                        payeeName={revPayeeName}
                        onChangePayeeName={setRevPayeeName}
                        budgetStatus={revBudgetStatus}
                        onChangeBudgetStatus={setRevBudgetStatus}
                        includeFundTransfer={revIncludeFundTransfer}
                        onToggleFundTransfer={setRevIncludeFundTransfer}
                        fundTransferDetails={revFundTransferDetails}
                        onChangeFundTransferDetails={(patch) =>
                          setRevFundTransferDetails((prev) => ({
                            ...prev,
                            ...patch,
                          }))
                        }
                        allowGeneralItems={activeTemplate.features.generalItems}
                        allowRemunerationTaRows={
                          activeTemplate.features.remunerationTaRows
                        }
                        allowFundTransferDetails={
                          activeTemplate.features.fundTransferDetails
                        }
                      />
                    )}

                    {revisionTab === 'enclosures' && notesheet && (
                      <AttachmentsSection
                        existingAttachments={existingAttachments}
                        pendingFiles={pendingFiles}
                        pendingLinks={pendingLinks}
                        recommendedEnclosures={
                          activeTemplate.recommendedEnclosures
                        }
                        allowEnclosures={activeTemplate.features.enclosures}
                        onAddPendingFiles={(files) =>
                          setPendingFiles((prev) => [...prev, ...files])
                        }
                        onRemovePendingFile={(tempId) =>
                          setPendingFiles((prev) =>
                            prev.filter((f) => f.tempId !== tempId),
                          )
                        }
                        onAddPendingLink={(link) =>
                          setPendingLinks((prev) => [...prev, link])
                        }
                        onRemovePendingLink={(tempId) =>
                          setPendingLinks((prev) =>
                            prev.filter((l) => l.tempId !== tempId),
                          )
                        }
                        onDeleteExistingAttachment={async (attachmentId) => {
                          await notesheetsApi.removeAttachment(
                            notesheet.id,
                            attachmentId,
                          );
                          setExistingAttachments((prev) =>
                            prev.filter((a) => a.id !== attachmentId),
                          );
                        }}
                      />
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        )}

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700">
            Official Endorsement Remarks{' '}
            {config.requiresRemarks ? '*' : '(Optional)'}
          </label>
          <textarea
            rows={reviseEnabled ? 2 : 3}
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder={
              config.requiresRemarks
                ? 'Provide clear justification or instructions...'
                : 'Optional endorsement remarks...'
            }
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
          />
        </div>

        {error && <p className="text-xs font-medium text-rose-600">{error}</p>}
      </div>
    </Modal>
  );
}
