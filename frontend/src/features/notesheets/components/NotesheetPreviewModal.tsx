import { AlertTriangle, CheckCircle2, Send } from 'lucide-react';
import { NOTESHEET_TYPE_LABELS } from '../../../config/notesheet-templates.config';
import { Badge, Modal } from '../../../shared/components';
import type {
  FundTransferDetails,
  NotesheetItem,
  NotesheetPriority,
  NotesheetType,
  NotesheetVisibility,
} from '../../../types/notesheet.types';
import {
  computeFinancialBreakdown,
  hasFundTransferValues,
} from '../../../utils/financial-calculations';
import {
  formatCurrencyINR,
  numberToIndianWords,
} from '../../../utils/formatters';

interface NotesheetPreviewModalProps {
  open: boolean;
  onClose: () => void;
  validationErrors: string[];
  previewOutwardNumber: string;
  instituteName: string;
  departmentName: string;
  notesheetType: NotesheetType;
  subject: string;
  priority: NotesheetPriority;
  visibility: NotesheetVisibility;
  description: string;
  detailedJustification: string;
  requestedAction: string;
  hasFinancialExpenditure: boolean;
  items: NotesheetItem[];
  includeFundTransfer?: boolean;
  fundTransferDetails?: FundTransferDetails;
  budgetHead: string;
  expenseCategory: string;
  attachmentCount: number;
  attachmentUrl?: string | null;
  attachmentTitle?: string | null;
  onSubmitOfficial?: () => void;
  submitting?: boolean;
}

export function NotesheetPreviewModal({
  open,
  onClose,
  validationErrors,
  previewOutwardNumber,
  instituteName,
  departmentName,
  notesheetType,
  subject,
  priority,
  visibility,
  description,
  detailedJustification,
  requestedAction,
  hasFinancialExpenditure,
  items,
  includeFundTransfer = false,
  fundTransferDetails,
  budgetHead,
  expenseCategory,
  attachmentCount,
  attachmentUrl,
  attachmentTitle,
  onSubmitOfficial,
  submitting = false,
}: NotesheetPreviewModalProps) {
  const breakdown = computeFinancialBreakdown(items);
  const totalAmount = breakdown.grandTotal;
  const hasExpertItems = items.some((i) => i.itemType === 'EXPERT_TA');
  const showFundTransfer =
    includeFundTransfer && hasFundTransferValues(fundTransferDetails);
  const isValid = validationErrors.length === 0;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Official Notesheet Preview & Validation"
      subtitle="Verify all mandatory fields and financial breakdown before submission."
      maxWidthClass="max-w-3xl"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Back to Editor
          </button>
          {onSubmitOfficial && (
            <button
              type="button"
              disabled={!isValid || submitting}
              onClick={onSubmitOfficial}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              {submitting ? 'Submitting...' : 'Submit Official Notesheet'}
            </button>
          )}
        </>
      }
    >
      <div className="space-y-4">
        {isValid ? (
          <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            All required sections validated cleanly and ready for official submission.
          </div>
        ) : (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
            <div className="mb-1.5 flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              Please resolve the following before submitting:
            </div>
            <ul className="list-disc space-y-1 pl-5">
              {validationErrors.map((err, idx) => (
                <li key={idx}>{err}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div>
              <p className="font-mono text-xs font-semibold text-blue-700">
                {previewOutwardNumber}
              </p>
              <p className="mt-1 text-slate-600">
                {instituteName} &bull; {departmentName}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <Badge tone="blue">
                {NOTESHEET_TYPE_LABELS[notesheetType] ?? notesheetType}
              </Badge>
              <Badge tone="slate">Priority: {priority}</Badge>
              <Badge tone="slate">Visibility: {visibility}</Badge>
            </div>
          </div>

          <p className="text-sm font-bold text-slate-900">
            SUBJECT: {subject || '—'}
          </p>

          <div className="mt-3 space-y-3 text-slate-700">
            <div>
              <p className="font-semibold text-slate-900">
                1. Proposal &amp; Requirement Summary
              </p>
              <p className="mt-0.5 whitespace-pre-wrap">{description || '—'}</p>
            </div>

            <div>
              <p className="font-semibold text-slate-900">
                2. Detailed Note &amp; Justification
              </p>
              <p className="mt-0.5 whitespace-pre-wrap">
                {detailedJustification || '—'}
              </p>
            </div>

            {requestedAction && (
              <div>
                <p className="font-semibold text-slate-900">
                  Requested Action / Sanction Sought
                </p>
                <p className="mt-0.5">{requestedAction}</p>
              </div>
            )}

            {hasFinancialExpenditure && (
              <div className="space-y-1">
                <p className="font-semibold text-slate-900">
                  3. Financial Implication ({formatCurrencyINR(totalAmount)} &mdash;{' '}
                  {numberToIndianWords(totalAmount)})
                </p>
                {hasExpertItems && (
                  <p className="text-[11px] font-medium text-slate-600">
                    General (A): {formatCurrencyINR(breakdown.generalTotalA)} &bull;{' '}
                    Honorarium (B): {formatCurrencyINR(breakdown.honorariumTotalB)}{' '}
                    &bull; TA (C): {formatCurrencyINR(breakdown.taTotalC)}
                  </p>
                )}
                <p className="text-[11px] text-slate-500">
                  Items: {items.length} row(s) &bull; Budget Head:{' '}
                  {budgetHead || '—'} &bull; Expense Category:{' '}
                  {expenseCategory || '—'}
                </p>
                {showFundTransfer && (
                  <p className="text-[11px] text-slate-600">
                    Fund Transfer: {fundTransferDetails?.beneficiaryName || '—'}
                    {fundTransferDetails?.bankBranchName
                      ? ` (${fundTransferDetails.bankBranchName})`
                      : ''}
                    {fundTransferDetails?.ifscCode
                      ? ` • IFSC: ${fundTransferDetails.ifscCode}`
                      : ''}
                  </p>
                )}
              </div>
            )}

            <div className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-2 text-[11px] text-slate-600">
              <p className="font-semibold text-slate-800">
                4. Enclosures / Supporting Documents: {attachmentCount} attached
              </p>
              {attachmentUrl && (
                <p className="mt-0.5 truncate text-[11px] text-blue-700">
                  {attachmentTitle || 'External Document Link'}: {attachmentUrl}
                </p>
              )}
              <p className="mt-0.5 text-[10.5px] text-slate-500">
                On export, &ldquo;Download Combined PDF&rdquo; merges the Official
                Notesheet pages first, followed by attached PDFs and images.
              </p>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}
