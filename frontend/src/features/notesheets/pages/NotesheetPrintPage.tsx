import { ArrowLeft, Download, Loader2, Printer } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { TenantLogo } from '../../../components/TenantLogo';
import { useTenant } from '../../../context/TenantContext';
import {
  ATTACHMENT_CATEGORY_OPTIONS,
  BUDGET_STATUS_OPTIONS,
  NOTESHEET_TYPE_OPTIONS,
  STATUS_BADGE_META,
} from '../../../constants/notesheet.constants';
import type { Notesheet } from '../../../types/notesheet.types';
import {
  formatCurrencyINR,
  formatDate,
  formatDateTime,
  formatFileSize,
  numberToIndianWords,
  toSafeHttpsUrl,
} from '../../../utils/formatters';
import { notesheetsApi } from '../api/notesheets.api';
import {
  buildFinancialComparisonSummary,
  computeExpertTaAmount,
  computeFinancialBreakdown,
  computeItemRowTotal,
  hasFundTransferValues,
} from '../../../utils/financial-calculations';
import { buildApprovalBlocksFromNotesheet } from '../utils/approval-blocks';

const SECTION_BAR_CLASS =
  'break-after-avoid border-b border-slate-300 bg-slate-100/90 px-2.5 py-1 text-[10px] font-bold tracking-wide text-slate-900 uppercase [print-color-adjust:exact] [-webkit-print-color-adjust:exact]';

const TABLE_TH_BASE =
  'border-b border-slate-300 bg-slate-100/80 text-slate-900 font-bold [print-color-adjust:exact] [-webkit-print-color-adjust:exact]';

function getPrintStatusTheme(status: Notesheet['status']): {
  badgeClass: string;
  bannerBorderClass: string;
  bannerHeaderBgClass: string;
  bannerTextClass: string;
} {
  if (status === 'APPROVED' || status === 'COMPLETED') {
    return {
      badgeClass:
        'border-emerald-700 bg-emerald-50 text-emerald-950',
      bannerBorderClass: 'border-emerald-700',
      bannerHeaderBgClass: 'bg-emerald-50',
      bannerTextClass: 'text-emerald-950',
    };
  }
  if (status === 'REJECTED') {
    return {
      badgeClass: 'border-red-700 bg-red-50 text-red-950',
      bannerBorderClass: 'border-red-700',
      bannerHeaderBgClass: 'bg-red-50',
      bannerTextClass: 'text-red-950',
    };
  }
  if (status === 'DRAFT' || status === 'CANCELLED') {
    return {
      badgeClass: 'border-slate-600 bg-slate-100 text-slate-900',
      bannerBorderClass: 'border-slate-700',
      bannerHeaderBgClass: 'bg-slate-100',
      bannerTextClass: 'text-slate-900',
    };
  }
  return {
    badgeClass: 'border-amber-700 bg-amber-50 text-amber-950',
    bannerBorderClass: 'border-amber-700',
    bannerHeaderBgClass: 'bg-amber-50',
    bannerTextClass: 'text-amber-950',
  };
}

function getRemarkBadgeTheme(
  action: string,
  tagLabel: string,
): { pillClass: string } {
  if (action === 'APPROVED' || tagLabel === 'FINAL SANCTION') {
    return {
      pillClass: 'border-emerald-800 bg-emerald-50 text-emerald-950',
    };
  }
  if (tagLabel === 'POST-SANCTION ROUTING') {
    return {
      pillClass: 'border-emerald-700 bg-white text-emerald-900',
    };
  }
  if (action === 'INWARD_ASSIGNED' || tagLabel === 'R.O INWARD') {
    return {
      pillClass: 'border-indigo-700 bg-white text-indigo-900',
    };
  }
  if (action === 'REJECTED') {
    return {
      pillClass: 'border-red-700 bg-white text-red-900',
    };
  }
  if (
    action === 'HELD' ||
    action === 'RETURNED_FOR_REVISION' ||
    tagLabel === 'RETURNED' ||
    tagLabel === 'REVISION'
  ) {
    return {
      pillClass: 'border-amber-700 bg-white text-amber-950',
    };
  }
  return {
    pillClass: 'border-slate-500 bg-white text-slate-800',
  };
}

function formatPrintRemarkText(text: string): string {
  // Keep currency prefix and numbers glued so "Rs." never splits onto another line.
  return text.replace(/Rs\.\s+/g, 'Rs.\u00A0');
}

