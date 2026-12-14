import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  History,
  Link2,
  Loader2,
  Paperclip,
  PauseCircle,
  Printer,
  RefreshCw,
  RotateCcw,
  Send,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { NOTESHEET_TYPE_LABELS } from '../../../config/notesheet-templates.config';
import {
  ATTACHMENT_CATEGORY_OPTIONS,
  BUDGET_STATUS_OPTIONS,
  HISTORY_ACTION_LABELS,
  ROLE_LABELS,
} from '../../../constants/notesheet.constants';
import { useAuth } from '../../../context/AuthContext';
import {
  Badge,
  DataGrid,
  PriorityBadge,
  StatusBadge,
  TooltipButton,
  type DataGridColumn,
} from '../../../shared/components';
import type {
  Notesheet,
  NotesheetAttachment,
  NotesheetItem,
  WorkflowAction,
} from '../../../types/notesheet.types';
import {
  buildFinancialComparisonSummary,
  computeExpertTaAmount,
  computeFinancialBreakdown,
  computeItemRowTotal,
  hasFundTransferValues,
} from '../../../utils/financial-calculations';
import {
  formatCurrencyINR,
  formatDate,
  formatDateTime,
  formatFileSize,
  numberToIndianWords,
  toSafeHttpsUrl,
} from '../../../utils/formatters';
import { getNotesheetRoutingStatus } from '../../../utils/routing-status';
import { notesheetsApi } from '../api/notesheets.api';
import { WorkflowActionModal } from '../components/WorkflowActionModal';
import { WorkflowStepper } from '../components/WorkflowStepper';

const REMARKS_REQUIRED_ACTIONS = new Set<WorkflowAction>([
  'RETURN',
  'REJECT',
  'HOLD',
  'SEND_TO_DEPARTMENT_CHAIN',
]);

