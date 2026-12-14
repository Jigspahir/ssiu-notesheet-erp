import {
  Building2,
  ChevronDown,
  ChevronUp,
  Eye,
  FileText,
  Loader2,
  RotateCcw,
  Save,
  Send,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  getNotesheetTemplateConfig,
  getNotesheetTypeOptions,
} from '../../../config/notesheet-templates.config';
import {
  PRIORITY_OPTIONS,
  VISIBILITY_OPTIONS,
} from '../../../constants/notesheet.constants';
import { useAuth } from '../../../context/AuthContext';
import { Badge } from '../../../shared/components';
import type {
  BudgetStatus,
  CoInitiatorOption,
  DepartmentOption,
  FundTransferDetails,
  Notesheet,
  NotesheetAttachment,
  NotesheetItem,
  NotesheetPriority,
  NotesheetRoutingMode,
  NotesheetType,
  NotesheetVisibility,
} from '../../../types/notesheet.types';
import {
  computeItemsTotal,
  hasFundTransferValues,
  normalizeFundTransferPayload,
  validateNotesheetFinancials,
} from '../../../utils/financial-calculations';
import {
  buildPreviewOutwardNumber,
  toSafeHttpsUrl,
} from '../../../utils/formatters';
import { notesheetsApi, toItemPayloads } from '../api/notesheets.api';
import {
  AttachmentsSection,
  type PendingLinkEntry,
  type PendingLocalFile,
} from '../components/AttachmentsSection';
import {
  FinancialExpenditureSection,
} from '../components/FinancialExpenditureSection';
import { NotesheetPreviewModal } from '../components/NotesheetPreviewModal';

interface FormState {
  instituteId: string;
  departmentId: string;
  targetUnitId: string;
  coInitiatorUserId: string;
  routingMode: NotesheetRoutingMode;
  notesheetType: NotesheetType;
  subject: string;
  priority: NotesheetPriority;
  visibility: NotesheetVisibility;
  requiredByDate: string;
  workflowDueDate: string;
  referenceNo: string;
  relatedNotesheetId: string;
  description: string;
  detailedJustification: string;
  requestedAction: string;
  routingNotes: string;
  attachmentUrl: string;
  attachmentTitle: string;
  hasFinancialExpenditure: boolean;
  requestedAmount: string;
  items: NotesheetItem[];
  budgetHead: string;
  expenseCategory: string;
  expensePurpose: string;
  payeeName: string;
  budgetStatus: BudgetStatus;
  includeFundTransfer: boolean;
  fundTransferDetails: FundTransferDetails;
}

type FieldErrors = Partial<
  Record<
    | 'departmentId'
    | 'subject'
    | 'description'
    | 'detailedJustification'
    | 'attachmentUrl'
    | 'items'
    | 'fundTransfer',
    string
  >
>;

const LABEL_CLASS = 'mb-1 block text-[11.5px] font-semibold text-slate-700';
const INPUT_CLASS =
  'w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 focus:outline-none';

const createInitialState = (defaultDepartmentId?: number | null): FormState => ({
  instituteId: '',
  departmentId: defaultDepartmentId ? String(defaultDepartmentId) : '',
  targetUnitId: '',
  coInitiatorUserId: '',
  routingMode: 'STANDARD',
  notesheetType: 'ACADEMIC',
  subject: '',
  priority: 'NORMAL',
  visibility: 'NORMAL',
  requiredByDate: '',
  workflowDueDate: '',
  referenceNo: '',
  relatedNotesheetId: '',
  description: '',
  detailedJustification: '',
  requestedAction: '',
  routingNotes: '',
  attachmentUrl: '',
  attachmentTitle: '',
  hasFinancialExpenditure: false,
  requestedAmount: '',
  items: [],
  budgetHead: '',
  expenseCategory: '',
  expensePurpose: '',
  payeeName: '',
  budgetStatus: 'SUBJECT_TO_ALLOCATION',
  includeFundTransfer: false,
  fundTransferDetails: {},
});