export function NotesheetPrintPage() {
  const { tenant } = useTenant();
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const isPriorHistoryView = searchParams.get('scope') === 'prior';
  const [notesheet, setNotesheet] = useState<Notesheet | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [printedAt, setPrintedAt] = useState<string>(() =>
    formatDateTime(new Date().toISOString()),
  );
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState<'single' | 'combined' | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    notesheetsApi
      .getById(Number(id), isPriorHistoryView ? 'prior' : undefined)
      .then(async (data) => {
        if (!active) return;
        setNotesheet(data);
        setPrintedAt(formatDateTime(new Date().toISOString()));
        const token =
          data.verificationCode ?? data.outwardNumber ?? `NS-${data.id}`;
        const verifyUrl = `${window.location.origin}/verify?code=${encodeURIComponent(token)}`;
        const qr = await QRCode.toDataURL(verifyUrl, {
          width: 140,
          margin: 1,
        });
        if (active) setQrDataUrl(qr);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : 'Unable to load notesheet',
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, isPriorHistoryView]);

  const approvalSummary = useMemo(
    () => (notesheet ? buildApprovalBlocksFromNotesheet(notesheet) : null),
    [notesheet],
  );

  const handleDownloadPdf = async (combined: boolean) => {
    if (!notesheet) return;
    setDownloading(combined ? 'combined' : 'single');
    try {
      const safeName = `${notesheet.outwardNumber ?? `notesheet-${notesheet.id}`}-v${notesheet.version}${
        combined ? '-combined' : ''
      }.pdf`;
      const scopeParam = isPriorHistoryView ? 'prior' : undefined;
      if (combined) {
        await notesheetsApi.downloadCombinedPdf(notesheet.id, safeName, scopeParam);
      } else {
        await notesheetsApi.downloadPdf(notesheet.id, safeName, scopeParam);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PDF download failed');
    } finally {
      setDownloading(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-20 text-sm text-slate-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-blue-600" />
        Preparing Official Notesheet print view...
      </div>
    );
  }

  if (error || !notesheet || !approvalSummary) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
        {error ?? 'Notesheet not found'}
      </div>
    );
  }

  const verifyId =
    notesheet.verificationCode ??
    notesheet.outwardNumber ??
    `NS-${notesheet.id}`;
  const universityName = (
    notesheet.university?.name ?? 'UNIVERSITY ERP SYSTEM'
  ).toUpperCase();
  const instituteName = (
    notesheet.institute?.name ??
    notesheet.department?.name ??
    'ACADEMIC & ADMINISTRATIVE DIVISION'
  ).toUpperCase();
  const getCategoryLabel = (cat: string) =>
    ATTACHMENT_CATEGORY_OPTIONS.find((o) => o.value === cat)?.label ?? cat;
  const statusLabel =
    STATUS_BADGE_META[notesheet.status]?.label ?? notesheet.status;
  const notesheetTypeLabel =
    NOTESHEET_TYPE_OPTIONS.find((o) => o.value === notesheet.notesheetType)
      ?.label ?? notesheet.notesheetType;
  const budgetStatusLabel =
    BUDGET_STATUS_OPTIONS.find((o) => o.value === notesheet.budgetStatus)
      ?.label ?? notesheet.budgetStatus;
  const priorityLabel =
    notesheet.priority.charAt(0) + notesheet.priority.slice(1).toLowerCase();
  const departmentLabel =
    notesheet.department?.name ?? `Dept #${notesheet.departmentId}`;
  const notesheetDateLabel = formatDate(
    notesheet.submittedAt ?? notesheet.createdAt,
  );
  const documentNoLabel = notesheet.outwardNumber ?? `Draft #${notesheet.id}`;

  return (
    <div className="w-full max-w-full min-w-0 space-y-3 sm:space-y-4 print:space-y-0">
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 shadow-xs sm:gap-3 sm:px-4 print:hidden">
        <div className="flex flex-wrap items-center gap-3">
          <Link
            to={`/notesheets/${notesheet.id}${isPriorHistoryView ? '?scope=prior' : ''}`}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Detail View
          </Link>
          <span className="hidden text-xs font-medium text-slate-500 sm:inline">
            <strong className="font-mono text-slate-800">{documentNoLabel}</strong>{' '}
            &middot; v{notesheet.version}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Printer className="h-3.5 w-3.5" />
            Print Sheet
          </button>
          <button
            type="button"
            disabled={downloading !== null}
            onClick={() => handleDownloadPdf(false)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            {downloading === 'single' ? 'Generating PDF...' : 'Download PDF'}
          </button>
          <button
            type="button"
            disabled={downloading !== null}
            onClick={() => handleDownloadPdf(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 text-xs font-semibold text-white shadow-2xs hover:bg-blue-700 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            {downloading === 'combined'
              ? 'Merging Combined PDF...'
              : 'Download Combined PDF'}
          </button>
        </div>
      </div>

      {/* Printable Official Document Sheet */}
      <article className="notesheet-print-frame box-border mx-auto w-full max-w-4xl min-w-0 overflow-hidden border border-slate-900 bg-white p-2.5 text-black shadow-sm sm:p-5 print:w-full print:max-w-none print:overflow-visible print:border print:border-black print:bg-white print:p-3 print:shadow-none">
        <table className="w-full table-fixed border-collapse bg-white print:table-auto">
          <tbody>
            <tr>
              <td className="min-w-0 bg-white p-0 align-top">
                <div className="min-w-0 w-full space-y-2.5 bg-white print:space-y-2">
                  {/* 1. Top Bordered 3-Column Header Grid */}
                  <header>
                    <table className="w-full print-avoid-break table-fixed border-collapse border border-slate-700 bg-white">
                      <colgroup>
                        <col className="w-[58px] sm:w-[88px] print:w-[88px]" />
                        <col />
                        <col className="w-[58px] sm:w-[88px] print:w-[88px]" />
                      </colgroup>
                      <tbody>
                        <tr>
                          <td className="border border-slate-300 bg-white p-1 text-center align-middle sm:p-1.5">
                            <div className="mx-auto flex h-11 w-11 items-center justify-center bg-white sm:h-16 sm:w-16 print:h-16 print:w-16 [print-color-adjust:exact] [-webkit-print-color-adjust:exact]">
                              <TenantLogo
                                tenant={
                                  notesheet.university
                                    ? {
                                        slug:
                                          notesheet.university.slug ??
                                          tenant?.slug ??
                                          'ssiu',
                                        code: notesheet.university.code,
                                        name: notesheet.university.name,
                                        logoUrl:
                                          notesheet.university.logoUrl ??
                                          tenant?.logoUrl ??
                                          null,
                                      }
                                    : tenant
                                }
                                variant="square"
                                className="h-11 w-11 object-contain sm:h-16 sm:w-16 print:h-16 print:w-16 [print-color-adjust:exact] [-webkit-print-color-adjust:exact]"
                              />
                            </div>
                          </td>
                          <td className="min-w-0 border border-slate-300 bg-white px-2 py-1.5 text-center align-middle sm:px-3">
                            <p className="text-[11px] leading-tight font-bold tracking-wide text-slate-950 break-words sm:text-[14px] print:text-[13px]">
                              {universityName}
                            </p>
                            <p className="mt-0.5 text-[10px] font-bold text-slate-800 break-words sm:text-[11.5px] print:text-[11px]">
                              {instituteName}
                            </p>
                            <div className="mt-1 sm:mt-1.5">
                              <span className="inline-block border-y border-slate-700 bg-slate-100 px-2 py-0.5 text-[9.5px] font-extrabold tracking-widest text-slate-900 uppercase sm:px-3.5 sm:text-[10.5px] print:px-3.5 print:text-[10.5px] [print-color-adjust:exact] [-webkit-print-color-adjust:exact]">
                                OFFICIAL NOTESHEET
                              </span>
                            </div>
                          </td>
                          <td className="border border-slate-300 bg-white p-1 text-center align-middle">
                            {qrDataUrl && (
                              <div className="flex flex-col items-center bg-white">
                                <img
                                  src={qrDataUrl}
                                  alt={`Verify ${verifyId}`}
                                  className="h-11 w-11 border border-slate-400 bg-white sm:h-16 sm:w-16 print:h-16 print:w-16"
                                />
                                <span className="mt-0.5 text-[7.5px] leading-tight font-medium text-slate-600 sm:text-[8.5px] print:text-[8.5px]">
                                  Scan to Verify
                                </span>
                              </div>
                            )}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </header>

                  {/* 2. Metadata Grid (Stacked 2-Col on Mobile, 4-Col Excel Grid on Desktop/Print) */}
                  <section>
                    {(() => {
                      const metadataRows = [
                        {
                          l1: 'Notesheet Number:',
                          v1:
                            notesheet.outwardNumber ?? 'DRAFT (NOT SUBMITTED)',
                          v1Class:
                            'font-semibold text-slate-900 sm:whitespace-nowrap print:whitespace-nowrap',
                          l2: 'Date:',
                          v2: notesheetDateLabel,
                          v2Class: 'text-slate-800 tabular-nums',
                        },
                        {
                          l1: 'R.O Inward Number:',
                          v1: notesheet.inwardNumber ?? 'Not Assigned Yet',
                          v1Class:
                            'text-slate-800 sm:whitespace-nowrap print:whitespace-nowrap',
                          l2: 'Priority:',
                          v2: priorityLabel,
                          v2Class: 'text-slate-800',
                        },
                        {
                          l1: 'Initiated By:',
                          v1: `${
                            notesheet.initiatorUser?.fullName ??
                            `User #${notesheet.initiatorUserId}`
                          }${
                            notesheet.initiatorUser?.designation
                              ? ` (${notesheet.initiatorUser.designation})`
                              : ''
                          }`,
                          v1Class: 'text-slate-800',
                          l2: 'Status:',
                          v2: statusLabel,
                          v2IsStatus: true,
                          v2Class: 'font-bold text-slate-950',
                        },
                        {
                          l1: 'Department / Office:',
                          v1: departmentLabel,
                          v1Class: 'text-slate-800',
                          l2: 'Verification ID:',
                          v2: verifyId,
                          v2Class:
                            'font-semibold text-slate-900 sm:whitespace-nowrap print:whitespace-nowrap',
                        },
                        {
                          l1: 'Document Version:',
                          v1: `v${notesheet.version}`,
                          v1Class: 'text-slate-800',
                          l2: 'Notesheet Type:',
                          v2: notesheetTypeLabel,
                          v2Class: 'text-slate-800',
                        },
                      ];

                      const mobileEntries = metadataRows.flatMap((row) => [
                        {
                          label: row.l1,
                          value: row.v1,
                          isStatus: false,
                          valueClass: row.v1Class,
                        },
                        {
                          label: row.l2,
                          value: row.v2,
                          isStatus: Boolean(row.v2IsStatus),
                          valueClass: row.v2Class,
                        },
                      ]);

                      return (
                        <>
                          <table className="w-full table-fixed border-collapse border border-slate-700 bg-white text-[10px] leading-snug sm:hidden print:hidden">
                            <colgroup>
                              <col className="w-[40%]" />
                              <col className="w-[60%]" />
                            </colgroup>
                            <tbody>
                              {mobileEntries.map((entry) => {
                                const statusTheme = entry.isStatus
                                  ? getPrintStatusTheme(notesheet.status)
                                  : null;
                                return (
                                  <tr key={entry.label}>
                                    <th
                                      scope="row"
                                      className="border border-slate-300 bg-slate-50/80 px-2 py-1 text-left align-top font-semibold break-words text-slate-700"
                                    >
                                      {entry.label}
                                    </th>
                                    <td
                                      className={`min-w-0 border border-slate-300 bg-white px-2 py-1 align-top break-words [overflow-wrap:anywhere] ${entry.valueClass}`}
                                    >
                                      {statusTheme ? (
                                        <span
                                          className={`inline-block max-w-full border px-1.5 py-0.5 text-[9px] font-extrabold tracking-wide break-words uppercase ${statusTheme.badgeClass}`}
                                        >
                                          {entry.value}
                                        </span>
                                      ) : (
                                        entry.value
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>

                          <table className="hidden w-full table-fixed border-collapse border border-slate-700 bg-white text-[10px] leading-tight sm:table print:table">
                            <colgroup>
                              <col className="w-[19%]" />
                              <col className="w-[34%]" />
                              <col className="w-[16%]" />
                              <col className="w-[31%]" />
                            </colgroup>
                            <tbody>
                              {metadataRows.map((row) => {
                                const statusTheme = row.v2IsStatus
                                  ? getPrintStatusTheme(notesheet.status)
                                  : null;
                                return (
                                  <tr key={row.l1}>
                                    <th
                                      scope="row"
                                      className="border border-slate-300 bg-slate-50/80 px-2 py-0.5 text-left align-top font-semibold whitespace-nowrap text-slate-700 [print-color-adjust:exact] [-webkit-print-color-adjust:exact]"
                                    >
                                      {row.l1}
                                    </th>
                                    <td
                                      className={`border border-slate-300 bg-white px-2 py-0.5 align-top break-words ${row.v1Class}`}
                                    >
                                      {row.v1}
                                    </td>
                                    <th
                                      scope="row"
                                      className="border border-slate-300 bg-slate-50/80 px-2 py-0.5 text-left align-top font-semibold whitespace-nowrap text-slate-700 [print-color-adjust:exact] [-webkit-print-color-adjust:exact]"
                                    >
                                      {row.l2}
                                    </th>
                                    <td
                                      className={`border border-slate-300 bg-white px-2 py-0.5 align-top break-words ${row.v2Class}`}
                                    >
                                      {statusTheme ? (
                                        <span
                                          className={`inline-block border px-1.5 py-0 text-[9px] font-extrabold tracking-wide uppercase [print-color-adjust:exact] [-webkit-print-color-adjust:exact] ${statusTheme.badgeClass}`}
                                        >
                                          {row.v2}
                                        </span>
                                      ) : (
                                        row.v2
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </>
                      );
                    })()}
                  </section>

                  {/* 2.5 Executive Sanction & Amount Progression Callout Strip */}
                  {(() => {
                    const cmp = buildFinancialComparisonSummary(notesheet);
                    const isSanctioned = cmp.isFinalSanctioned;
                    const isRejected = notesheet.status === 'REJECTED';
                    const statusTheme = getPrintStatusTheme(notesheet.status);
                    const stageText = isSanctioned
                      ? 'APPROVED & LOCKED · R.O FOLLOW-UP'
                      : isRejected
                        ? `REJECTED AT STAGE: ${notesheet.currentStepRole ?? 'REVIEW'} -> RETURNED FOR REVISION`
                        : `PENDING FINAL SANCTION (STAGE: ${notesheet.currentStepRole ?? statusLabel.toUpperCase()} · RO CHANNEL)`;

                    return (
                      <section
                        className={`print-avoid-break border-2 bg-white text-[10px] leading-snug text-slate-950 [print-color-adjust:exact] [-webkit-print-color-adjust:exact] ${statusTheme.bannerBorderClass}`}
                      >
                        <div
                          className={`flex flex-wrap items-center justify-between gap-2 border-b px-2.5 py-1 ${statusTheme.bannerBorderClass} ${statusTheme.bannerHeaderBgClass}`}
                        >
                          <span
                            className={`font-extrabold tracking-wide uppercase ${statusTheme.bannerTextClass}`}
                          >
                            Sanction &amp; Final Approval Summary
                          </span>
                          <span
                            className={`max-w-full border px-2 py-0.5 text-[9px] font-extrabold tracking-wide break-words uppercase sm:whitespace-nowrap print:whitespace-nowrap ${statusTheme.badgeClass} ${
                              isSanctioned ? 'border-2' : ''
                            }`}
                          >
                            {isSanctioned ? '[FINAL SANCTION] ' : ''}
                            {stageText}
                          </span>
                        </div>

                        <div className="px-2.5 py-1.5">
                        {notesheet.hasFinancialExpenditure ? (
                          <div className="grid grid-cols-1 items-stretch gap-2 sm:grid-cols-3 print:grid-cols-3">
                            <div className="border border-slate-300 bg-slate-50/80 px-2 py-1 [print-color-adjust:exact] [-webkit-print-color-adjust:exact]">
                              <span className="block text-[9px] font-bold tracking-wide text-slate-600 uppercase">
                                Requested Amount (v1)
                              </span>
                              <strong className="text-[11px] font-bold text-slate-950 tabular-nums">
                                {formatCurrencyINR(cmp.originalRequestedAmount)}
                              </strong>
                            </div>
                            <div
                              className={`border px-2 py-1 [print-color-adjust:exact] [-webkit-print-color-adjust:exact] ${
                                cmp.hasRevisedAmount && cmp.revisedAmount !== null
                                  ? 'border-amber-600 bg-amber-50 text-amber-950'
                                  : 'border-slate-300 bg-blue-50/40 text-slate-900'
                              }`}
                            >
                              <span className="block text-[9px] font-bold tracking-wide uppercase">
                                Revised / Endorsed
                              </span>
                              {cmp.hasRevisedAmount && cmp.revisedAmount !== null ? (
                                <strong className="text-[11px] font-bold tabular-nums">
                                  {formatCurrencyINR(cmp.revisedAmount)}
                                  {cmp.revisedVersion ? ` (v${cmp.revisedVersion})` : ''}
                                </strong>
                              ) : (
                                <span className="font-semibold text-slate-800">
                                  No Revision
                                </span>
                              )}
                            </div>
                            <div
                              className={`print-sanction-box border-2 px-2 py-1 [print-color-adjust:exact] [-webkit-print-color-adjust:exact] ${
                                isRejected
                                  ? 'border-red-700 bg-red-50 text-red-950'
                                  : 'border-emerald-700 bg-emerald-50 text-emerald-950'
                              }`}
                            >
                              <span className="block text-[9px] font-extrabold tracking-wide uppercase">
                                Final Sanctioned Amount (VP)
                              </span>
                              {isSanctioned && cmp.finalSanctionedAmount !== null ? (
                                <strong className="text-[11.5px] font-extrabold tabular-nums">
                                  {formatCurrencyINR(cmp.finalSanctionedAmount)}{' '}
                                  [LOCKED]
                                </strong>
                              ) : (
                                <span className="text-[10.5px] font-bold">
                                  Pending Vice President Sanction
                                </span>
                              )}
                            </div>
                          </div>
                        ) : (
                          <p className="text-[10px] font-semibold text-slate-900">
                            Financial Implication: Non-Financial / Final Sanction
                            Authority: Vice President ({notesheetTypeLabel}).
                          </p>
                        )}
                        </div>
                      </section>
                    );
                  })()}

                  {/* 3. Subject & Narrative Sections (1 & 2) */}
                  <section className="min-w-0 space-y-2.5 bg-white text-[10.5px] leading-snug print:space-y-2">
                    <table className="w-full print-avoid-break table-fixed border-collapse border border-slate-700 bg-white">
                      <colgroup>
                        <col className="w-[74px] sm:w-[19%] print:w-[19%]" />
                        <col />
                      </colgroup>
                      <tbody>
                        <tr>
                          <th
                            scope="row"
                            className="border-r border-slate-300 bg-slate-100/90 px-2 py-1 text-left align-top text-[10px] font-bold tracking-wide text-slate-900 uppercase sm:px-2.5 [print-color-adjust:exact] [-webkit-print-color-adjust:exact]"
                          >
                            Subject:
                          </th>
                          <td className="min-w-0 bg-white px-2 py-1 align-top text-[11px] font-bold break-words [overflow-wrap:anywhere] text-slate-950 sm:px-2.5">
                            {notesheet.subject}
                          </td>
                        </tr>
                      </tbody>
                    </table>

                    <div className="print-avoid-break min-w-0 border border-slate-700 bg-white">
                      <h2 className={SECTION_BAR_CLASS}>
                        1. Proposal &amp; Requirement Summary
                      </h2>
                      <p className="min-w-0 bg-white px-2.5 py-1.5 whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-slate-900">
                        {notesheet.description}
                      </p>
                    </div>

                    <div className="print-avoid-break min-w-0 border border-slate-700 bg-white">
                      <h2 className={SECTION_BAR_CLASS}>
                        2. Purpose &amp; Academic / Administrative Justification
                      </h2>
                      <p className="min-w-0 bg-white px-2.5 py-1.5 whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-slate-900">
                        {notesheet.detailedJustification}
                      </p>
                      {notesheet.requestedAction && (
                        <div className="min-w-0 border-t border-slate-300 bg-white px-2.5 py-1 text-[10px] break-words [overflow-wrap:anywhere] text-slate-900">
                          <strong className="text-slate-950">
                            Requested Action / Sanction Sought:
                          </strong>{' '}
                          {notesheet.requestedAction}
                        </div>
                      )}
                    </div>

                    {/* 4. Financial & Budget Grid */}
                    <div
                      className={`border border-slate-700 bg-white ${
                        (notesheet.items ?? []).length <= 6
                          ? 'print-avoid-break'
                          : ''
                      }`}
                    >
                      <h2 className={SECTION_BAR_CLASS}>
                        3. Financial Implication &amp; Itemized Breakdown
                      </h2>
                      {!notesheet.hasFinancialExpenditure ? (
                        <div className="bg-white px-2.5 py-1.5 italic text-slate-700">
                          Not Applicable / No Financial Expenditure Involved.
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

                          return (
                            <div className="min-w-0 bg-white">
                              {(generalItems.length > 0 ||
                                expertItems.length === 0) && (
                                <div className="overflow-x-auto print:overflow-visible">
                                <table className="w-full min-w-[480px] border-collapse bg-white text-[10.5px] sm:min-w-0 print:min-w-0">
                                  <thead>
                                    <tr>
                                      <th className={`w-14 border-r border-slate-300 px-2 py-1 text-center ${TABLE_TH_BASE}`}>
                                        Sr. No.
                                      </th>
                                      <th className={`border-r border-slate-300 px-2 py-1 text-left ${TABLE_TH_BASE}`}>
                                        Item Description
                                      </th>
                                      <th className={`w-20 border-r border-slate-300 px-2 py-1 text-right ${TABLE_TH_BASE}`}>
                                        Qty.
                                      </th>
                                      <th className={`w-28 border-r border-slate-300 px-2 py-1 text-right ${TABLE_TH_BASE}`}>
                                        Unit Rate (Rs.)
                                      </th>
                                      <th className={`w-32 px-2 py-1 text-right ${TABLE_TH_BASE}`}>
                                        Total Amount (Rs.)
                                      </th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {generalItems.map((item) => (
                                      <tr
                                        key={item.id ?? item.srNo}
                                        className="bg-white"
                                      >
                                        <td className="border-r border-b border-slate-200 bg-white px-2 py-1 text-center tabular-nums">
                                          {item.srNo}
                                        </td>
                                        <td className="border-r border-b border-slate-200 bg-white px-2 py-1">
                                          {item.itemDescription}
                                        </td>
                                        <td className="border-r border-b border-slate-200 bg-white px-2 py-1 text-right tabular-nums">
                                          {Number(item.qty)}
                                          {item.unitLabel
                                            ? ` (${item.unitLabel})`
                                            : ''}
                                        </td>
                                        <td className="border-r border-b border-slate-200 bg-white px-2 py-1 text-right tabular-nums">
                                          {formatCurrencyINR(item.unitRate)}
                                        </td>
                                        <td className="border-b border-slate-200 bg-white px-2 py-1 text-right font-semibold tabular-nums">
                                          {formatCurrencyINR(item.totalAmount)}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                                </div>
                              )}

                              {expertItems.length > 0 && (
                                <div className="overflow-x-auto print:overflow-visible">
                                <table className="w-full min-w-[600px] border-collapse bg-white text-[10px] sm:min-w-0 print:min-w-0">
                                  <thead>
                                    <tr>
                                      <th className={`w-10 border-r border-slate-300 px-1.5 py-1 text-center ${TABLE_TH_BASE}`}>
                                        Sr.
                                      </th>
                                      <th className={`border-r border-slate-300 px-1.5 py-1 text-left ${TABLE_TH_BASE}`}>
                                        Expert Name
                                      </th>
                                      <th className={`border-r border-slate-300 px-1.5 py-1 text-left ${TABLE_TH_BASE}`}>
                                        Designation / Inst. / Purpose
                                      </th>
                                      <th className={`w-20 border-r border-slate-300 px-1.5 py-1 text-right ${TABLE_TH_BASE}`}>
                                        Honorarium
                                      </th>
                                      <th className={`w-12 border-r border-slate-300 px-1.5 py-1 text-right ${TABLE_TH_BASE}`}>
                                        km
                                      </th>
                                      <th className={`w-16 border-r border-slate-300 px-1.5 py-1 text-right ${TABLE_TH_BASE}`}>
                                        Rate/km
                                      </th>
                                      <th className={`w-20 border-r border-slate-300 px-1.5 py-1 text-right ${TABLE_TH_BASE}`}>
                                        TA (Rs.)
                                      </th>
                                      <th className={`w-24 px-1.5 py-1 text-right ${TABLE_TH_BASE}`}>
                                        Row Total
                                      </th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {expertItems.map((item) => (
                                      <tr
                                        key={item.id ?? item.srNo}
                                        className="bg-white"
                                      >
                                        <td className="border-r border-b border-slate-200 bg-white px-1.5 py-1 text-center tabular-nums">
                                          {item.srNo}
                                        </td>
                                        <td className="border-r border-b border-slate-200 bg-white px-1.5 py-1 font-semibold">
                                          {item.expertName ||
                                            item.itemDescription}
                                        </td>
                                        <td className="border-r border-b border-slate-200 bg-white px-1.5 py-1">
                                          {item.expertDetails || '—'}
                                        </td>
                                        <td className="border-r border-b border-slate-200 bg-white px-1.5 py-1 text-right tabular-nums">
                                          {formatCurrencyINR(
                                            item.honorariumAmount ?? 0,
                                          )}
                                        </td>
                                        <td className="border-r border-b border-slate-200 bg-white px-1.5 py-1 text-right tabular-nums">
                                          {Number(item.travelDistanceKm ?? 0)}
                                        </td>
                                        <td className="border-r border-b border-slate-200 bg-white px-1.5 py-1 text-right tabular-nums">
                                          {formatCurrencyINR(
                                            item.taRatePerKm ?? 0,
                                          )}
                                        </td>
                                        <td className="border-r border-b border-slate-200 bg-white px-1.5 py-1 text-right tabular-nums">
                                          {formatCurrencyINR(
                                            item.taAmount ??
                                              computeExpertTaAmount(item),
                                          )}
                                        </td>
                                        <td className="border-b border-slate-200 bg-white px-1.5 py-1 text-right font-semibold tabular-nums">
                                          {formatCurrencyINR(
                                            item.totalAmount ??
                                              computeItemRowTotal(item),
                                          )}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                                </div>
                              )}

                              {expertItems.length > 0 && (() => {
                                const breakdown = computeFinancialBreakdown(allItems);
                                return (
                                  <div className="border-b border-slate-300 bg-slate-50/60 px-2.5 py-1 text-[10px] font-bold text-slate-900">
                                    General Items (A):{' '}
                                    {formatCurrencyINR(breakdown.generalTotalA)}
                                    {'  |  '}
                                    Honorarium (B):{' '}
                                    {formatCurrencyINR(breakdown.honorariumTotalB)}
                                    {'  |  '}
                                    TA (C):{' '}
                                    {formatCurrencyINR(breakdown.taTotalC)}
                                    {'  |  '}
                                    Grand Total (A+B+C):{' '}
                                    {formatCurrencyINR(breakdown.grandTotal)}
                                  </div>
                                );
                              })()}

                              {(() => {
                                const comparison =
                                  buildFinancialComparisonSummary(notesheet);
                                const isFinalAmount =
                                  comparison.isFinalSanctioned &&
                                  comparison.finalSanctionedAmount !== null;
                                const isRevAmount =
                                  !isFinalAmount &&
                                  comparison.hasRevisedAmount &&
                                  comparison.revisedAmount !== null;
                                const amountForWords = isFinalAmount
                                  ? comparison.finalSanctionedAmount!
                                  : isRevAmount
                                    ? comparison.revisedAmount!
                                    : comparison.originalRequestedAmount;
                                const wordsLabel = isFinalAmount
                                  ? 'Final Sanctioned in Words:'
                                  : isRevAmount
                                    ? 'Revised Amount in Words:'
                                    : 'Requested Amount in Words:';

                                return (
                                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-0.5 bg-white px-2.5 py-1 text-[9.5px] leading-tight text-slate-800">
                                    <span>
                                      <strong
                                        className={
                                          isFinalAmount
                                            ? 'text-emerald-950'
                                            : 'text-slate-900'
                                        }
                                      >
                                        {wordsLabel}
                                      </strong>{' '}
                                      {numberToIndianWords(amountForWords)}
                                    </span>
                                    <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                                      {notesheet.budgetHead?.trim() && (
                                        <span>
                                          <strong>Budget Head:</strong>{' '}
                                          {notesheet.budgetHead.trim()}
                                        </span>
                                      )}
                                      {notesheet.expenseCategory?.trim() && (
                                        <span>
                                          <strong>Category:</strong>{' '}
                                          {notesheet.expenseCategory.trim()}
                                        </span>
                                      )}
                                      {notesheet.payeeName?.trim() && (
                                        <span>
                                          <strong>Payee:</strong>{' '}
                                          {notesheet.payeeName.trim()}
                                        </span>
                                      )}
                                      <span>
                                        <strong>Budget Status:</strong>{' '}
                                        {budgetStatusLabel}
                                      </span>
                                      {notesheet.paymentStatus &&
                                        notesheet.paymentStatus !== 'NOT_APPLICABLE' && (
                                          <span>
                                            <strong>Payment:</strong>{' '}
                                            {notesheet.paymentStatus === 'PAID'
                                              ? `PAID${notesheet.paymentReference ? ` (${notesheet.paymentReference})` : ''}`
                                              : 'PENDING PAYMENT'}
                                          </span>
                                        )}
                                      {notesheet.expensePurpose?.trim() && (
                                        <span>
                                          <strong>Purpose:</strong>{' '}
                                          {notesheet.expensePurpose.trim()}
                                        </span>
                                      )}
                                    </span>
                                  </div>
                                );
                              })()}

                              {hasFundTransferValues(notesheet.fundTransferDetails) && (
                                <div className="overflow-x-auto print:overflow-visible">
                                <table className="w-full min-w-[520px] break-inside-avoid border-collapse border-x border-b border-black bg-white text-[10px] sm:min-w-0 print:min-w-0">
                                  <thead>
                                    <tr>
                                      <th
                                        colSpan={4}
                                        className="border-b border-slate-900 bg-slate-100 px-2 py-1 text-left font-bold tracking-wide text-slate-900 uppercase [print-color-adjust:exact] [-webkit-print-color-adjust:exact]"
                                      >
                                        Fund Transfer / Reimbursement &amp; Policy Rate Details
                                      </th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    <tr>
                                      <td className="w-[18%] border-r border-b border-black px-2 py-1 font-bold text-black">
                                        Beneficiary Name
                                      </td>
                                      <td className="w-[32%] border-r border-b border-black px-2 py-1 text-black">
                                        {notesheet.fundTransferDetails?.beneficiaryName || '—'}
                                      </td>
                                      <td className="w-[18%] border-r border-b border-black px-2 py-1 font-bold text-black">
                                        Account No. / Type
                                      </td>
                                      <td className="w-[32%] border-b border-black px-2 py-1 font-mono text-black">
                                        {notesheet.fundTransferDetails?.accountNumber || '—'}
                                        {notesheet.fundTransferDetails?.accountType
                                          ? ` (${notesheet.fundTransferDetails.accountType})`
                                          : ''}
                                      </td>
                                    </tr>
                                    <tr>
                                      <td className="border-r border-b border-black px-2 py-1 font-bold text-black">
                                        Bank &amp; Branch
                                      </td>
                                      <td className="border-r border-b border-black px-2 py-1 text-black">
                                        {notesheet.fundTransferDetails?.bankBranchName || '—'}
                                      </td>
                                      <td className="border-r border-b border-black px-2 py-1 font-bold text-black">
                                        IFSC Code
                                      </td>
                                      <td className="border-b border-black px-2 py-1 font-mono text-black">
                                        {notesheet.fundTransferDetails?.ifscCode || '—'}
                                      </td>
                                    </tr>
                                    <tr>
                                      <td className="border-r border-black px-2 py-1 font-bold text-black">
                                        Concerned Person
                                      </td>
                                      <td className="border-r border-black px-2 py-1 text-black">
                                        {notesheet.fundTransferDetails?.concernedPersonContact ||
                                          '—'}
                                      </td>
                                      <td className="border-r border-black px-2 py-1 font-bold text-black">
                                        Purpose / Policy Note
                                      </td>
                                      <td className="px-2 py-1 text-black">
                                        {[
                                          notesheet.fundTransferDetails?.purpose,
                                          notesheet.fundTransferDetails?.policyRateReference,
                                        ]
                                          .filter(Boolean)
                                          .join(' — ') || '—'}
                                      </td>
                                    </tr>
                                  </tbody>
                                </table>
                                </div>
                              )}
                            </div>
                          );
                        })()
                      )}
                    </div>

                    {/* 5. Approval & Signature Grid (3-Column Uniform Bordered Grid) */}
                    <div className="print-avoid-break border border-slate-700 bg-white">
                      <h2 className={SECTION_BAR_CLASS}>
                        4. Official Approval &amp; Signature Blocks
                      </h2>
                      <div className="grid auto-rows-fr grid-cols-1 divide-y divide-slate-300 bg-white sm:grid-cols-3 sm:divide-y-0 print:grid-cols-3 print:divide-y-0">
                        {approvalSummary.blocks.map((block, idx) => {
                          const totalBlocks = approvalSummary.blocks.length;
                          const isLast = idx === totalBlocks - 1;
                          const remainder = totalBlocks % 3;
                          const spanClass =
                            isLast && remainder === 2
                              ? 'sm:col-span-2 print:col-span-2'
                              : isLast && remainder === 1
                                ? 'sm:col-span-3 print:col-span-3'
                                : '';

                          const isVpBlock = block.role === 'VICE_PRESIDENT';
                          const signedLabel =
                            block.stepNumber === 1
                              ? '[ INITIATED & SIGNED ]'
                              : isVpBlock
                                ? '[FINAL SANCTION] GRANTED & LOCKED'
                                : '[ ENDORSED & FORWARDED ]';

                          const cardBgClass = isVpBlock
                            ? block.status === 'SIGNED'
                              ? 'bg-emerald-50/70 border-2 border-emerald-700'
                              : block.status === 'REJECTED'
                                ? 'bg-red-50/60 border-2 border-red-700'
                                : 'bg-blue-50/40 border-2 border-slate-800'
                            : block.status === 'REJECTED'
                              ? 'bg-red-50/40 border-r border-b border-slate-300'
                              : block.status === 'ON_HOLD' || block.status === 'RETURNED'
                                ? 'bg-amber-50/45 border-r border-b border-slate-300'
                                : 'bg-white border-r border-b border-slate-300';

                          return (
                            <div
                              key={block.stepNumber}
                              className={`flex min-h-[68px] flex-col justify-between p-1.5 print:min-h-[64px] [print-color-adjust:exact] [-webkit-print-color-adjust:exact] ${cardBgClass} ${spanClass}`}
                            >
                              <div>
                                <div
                                  className={`mb-1 flex items-center justify-between gap-1 pb-0.5 text-[10px] leading-tight font-bold ${
                                    isVpBlock
                                      ? 'border-b border-emerald-700 text-slate-950'
                                      : 'border-b border-slate-300 text-slate-900'
                                  }`}
                                >
                                  <span className="truncate">
                                    {block.stepNumber}. {block.title}
                                  </span>
                                  {isVpBlock && (
                                    <span className="shrink-0 border border-slate-900 bg-slate-900 px-1 py-0 text-[8px] font-extrabold tracking-wide text-white uppercase [print-color-adjust:exact] [-webkit-print-color-adjust:exact]">
                                      Final Authority
                                    </span>
                                  )}
                                </div>

                                {block.status === 'SIGNED' ? (
                                  <div className="min-w-0 space-y-0.5 text-[10px] leading-tight break-words text-black">
                                    <p className="font-bold text-slate-950">
                                      {block.actorName ?? 'Authorized Signatory'}{' '}
                                      ({block.role})
                                    </p>
                                    <p className="text-slate-900">
                                      Designation:{' '}
                                      {block.actorDesignation ?? block.role}
                                    </p>
                                    <p className="text-slate-900 tabular-nums sm:whitespace-nowrap print:whitespace-nowrap">
                                      Signed: {formatDateTime(block.actedAt)}
                                    </p>
                                    <p
                                      className={`flex flex-wrap items-baseline gap-x-1 text-[9.5px] leading-tight font-extrabold ${
                                        isVpBlock
                                          ? 'text-emerald-950'
                                          : 'text-emerald-800'
                                      }`}
                                    >
                                      <span className="break-words sm:whitespace-nowrap print:whitespace-nowrap">
                                        {signedLabel}
                                      </span>
                                      {block.signatureTag && (
                                        <span className="font-mono text-[8.5px] break-all sm:whitespace-nowrap sm:break-normal print:whitespace-nowrap print:break-normal">
                                          ({block.signatureTag})
                                        </span>
                                      )}
                                    </p>
                                    {block.remarks && (
                                      <p className="italic break-words text-slate-700">
                                        Remarks: {block.remarks}
                                      </p>
                                    )}
                                  </div>
                                ) : block.status === 'SKIPPED' ? (
                                  <p className="mt-1 text-[10px] leading-tight italic text-slate-500">
                                    [ NOT APPLICABLE &mdash; INITIATED AT HIGHER
                                    STAGE ]
                                  </p>
                                ) : block.status === 'ON_HOLD' ||
                                  block.status === 'RETURNED' ||
                                  block.status === 'REJECTED' ? (
                                  <div className="space-y-0.5 text-[10px] leading-tight">
                                    <p
                                      className={`font-bold ${
                                        block.status === 'REJECTED'
                                          ? 'text-red-900'
                                          : 'text-amber-900'
                                      }`}
                                    >
                                      [{' '}
                                      {block.status === 'ON_HOLD'
                                        ? 'ON HOLD'
                                        : block.status}{' '}
                                      ] by {block.actorName ?? block.role}
                                    </p>
                                    {block.remarks && (
                                      <p className="italic text-slate-700">
                                        Remarks: {block.remarks}
                                      </p>
                                    )}
                                  </div>
                                ) : (
                                  <p className="text-[10px] leading-tight font-bold text-slate-600">
                                    [ PENDING SIGNATURE &amp; ENDORSEMENT ]
                                  </p>
                                )}
                              </div>

                              {block.status === 'PENDING' && (
                                <p className="mt-2 pt-0.5 text-[10px] leading-tight text-slate-600">
                                  Signature / Stamp:
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* 6. Remarks / Modification Row (Concise Print Format) */}
                    <div className="print-avoid-break border border-slate-700 bg-white">
                      <h2 className={SECTION_BAR_CLASS}>
                        5. Remarks / Modification, If Any
                      </h2>
                      <div className="bg-white text-[9.5px] leading-tight text-slate-800">
                        {notesheet.routingNotes ||
                        approvalSummary.remarksNotes.length > 0 ||
                        notesheet.status === 'APPROVED' ||
                        notesheet.status === 'COMPLETED' ? (
                          <div className="divide-y divide-slate-200 bg-white">
                            {notesheet.routingNotes && (
                              <div className="grid grid-cols-1 items-baseline gap-1.5 bg-white px-2 py-1 sm:grid-cols-[136px_1fr] sm:gap-2 print:grid-cols-[136px_1fr] print:gap-2">
                                <span>
                                  <span className="inline-block border border-slate-500 bg-white px-1.5 py-0.5 text-[8px] font-bold tracking-wide whitespace-nowrap text-slate-800 uppercase">
                                    ROUTING NOTES
                                  </span>
                                </span>
                                <p className="min-w-0 break-words [overflow-wrap:anywhere] text-slate-800">
                                  {formatPrintRemarkText(notesheet.routingNotes)}
                                </p>
                              </div>
                            )}
                            {approvalSummary.remarksNotes.map((r, i) => {
                              const tagLabel =
                                r.action === 'APPROVED'
                                  ? 'FINAL SANCTION'
                                  : r.action === 'INWARD_ASSIGNED'
                                    ? 'R.O INWARD'
                                    : r.hasRevision || r.remarks.includes('[Revised')
                                      ? 'REVISION'
                                      : r.action === 'RETURNED_FOR_REVISION'
                                        ? 'RETURNED'
                                        : r.action;
                              const badgeTheme = getRemarkBadgeTheme(
                                r.action,
                                tagLabel,
                              );
                              const isFinalSanction = r.action === 'APPROVED';

                              return (
                                <div
                                  key={i}
                                  className="grid grid-cols-1 items-baseline gap-1.5 bg-white px-2 py-1 sm:grid-cols-[136px_1fr] sm:gap-2 print:grid-cols-[136px_1fr] print:gap-2"
                                >
                                  <span>
                                    <span
                                      className={`inline-block border px-1.5 py-0.5 text-[8px] font-bold tracking-wide whitespace-nowrap uppercase [print-color-adjust:exact] [-webkit-print-color-adjust:exact] ${badgeTheme.pillClass}`}
                                    >
                                      {tagLabel}
                                    </span>
                                  </span>
                                  <p
                                    className={`min-w-0 break-words [overflow-wrap:anywhere] ${
                                      isFinalSanction
                                        ? 'font-semibold text-slate-950'
                                        : 'text-slate-800'
                                    }`}
                                  >
                                    <span className="font-bold text-slate-950 sm:whitespace-nowrap print:whitespace-nowrap">
                                      [v{r.version} | {r.role ?? 'SYSTEM'} &mdash;{' '}
                                      {r.actorName ?? 'User'}]:
                                    </span>{' '}
                                    {formatPrintRemarkText(r.remarks)}
                                  </p>
                                </div>
                              );
                            })}
                            {(notesheet.status === 'APPROVED' ||
                              notesheet.status === 'COMPLETED') && (() => {
                              const roBlock = approvalSummary.blocks.find(
                                (b) => b.role === 'RO_OFFICE',
                              );
                              const roActorName =
                                roBlock?.actorName ?? 'Registrar Office';
                              return (
                                <div className="grid grid-cols-1 items-baseline gap-1.5 bg-white px-2 py-1 sm:grid-cols-[136px_1fr] sm:gap-2 print:grid-cols-[136px_1fr] print:gap-2">
                                  <span>
                                    <span className="inline-block border border-emerald-700 bg-white px-1.5 py-0.5 text-[8px] font-bold tracking-wide whitespace-nowrap text-emerald-900 uppercase [print-color-adjust:exact] [-webkit-print-color-adjust:exact]">
                                      POST-SANCTION ROUTING
                                    </span>
                                  </span>
                                  <p className="min-w-0 break-words [overflow-wrap:anywhere] text-slate-800">
                                    <span className="font-bold text-slate-950 sm:whitespace-nowrap print:whitespace-nowrap">
                                      [v{notesheet.version} | RO_OFFICE &mdash;{' '}
                                      {roActorName}]:
                                    </span>{' '}
                                    Sanctioned by Vice President &rarr; Routed
                                    to R.O Office for{' '}
                                    <span className="whitespace-nowrap">
                                      follow-up.
                                    </span>
                                  </p>
                                </div>
                              );
                            })()}
                          </div>
                        ) : (
                          <p className="px-2 py-1 italic text-slate-500">
                            None recorded.
                          </p>
                        )}
                      </div>
                    </div>

                    {/* 7. Enclosures / Annexures Grid */}
                    <div className="print-avoid-break border border-slate-700 bg-white">
                      <h2 className={SECTION_BAR_CLASS}>
                        6. Enclosures / Supporting Documents
                      </h2>
                      {(() => {
                        const safeExternalUrl = toSafeHttpsUrl(
                          notesheet.attachmentUrl,
                        );
                        const attachments = notesheet.attachments ?? [];
                        if (attachments.length === 0 && !safeExternalUrl) {
                          return (
                            <div className="bg-white px-2.5 py-1 text-[9.5px] text-slate-700">
                              <strong>Enclosures:</strong> None (0 Attached)
                            </div>
                          );
                        }
                        return (
                          <div className="bg-white">
                            {safeExternalUrl && (
                              <div className="border-b border-slate-200 px-2.5 py-1 text-[9.5px] text-slate-800">
                                <strong className="font-semibold text-slate-900">
                                  {notesheet.attachmentTitle ||
                                    'External Document / Google Drive Link'}
                                  :
                                </strong>{' '}
                                <a
                                  href={safeExternalUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="font-mono break-all text-blue-700 underline"
                                >
                                  {safeExternalUrl}
                                </a>
                              </div>
                            )}
                            {attachments.length > 0 && (
                              <div className="overflow-x-auto print:overflow-visible">
                              <table className="w-full min-w-[540px] border-collapse bg-white text-[10.5px] sm:min-w-0 print:min-w-0">
                                <thead>
                                  <tr>
                                    <th className={`border-r border-slate-300 px-2 py-1 text-left ${TABLE_TH_BASE}`}>
                                      #
                                    </th>
                                    <th className={`border-r border-slate-300 px-2 py-1 text-left ${TABLE_TH_BASE}`}>
                                      Document Title / Filename
                                    </th>
                                    <th className={`border-r border-slate-300 px-2 py-1 text-left ${TABLE_TH_BASE}`}>
                                      Category / Reference
                                    </th>
                                    <th className={`border-r border-slate-300 px-2 py-1 text-left ${TABLE_TH_BASE}`}>
                                      Format
                                    </th>
                                    <th className={`border-r border-slate-300 px-2 py-1 text-left ${TABLE_TH_BASE}`}>
                                      Size
                                    </th>
                                    <th className={`border-r border-slate-300 px-2 py-1 text-left ${TABLE_TH_BASE}`}>
                                      Date
                                    </th>
                                    <th className={`px-2 py-1 text-left ${TABLE_TH_BASE}`}>
                                      Uploaded By
                                    </th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {attachments.map((att, idx) => {
                                    const ext = att.fileUrl
                                      ? 'URL'
                                      : att.fileName.split('.').pop()?.toUpperCase() ||
                                        'FILE';
                                    return (
                                      <tr key={att.id} className="bg-white">
                                        <td className="border-r border-b border-slate-200 bg-white px-2 py-1">
                                          {idx + 1}
                                        </td>
                                        <td className="border-r border-b border-slate-200 bg-white px-2 py-1">
                                          {att.title || att.fileName}
                                        </td>
                                        <td className="border-r border-b border-slate-200 bg-white px-2 py-1">
                                          {getCategoryLabel(att.category)}
                                        </td>
                                        <td className="border-r border-b border-slate-200 bg-white px-2 py-1">
                                          {ext}
                                        </td>
                                        <td className="border-r border-b border-slate-200 bg-white px-2 py-1">
                                          {att.fileUrl
                                            ? 'External'
                                            : formatFileSize(att.fileSize)}
                                        </td>
                                        <td className="border-r border-b border-slate-200 bg-white px-2 py-1">
                                          {formatDate(att.createdAt)}
                                        </td>
                                        <td className="border-b border-slate-200 bg-white px-2 py-1">
                                          {att.uploadedByUser?.fullName ??
                                            `User #${att.uploadedBy}`}
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </div>

                    <p className="pt-0.5 text-center text-[9px] italic text-slate-700">
                      &ldquo;This document is an authentic electronic
                      administrative record of{' '}
                      {notesheet.university?.name ?? 'the University'}. The
                      recorded cryptographic approval trail is legally valid and
                      binding under University administrative statutes.&rdquo;
                    </p>
                  </section>
                </div>
              </td>
            </tr>
          </tbody>

          <tfoot className="bg-white print:table-footer-group">
            <tr>
              <td className="bg-white pt-1.5 print:pt-1.5">
                <footer className="break-inside-avoid border-t border-black bg-white pt-1 text-[9px] leading-tight text-slate-700">
                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-0.5">
                    <span>
                      <strong className="font-semibold text-slate-800">
                        {documentNoLabel}
                      </strong>{' '}
                      &bull; v{notesheet.version} &bull; {departmentLabel}
                    </span>
                    <span>
                      Verification ID:{' '}
                      <strong className="font-semibold text-slate-800">
                        {verifyId}
                      </strong>
                    </span>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-0.5 text-slate-500">
                    <span>
                      Notesheet Date: {notesheetDateLabel} &bull; Printed:{' '}
                      {printedAt}
                    </span>
                    <span className="print:hidden">
                      Official Electronic Copy &bull; Page 1 of 1
                    </span>
                    <span className="hidden print:inline">
                      Official Electronic Copy
                    </span>
                  </div>
                </footer>
              </td>
            </tr>
          </tfoot>
        </table>
      </article>
    </div>
  );
}
