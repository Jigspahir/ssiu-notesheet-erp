import { FALLBACK_DEPARTMENTS } from '../../../constants/notesheet.constants';
import {
  apiRequest,
  buildApiUrl,
  getStoredToken,
  notifyUnauthorizedSession,
} from '../../../services/api-client';
import {
  cachedFetch,
  invalidateQueryCache,
} from '../../../utils/query-cache';
import { getActiveTenantSlug } from '../../../utils/tenant';
import type {
  AttachmentCategory,
  BudgetStatus,
  CoInitiatorOption,
  DepartmentOption,
  FundTransferDetails,
  Notesheet,
  NotesheetAttachment,
  NotesheetItem,
  NotesheetItemType,
  NotesheetPriority,
  NotesheetRoutingMode,
  NotesheetStatus,
  NotesheetType,
  NotesheetVerificationSummary,
  NotesheetVisibility,
  PaginatedResponse,
  RoleCode,
  WorkflowAction,
} from '../../../types/notesheet.types';

export interface ListNotesheetsParams {
  status?: NotesheetStatus;
  notesheetType?: NotesheetType;
  priority?: NotesheetPriority;
  instituteId?: number;
  departmentId?: number;
  inboxOnly?: boolean;
  scope?: 'active' | 'prior';
  search?: string;
  page?: number;
  limit?: number;
}

export interface UpsertNotesheetPayload {
  instituteId?: number | null;
  departmentId?: number;
  targetUnitId?: number | null;
  coInitiatorUserId?: number | null;
  routingMode?: NotesheetRoutingMode;
  notesheetType: NotesheetType;
  subject: string;
  priority: NotesheetPriority;
  visibility: NotesheetVisibility;
  requiredByDate?: string | null;
  workflowDueDate?: string | null;
  referenceNo?: string | null;
  relatedNotesheetId?: number | null;
  description: string;
  detailedJustification: string;
  requestedAction?: string | null;
  routingNotes?: string | null;
  attachmentUrl?: string | null;
  attachmentTitle?: string | null;
  hasFinancialExpenditure: boolean;
  requestedAmount?: number | null;
  budgetHead?: string | null;
  expenseCategory?: string | null;
  expensePurpose?: string | null;
  payeeName?: string | null;
  budgetStatus?: BudgetStatus;
  fundTransferDetails?: FundTransferDetails | null;
  items?: Array<{
    srNo: number;
    itemType?: NotesheetItemType;
    itemDescription?: string;
    qty?: number;
    unitLabel?: string;
    unitRate?: number;
    expertName?: string;
    expertDetails?: string;
    honorariumAmount?: number;
    travelDistanceKm?: number;
    taRatePerKm?: number;
  }>;
  submitImmediately?: boolean;
}

export interface ApproverRevisionPayload {
  subject?: string;
  description?: string;
  detailedJustification?: string;
  requestedAction?: string | null;
  routingNotes?: string | null;
  attachmentUrl?: string | null;
  attachmentTitle?: string | null;
  hasFinancialExpenditure?: boolean;
  requestedAmount?: number | null;
  budgetHead?: string | null;
  expenseCategory?: string | null;
  expensePurpose?: string | null;
  payeeName?: string | null;
  budgetStatus?: BudgetStatus;
  fundTransferDetails?: FundTransferDetails | null;
  items?: UpsertNotesheetPayload['items'];
}

export interface RecordPaymentPayload {
  paymentReference: string;
  remarks?: string;
}

export interface WorkflowActionPayload {
  action: WorkflowAction;
  targetRole?: RoleCode;
  roInwardNumber?: string;
  autoGenerateInward?: boolean;
  remarks?: string;
  sanctionedAmount?: number;
  revisions?: ApproverRevisionPayload;
}

export interface NotesheetDashboardSummary {
  pendingCount: number;
  pendingAmount: number;
  pendingItems: Notesheet[];
  inApprovalCount: number;
  inApprovalAmount: number;
  sanctionedCount: number;
  sanctionedAmount: number;
  draftsCount: number;
  draftsAmount: number;
  allTotal: number;
  totalAmount: number;
  recentItems: Notesheet[];
  statusBreakdown: Array<{
    key: string;
    count: number;
    amount: number;
  }>;
  stageBreakdown: Array<{
    key: string;
    count: number;
    amount: number;
  }>;
}