export function NotesheetDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const isPriorHistoryView = searchParams.get('scope') === 'prior';

  const [notesheet, setNotesheet] = useState<Notesheet | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionRemarks, setActionRemarks] = useState('');
  const [sanctionedAmount, setSanctionedAmount] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [actingAction, setActingAction] = useState<
    WorkflowAction | 'SUBMIT' | 'RO_INWARD' | null
  >(null);
  const [exportingCombined, setExportingCombined] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [approveModalOpen, setApproveModalOpen] = useState(false);
  const [paymentRefInput, setPaymentRefInput] = useState('');
  const [paymentNotesInput, setPaymentNotesInput] = useState('');
  const [recordingPayment, setRecordingPayment] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);

  const fetchDetail = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const data = await notesheetsApi.getById(
        Number(id),
        isPriorHistoryView ? 'prior' : undefined,
      );
      setNotesheet(data);
      setSanctionedAmount(data.requestedAmount ?? '');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load notesheet details',
      );
    } finally {
      setLoading(false);
    }
  }, [id, isPriorHistoryView]);

  useEffect(() => {
    void fetchDetail();
  }, [fetchDetail]);

  const handleRecordRoInward = async () => {
    if (!notesheet) return;
    setActingAction('RO_INWARD');
    setActionError(null);
    try {
      const updated = await notesheetsApi.recordRoInward(notesheet.id);
      setNotesheet(updated);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Failed to assign R.O Inward Number',
      );
    } finally {
      setActingAction(null);
    }
  };

  const handleSubmitDraft = async () => {
    if (!notesheet) return;
    setActingAction('SUBMIT');
    setActionError(null);
    try {
      const updated = await notesheetsApi.submitDraft(notesheet.id);
      setNotesheet(updated);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Failed to submit draft',
      );
    } finally {
      setActingAction(null);
    }
  };

  const handleWorkflowAction = async (action: WorkflowAction) => {
    if (!notesheet || !user) return;
    setActionError(null);

    const trimmedRemarks = actionRemarks.trim();
    if (REMARKS_REQUIRED_ACTIONS.has(action) && !trimmedRemarks) {
      setActionError(`Remarks are mandatory when performing ${action}.`);
      return;
    }

    const isVpFinal = user.role === 'VICE_PRESIDENT' && action === 'APPROVE';
    setActingAction(action);
    try {
      const updated = await notesheetsApi.performAction(notesheet.id, {
        action,
        remarks: trimmedRemarks || undefined,
        sanctionedAmount:
          isVpFinal &&
          notesheet.hasFinancialExpenditure &&
          sanctionedAmount.trim() !== ''
            ? Number(sanctionedAmount)
            : undefined,
      });
      setNotesheet(updated);
      setActionRemarks('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setActingAction(null);
    }
  };

  const handleDownloadCombinedPdf = async () => {
    if (!notesheet) return;
    const name = `${notesheet.outwardNumber ?? `notesheet-${notesheet.id}`}-v${notesheet.version}-combined.pdf`;
    setExportingCombined(true);
    try {
      await notesheetsApi.downloadCombinedPdf(
        notesheet.id,
        name,
        isPriorHistoryView ? 'prior' : undefined,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Combined PDF export failed',
      );
    } finally {
      setExportingCombined(false);
    }
  };

  const handleCopyVerificationLink = async () => {
    if (!notesheet) return;
    const token =
      notesheet.verificationCode ??
      notesheet.outwardNumber ??
      `NS-${notesheet.id}`;
    const url = `${window.location.origin}/verify?code=${encodeURIComponent(token)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  const getCategoryLabel = useCallback(
    (cat: string) =>
      ATTACHMENT_CATEGORY_OPTIONS.find((o) => o.value === cat)?.label ?? cat,
    [],
  );

  const financialColumns = useMemo<Array<DataGridColumn<NotesheetItem>>>(
    () => [
      {
        key: 'srNo',
        header: 'Sr. No.',
        align: 'center',
        className: 'w-14 text-slate-500 tabular-nums',
        render: (row) => row.srNo,
      },
      {
        key: 'itemDescription',
        header: 'Item Description',
        render: (row) => (
          <span className="font-medium text-slate-900">
            {row.itemDescription}
          </span>
        ),
      },
      {
        key: 'qty',
        header: 'Qty',
        align: 'right',
        className: 'tabular-nums text-slate-700',
        render: (row) =>
          `${Number(row.qty)}${row.unitLabel ? ` (${row.unitLabel})` : ''}`,
      },
      {
        key: 'unitRate',
        header: 'Unit Rate (₹)',
        align: 'right',
        className: 'tabular-nums text-slate-700',
        render: (row) => formatCurrencyINR(row.unitRate),
      },
      {
        key: 'totalAmount',
        header: 'Total Amount (₹)',
        align: 'right',
        className: 'tabular-nums font-semibold text-slate-900',
        render: (row) => formatCurrencyINR(row.totalAmount),
      },
    ],
    [],
  );

  const expertColumns = useMemo<Array<DataGridColumn<NotesheetItem>>>(
    () => [
      {
        key: 'srNo',
        header: 'Sr. No.',
        align: 'center',
        className: 'w-14 text-slate-500 tabular-nums',
        render: (row) => row.srNo,
      },
      {
        key: 'expertName',
        header: 'Expert Name',
        render: (row) => (
          <span className="font-semibold text-slate-900">
            {row.expertName || row.itemDescription}
          </span>
        ),
      },
      {
        key: 'expertDetails',
        header: 'Designation / Institute / Purpose',
        render: (row) => (
          <span className="text-slate-700">{row.expertDetails || '—'}</span>
        ),
      },
      {
        key: 'honorariumAmount',
        header: 'Honorarium (₹)',
        align: 'right',
        className: 'tabular-nums text-slate-700',
        render: (row) => formatCurrencyINR(row.honorariumAmount ?? 0),
      },
      {
        key: 'travelDistanceKm',
        header: 'Distance (km)',
        align: 'right',
        className: 'tabular-nums text-slate-700',
        render: (row) => Number(row.travelDistanceKm ?? 0),
      },
      {
        key: 'taRatePerKm',
        header: 'Rate / km (₹)',
        align: 'right',
        className: 'tabular-nums text-slate-700',
        render: (row) => formatCurrencyINR(row.taRatePerKm ?? 0),
      },
      {
        key: 'taAmount',
        header: 'TA (₹)',
        align: 'right',
        className: 'tabular-nums text-slate-700',
        render: (row) =>
          formatCurrencyINR(row.taAmount ?? computeExpertTaAmount(row)),
      },
      {
        key: 'totalAmount',
        header: 'Row Total (₹)',
        align: 'right',
        className: 'tabular-nums font-semibold text-slate-900',
        render: (row) =>
          formatCurrencyINR(row.totalAmount ?? computeItemRowTotal(row)),
      },
    ],
    [],
  );

  const attachmentColumns = useMemo<Array<DataGridColumn<NotesheetAttachment>>>(
    () => [
      {
        key: 'idx',
        header: '#',
        align: 'center',
        className: 'w-10 text-slate-500 tabular-nums',
        render: (_row, idx) => idx + 1,
      },
      {
        key: 'title',
        header: 'Document Title',
        className: 'max-w-[220px] truncate',
        render: (row) => (
          <span
            className="inline-flex items-center gap-1.5 font-medium text-slate-900"
            title={row.title || row.fileName}
          >
            {row.fileUrl ? (
              <Link2 className="h-3.5 w-3.5 shrink-0 text-blue-600" />
            ) : (
              <FileText className="h-3.5 w-3.5 shrink-0 text-slate-500" />
            )}
            <span className="truncate">{row.title || row.fileName}</span>
          </span>
        ),
      },
      {
        key: 'category',
        header: 'Category',
        render: (row) => getCategoryLabel(row.category),
      },
      {
        key: 'formatSize',
        header: 'Format / Size',
        render: (row) => {
          const ext = row.fileUrl
            ? 'URL'
            : row.fileName.split('.').pop()?.toUpperCase() || 'FILE';
          return row.fileUrl
            ? 'External Link'
            : `${ext} • ${formatFileSize(row.fileSize)}`;
        },
      },
      {
        key: 'uploadedBy',
        header: 'Uploaded By',
        render: (row) =>
          row.uploadedByUser?.fullName ?? `User #${row.uploadedBy}`,
      },
      {
        key: 'date',
        header: 'Date',
        className: 'tabular-nums text-slate-600',
        render: (row) => formatDate(row.createdAt),
      },
      {
        key: 'action',
        header: 'Action',
        align: 'center',
        className: 'w-14',
        render: (row) =>
          row.fileUrl ? (
            <TooltipButton
              tooltip="Open attachment link"
              onClick={() =>
                window.open(row.fileUrl!, '_blank', 'noopener,noreferrer')
              }
            >
              <ExternalLink className="h-3.5 w-3.5 text-blue-600" />
            </TooltipButton>
          ) : (
            <TooltipButton
              tooltip="View / Download Enclosure"
              onClick={() => {
                if (!notesheet) return;
                void notesheetsApi
                  .downloadAttachment(
                    notesheet.id,
                    row.id,
                    row.fileName,
                    true,
                    isPriorHistoryView ? 'prior' : undefined,
                  )
                  .catch((err) =>
                    setError(
                      err instanceof Error
                        ? err.message
                        : 'Failed to open enclosure',
                    ),
                  );
              }}
            >
              <Download className="h-3.5 w-3.5 text-blue-600" />
            </TooltipButton>
          ),
      },
    ],
    [getCategoryLabel, isPriorHistoryView, notesheet],
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-16 text-xs text-slate-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-blue-600" />
        Loading notesheet details...
      </div>
    );
  }

  if (error || !notesheet) {
    return (
      <div className="space-y-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700">
        <p className="font-medium">{error ?? 'Notesheet not found'}</p>
        <Link
          to="/notesheets"
          className="inline-flex items-center gap-1.5 font-semibold text-rose-800 underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Registry
        </Link>
      </div>
    );
  }

  const isVicePresident = user?.role === 'VICE_PRESIDENT';
  const isCurrentStepOwner =
    Boolean(user) &&
    notesheet.currentStepRole !== null &&
    notesheet.currentStepRole === user?.role;
  const isInitiator = Boolean(user && notesheet.initiatorUserId === user.userId);
  const isTerminal =
    notesheet.status === 'APPROVED' ||
    notesheet.status === 'COMPLETED' ||
    notesheet.status === 'CANCELLED';
  const isReturnedState =
    notesheet.status === 'CHANGES_REQUESTED' || notesheet.status === 'REJECTED';

  const canCreatorResubmit =
    !isPriorHistoryView && isReturnedState && isInitiator && isCurrentStepOwner;
  const canReviewerAct =
    !isPriorHistoryView &&
    !isTerminal &&
    notesheet.status !== 'DRAFT' &&
    isCurrentStepOwner &&
    !canCreatorResubmit;
  const canEditDraft =
    !isPriorHistoryView && notesheet.status === 'DRAFT' && isInitiator;
  const canRecordPayment =
    !isPriorHistoryView &&
    Boolean(user && (user.role === 'ACCOUNTS' || user.role === 'ADMIN')) &&
    notesheet.hasFinancialExpenditure &&
    (notesheet.status === 'APPROVED' || notesheet.status === 'COMPLETED') &&
    notesheet.paymentStatus !== 'PAID';
  const hasActionPanel =
    !isPriorHistoryView &&
    (canEditDraft || canCreatorResubmit || canReviewerAct || canRecordPayment);
  const verifyReady = Boolean(notesheet.verificationCode || notesheet.outwardNumber);

  return (
    <div className="space-y-4">
      {isPriorHistoryView && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs text-slate-700">
          <span>
            <strong>Prior Assignment History (Read-Only):</strong> You are
            viewing this record strictly in read-only mode from a previous
            assignment period. Approvals, edits, and routing actions are
            disabled.
          </span>
          <Badge tone="slate" size="xs" rounded="md">
            Read-Only
          </Badge>
        </div>
      )}
      {/* Top Compact Summary Header */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="space-y-2.5 border-b border-slate-200/80 pb-3">
          {/* Row 1: Primary Workflow Badges + Single-Row Right Action Toolbar */}
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              <StatusBadge status={notesheet.status} size="xs" />
              <PriorityBadge priority={notesheet.priority} size="xs" />
              <Badge tone="indigo" size="xs" rounded="md">
                v{notesheet.version}
              </Badge>
            </div>

            <div className="flex max-w-full flex-wrap items-center gap-2 lg:justify-end">
              <Link
                to={isPriorHistoryView ? '/notesheets?tab=prior' : '/notesheets'}
                title={
                  isPriorHistoryView ? 'Back to Prior History' : 'Back to Registry'
                }
                aria-label="Back to Registry"
                className="inline-flex h-7.5 w-7.5 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
              >
                <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
              </Link>

              {verifyReady && (
                <button
                  type="button"
                  onClick={handleCopyVerificationLink}
                  className="inline-flex h-7.5 items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 text-[11px] font-semibold whitespace-nowrap text-slate-700 hover:bg-slate-50"
                >
                  {copiedLink ? (
                    <>
                      <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      Copied Link
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5 shrink-0" />
                      Copy Verify Link
                    </>
                  )}
                </button>
              )}

              <Link
                to={`/notesheets/${notesheet.id}/print${isPriorHistoryView ? '?scope=prior' : ''}`}
                title="Print View"
                aria-label="Print View"
                className="inline-flex h-7.5 w-7.5 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
              >
                <Printer className="h-3.5 w-3.5 shrink-0" />
              </Link>

              <button
                type="button"
                disabled={exportingCombined}
                onClick={handleDownloadCombinedPdf}
                title="Download Combined PDF"
                aria-label="Download Combined PDF"
                className="inline-flex h-7.5 items-center gap-1 rounded-md bg-blue-600 px-2.5 text-[11px] font-semibold whitespace-nowrap text-white shadow-2xs hover:bg-blue-700 disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5 shrink-0" />
                {exportingCombined ? 'Downloading...' : 'Download'}
              </button>
            </div>
          </div>

          {/* Row 2: Subject + Lock Badge & Compact Routing Subtitle */}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-[15.5px] leading-snug font-bold text-slate-900">
                {notesheet.subject}
              </h1>
              {notesheet.routingMode === 'DIRECT_TO_REGISTRAR' && (
                <Badge tone="amber" size="xs" rounded="md">
                  Direct to Registrar Office
                </Badge>
              )}
              {(notesheet.status === 'APPROVED' ||
                notesheet.status === 'COMPLETED') && (
                <Badge tone="emerald" size="xs" rounded="md">
                  Locked &amp; Sanctioned by Vice President
                </Badge>
              )}
            </div>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] font-medium text-slate-500">
              <span>
                {NOTESHEET_TYPE_LABELS[notesheet.notesheetType] ??
                  notesheet.notesheetType}{' '}
                &middot;{' '}
                {notesheet.visibility
                  .toLowerCase()
                  .replace(/_/g, ' ')
                  .replace(/\b\w/g, (ch) => ch.toUpperCase())}
              </span>
              {(notesheet.status === 'APPROVED' ||
                notesheet.status === 'COMPLETED') && (
                <>
                  {notesheet.hasFinancialExpenditure &&
                    (notesheet.sanctionedAmount ?? notesheet.requestedAmount) && (
                      <span>
                        &middot;{' '}
                        <strong className="font-semibold text-emerald-800">
                          Sanctioned:{' '}
                          {formatCurrencyINR(
                            notesheet.sanctionedAmount ??
                              notesheet.requestedAmount,
                          )}
                        </strong>
                      </span>
                    )}
                  <span>
                    &middot;{' '}
                    <span className="font-semibold text-slate-700">
                      Follow-up: R.O Office
                    </span>
                  </span>
                </>
              )}
            </p>
          </div>
        </div>

        {/* Structured 3-Column x 2-Row Metadata Grid (Prevents Wrapping on Numbers & Dates) */}
        <div className="mt-3 grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-200 text-[11.5px] sm:grid-cols-2 lg:grid-cols-3">
          <div className="bg-white px-3 py-2">
            <span className="block text-[10.5px] font-medium text-slate-500">
              Outward No.
            </span>
            <strong className="mt-0.5 block font-mono whitespace-nowrap text-blue-700">
              {notesheet.outwardNumber ?? 'Draft (Assigned on Submit)'}
            </strong>
          </div>

          <div className="bg-white px-3 py-2">
            <span className="block text-[10.5px] font-medium text-slate-500">
              R.O Inward Status / No.
            </span>
            {(() => {
              const routingInfo = getNotesheetRoutingStatus(notesheet);
              if (routingInfo.inwardState === 'INWARDED') {
                return (
                  <strong className="mt-0.5 block font-mono whitespace-nowrap text-purple-700">
                    {routingInfo.inwardBadgeLabel}
                  </strong>
                );
              }
              if (routingInfo.inwardState === 'PENDING') {
                return (
                  <span className="mt-0.5 inline-block">
                    <Badge tone="amber" size="xs" rounded="md">
                      {routingInfo.inwardBadgeLabel}
                    </Badge>
                  </span>
                );
              }
              return (
                <strong className="mt-0.5 block text-slate-500">
                  {routingInfo.inwardBadgeLabel}
                </strong>
              );
            })()}
          </div>

          <div className="bg-white px-3 py-2">
            <span className="block text-[10.5px] font-medium text-slate-500">
              Initiated By
            </span>
            <strong className="mt-0.5 block truncate text-slate-900">
              {notesheet.initiatorUser?.fullName ??
                `User #${notesheet.initiatorUserId}`}
              {notesheet.initiatorUser?.designation
                ? ` (${notesheet.initiatorUser.designation})`
                : ''}
            </strong>
            {notesheet.coInitiatorUser && (
              <span className="mt-0.5 block truncate text-[10.5px] text-slate-500">
                Co-Initiator: {notesheet.coInitiatorUser.fullName}
              </span>
            )}
          </div>

          <div className="bg-white px-3 py-2">
            <span className="block text-[10.5px] font-medium text-slate-500">
              Department / Office
            </span>
            <strong className="mt-0.5 block truncate text-slate-900">
              {notesheet.department?.name ?? `Dept #${notesheet.departmentId}`}
            </strong>
            {notesheet.targetUnit && (
              <span className="mt-0.5 block truncate text-[10.5px] text-amber-700">
                Target Unit: [{notesheet.targetUnit.code}]{' '}
                {notesheet.targetUnit.name}
              </span>
            )}
          </div>

          <div className="bg-white px-3 py-2">
            <span className="block text-[10.5px] font-medium text-slate-500">
              Submitted / Created
            </span>
            <strong className="mt-0.5 block whitespace-nowrap text-slate-900 tabular-nums">
              {formatDate(notesheet.submittedAt ?? notesheet.createdAt)}
            </strong>
          </div>

          <div className="bg-white px-3 py-2">
            <span className="block text-[10.5px] font-medium text-slate-500">
              Required / Workflow Due Date
            </span>
            <strong className="mt-0.5 block whitespace-nowrap text-slate-900 tabular-nums">
              {formatDate(notesheet.requiredByDate)} /{' '}
              {formatDate(notesheet.workflowDueDate)}
            </strong>
          </div>
        </div>

        {/* Routing Ownership & R.O Channel Indicator */}
        {(() => {
          const routingInfo = getNotesheetRoutingStatus(notesheet);
          return (
            <div
              className={`mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-[11.5px] ${
                routingInfo.isPostSanctionRoFollowUp
                  ? 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
                  : 'border-slate-200 bg-slate-50 text-slate-700'
              }`}
            >
              <div>
                <span className="font-bold">Current Stage &amp; Channel: </span>
                <span className="font-medium">{routingInfo.channelSummary}</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge
                  tone={
                    routingInfo.inwardState === 'INWARDED'
                      ? 'blue'
                      : routingInfo.inwardState === 'PENDING'
                        ? 'amber'
                        : 'slate'
                  }
                  size="xs"
                  rounded="md"
                >
                  {routingInfo.inwardBadgeLabel}
                </Badge>
              </div>
            </div>
          );
        })()}
      </div>

      {/* Compact Horizontal Approval Chain Progress */}
      <WorkflowStepper
        variant="horizontal"
        currentStepRole={notesheet.currentStepRole}
        status={notesheet.status}
        inwardNumber={notesheet.inwardNumber}
      />

      {/* 2-Column Main Layout (Right Action Panel Shown Only When Active Turn) */}
      <div
        className={
          hasActionPanel
            ? 'grid grid-cols-1 items-start gap-4 lg:grid-cols-12'
            : 'space-y-4'
        }
      >
        {/* Left / Main Column: Document Body & Chronological Audit Timeline */}
        <div
          className={
            hasActionPanel ? 'min-w-0 space-y-4 lg:col-span-8' : 'min-w-0 space-y-4'
          }
        >
          <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3">
              <h2 className="text-[11px] font-bold tracking-wider text-slate-600 uppercase">
                1. Proposal &amp; Requirement Summary
              </h2>
              <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-slate-800">
                {notesheet.description}
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3">
              <h2 className="text-[11px] font-bold tracking-wider text-slate-600 uppercase">
                2. Detailed Note &amp; Justification
              </h2>
              <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-slate-800">
                {notesheet.detailedJustification}
              </p>
            </div>

            {(notesheet.requestedAction ||
              notesheet.routingNotes ||
              notesheet.referenceNo) && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {notesheet.requestedAction && (
                  <div className="rounded-lg border border-slate-200 p-3">
                    <h3 className="text-[11px] font-bold tracking-wider text-slate-600 uppercase">
                      Requested Action / Sanction Sought
                    </h3>
                    <p className="mt-1 text-xs text-slate-800">
                      {notesheet.requestedAction}
                    </p>
                  </div>
                )}
                {(notesheet.routingNotes || notesheet.referenceNo) && (
                  <div className="rounded-lg border border-slate-200 p-3">
                    <h3 className="text-[11px] font-bold tracking-wider text-slate-600 uppercase">
                      Routing Notes &amp; Reference
                    </h3>
                    {notesheet.referenceNo && (
                      <p className="mt-1 text-xs text-slate-700">
                        <strong>Memo Ref:</strong> {notesheet.referenceNo}
                      </p>
                    )}
                    {notesheet.routingNotes && (
                      <p className="mt-0.5 text-xs text-slate-800">
                        {notesheet.routingNotes}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Financial Implication */}
          <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold tracking-wide text-slate-900 uppercase">
                3. Financial Implication &amp; Itemized Breakdown
              </h2>
              {notesheet.hasFinancialExpenditure && (
                <Badge tone="emerald" size="xs">
                  {formatCurrencyINR(notesheet.requestedAmount)}
                </Badge>
              )}
            </div>

            {!notesheet.hasFinancialExpenditure ? (
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs italic text-slate-600">
                No Financial Expenditure Involved (Not Applicable).
              </div>
            ) : (
              (() => {
                const allItems = notesheet.items ?? [];
                const generalItems = allItems.filter(
                  (i) => i.itemType !== 'EXPERT_TA',
                );
                const expertItems = allItems.filter(
                  (i) => i.itemType === 'EXPERT_TA',
                );
                const budgetStatusLabel =
                  BUDGET_STATUS_OPTIONS.find(
                    (o) => o.value === notesheet.budgetStatus,
                  )?.label ?? notesheet.budgetStatus;

                return (
                  <>
                    {(generalItems.length > 0 || expertItems.length === 0) && (
                      <DataGrid
                        compact
                        nowrapCells={false}
                        columns={financialColumns}
                        data={generalItems}
                        rowKey={(row) => row.id ?? row.srNo}
                        emptyTitle="No financial items listed"
                        emptyDescription="No itemized rows were attached to this financial request."
                      />
                    )}

                    {expertItems.length > 0 && (
                      <div className="space-y-1">
                        <p className="text-[11px] font-bold tracking-wider text-indigo-800 uppercase">
                          Expert / Remuneration + Travel Allowance (TA)
                        </p>
                        <DataGrid
                          compact
                          nowrapCells={false}
                          columns={expertColumns}
                          data={expertItems}
                          rowKey={(row) => row.id ?? row.srNo}
                          emptyTitle="No expert TA items"
                          emptyDescription=""
                        />
                      </div>
                    )}

                    {(() => {
                      const breakdown = computeFinancialBreakdown(allItems);
                      const comparison =
                        buildFinancialComparisonSummary(notesheet);
                      return (
                        <div className="space-y-2.5">
                          <div className="space-y-1.5 rounded-lg border border-slate-300 bg-slate-100 px-3 py-2 text-xs font-bold text-slate-900">
                            {expertItems.length > 0 && (
                              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-slate-200 pb-1.5 text-[11px] font-semibold text-slate-700">
                                <span>
                                  General Items (A):{' '}
                                  <strong className="text-slate-900 tabular-nums">
                                    {formatCurrencyINR(breakdown.generalTotalA)}
                                  </strong>
                                </span>
                                <span>
                                  Honorarium (B):{' '}
                                  <strong className="text-slate-900 tabular-nums">
                                    {formatCurrencyINR(
                                      breakdown.honorariumTotalB,
                                    )}
                                  </strong>
                                </span>
                                <span>
                                  TA (C):{' '}
                                  <strong className="text-slate-900 tabular-nums">
                                    {formatCurrencyINR(breakdown.taTotalC)}
                                  </strong>
                                </span>
                              </div>
                            )}
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span>
                                {expertItems.length > 0
                                  ? 'Current Itemized Total (A + B + C)'
                                  : 'Current Itemized Total'}{' '}
                                ({numberToIndianWords(notesheet.requestedAmount)})
                              </span>
                              <span className="text-sm text-emerald-800 tabular-nums">
                                {formatCurrencyINR(notesheet.requestedAmount)}
                              </span>
                            </div>
                          </div>

                          {/* Requested vs. Revised vs. Final Sanctioned Comparison */}
                          <div className="grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-200 text-xs sm:grid-cols-3">
                            <div className="bg-white px-3 py-2.5">
                              <span className="block text-[10.5px] font-semibold tracking-wide text-slate-500 uppercase">
                                Original Requested (v1)
                              </span>
                              <strong className="mt-0.5 block text-sm font-bold text-slate-900 tabular-nums">
                                {formatCurrencyINR(
                                  comparison.originalRequestedAmount,
                                )}
                              </strong>
                              <span className="mt-0.5 block text-[10.5px] text-slate-500">
                                {numberToIndianWords(
                                  comparison.originalRequestedAmount,
                                )}
                              </span>
                            </div>

                            <div className="bg-white px-3 py-2.5">
                              <span className="block text-[10.5px] font-semibold tracking-wide text-slate-500 uppercase">
                                Revised / Endorsed Amount
                              </span>
                              {comparison.hasRevisedAmount &&
                              comparison.revisedAmount !== null ? (
                                <>
                                  <strong className="mt-0.5 block text-sm font-bold text-amber-800 tabular-nums">
                                    {formatCurrencyINR(comparison.revisedAmount)}
                                  </strong>
                                  <span className="mt-0.5 block text-[10.5px] text-amber-700">
                                    Revised by {comparison.revisedByName}
                                    {comparison.revisedByRole
                                      ? ` (${comparison.revisedByRole})`
                                      : ''}
                                    {comparison.revisedVersion
                                      ? ` • v${comparison.revisedVersion}`
                                      : ''}
                                  </span>
                                </>
                              ) : (
                                <>
                                  <strong className="mt-0.5 block text-xs font-semibold text-slate-500">
                                    No Revision
                                  </strong>
                                  <span className="mt-0.5 block text-[10.5px] text-slate-400">
                                    Matches Original Requested Amount
                                  </span>
                                </>
                              )}
                            </div>

                            <div className="bg-white px-3 py-2.5">
                              <span className="block text-[10.5px] font-semibold tracking-wide text-slate-500 uppercase">
                                Final Sanctioned Amount
                              </span>
                              {comparison.isFinalSanctioned &&
                              comparison.finalSanctionedAmount !== null ? (
                                <>
                                  <strong className="mt-0.5 block text-sm font-bold text-emerald-700 tabular-nums">
                                    {formatCurrencyINR(
                                      comparison.finalSanctionedAmount,
                                    )}
                                  </strong>
                                  <span className="mt-0.5 block text-[10.5px] font-medium text-emerald-700">
                                    Locked &amp; Sanctioned by Vice President
                                    {comparison.sanctionedDiffersFromRequested
                                      ? ' (Modified)'
                                      : ''}
                                  </span>
                                </>
                              ) : (
                                <>
                                  <strong className="mt-0.5 block text-xs font-semibold text-slate-700">
                                    Pending Vice President Final Approval
                                  </strong>
                                  <span className="mt-0.5 block text-[10.5px] text-slate-400">
                                    Only Vice President can grant final sanction
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })()}

                    <div className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-[11.5px] sm:grid-cols-2 lg:grid-cols-4">
                      <div>
                        <span className="text-slate-500">Budget Head:</span>{' '}
                        <strong className="block text-slate-900">
                          {notesheet.budgetHead || '—'}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-500">
                          Expense Category:
                        </span>{' '}
                        <strong className="block text-slate-900">
                          {notesheet.expenseCategory || '—'}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-500">
                          Payee / Beneficiary:
                        </span>{' '}
                        <strong className="block text-slate-900">
                          {notesheet.payeeName || '—'}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-500">Budget Status:</span>{' '}
                        <strong className="block text-slate-900">
                          {budgetStatusLabel}
                        </strong>
                      </div>
                      {notesheet.expensePurpose && (
                        <div className="sm:col-span-2 lg:col-span-3">
                          <span className="text-slate-500">
                            Expense Purpose (What &amp; Why):
                          </span>{' '}
                          <strong className="block text-slate-900">
                            {notesheet.expensePurpose}
                          </strong>
                        </div>
                      )}
                      {notesheet.paymentStatus &&
                        notesheet.paymentStatus !== 'NOT_APPLICABLE' && (
                          <div
                            className={
                              notesheet.expensePurpose
                                ? ''
                                : 'sm:col-span-2 lg:col-span-4'
                            }
                          >
                            <span className="text-slate-500">
                              Accounts Payment Status:
                            </span>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                              {notesheet.paymentStatus === 'PAID' ? (
                                <Badge tone="emerald" size="xs" rounded="md">
                                  Paid
                                </Badge>
                              ) : (
                                <Badge tone="amber" size="xs" rounded="md">
                                  Pending Payment
                                </Badge>
                              )}
                              {notesheet.paymentReference && (
                                <span className="font-mono text-[11px] font-semibold text-emerald-800">
                                  Ref: {notesheet.paymentReference}
                                </span>
                              )}
                            </div>
                            {notesheet.paidAt && (
                              <span className="mt-0.5 block text-[10.5px] text-slate-500">
                                {formatDateTime(notesheet.paidAt)}
                                {notesheet.paidByUser?.fullName
                                  ? ` · ${notesheet.paidByUser.fullName}`
                                  : ''}
                              </span>
                            )}
                          </div>
                        )}
                    </div>

                    {hasFundTransferValues(notesheet.fundTransferDetails) && (
                      <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-[11.5px]">
                        <p className="mb-2 text-[10.5px] font-bold tracking-wider text-slate-700 uppercase">
                          Fund Transfer / Reimbursement &amp; Policy Rate Details
                        </p>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                          <div>
                            <span className="text-slate-500">Beneficiary Name:</span>{' '}
                            <strong className="block text-slate-900">
                              {notesheet.fundTransferDetails?.beneficiaryName || '—'}
                            </strong>
                          </div>
                          <div>
                            <span className="text-slate-500">Account Number:</span>{' '}
                            <strong className="block font-mono text-slate-900">
                              {notesheet.fundTransferDetails?.accountNumber || '—'}
                              {notesheet.fundTransferDetails?.accountType
                                ? ` (${notesheet.fundTransferDetails.accountType})`
                                : ''}
                            </strong>
                          </div>
                          <div>
                            <span className="text-slate-500">IFSC Code:</span>{' '}
                            <strong className="block font-mono text-slate-900">
                              {notesheet.fundTransferDetails?.ifscCode || '—'}
                            </strong>
                          </div>
                          <div>
                            <span className="text-slate-500">Bank &amp; Branch:</span>{' '}
                            <strong className="block text-slate-900">
                              {notesheet.fundTransferDetails?.bankBranchName || '—'}
                            </strong>
                          </div>
                          <div>
                            <span className="text-slate-500">Concerned Person:</span>{' '}
                            <strong className="block text-slate-900">
                              {notesheet.fundTransferDetails?.concernedPersonContact ||
                                '—'}
                            </strong>
                          </div>
                          <div>
                            <span className="text-slate-500">Purpose:</span>{' '}
                            <strong className="block text-slate-900">
                              {notesheet.fundTransferDetails?.purpose || '—'}
                            </strong>
                          </div>
                          {notesheet.fundTransferDetails?.policyRateReference && (
                            <div className="sm:col-span-2 lg:col-span-3">
                              <span className="text-slate-500">
                                Policy Rate Reference / Notes:
                              </span>{' '}
                              <span className="font-medium text-slate-800">
                                {notesheet.fundTransferDetails.policyRateReference}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </>
                );
              })()
            )}
          </section>

          {/* Enclosures / Supporting Documents */}
          {(() => {
            const attachments = notesheet.attachments ?? [];
            const safeExternalUrl = toSafeHttpsUrl(notesheet.attachmentUrl);
            const totalEnclosuresCount =
              attachments.length + (safeExternalUrl ? 1 : 0);
            const isFinancialOrRemuneration =
              notesheet.hasFinancialExpenditure ||
              notesheet.notesheetType === 'REMUNERATION_TA' ||
              notesheet.notesheetType === 'REIMBURSEMENT_FUND_TRANSFER' ||
              hasFundTransferValues(notesheet.fundTransferDetails);

            return (
              <section className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Paperclip className="h-3.5 w-3.5 text-blue-600" />
                    <div>
                      <h2 className="text-xs font-bold tracking-wide text-slate-900 uppercase">
                        4. Enclosures / Supporting Documents
                      </h2>
                      {attachments.length > 0 && (
                        <p className="text-[10.5px] text-slate-500">
                          Combined PDF puts the Official Notesheet first, followed
                          by attached PDFs and images in order.
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone="blue" size="xs">
                      {totalEnclosuresCount} Attached
                    </Badge>
                    {safeExternalUrl && (
                      <a
                        href={safeExternalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
                      >
                        <ExternalLink className="h-3 w-3" />
                        Open Attachment
                      </a>
                    )}
                    {attachments.length > 0 && (
                      <button
                        type="button"
                        disabled={exportingCombined}
                        onClick={handleDownloadCombinedPdf}
                        className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                      >
                        <Download className="h-3 w-3" />
                        {exportingCombined
                          ? 'Merging...'
                          : 'Download Combined PDF'}
                      </button>
                    )}
                  </div>
                </div>

                {safeExternalUrl && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-200 bg-blue-50/50 px-3 py-2 text-xs">
                    <div className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 font-semibold text-slate-900">
                        <Link2 className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                        <span className="truncate">
                          {notesheet.attachmentTitle ||
                            'Google Drive / External Document Link'}
                        </span>
                      </span>
                      <a
                        href={safeExternalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-0.5 block truncate font-mono text-[11px] text-blue-700 hover:underline"
                      >
                        {safeExternalUrl}
                      </a>
                    </div>
                    <a
                      href={safeExternalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-blue-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-50"
                    >
                      <ExternalLink className="h-3 w-3" />
                      Open Attachment
                    </a>
                  </div>
                )}

                {attachments.length === 0 ? (
                  !safeExternalUrl && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                      <span>
                        <strong className="font-semibold text-slate-700">
                          0 Attached
                        </strong>{' '}
                        &mdash; No supporting documents attached.
                      </span>
                      {isFinancialOrRemuneration && (
                        <span className="text-[11px] text-amber-700">
                          Reminder: Bills, quotations, or bank proofs may be
                          attached during review/revision if required.
                        </span>
                      )}
                    </div>
                  )
                ) : (
                  <DataGrid
                    compact
                    columns={attachmentColumns}
                    data={attachments}
                    rowKey={(row) => row.id}
                    emptyTitle="No supporting documents"
                    emptyDescription="No files or quotation links have been attached."
                  />
                )}
              </section>
            );
          })()}

          {/* 5. Chronological Approval & Action History Timeline */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <History className="h-3.5 w-3.5 text-blue-600" />
                <h2 className="text-xs font-bold tracking-wide text-slate-900 uppercase">
                  5. Approval &amp; Action History
                </h2>
              </div>
              <div className="flex items-center gap-1.5">
                <Badge tone="indigo" size="xs" rounded="md">
                  Current: v{notesheet.version}
                </Badge>
                <Badge tone="slate" size="xs" rounded="md">
                  {(notesheet.history ?? []).length} Event
                  {(notesheet.history ?? []).length === 1 ? '' : 's'}
                </Badge>
              </div>
            </div>

            {(notesheet.history ?? []).length === 0 ? (
              <p className="text-xs text-slate-500">No history recorded yet.</p>
            ) : (
              <ol className="relative ml-2 space-y-3 border-l border-slate-200 pl-4">
                {(notesheet.history ?? []).map((entry) => {
                  const meta = HISTORY_ACTION_LABELS[entry.action] ?? {
                    label: entry.action,
                    tone: 'slate' as const,
                  };
                  const actorRole =
                    entry.fromRole ?? entry.actedByUser?.role?.code ?? null;
                  const actorRoleLabel = actorRole
                    ? ROLE_LABELS[actorRole] ?? actorRole
                    : null;
                  const hasRevisionDiff = Boolean(
                    entry.changeSummary &&
                      entry.changeSummary.changedFields.length > 0,
                  );

                  const remarkLabel =
                    entry.action === 'HELD'
                      ? 'Hold Reason'
                      : entry.action === 'RETURNED_FOR_REVISION'
                        ? 'Return Reason'
                        : entry.action === 'REJECTED'
                          ? 'Rejection Reason'
                          : hasRevisionDiff
                            ? 'Revision & Endorsement Remarks'
                            : 'Remarks';

                  const remarkBoxClass =
                    entry.action === 'REJECTED'
                      ? 'border-rose-200 bg-rose-50/70 text-rose-900'
                      : entry.action === 'HELD' ||
                          entry.action === 'RETURNED_FOR_REVISION'
                        ? 'border-amber-200 bg-amber-50/70 text-amber-950'
                        : 'border-slate-200 bg-white text-slate-800';

                  return (
                    <li key={entry.id} className="relative">
                      <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-blue-600 bg-white" />
                      <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge tone={meta.tone} size="xs" rounded="md">
                              {meta.label}
                            </Badge>
                            {entry.action === 'SUBMITTED' &&
                              notesheet.routingMode === 'DIRECT_TO_REGISTRAR' && (
                                <Badge tone="amber" size="xs" rounded="md">
                                  Direct to Registrar Office
                                </Badge>
                              )}
                            {hasRevisionDiff && entry.changeSummary && (
                              <Badge tone="amber" size="xs" rounded="md">
                                Revised v{entry.changeSummary.previousVersion} &rarr; v
                                {entry.changeSummary.newVersion}
                              </Badge>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center gap-1 text-[10.5px] text-slate-500 tabular-nums">
                              <Clock className="h-3 w-3" />
                              {formatDateTime(entry.actedAt)}
                            </span>
                            <Badge tone="slate" size="xs" rounded="md">
                              v{entry.version}
                            </Badge>
                          </div>
                        </div>

                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
                          <strong className="text-slate-900">
                            {entry.actedByUser?.fullName ??
                              `User #${entry.actedBy}`}
                          </strong>
                          {actorRoleLabel && (
                            <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 ring-1 ring-slate-200">
                              {actorRoleLabel}
                            </span>
                          )}
                          {entry.actedByUser?.designation && (
                            <span className="text-slate-500">
                              ({entry.actedByUser.designation})
                            </span>
                          )}
                        </div>

                        {entry.fromRole && entry.toRole && (
                          <p className="mt-1 text-[10.5px] font-medium text-slate-600">
                            Stage Routing:{' '}
                            <span className="font-semibold text-slate-800">
                              {entry.fromRole}
                            </span>{' '}
                            &rarr;{' '}
                            <span className="font-semibold text-blue-700">
                              {entry.toRole}
                              {entry.action === 'APPROVED' &&
                              entry.fromRole === 'VICE_PRESIDENT' &&
                              entry.toRole === 'RO_OFFICE'
                                ? ' (Post-Sanction Processing & Follow-Up)'
                                : ''}
                            </span>
                          </p>
                        )}

                        {entry.remarks && (
                          <div
                            className={`mt-1.5 rounded border px-2.5 py-1.5 text-[11px] ${remarkBoxClass}`}
                          >
                            <span className="font-semibold">{remarkLabel}:</span>{' '}
                            <span>{entry.remarks}</span>
                          </div>
                        )}

                        {entry.changeSummary &&
                          entry.changeSummary.changedFields.length > 0 && (
                            <div className="mt-1.5 rounded border border-amber-200 bg-amber-50/70 px-2.5 py-1.5 text-[10.5px] text-amber-950">
                              <p className="font-bold text-amber-900">
                                What Changed (v
                                {entry.changeSummary.previousVersion} &rarr; v
                                {entry.changeSummary.newVersion}):
                              </p>
                              <ul className="mt-1 space-y-0.5">
                                {entry.changeSummary.changedFields.map(
                                  (chg, idx) => (
                                    <li key={`${chg.field}-${idx}`}>
                                      <span className="font-semibold">
                                        {chg.label}:
                                      </span>{' '}
                                      <span className="text-slate-600 line-through">
                                        {String(chg.before ?? '—')}
                                      </span>{' '}
                                      &rarr;{' '}
                                      <span className="font-semibold text-emerald-800">
                                        {String(chg.after ?? '—')}
                                      </span>
                                    </li>
                                  ),
                                )}
                              </ul>
                            </div>
                          )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </div>

        {/* Right Column: Sticky Role-Aware Action Panel (Top-Aligned, Never Clipped) */}
        {hasActionPanel && (
          <aside className="min-w-0 lg:sticky lg:top-14 lg:col-span-4">
            <section className="max-h-[calc(100vh-4.5rem)] overflow-y-auto rounded-xl border border-blue-200 bg-white p-3.5 shadow-xs">
              <p className="mb-2 text-[11px] font-bold tracking-wider text-blue-800 uppercase">
                Your Action Required (
                {user ? ROLE_LABELS[user.role] : 'Authorized'})
              </p>

              {canEditDraft && (
                <div className="space-y-2">
                  <p className="text-[11.5px] text-slate-600">
                    This notesheet is still a draft. Edit details or submit
                    officially to generate the Outward Number.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        navigate(`/notesheets/${notesheet.id}/edit`)
                      }
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit Draft
                    </button>
                    <button
                      type="button"
                      disabled={actingAction !== null}
                      onClick={handleSubmitDraft}
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                    >
                      <Send className="h-3.5 w-3.5" />
                      {actingAction === 'SUBMIT'
                        ? 'Submitting...'
                        : 'Submit Official'}
                    </button>
                  </div>
                </div>
              )}

              {(canReviewerAct || canCreatorResubmit) && (
                <div className="space-y-2.5">
                  {user?.role === 'RO_OFFICE' && canReviewerAct && (
                    <div className="space-y-1.5 rounded-lg border border-purple-200 bg-purple-50 px-2.5 py-2 text-[11px] text-purple-900">
                      {notesheet.inwardNumber ? (
                        <p>
                          <span className="font-bold">R.O Inward Recorded:</span>{' '}
                          <span className="font-mono font-semibold">
                            {notesheet.inwardNumber}
                          </span>
                          . Ready to forward to Vice President.
                        </p>
                      ) : (
                        <>
                          <p>
                            <strong>Inward Pending (R.O):</strong> Record or
                            generate the R.O Inward Number before forwarding to
                            Vice President.
                          </p>
                          <button
                            type="button"
                            disabled={actingAction !== null}
                            onClick={handleRecordRoInward}
                            className="inline-flex w-full items-center justify-center gap-1 rounded-md bg-purple-700 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-purple-800 disabled:opacity-50"
                          >
                            {actingAction === 'RO_INWARD'
                              ? 'Generating R.O Inward...'
                              : 'Generate R.O Inward Number'}
                          </button>
                        </>
                      )}
                    </div>
                  )}

                  {isVicePresident &&
                    canReviewerAct &&
                    notesheet.hasFinancialExpenditure && (
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                          Final Sanctioned Amount (₹)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={sanctionedAmount}
                          onChange={(e) => setSanctionedAmount(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs tabular-nums focus:border-blue-500 focus:outline-none"
                        />
                      </div>
                    )}

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                      Remarks{' '}
                      <span className="font-normal text-slate-500">
                        (Mandatory for Return / Reject / Hold)
                      </span>
                    </label>
                    <textarea
                      rows={3}
                      value={actionRemarks}
                      onChange={(e) => {
                        setActionRemarks(e.target.value);
                        setActionError(null);
                      }}
                      placeholder="Enter remarks, instructions, or sanction notes..."
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                    />
                  </div>

                  {actionError && (
                    <p className="text-[11px] font-medium text-rose-600">
                      {actionError}
                    </p>
                  )}

                  {canCreatorResubmit ? (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          navigate(`/notesheets/${notesheet.id}/edit`)
                        }
                        className="inline-flex items-center justify-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit Revision
                      </button>
                      <button
                        type="button"
                        disabled={actingAction !== null}
                        onClick={() => handleWorkflowAction('RESUBMIT')}
                        className="inline-flex items-center justify-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        {actingAction === 'RESUBMIT'
                          ? 'Resubmitting...'
                          : `Resubmit (v${notesheet.version + 1})`}
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={actingAction !== null}
                        onClick={() => {
                          setActionError(null);
                          setApproveModalOpen(true);
                        }}
                        className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {actingAction === 'APPROVE'
                          ? 'Processing...'
                          : isVicePresident
                            ? 'Grant Final Approval & Lock...'
                            : 'Endorse & Forward...'}
                      </button>

                      {notesheet.status !== 'ON_HOLD' && (
                        <button
                          type="button"
                          disabled={actingAction !== null}
                          onClick={() => handleWorkflowAction('HOLD')}
                          className="col-span-2 inline-flex items-center justify-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
                        >
                          <PauseCircle className="h-3.5 w-3.5" />
                          {actingAction === 'HOLD' ? 'Holding...' : 'Hold'}
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={actingAction !== null}
                        onClick={() => handleWorkflowAction('RETURN')}
                        className="inline-flex items-center justify-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-[11.5px] font-semibold text-amber-700 hover:bg-amber-50 disabled:opacity-50"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Return (1 Step)
                      </button>

                      <button
                        type="button"
                        disabled={actingAction !== null}
                        onClick={() => handleWorkflowAction('REJECT')}
                        className="inline-flex items-center justify-center gap-1 rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-[11.5px] font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Reject (1 Step)
                      </button>

                      {user?.role === 'RO_OFFICE' &&
                        notesheet.routingMode === 'DIRECT_TO_REGISTRAR' && (
                          <button
                            type="button"
                            disabled={actingAction !== null}
                            onClick={() =>
                              handleWorkflowAction('SEND_TO_DEPARTMENT_CHAIN')
                            }
                            className="col-span-2 inline-flex items-center justify-center gap-1 rounded-lg border border-indigo-300 bg-indigo-50 px-2.5 py-1.5 text-[11.5px] font-semibold text-indigo-800 hover:bg-indigo-100 disabled:opacity-50"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            {actingAction === 'SEND_TO_DEPARTMENT_CHAIN'
                              ? 'Sending to HOD/HOI...'
                              : 'Send to Department Chain (HOD/HOI)'}
                          </button>
                        )}
                    </div>
                  )}
                </div>
              )}

              {canRecordPayment && (
                <div className="mt-2 space-y-2 rounded-lg border border-emerald-200 bg-emerald-50/50 p-3">
                  <p className="text-[11px] font-bold tracking-wider text-emerald-900 uppercase">
                    Accounts Payment Disbursement
                  </p>
                  <p className="text-[11px] text-slate-600">
                    Confirm voucher/UTR details after verifying sanctioned amount and purpose.
                  </p>
                  <input
                    type="text"
                    maxLength={150}
                    value={paymentRefInput}
                    onChange={(e) => {
                      setPaymentRefInput(e.target.value);
                      setPaymentError(null);
                    }}
                    placeholder="Voucher / UTR / Cheque Reference *"
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-emerald-600 focus:outline-none"
                  />
                  <input
                    type="text"
                    maxLength={500}
                    value={paymentNotesInput}
                    onChange={(e) => setPaymentNotesInput(e.target.value)}
                    placeholder="Disbursement remarks (optional)"
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-emerald-600 focus:outline-none"
                  />
                  {paymentError && (
                    <p className="text-[11px] font-medium text-rose-600">
                      {paymentError}
                    </p>
                  )}
                  <button
                    type="button"
                    disabled={recordingPayment}
                    onClick={async () => {
                      if (!paymentRefInput.trim()) {
                        setPaymentError(
                          'Voucher / UTR reference is required to mark as paid.',
                        );
                        return;
                      }
                      setRecordingPayment(true);
                      setPaymentError(null);
                      try {
                        const updated = await notesheetsApi.recordPayment(
                          notesheet.id,
                          {
                            paymentReference: paymentRefInput.trim(),
                            remarks: paymentNotesInput.trim() || undefined,
                          },
                        );
                        setNotesheet(updated);
                        setPaymentRefInput('');
                        setPaymentNotesInput('');
                      } catch (err) {
                        setPaymentError(
                          err instanceof Error
                            ? err.message
                            : 'Failed to record payment',
                        );
                      } finally {
                        setRecordingPayment(false);
                      }
                    }}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {recordingPayment
                      ? 'Recording Payment...'
                      : 'Mark as Paid (Accounts)'}
                  </button>
                </div>
              )}
            </section>
          </aside>
        )}
      </div>

      {user && (
        <WorkflowActionModal
          open={approveModalOpen}
          action="APPROVE"
          actorRole={user.role}
          hasFinancialExpenditure={notesheet.hasFinancialExpenditure}
          requestedAmount={notesheet.requestedAmount}
          notesheet={notesheet}
          initialRemarks={actionRemarks}
          initialSanctionedAmount={sanctionedAmount}
          onClose={() => setApproveModalOpen(false)}
          onInwardRecorded={(updated) => setNotesheet(updated)}
          onConfirm={async (payload) => {
            const updated = await notesheetsApi.performAction(
              notesheet.id,
              payload,
            );
            setNotesheet(updated);
            setActionRemarks('');
            setSanctionedAmount(updated.requestedAmount ?? '');
          }}
        />
      )}
    </div>
  );
}