export function NotesheetFormPage() {
  const { id } = useParams<{ id: string }>();
  const isEditMode = Boolean(id);
  const navigate = useNavigate();
  const { user, scope } = useAuth();

  const [form, setForm] = useState<FormState>(() =>
    createInitialState(user?.departmentId),
  );
  const [departments, setDepartments] = useState<DepartmentOption[]>([]);
  const [coInitiators, setCoInitiators] = useState<CoInitiatorOption[]>([]);
  const [relatedOptions, setRelatedOptions] = useState<Notesheet[]>([]);
  const [editingNotesheet, setEditingNotesheet] = useState<Notesheet | null>(
    null,
  );
  const [existingAttachments, setExistingAttachments] = useState<
    NotesheetAttachment[]
  >([]);
  const [pendingFiles, setPendingFiles] = useState<PendingLocalFile[]>([]);
  const [pendingLinks, setPendingLinks] = useState<PendingLinkEntry[]>([]);

  const [loading, setLoading] = useState(isEditMode);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [previewOpen, setPreviewOpen] = useState(false);
  const [showOptionalRouting, setShowOptionalRouting] = useState(false);

  const isDepartmentLocked = Boolean(
    scope && !scope.isUniversityWide && !scope.isSuperAdmin,
  );

  useEffect(() => {
    let active = true;
    const loadReferenceData = async () => {
      const [depts, coInitList, listRes] = await Promise.all([
        notesheetsApi.listDepartments(),
        notesheetsApi.listCoInitiators(),
        notesheetsApi
          .list({ limit: 50 })
          .catch(() => ({ data: [] as Notesheet[] })),
      ]);
      if (!active) return;
      setDepartments(depts);
      setCoInitiators(coInitList);
      setRelatedOptions(listRes.data.filter((n) => String(n.id) !== id));

      if (!isEditMode && depts.length > 0) {
        const userDept =
          depts.find((d) => d.id === user?.departmentId) ?? depts[0];
        const inst =
          depts.find((d) => d.id === userDept.parentId) ??
          depts.find((d) => d.type === 'INSTITUTE');
        setForm((prev) => ({
          ...prev,
          departmentId: prev.departmentId || String(userDept.id),
          instituteId: prev.instituteId || (inst ? String(inst.id) : ''),
        }));
      }
    };
    void loadReferenceData();
    return () => {
      active = false;
    };
  }, [id, isEditMode, user?.departmentId]);

  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    setError(null);

    notesheetsApi
      .getById(Number(id))
      .then((ns) => {
        if (!active) return;
        setEditingNotesheet(ns);
        setExistingAttachments(ns.attachments ?? []);
        setForm({
          instituteId: ns.instituteId ? String(ns.instituteId) : '',
          departmentId: String(ns.departmentId),
          targetUnitId: ns.targetUnitId ? String(ns.targetUnitId) : '',
          coInitiatorUserId: ns.coInitiatorUserId
            ? String(ns.coInitiatorUserId)
            : '',
          routingMode: ns.routingMode ?? 'STANDARD',
          notesheetType: ns.notesheetType,
          subject: ns.subject,
          priority: ns.priority,
          visibility: ns.visibility,
          requiredByDate: ns.requiredByDate?.slice(0, 10) ?? '',
          workflowDueDate: ns.workflowDueDate?.slice(0, 10) ?? '',
          referenceNo: ns.referenceNo ?? '',
          relatedNotesheetId: ns.relatedNotesheetId
            ? String(ns.relatedNotesheetId)
            : '',
          description: ns.description,
          detailedJustification: ns.detailedJustification,
          requestedAction: ns.requestedAction ?? '',
          routingNotes: ns.routingNotes ?? '',
          attachmentUrl: ns.attachmentUrl ?? '',
          attachmentTitle: ns.attachmentTitle ?? '',
          hasFinancialExpenditure: ns.hasFinancialExpenditure,
          requestedAmount: ns.requestedAmount ?? '',
          items: ns.items ?? [],
          budgetHead: ns.budgetHead ?? '',
          expenseCategory: ns.expenseCategory ?? '',
          expensePurpose: ns.expensePurpose ?? '',
          payeeName: ns.payeeName ?? '',
          budgetStatus: ns.budgetStatus,
          includeFundTransfer: hasFundTransferValues(ns.fundTransferDetails),
          fundTransferDetails: ns.fundTransferDetails ?? {},
        });
        if (
          ns.visibility !== 'NORMAL' ||
          Boolean(ns.requiredByDate) ||
          Boolean(ns.workflowDueDate) ||
          Boolean(ns.referenceNo) ||
          Boolean(ns.relatedNotesheetId)
        ) {
          setShowOptionalRouting(true);
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : 'Failed to load notesheet',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id]);

  const institutes = useMemo(
    () => departments.filter((d) => d.type === 'INSTITUTE'),
    [departments],
  );

  const selectedInstitute = useMemo(
    () => departments.find((d) => String(d.id) === form.instituteId) ?? null,
    [departments, form.instituteId],
  );
  const selectedDepartment = useMemo(
    () => departments.find((d) => String(d.id) === form.departmentId) ?? null,
    [departments, form.departmentId],
  );
  const selectedTargetUnit = useMemo(
    () => departments.find((d) => String(d.id) === form.targetUnitId) ?? null,
    [departments, form.targetUnitId],
  );
  const canUseDirectToRegistrar = useMemo(() => {
    if (!selectedTargetUnit) return false;
    const isCrossUnitOrCommittee =
      String(selectedTargetUnit.id) !== form.departmentId ||
      Boolean(selectedTargetUnit.allowDirectRegistrar);
    if (!isCrossUnitOrCommittee) return false;
    return Boolean(
      user?.role === 'ADMIN' ||
        user?.canRouteDirectRegistrar ||
        selectedTargetUnit.allowDirectRegistrar,
    );
  }, [
    form.departmentId,
    selectedTargetUnit,
    user?.canRouteDirectRegistrar,
    user?.role,
  ]);

  const activeTemplate = useMemo(
    () => getNotesheetTemplateConfig(form.notesheetType),
    [form.notesheetType],
  );

  const notesheetTypeOptions = useMemo(
    () =>
      getNotesheetTypeOptions(
        isEditMode ? editingNotesheet?.notesheetType : null,
      ),
    [isEditMode, editingNotesheet?.notesheetType],
  );

  const handleNotesheetTypeChange = (nextType: NotesheetType) => {
    const nextTemplate = getNotesheetTemplateConfig(nextType);
    setForm((prev) => {
      const hasUserFinancialEdits =
        prev.items.some(
          (i) =>
            Boolean(i.itemDescription?.trim()) ||
            Boolean(i.expertName?.trim()) ||
            Number(i.unitRate ?? 0) > 0 ||
            Number(i.honorariumAmount ?? 0) > 0 ||
            Number(i.travelDistanceKm ?? 0) > 0,
        ) || hasFundTransferValues(prev.fundTransferDetails);

      if (isEditMode || hasUserFinancialEdits) {
        return { ...prev, notesheetType: nextType };
      }

      const defaultItems: NotesheetItem[] = nextTemplate.defaultFinancialRequired
        ? nextType === 'REMUNERATION_TA'
          ? [
              {
                srNo: 1,
                itemType: 'EXPERT_TA',
                itemDescription: '',
                qty: 1,
                unitLabel: 'Expert',
                unitRate: 0,
                expertName: '',
                expertDetails: '',
                honorariumAmount: 0,
                travelDistanceKm: 0,
                taRatePerKm: 10,
              },
            ]
          : [
              {
                srNo: 1,
                itemType: 'GENERAL',
                itemDescription: '',
                qty: 1,
                unitLabel: 'Set',
                unitRate: 0,
              },
            ]
        : [];

      return {
        ...prev,
        notesheetType: nextType,
        hasFinancialExpenditure: nextTemplate.defaultFinancialRequired,
        includeFundTransfer: nextTemplate.defaultIncludeFundTransfer,
        items: defaultItems,
      };
    });
    setFieldErrors((f) => ({ ...f, items: undefined, fundTransfer: undefined }));
  };

  const outwardBadgeText = editingNotesheet?.outwardNumber
    ? editingNotesheet.outwardNumber
    : buildPreviewOutwardNumber(
        selectedInstitute?.code ?? selectedDepartment?.code,
      );

  const collectValidation = (mode: 'draft' | 'submit'): FieldErrors => {
    const errs: FieldErrors = {};
    if (mode === 'submit' && !form.departmentId) {
      errs.departmentId = 'Department / Office is required.';
    }
    if (!form.subject.trim()) {
      errs.subject = 'Subject / Title is required.';
    }
    if (!form.description.trim()) {
      errs.description = 'Proposal / Request Description is required.';
    }
    if (!form.detailedJustification.trim()) {
      errs.detailedJustification =
        'Detailed Note & Justification is required.';
    }

    if (form.attachmentUrl.trim() && !toSafeHttpsUrl(form.attachmentUrl)) {
      errs.attachmentUrl =
        'Attachment URL must be a valid https:// link (e.g. https://drive.google.com/...).';
    }

    const financialValidation = validateNotesheetFinancials({
      hasFinancialExpenditure: form.hasFinancialExpenditure,
      items: form.items,
      directRequestedAmount: form.requestedAmount,
      includeFundTransfer: form.includeFundTransfer,
      fundTransferDetails: form.fundTransferDetails,
    });

    if (mode === 'submit' && financialValidation.itemsError) {
      errs.items = financialValidation.itemsError;
    }
    if (financialValidation.fundTransferError) {
      errs.fundTransfer = financialValidation.fundTransferError;
    }
    return errs;
  };

  const validationErrorList = useMemo(
    () => Object.values(collectValidation('submit')).filter(Boolean) as string[],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [form],
  );

  const syncQueuedAttachments = async (notesheetId: number) => {
    if (pendingFiles.length > 0) {
      const grouped = new Map<string, PendingLocalFile[]>();
      for (const item of pendingFiles) {
        const list = grouped.get(item.category) ?? [];
        list.push(item);
        grouped.set(item.category, list);
      }
      for (const [category, group] of grouped.entries()) {
        try {
          await notesheetsApi.uploadFiles(
            notesheetId,
            group.map((g) => g.file),
            {
              category: category as PendingLocalFile['category'],
              title: group.length === 1 ? group[0].title : undefined,
            },
          );
          const doneIds = new Set(group.map((g) => g.tempId));
          setPendingFiles((prev) => prev.filter((f) => !doneIds.has(f.tempId)));
        } catch (err) {
          const names = group.map((g) => g.file.name).join(', ');
          const msg = err instanceof Error ? err.message : 'Upload failed';
          throw new Error(
            `Notesheet saved, but uploading "${names}" failed: ${msg}`,
          );
        }
      }
    }

    for (const link of pendingLinks) {
      try {
        await notesheetsApi.addLinkAttachment(notesheetId, {
          title: link.title,
          category: link.category,
          fileUrl: link.fileUrl,
        });
        setPendingLinks((prev) => prev.filter((l) => l.tempId !== link.tempId));
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Link save failed';
        throw new Error(
          `Notesheet saved, but adding link "${link.title}" failed: ${msg}`,
        );
      }
    }
  };

  const buildPayload = (submitImmediately: boolean) => {
    const computedTotal = computeItemsTotal(form.items);
    const directNumeric = Number(form.requestedAmount || 0);
    const resolvedRequestedAmount =
      form.items.length > 0
        ? computedTotal
        : Number.isFinite(directNumeric) && directNumeric > 0
          ? directNumeric
          : 0;
    const normalizedFundTransfer =
      form.hasFinancialExpenditure && form.includeFundTransfer
        ? normalizeFundTransferPayload(form.fundTransferDetails)
        : null;
    return {
      instituteId: form.instituteId ? Number(form.instituteId) : null,
      departmentId: form.departmentId ? Number(form.departmentId) : undefined,
      targetUnitId: form.targetUnitId ? Number(form.targetUnitId) : null,
      coInitiatorUserId: form.coInitiatorUserId
        ? Number(form.coInitiatorUserId)
        : null,
      routingMode:
        canUseDirectToRegistrar && form.targetUnitId
          ? form.routingMode
          : 'STANDARD',
      notesheetType: form.notesheetType,
      subject: form.subject.trim(),
      priority: form.priority,
      visibility: form.visibility,
      requiredByDate: form.requiredByDate || null,
      workflowDueDate: form.workflowDueDate || null,
      referenceNo: form.referenceNo.trim() || null,
      relatedNotesheetId: form.relatedNotesheetId
        ? Number(form.relatedNotesheetId)
        : null,
      description: form.description.trim(),
      detailedJustification: form.detailedJustification.trim(),
      requestedAction: form.requestedAction.trim() || null,
      routingNotes: form.routingNotes.trim() || null,
      attachmentUrl: form.attachmentUrl.trim() || null,
      attachmentTitle: form.attachmentUrl.trim()
        ? form.attachmentTitle.trim() || null
        : null,
      hasFinancialExpenditure: form.hasFinancialExpenditure,
      requestedAmount: form.hasFinancialExpenditure
        ? resolvedRequestedAmount
        : null,
      budgetHead: form.hasFinancialExpenditure
        ? form.budgetHead.trim() || null
        : null,
      expenseCategory: form.hasFinancialExpenditure
        ? form.expenseCategory.trim() || null
        : null,
      expensePurpose: form.hasFinancialExpenditure
        ? form.expensePurpose.trim() || null
        : null,
      payeeName: form.hasFinancialExpenditure
        ? form.payeeName.trim() || null
        : null,
      budgetStatus: form.hasFinancialExpenditure
        ? form.budgetStatus
        : ('NOT_APPLICABLE' as const),
      fundTransferDetails: normalizedFundTransfer,
      items: form.hasFinancialExpenditure ? toItemPayloads(form.items) : [],
      submitImmediately,
    };
  };

  const handlePersist = async (mode: 'draft' | 'submit') => {
    setError(null);
    const errs = collectValidation(mode);
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      setError('Please fix the highlighted required fields before continuing.');
      return;
    }

    if (mode === 'draft') setSaving(true);
    else setSubmitting(true);

    try {
      let targetId: number;
      const isReturnedRevision =
        isEditMode &&
        editingNotesheet &&
        (editingNotesheet.status === 'CHANGES_REQUESTED' ||
          editingNotesheet.status === 'REJECTED');

      if (!isEditMode) {
        const created = await notesheetsApi.create(
          buildPayload(mode === 'submit'),
        );
        targetId = created.id;
      } else {
        targetId = Number(id);
        await notesheetsApi.update(targetId, buildPayload(false));
        if (mode === 'submit') {
          if (isReturnedRevision) {
            await notesheetsApi.performAction(targetId, {
              action: 'RESUBMIT',
              remarks: 'Resubmitted after revision',
            });
          } else {
            await notesheetsApi.submitDraft(targetId);
          }
        }
      }

      await syncQueuedAttachments(targetId);
      setPreviewOpen(false);
      navigate(`/notesheets/${targetId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save notesheet');
    } finally {
      setSaving(false);
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setError(null);
    setFieldErrors({});
    setForm(createInitialState(user?.departmentId));
    setPendingFiles([]);
    setPendingLinks([]);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-16 text-xs text-slate-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-blue-600" />
        Loading notesheet editor...
      </div>
    );
  }

  const isReturnedMode =
    editingNotesheet?.status === 'CHANGES_REQUESTED' ||
    editingNotesheet?.status === 'REJECTED';

  return (
    <div className="space-y-4 pb-6">
      {/* Compact Header & Official Outward Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
            <FileText className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-sm font-bold text-slate-900">
              {isEditMode
                ? `Edit Official Notesheet (v${editingNotesheet?.version ?? 1})`
                : 'Create New Official Notesheet'}
            </h1>
            <p className="text-[11px] text-slate-500">
              Outward number is assigned per Institute on official submission.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isEditMode && editingNotesheet && (
            <Badge tone="indigo" size="xs">
              v{editingNotesheet.version}
            </Badge>
          )}
          <div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 font-mono text-[11.5px] font-bold text-blue-700">
            {outwardBadgeText}
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}

      {/* Section 1: Header & Routing Metadata */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
          <h2 className="text-xs font-bold tracking-wide text-slate-900 uppercase">
            1. Header &amp; Core Details
          </h2>
          <button
            type="button"
            onClick={() => setShowOptionalRouting((v) => !v)}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
          >
            {showOptionalRouting ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" />
                Hide Scheduling &amp; Memo Ref
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" />
                + Scheduling, Visibility &amp; Memo Ref
              </>
            )}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div>
            <label className={LABEL_CLASS}>
              <span className="inline-flex items-center gap-1">
                <Building2 className="h-3 w-3 text-blue-600" />
                Institute <span className="text-rose-500">*</span>
              </span>
            </label>
            <select
              value={form.instituteId}
              onChange={(e) =>
                setForm((p) => ({ ...p, instituteId: e.target.value }))
              }
              className={INPUT_CLASS}
            >
              <option value="">Select Institute</option>
              {(institutes.length > 0 ? institutes : departments).map((d) => (
                <option key={d.id} value={d.id}>
                  [{d.code}] {d.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={LABEL_CLASS}>
              Department / Office <span className="text-rose-500">*</span>
            </label>
            <select
              disabled={isDepartmentLocked}
              value={form.departmentId}
              onChange={(e) => {
                setForm((p) => ({ ...p, departmentId: e.target.value }));
                setFieldErrors((f) => ({ ...f, departmentId: undefined }));
              }}
              className={`${INPUT_CLASS} disabled:bg-slate-100 disabled:text-slate-600`}
            >
              <option value="">Select Department / Office</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  [{d.code}] {d.name}
                </option>
              ))}
            </select>
            {fieldErrors.departmentId && (
              <p className="mt-1 text-[11px] text-rose-600">
                {fieldErrors.departmentId}
              </p>
            )}
          </div>

          <div>
            <label className={LABEL_CLASS}>
              Notesheet Type <span className="text-rose-500">*</span>
            </label>
            <select
              value={form.notesheetType}
              onChange={(e) =>
                handleNotesheetTypeChange(e.target.value as NotesheetType)
              }
              className={INPUT_CLASS}
            >
              {notesheetTypeOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <p className="mt-1 text-[10.5px] text-slate-500">
              {activeTemplate.description}
            </p>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="md:col-span-9">
            <label className={LABEL_CLASS}>
              Subject / Title <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={form.subject}
              onChange={(e) => {
                setForm((p) => ({ ...p, subject: e.target.value }));
                setFieldErrors((f) => ({ ...f, subject: undefined }));
              }}
              placeholder="Enter clear, concise subject of the proposal..."
              className={`${INPUT_CLASS} ${
                fieldErrors.subject ? 'border-rose-400' : ''
              }`}
            />
            {fieldErrors.subject && (
              <p className="mt-1 text-[11px] text-rose-600">
                {fieldErrors.subject}
              </p>
            )}
          </div>

          <div className="md:col-span-3">
            <label className={LABEL_CLASS}>Priority</label>
            <select
              value={form.priority}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  priority: e.target.value as NotesheetPriority,
                }))
              }
              className={INPUT_CLASS}
            >
              {PRIORITY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {showOptionalRouting && (
          <div className="mt-3 grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label className={LABEL_CLASS}>Visibility</label>
              <select
                value={form.visibility}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    visibility: e.target.value as NotesheetVisibility,
                  }))
                }
                className={INPUT_CLASS}
              >
                {VISIBILITY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={LABEL_CLASS}>Required By Date</label>
              <input
                type="date"
                value={form.requiredByDate}
                onChange={(e) =>
                  setForm((p) => ({ ...p, requiredByDate: e.target.value }))
                }
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className={LABEL_CLASS}>Workflow Due Date</label>
              <input
                type="date"
                value={form.workflowDueDate}
                onChange={(e) =>
                  setForm((p) => ({ ...p, workflowDueDate: e.target.value }))
                }
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className={LABEL_CLASS}>Memo / Reference No.</label>
              <input
                type="text"
                value={form.referenceNo}
                onChange={(e) =>
                  setForm((p) => ({ ...p, referenceNo: e.target.value }))
                }
                placeholder="e.g. SSIU/MEMO/2026/042"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className={LABEL_CLASS}>Related Notesheet</label>
              <select
                value={form.relatedNotesheetId}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    relatedNotesheetId: e.target.value,
                  }))
                }
                className={INPUT_CLASS}
              >
                <option value="">None (Independent)</option>
                {relatedOptions.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.outwardNumber ?? `Draft #${item.id}`} — {item.subject}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* Cross-Department / Committee / Joint Initiation & Routing */}
        <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[11.5px] font-bold text-slate-800">
                Cross-Department / Committee / Joint Initiation (Optional)
              </p>
              <p className="text-[10.5px] text-slate-500">
                Select another target unit or committee and an optional
                co-initiator when proposing joint or cross-unit notesheets.
              </p>
            </div>
            {form.targetUnitId && form.routingMode === 'DIRECT_TO_REGISTRAR' && (
              <Badge tone="amber" size="xs" rounded="md">
                Direct to Registrar Office
              </Badge>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div>
              <label className={LABEL_CLASS}>
                Target / Committee / Other Unit (Optional)
              </label>
              <select
                value={form.targetUnitId}
                onChange={(e) => {
                  const nextTarget = e.target.value;
                  const nextUnit =
                    departments.find((d) => String(d.id) === nextTarget) ?? null;
                  const nextAllowed = Boolean(
                    nextUnit &&
                      (String(nextUnit.id) !== form.departmentId ||
                        nextUnit.allowDirectRegistrar) &&
                      (user?.role === 'ADMIN' ||
                        user?.canRouteDirectRegistrar ||
                        nextUnit.allowDirectRegistrar),
                  );
                  setForm((p) => ({
                    ...p,
                    targetUnitId: nextTarget,
                    routingMode: nextAllowed ? p.routingMode : 'STANDARD',
                  }));
                }}
                className={INPUT_CLASS}
              >
                <option value="">None — Single Department Proposal</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    [{d.type}] {d.code} — {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={LABEL_CLASS}>
                Co-Initiator / Joint Proposer (Optional)
              </label>
              <select
                value={form.coInitiatorUserId}
                onChange={(e) =>
                  setForm((p) => ({ ...p, coInitiatorUserId: e.target.value }))
                }
                className={INPUT_CLASS}
              >
                <option value="">None (Solo Initiator)</option>
                {coInitiators.map((ci) => (
                  <option key={ci.id} value={ci.id}>
                    {ci.fullName} ({ci.roleCode ?? 'STAFF'}
                    {ci.departmentCode ? ` · ${ci.departmentCode}` : ''})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {form.targetUnitId && (
            <div className="mt-2.5 border-t border-slate-200/80 pt-2.5">
              <label className={LABEL_CLASS}>Approval Routing Option</label>
              {canUseDirectToRegistrar ? (
                <>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <label
                      className={`flex cursor-pointer items-start gap-2 rounded-md border px-3 py-2 text-xs transition ${
                        form.routingMode === 'STANDARD'
                          ? 'border-blue-300 bg-blue-50/70 text-slate-900'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name="routingMode"
                        value="STANDARD"
                        checked={form.routingMode === 'STANDARD'}
                        onChange={() =>
                          setForm((p) => ({ ...p, routingMode: 'STANDARD' }))
                        }
                        className="mt-0.5 accent-blue-600"
                      />
                      <div>
                        <span className="block font-semibold">
                          Standard Approval Flow
                        </span>
                        <span className="block text-[10.5px] text-slate-500">
                          Routes via home HOD &rarr; HOI &rarr; Registrar Office
                          &rarr; Vice President.
                        </span>
                      </div>
                    </label>

                    <label
                      className={`flex cursor-pointer items-start gap-2 rounded-md border px-3 py-2 text-xs transition ${
                        form.routingMode === 'DIRECT_TO_REGISTRAR'
                          ? 'border-amber-300 bg-amber-50/80 text-slate-900'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name="routingMode"
                        value="DIRECT_TO_REGISTRAR"
                        checked={form.routingMode === 'DIRECT_TO_REGISTRAR'}
                        onChange={() =>
                          setForm((p) => ({
                            ...p,
                            routingMode: 'DIRECT_TO_REGISTRAR',
                          }))
                        }
                        className="mt-0.5 accent-amber-600"
                      />
                      <div>
                        <span className="block font-semibold">
                          Direct to Registrar Office (Skip Home Department
                          Approval)
                        </span>
                        <span className="block text-[10.5px] text-slate-500">
                          Bypasses home HOD / HOI stages and routes straight to
                          Registrar Office for inward &amp; VP sanction.
                        </span>
                      </div>
                    </label>
                  </div>
                  {form.routingMode === 'DIRECT_TO_REGISTRAR' && (
                    <div className="mt-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-900">
                      Notice: Home HOD / HOI approval steps will be bypassed and
                      this direct routing will be permanently recorded in audit
                      history. Registrar Office retains the option to send it
                      back to the Department Chain (HOD/HOI) if required.
                    </div>
                  )}
                </>
              ) : (
                <div className="rounded-md border border-slate-200 bg-white px-3 py-2 text-[11px] text-slate-600">
                  <strong className="font-semibold text-slate-800">
                    Standard Approval Flow (Locked):
                  </strong>{' '}
                  Home HOD &rarr; HOI &rarr; Registrar Office &rarr; Vice
                  President. (Direct-to-Registrar routing requires Admin
                  permission on your account or an authorized Committee / Central
                  Unit.)
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Section 2: Proposal & Sanction Details */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <h2 className="mb-3 border-b border-slate-100 pb-2 text-xs font-bold tracking-wide text-slate-900 uppercase">
          2. Proposal &amp; Justification
        </h2>

        <div className="space-y-3">
          <div>
            <label className={LABEL_CLASS}>
              Proposal / Request Description{' '}
              <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => {
                setForm((p) => ({ ...p, description: e.target.value }));
                setFieldErrors((f) => ({ ...f, description: undefined }));
              }}
              placeholder="State the core proposal clearly and concisely..."
              className={`${INPUT_CLASS} ${
                fieldErrors.description ? 'border-rose-400' : ''
              }`}
            />
            {fieldErrors.description && (
              <p className="mt-1 text-[11px] text-rose-600">
                {fieldErrors.description}
              </p>
            )}
          </div>

          <div>
            <label className={LABEL_CLASS}>
              Detailed Note &amp; Justification{' '}
              <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={3}
              value={form.detailedJustification}
              onChange={(e) => {
                setForm((p) => ({
                  ...p,
                  detailedJustification: e.target.value,
                }));
                setFieldErrors((f) => ({
                  ...f,
                  detailedJustification: undefined,
                }));
              }}
              placeholder="Provide comprehensive background, regulatory context, benefits, academic justification, and quotes..."
              className={`${INPUT_CLASS} ${
                fieldErrors.detailedJustification ? 'border-rose-400' : ''
              }`}
            />
            {fieldErrors.detailedJustification && (
              <p className="mt-1 text-[11px] text-rose-600">
                {fieldErrors.detailedJustification}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div>
              <label className={LABEL_CLASS}>
                Requested Action / Sanction Sought
              </label>
              <input
                type="text"
                value={form.requestedAction}
                onChange={(e) =>
                  setForm((p) => ({ ...p, requestedAction: e.target.value }))
                }
                placeholder="e.g. Administrative Approval, Budgetary Sanction, PO Release..."
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className={LABEL_CLASS}>
                Additional Remarks / Routing Notes
              </label>
              <input
                type="text"
                value={form.routingNotes}
                onChange={(e) =>
                  setForm((p) => ({ ...p, routingNotes: e.target.value }))
                }
                placeholder="Special instructions, deadline remarks, or routing notes..."
                className={INPUT_CLASS}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: Financial Expenditure Requirement */}
      <FinancialExpenditureSection
        hasFinancialExpenditure={form.hasFinancialExpenditure}
        onToggleFinancial={(enabled) => {
          setForm((p) => ({ ...p, hasFinancialExpenditure: enabled }));
          setFieldErrors((f) => ({
            ...f,
            items: undefined,
            fundTransfer: undefined,
          }));
        }}
        items={form.items}
        onChangeItems={(items) => {
          setForm((p) => ({ ...p, items }));
          setFieldErrors((f) => ({ ...f, items: undefined }));
        }}
        requestedAmount={form.requestedAmount}
        onChangeRequestedAmount={(requestedAmount) => {
          setForm((p) => ({ ...p, requestedAmount }));
          setFieldErrors((f) => ({ ...f, items: undefined }));
        }}
        budgetHead={form.budgetHead}
        onChangeBudgetHead={(budgetHead) =>
          setForm((p) => ({ ...p, budgetHead }))
        }
        expenseCategory={form.expenseCategory}
        onChangeExpenseCategory={(expenseCategory) =>
          setForm((p) => ({ ...p, expenseCategory }))
        }
        expensePurpose={form.expensePurpose}
        onChangeExpensePurpose={(expensePurpose) =>
          setForm((p) => ({ ...p, expensePurpose }))
        }
        payeeName={form.payeeName}
        onChangePayeeName={(payeeName) =>
          setForm((p) => ({ ...p, payeeName }))
        }
        budgetStatus={form.budgetStatus}
        onChangeBudgetStatus={(budgetStatus) =>
          setForm((p) => ({ ...p, budgetStatus }))
        }
        includeFundTransfer={form.includeFundTransfer}
        onToggleFundTransfer={(includeFundTransfer) => {
          setForm((p) => ({ ...p, includeFundTransfer }));
          setFieldErrors((f) => ({ ...f, fundTransfer: undefined }));
        }}
        fundTransferDetails={form.fundTransferDetails}
        onChangeFundTransferDetails={(patch) => {
          setForm((p) => ({
            ...p,
            fundTransferDetails: { ...p.fundTransferDetails, ...patch },
          }));
          setFieldErrors((f) => ({ ...f, fundTransfer: undefined }));
        }}
        allowGeneralItems={activeTemplate.features.generalItems}
        allowRemunerationTaRows={activeTemplate.features.remunerationTaRows}
        allowFundTransferDetails={activeTemplate.features.fundTransferDetails}
        itemError={fieldErrors.items}
        fundTransferError={fieldErrors.fundTransfer}
      />

      {/* Section 4: Dynamic Attachments */}
      <AttachmentsSection
        existingAttachments={existingAttachments}
        pendingFiles={pendingFiles}
        pendingLinks={pendingLinks}
        recommendedEnclosures={activeTemplate.recommendedEnclosures}
        allowEnclosures={activeTemplate.features.enclosures}
        attachmentUrl={form.attachmentUrl}
        attachmentTitle={form.attachmentTitle}
        onChangeAttachmentUrl={(attachmentUrl) => {
          setForm((p) => ({ ...p, attachmentUrl }));
          setFieldErrors((f) => ({ ...f, attachmentUrl: undefined }));
        }}
        onChangeAttachmentTitle={(attachmentTitle) =>
          setForm((p) => ({ ...p, attachmentTitle }))
        }
        attachmentUrlError={fieldErrors.attachmentUrl}
        onAddPendingFiles={(files) =>
          setPendingFiles((prev) => [...prev, ...files])
        }
        onRemovePendingFile={(tempId) =>
          setPendingFiles((prev) => prev.filter((f) => f.tempId !== tempId))
        }
        onAddPendingLink={(link) =>
          setPendingLinks((prev) => [...prev, link])
        }
        onRemovePendingLink={(tempId) =>
          setPendingLinks((prev) => prev.filter((l) => l.tempId !== tempId))
        }
        onDeleteExistingAttachment={
          isEditMode
            ? async (attachmentId) => {
                await notesheetsApi.removeAttachment(Number(id), attachmentId);
                setExistingAttachments((prev) =>
                  prev.filter((a) => a.id !== attachmentId),
                );
              }
            : undefined
        }
      />

      {/* Sticky Bottom Action Bar */}
      <div className="sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-300 bg-white/95 px-4 py-2.5 shadow-md backdrop-blur-xs">
        <button
          type="button"
          onClick={handleReset}
          disabled={saving || submitting}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset Form
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {!isReturnedMode && (
            <button
              type="button"
              onClick={() => handlePersist('draft')}
              disabled={saving || submitting}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-100 px-3.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-200 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Saving...' : 'Save Draft'}
            </button>
          )}

          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
          >
            <Eye className="h-3.5 w-3.5" />
            Preview &amp; Validate
          </button>

          <button
            type="button"
            onClick={() => handlePersist('submit')}
            disabled={saving || submitting}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-blue-700 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            {submitting
              ? 'Submitting...'
              : isReturnedMode
                ? `Save & Resubmit (v${(editingNotesheet?.version ?? 1) + 1})`
                : 'Submit Official Notesheet'}
          </button>
        </div>
      </div>

      <NotesheetPreviewModal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        validationErrors={validationErrorList}
        previewOutwardNumber={outwardBadgeText}
        instituteName={selectedInstitute?.name ?? 'University Institute'}
        departmentName={selectedDepartment?.name ?? 'Department'}
        notesheetType={form.notesheetType}
        subject={form.subject}
        priority={form.priority}
        visibility={form.visibility}
        description={form.description}
        detailedJustification={form.detailedJustification}
        requestedAction={form.requestedAction}
        hasFinancialExpenditure={form.hasFinancialExpenditure}
        items={form.items}
        includeFundTransfer={form.includeFundTransfer}
        fundTransferDetails={form.fundTransferDetails}
        budgetHead={form.budgetHead}
        expenseCategory={form.expenseCategory}
        attachmentCount={
          existingAttachments.length +
          pendingFiles.length +
          pendingLinks.length +
          (form.attachmentUrl.trim() ? 1 : 0)
        }
        attachmentUrl={form.attachmentUrl.trim() || null}
        attachmentTitle={form.attachmentTitle.trim() || null}
        onSubmitOfficial={() => handlePersist('submit')}
        submitting={submitting}
      />
    </div>
  );
}