export interface CreateLinkAttachmentPayload {
  title: string;
  category: AttachmentCategory;
  fileUrl: string;
}

export const notesheetsApi = {
  getDashboardSummary(): Promise<NotesheetDashboardSummary> {
    return cachedFetch('notesheets:dashboard-summary', 15_000, () =>
      apiRequest<NotesheetDashboardSummary>('/notesheets/dashboard-summary'),
    );
  },

  list(params: ListNotesheetsParams = {}): Promise<PaginatedResponse<Notesheet>> {
    return apiRequest<PaginatedResponse<Notesheet>>('/notesheets', {
      query: { ...params },
    });
  },

  getById(id: number, scope?: 'active' | 'prior'): Promise<Notesheet> {
    return apiRequest<Notesheet>(`/notesheets/${id}`, {
      query: scope === 'prior' ? { scope: 'prior' } : undefined,
    });
  },

  async create(payload: UpsertNotesheetPayload): Promise<Notesheet> {
    const res = await apiRequest<Notesheet>('/notesheets', {
      method: 'POST',
      body: payload,
    });
    invalidateQueryCache('notesheets:dashboard-summary');
    return res;
  },

  async update(
    id: number,
    payload: Partial<UpsertNotesheetPayload>,
  ): Promise<Notesheet> {
    const res = await apiRequest<Notesheet>(`/notesheets/${id}`, {
      method: 'PATCH',
      body: payload,
    });
    invalidateQueryCache('notesheets:dashboard-summary');
    return res;
  },

  async submitDraft(id: number): Promise<Notesheet> {
    const res = await apiRequest<Notesheet>(`/notesheets/${id}/submit`, {
      method: 'POST',
    });
    invalidateQueryCache('notesheets:dashboard-summary');
    return res;
  },

  async performAction(
    id: number,
    payload: WorkflowActionPayload,
  ): Promise<Notesheet> {
    const res = await apiRequest<Notesheet>(`/notesheets/${id}/action`, {
      method: 'POST',
      body: payload,
    });
    invalidateQueryCache('notesheets:dashboard-summary');
    return res;
  },

  async recordRoInward(
    id: number,
    roInwardNumber?: string,
  ): Promise<Notesheet> {
    const res = await apiRequest<Notesheet>(`/notesheets/${id}/ro-inward`, {
      method: 'POST',
      body: roInwardNumber?.trim()
        ? { roInwardNumber: roInwardNumber.trim() }
        : {},
    });
    invalidateQueryCache('notesheets:dashboard-summary');
    return res;
  },

  async recordPayment(
    id: number,
    payload: RecordPaymentPayload,
  ): Promise<Notesheet> {
    const res = await apiRequest<Notesheet>(`/notesheets/${id}/payment`, {
      method: 'POST',
      body: payload,
    });
    invalidateQueryCache('notesheets:dashboard-summary');
    return res;
  },

  async softDelete(id: number): Promise<{ deleted: true; id: number }> {
    const res = await apiRequest<{ deleted: true; id: number }>(
      `/notesheets/${id}`,
      {
        method: 'DELETE',
      },
    );
    invalidateQueryCache('notesheets:dashboard-summary');
    return res;
  },

  uploadFiles(
    id: number,
    files: File[],
    meta: { category: AttachmentCategory; title?: string },
  ): Promise<NotesheetAttachment[]> {
    const formData = new FormData();
    files.forEach((file) => formData.append('files', file));
    formData.append('category', meta.category);
    if (meta.title) {
      formData.append('title', meta.title);
    }

    return apiRequest<NotesheetAttachment[]>(
      `/notesheets/${id}/attachments/upload`,
      {
        method: 'POST',
        body: formData,
      },
    );
  },

  addLinkAttachment(
    id: number,
    payload: CreateLinkAttachmentPayload,
  ): Promise<NotesheetAttachment> {
    return apiRequest<NotesheetAttachment>(
      `/notesheets/${id}/attachments/link`,
      {
        method: 'POST',
        body: payload,
      },
    );
  },

  removeAttachment(
    notesheetId: number,
    attachmentId: number,
  ): Promise<{ deleted: true; id: number }> {
    return apiRequest<{ deleted: true; id: number }>(
      `/notesheets/${notesheetId}/attachments/${attachmentId}`,
      { method: 'DELETE' },
    );
  },

  verifyByCode(code: string): Promise<NotesheetVerificationSummary> {
    return apiRequest<NotesheetVerificationSummary>('/notesheets/verify', {
      query: { code: code.trim() },
    });
  },

  async downloadPdf(
    id: number,
    filename: string,
    scope?: 'active' | 'prior',
  ): Promise<void> {
    const query = scope === 'prior' ? '?scope=prior' : '';
    await triggerAuthorizedDownload(
      `/notesheets/${id}/pdf${query}`,
      filename,
      false,
      'Failed to export PDF',
    );
  },

  async downloadCombinedPdf(
    id: number,
    filename: string,
    scope?: 'active' | 'prior',
  ): Promise<void> {
    const query = scope === 'prior' ? '?scope=prior' : '';
    await triggerAuthorizedDownload(
      `/notesheets/${id}/combined-pdf${query}`,
      filename,
      false,
      'Failed to export combined PDF',
    );
  },

  async downloadAttachment(
    notesheetId: number,
    attachmentId: number,
    filename: string,
    openInNewTab = true,
    scope?: 'active' | 'prior',
  ): Promise<void> {
    const query = scope === 'prior' ? '?scope=prior' : '';
    await triggerAuthorizedDownload(
      `/notesheets/${notesheetId}/attachments/${attachmentId}/download${query}`,
      filename,
      openInNewTab,
      'Failed to load enclosure file',
    );
  },

  listDepartments(): Promise<DepartmentOption[]> {
    return cachedFetch(
      'notesheets:departments',
      180_000,
      async () => {
        try {
          const result = await apiRequest<DepartmentOption[]>('/departments');
          if (Array.isArray(result) && result.length > 0) {
            return result;
          }
        } catch {
          // Fallback to seeded defaults when /departments endpoint is not exposed yet.
        }
        return [...FALLBACK_DEPARTMENTS];
      },
      { persistSession: true },
    );
  },

  listCoInitiators(): Promise<CoInitiatorOption[]> {
    return cachedFetch('notesheets:co-initiators', 60_000, async () => {
      try {
        const result = await apiRequest<CoInitiatorOption[]>(
          '/departments/co-initiators',
        );
        return Array.isArray(result) ? result : [];
      } catch {
        return [];
      }
    });
  },
};

async function triggerAuthorizedDownload(
  endpointPath: string,
  filename: string,
  openInNewTab: boolean,
  errorPrefix: string,
): Promise<void> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'X-Tenant-Slug': getActiveTenantSlug(),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const response = await fetch(buildApiUrl(endpointPath), {
    headers,
  });
  if (!response.ok) {
    if (response.status === 401) {
      notifyUnauthorizedSession(endpointPath);
    }
    throw new Error(`${errorPrefix} (status ${response.status})`);
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  if (openInNewTab) {
    const opened = window.open(url, '_blank', 'noopener,noreferrer');
    if (opened) {
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      return;
    }
  }
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function toItemPayloads(items: NotesheetItem[]) {
  return items.map((item, idx) => {
    if (item.itemType === 'EXPERT_TA') {
      const expertName = (item.expertName ?? item.itemDescription ?? '').trim();
      const expertDetails = item.expertDetails?.trim() || undefined;
      return {
        srNo: idx + 1,
        itemType: 'EXPERT_TA' as const,
        itemDescription:
          item.itemDescription.trim() ||
          `${expertName}${expertDetails ? ` — ${expertDetails}` : ''}`,
        expertName,
        expertDetails,
        honorariumAmount: Number(item.honorariumAmount) || 0,
        travelDistanceKm: Number(item.travelDistanceKm) || 0,
        taRatePerKm: Number(item.taRatePerKm) || 0,
      };
    }

    return {
      srNo: idx + 1,
      itemType: 'GENERAL' as const,
      itemDescription: item.itemDescription.trim(),
      qty: Number(item.qty) || 0,
      unitLabel: item.unitLabel?.trim() || undefined,
      unitRate: Number(item.unitRate) || 0,
    };
  });
}
