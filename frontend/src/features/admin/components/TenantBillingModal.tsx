import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Download,
  FileText,
  Loader2,
  Receipt,
  RefreshCw,
  Settings2,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Badge, Modal } from '../../../shared/components';
import type {
  BillingCycle,
  SaasInvoiceItem,
  SubscriptionPaymentStatus,
  SubscriptionPlan,
  SuperAdminTenantItem,
  TenantBillingResponse,
} from '../../../types/notesheet.types';
import { adminApi } from '../api/admin.api';

const INPUT_CLASS =
  'w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 focus:outline-none';

const PLAN_PRESET_QUOTAS: Record<SubscriptionPlan, number> = {
  TRIAL: 100,
  STARTER: 250,
  PRO: 500,
  ENTERPRISE: 1000,
};

function formatInr(amount: number): string {
  return `₹${Number(amount || 0).toLocaleString('en-IN', {
    maximumFractionDigits: 2,
  })}`;
}

function getPaymentBadgeTone(
  status: SubscriptionPaymentStatus,
): 'emerald' | 'blue' | 'amber' | 'rose' {
  switch (status) {
    case 'PAID':
      return 'emerald';
    case 'TRIAL':
      return 'blue';
    case 'DUE':
      return 'amber';
    case 'OVERDUE':
    default:
      return 'rose';
  }
}

interface TenantBillingModalProps {
  tenant: SuperAdminTenantItem | null;
  onClose: () => void;
  onTenantUpdated: (updated: SuperAdminTenantItem) => void;
}

export function TenantBillingModal({
  tenant,
  onClose,
  onTenantUpdated,
}: TenantBillingModalProps) {
  const [billingData, setBillingData] = useState<TenantBillingResponse | null>(
    null,
  );
  const [loadingBilling, setLoadingBilling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [activeMode, setActiveMode] = useState<'billing' | 'plan'>('billing');
  const [downloadingInvoiceId, setDownloadingInvoiceId] = useState<
    number | null
  >(null);
  const onTenantUpdatedRef = useRef(onTenantUpdated);
  onTenantUpdatedRef.current = onTenantUpdated;
  const activeRequestRef = useRef(0);
  const latestTenantRef = useRef<SuperAdminTenantItem | null>(tenant);
  latestTenantRef.current = tenant;

  const [paymentForm, setPaymentForm] = useState({
    amount: '',
    planName: 'PRO' as SubscriptionPlan,
    maxUsers: '500',
    billingCycle: 'ANNUAL' as BillingCycle,
    paymentStatus: 'PAID' as SubscriptionPaymentStatus,
    paymentMethod: 'NEFT / UPI',
    transactionReference: '',
    extendMonths: '12',
    periodStart: '',
    periodEnd: '',
    notes: '',
    reactivateIfSuspended: true,
  });
  const [recordingPayment, setRecordingPayment] = useState(false);

  const [planForm, setPlanForm] = useState({
    planName: 'TRIAL' as SubscriptionPlan,
    maxUsers: '100',
    billingCycle: 'ANNUAL' as BillingCycle,
    annualAmount: '0',
    subscriptionStartDate: '',
    subscriptionEndDate: '',
    paymentStatus: 'TRIAL' as SubscriptionPaymentStatus,
    autoSuspendOnExpiry: false,
  });
  const [savingPlan, setSavingPlan] = useState(false);

  const syncFormsFromTenant = useCallback((t: SuperAdminTenantItem) => {
    const today = new Date().toISOString().slice(0, 10);
    setPlanForm({
      planName: t.planName ?? 'TRIAL',
      maxUsers: String(t.maxUsers ?? 100),
      billingCycle: t.billingCycle ?? 'ANNUAL',
      annualAmount: String(t.annualAmount ?? 0),
      subscriptionStartDate: t.subscriptionStartDate ?? today,
      subscriptionEndDate: t.subscriptionEndDate ?? '',
      paymentStatus: t.paymentStatus ?? 'TRIAL',
      autoSuspendOnExpiry: Boolean(t.autoSuspendOnExpiry),
    });
    const resolvedPaidPlan: SubscriptionPlan =
      t.planName && t.planName !== 'TRIAL' ? t.planName : 'PRO';
    setPaymentForm((prev) => ({
      ...prev,
      amount: t.annualAmount > 0 ? String(t.annualAmount) : prev.amount || '0',
      planName: resolvedPaidPlan,
      maxUsers: String(
        t.planName === 'TRIAL'
          ? PLAN_PRESET_QUOTAS[resolvedPaidPlan]
          : t.maxUsers ?? PLAN_PRESET_QUOTAS[resolvedPaidPlan],
      ),
      billingCycle: t.billingCycle ?? 'ANNUAL',
      periodStart: t.subscriptionStartDate ?? today,
      periodEnd: '',
    }));
  }, []);

  const loadBilling = useCallback(
    async (tenantId: number) => {
      const reqId = activeRequestRef.current + 1;
      activeRequestRef.current = reqId;
      setLoadingBilling(true);
      setError(null);
      try {
        const res = await adminApi.getTenantBilling(tenantId);
        if (activeRequestRef.current !== reqId) return;
        setBillingData(res);
        syncFormsFromTenant(res.tenant);
        onTenantUpdatedRef.current(res.tenant);
      } catch (err) {
        if (activeRequestRef.current !== reqId) return;
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load tenant subscription & billing data',
        );
      } finally {
        if (activeRequestRef.current === reqId) {
          setLoadingBilling(false);
        }
      }
    },
    [syncFormsFromTenant],
  );

  const tenantId = tenant?.id ?? null;

  useEffect(() => {
    if (!tenantId) {
      activeRequestRef.current += 1;
      setBillingData(null);
      setLoadingBilling(false);
      setError(null);
      setNotice(null);
      return;
    }
    setActiveMode('billing');
    setNotice(null);
    if (latestTenantRef.current) {
      syncFormsFromTenant(latestTenantRef.current);
    }
    void loadBilling(tenantId);
  }, [tenantId, loadBilling, syncFormsFromTenant]);

  const currentTenant = billingData?.tenant ?? tenant;

  const handleRecordPayment = async (e: FormEvent) => {
    e.preventDefault();
    if (!currentTenant) return;
    setError(null);
    setNotice(null);

    const amountNum = Number(paymentForm.amount || 0);
    if (
      amountNum > 0 &&
      paymentForm.paymentStatus === 'PAID' &&
      paymentForm.planName === 'TRIAL'
    ) {
      setError(
        'Cannot record a PAID invoice on the TRIAL plan. Select STARTER, PRO, or ENTERPRISE.',
      );
      return;
    }

    const cleanRef = paymentForm.transactionReference.trim();
    if (
      paymentForm.paymentStatus === 'PAID' &&
      (!cleanRef || cleanRef === '0')
    ) {
      setError(
        'Please enter a UTR / Reference No. for PAID invoices, or click "Use DIRECT / CASH".',
      );
      return;
    }

    setRecordingPayment(true);
    try {
      const extendMonthsNum = Number(paymentForm.extendMonths || 0);
      const res = await adminApi.recordSaasPayment(currentTenant.id, {
        amount: Number(paymentForm.amount || 0),
        planName: paymentForm.planName,
        maxUsers: Number(paymentForm.maxUsers || 100),
        billingCycle: paymentForm.billingCycle,
        paymentStatus: paymentForm.paymentStatus,
        paymentMethod: paymentForm.paymentMethod.trim() || null,
        transactionReference: paymentForm.transactionReference.trim() || null,
        periodStart: paymentForm.periodStart || null,
        periodEnd: paymentForm.periodEnd || null,
        extendMonths:
          !paymentForm.periodEnd && extendMonthsNum > 0
            ? extendMonthsNum
            : undefined,
        notes: paymentForm.notes.trim() || null,
        reactivateIfSuspended: paymentForm.reactivateIfSuspended,
      });
      setBillingData((prev) => ({
        tenant: res.tenant,
        invoices: [res.invoice, ...(prev?.invoices ?? [])],
      }));
      syncFormsFromTenant(res.tenant);
      onTenantUpdated(res.tenant);
      setPaymentForm((p) => ({
        ...p,
        transactionReference: '',
        notes: '',
      }));
      setNotice(
        `Recorded ${res.invoice.invoiceNumber} (${formatInr(res.invoice.amount)}) and updated subscription validity to ${res.tenant.subscriptionEndDate ?? 'active'}.`,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to record SaaS payment',
      );
    } finally {
      setRecordingPayment(false);
    }
  };

  const handleSavePlan = async (e: FormEvent) => {
    e.preventDefault();
    if (!currentTenant) return;
    setError(null);
    setNotice(null);
    setSavingPlan(true);
    try {
      const updated = await adminApi.updateTenantSubscription(currentTenant.id, {
        planName: planForm.planName,
        maxUsers: Number(planForm.maxUsers || 100),
        billingCycle: planForm.billingCycle,
        annualAmount: Number(planForm.annualAmount || 0),
        subscriptionStartDate: planForm.subscriptionStartDate || null,
        subscriptionEndDate: planForm.subscriptionEndDate || null,
        paymentStatus: planForm.paymentStatus,
        autoSuspendOnExpiry: planForm.autoSuspendOnExpiry,
      });
      setBillingData((prev) =>
        prev ? { ...prev, tenant: updated } : { tenant: updated, invoices: [] },
      );
      syncFormsFromTenant(updated);
      onTenantUpdated(updated);
      setNotice(
        `Updated subscription plan (${updated.planName}, ${updated.maxUsers} user quota) for ${updated.name}.`,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to update subscription',
      );
    } finally {
      setSavingPlan(false);
    }
  };

  const handleDownloadPdf = async (inv: SaasInvoiceItem) => {
    if (!currentTenant) return;
    setDownloadingInvoiceId(inv.id);
    setError(null);
    try {
      await adminApi.downloadSaasInvoicePdf(
        currentTenant.id,
        inv.id,
        inv.invoiceNumber,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to download receipt PDF',
      );
    } finally {
      setDownloadingInvoiceId(null);
    }
  };

  const quotaUsed = currentTenant?.stats.usersCount ?? 0;
  const quotaMax = currentTenant?.maxUsers ?? 100;
  const quotaPct =
    quotaMax > 0 ? Math.min(100, Math.round((quotaUsed / quotaMax) * 100)) : 0;

  return (
    <Modal
      open={Boolean(tenant)}
      onClose={() => !recordingPayment && !savingPlan && onClose()}
      title={
        currentTenant
          ? `SaaS Subscription & Billing — ${currentTenant.code}`
          : 'SaaS Subscription & Billing'
      }
      subtitle={
        currentTenant
          ? `${currentTenant.name} (${currentTenant.slug}.erp.jaymurlidhargroup.co.in)`
          : undefined
      }
      maxWidthClass="max-w-3xl"
      footer={
        <button
          type="button"
          onClick={onClose}
          disabled={recordingPayment || savingPlan}
          className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          Close
        </button>
      }
    >
      <div className="space-y-3">
        {currentTenant && (
          <div className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 sm:grid-cols-4">
            <div>
              <span className="block text-[10px] font-semibold text-slate-500 uppercase">
                Active Plan
              </span>
              <div className="mt-0.5 flex items-center gap-1.5">
                <span className="text-xs font-bold text-slate-900">
                  {currentTenant.planName ?? 'TRIAL'}
                </span>
                <Badge
                  tone={getPaymentBadgeTone(currentTenant.paymentStatus ?? 'TRIAL')}
                  size="xs"
                  rounded="md"
                >
                  {currentTenant.paymentStatus ?? 'TRIAL'}
                </Badge>
              </div>
            </div>

            <div>
              <span className="block text-[10px] font-semibold text-slate-500 uppercase">
                User Seat Quota
              </span>
              <p className="mt-0.5 text-xs font-bold text-slate-900 tabular-nums">
                {quotaUsed} / {quotaMax} Users ({quotaPct}%)
              </p>
            </div>

            <div>
              <span className="block text-[10px] font-semibold text-slate-500 uppercase">
                Plan Rate
              </span>
              <p className="mt-0.5 text-xs font-bold text-slate-900 tabular-nums">
                {formatInr(currentTenant.annualAmount ?? 0)}{' '}
                <span className="text-[10px] font-normal text-slate-500">
                  / {currentTenant.billingCycle ?? 'ANNUAL'}
                </span>
              </p>
            </div>

            <div>
              <span className="block text-[10px] font-semibold text-slate-500 uppercase">
                Renewal / Expiry
              </span>
              <p className="mt-0.5 flex items-center gap-1 text-xs font-bold text-slate-900 tabular-nums">
                <CalendarClock className="h-3.5 w-3.5 text-violet-600" />
                {currentTenant.subscriptionEndDate ?? 'No Expiry Set'}
              </p>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 pb-2">
          <button
            type="button"
            onClick={() => setActiveMode('billing')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition ${
              activeMode === 'billing'
                ? 'bg-fuchsia-700 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Receipt className="h-3.5 w-3.5" />
            Record Payment &amp; Invoices ({billingData?.invoices.length ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setActiveMode('plan')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition ${
              activeMode === 'plan'
                ? 'bg-blue-700 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Settings2 className="h-3.5 w-3.5" />
            Edit Plan, Quotas &amp; Expiry
          </button>
        </div>

        {notice && (
          <div className="flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
            <span>{notice}</span>
          </div>
        )}
        {error && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
            <div className="flex min-w-0 items-center gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span className="break-words">{error}</span>
            </div>
            {currentTenant && (
              <button
                type="button"
                disabled={loadingBilling}
                onClick={() => void loadBilling(currentTenant.id)}
                className="inline-flex shrink-0 items-center gap-1 rounded border border-rose-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3 w-3 ${loadingBilling ? 'animate-spin' : ''}`}
                />
                Retry
              </button>
            )}
          </div>
        )}

        {activeMode === 'billing' ? (
          <div className="space-y-3">
            <form
              onSubmit={(e) => void handleRecordPayment(e)}
              className="space-y-2.5 rounded-lg border border-fuchsia-200 bg-fuchsia-50/30 p-3"
            >
              <p className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                <CreditCard className="h-3.5 w-3.5 text-fuchsia-700" />
                Record Payment &amp; Issue Jay Murlidhar Tech Solutions Receipt
              </p>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Amount (INR) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={paymentForm.amount}
                    onChange={(e) =>
                      setPaymentForm((p) => ({ ...p, amount: e.target.value }))
                    }
                    placeholder="e.g. 60000"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Plan Tier
                  </label>
                  <select
                    value={paymentForm.planName}
                    onChange={(e) => {
                      const nextPlan = e.target.value as SubscriptionPlan;
                      setPaymentForm((p) => ({
                        ...p,
                        planName: nextPlan,
                        maxUsers: String(PLAN_PRESET_QUOTAS[nextPlan]),
                      }));
                    }}
                    className={INPUT_CLASS}
                  >
                    <option value="TRIAL">TRIAL (100 users)</option>
                    <option value="STARTER">STARTER (250 users)</option>
                    <option value="PRO">PRO (500 users)</option>
                    <option value="ENTERPRISE">ENTERPRISE (1000 users)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    User Quota
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={paymentForm.maxUsers}
                    onChange={(e) =>
                      setPaymentForm((p) => ({ ...p, maxUsers: e.target.value }))
                    }
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Extend Validity
                  </label>
                  <select
                    value={paymentForm.extendMonths}
                    onChange={(e) =>
                      setPaymentForm((p) => ({
                        ...p,
                        extendMonths: e.target.value,
                      }))
                    }
                    className={INPUT_CLASS}
                  >
                    <option value="24">+24 Months (2 Years)</option>
                    <option value="12">+12 Months (1 Year)</option>
                    <option value="6">+6 Months</option>
                    <option value="3">+3 Months</option>
                    <option value="1">+1 Month</option>
                    <option value="0">Use Custom Dates</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Payment Status
                  </label>
                  <select
                    value={paymentForm.paymentStatus}
                    onChange={(e) =>
                      setPaymentForm((p) => ({
                        ...p,
                        paymentStatus: e.target.value as SubscriptionPaymentStatus,
                      }))
                    }
                    className={INPUT_CLASS}
                  >
                    <option value="PAID">PAID</option>
                    <option value="TRIAL">TRIAL</option>
                    <option value="DUE">DUE</option>
                    <option value="OVERDUE">OVERDUE</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Payment Method
                  </label>
                  <input
                    type="text"
                    value={paymentForm.paymentMethod}
                    onChange={(e) =>
                      setPaymentForm((p) => ({
                        ...p,
                        paymentMethod: e.target.value,
                      }))
                    }
                    placeholder="NEFT / UPI / Cheque"
                    className={INPUT_CLASS}
                  />
                </div>
                <div className="sm:col-span-2">
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <label className="block text-[11px] font-semibold text-slate-700">
                      UTR / Reference No.
                      {paymentForm.paymentStatus === 'PAID' ? ' *' : ''}
                    </label>
                    {paymentForm.paymentStatus === 'PAID' && (
                      <button
                        type="button"
                        onClick={() =>
                          setPaymentForm((p) => ({
                            ...p,
                            transactionReference: 'DIRECT / CASH',
                          }))
                        }
                        className="text-[10px] font-semibold text-fuchsia-700 hover:underline"
                      >
                        Use DIRECT / CASH
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    required={paymentForm.paymentStatus === 'PAID'}
                    value={paymentForm.transactionReference}
                    onChange={(e) =>
                      setPaymentForm((p) => ({
                        ...p,
                        transactionReference: e.target.value,
                      }))
                    }
                    placeholder={
                      paymentForm.paymentStatus === 'PAID'
                        ? 'Enter UTR / Txn Ref (or DIRECT / CASH)'
                        : 'Optional UTR / Txn Ref'
                    }
                    className={INPUT_CLASS}
                  />
                </div>
                {paymentForm.extendMonths === '0' && (
                  <>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                        Period Start
                      </label>
                      <input
                        type="date"
                        value={paymentForm.periodStart}
                        onChange={(e) =>
                          setPaymentForm((p) => ({
                            ...p,
                            periodStart: e.target.value,
                          }))
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                        Period End
                      </label>
                      <input
                        type="date"
                        value={paymentForm.periodEnd}
                        onChange={(e) =>
                          setPaymentForm((p) => ({
                            ...p,
                            periodEnd: e.target.value,
                          }))
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                  </>
                )}
                <div className="sm:col-span-4">
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Notes / Invoice Remarks
                  </label>
                  <input
                    type="text"
                    value={paymentForm.notes}
                    onChange={(e) =>
                      setPaymentForm((p) => ({ ...p, notes: e.target.value }))
                    }
                    placeholder="Optional billing notes"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={paymentForm.reactivateIfSuspended}
                    onChange={(e) =>
                      setPaymentForm((p) => ({
                        ...p,
                        reactivateIfSuspended: e.target.checked,
                      }))
                    }
                    className="rounded border-slate-300"
                  />
                  <span>Auto-reactivate portal if suspended once PAID</span>
                </label>

                <button
                  type="submit"
                  disabled={recordingPayment}
                  className="inline-flex items-center gap-1.5 rounded-md bg-fuchsia-700 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-fuchsia-800 disabled:opacity-50"
                >
                  {recordingPayment && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  {recordingPayment
                    ? 'Recording...'
                    : 'Record Payment & Generate Invoice'}
                </button>
              </div>
            </form>

            {loadingBilling ? (
              <div className="flex items-center justify-center rounded-lg border border-slate-200 py-8 text-xs text-slate-500">
                <Loader2 className="mr-2 h-4 w-4 animate-spin text-fuchsia-600" />
                Loading billing history...
              </div>
            ) : error && !billingData ? (
              <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-rose-200 bg-rose-50/50 px-4 py-6 text-center text-xs text-rose-700">
                <p className="font-medium">{error}</p>
                {currentTenant && (
                  <button
                    type="button"
                    onClick={() => void loadBilling(currentTenant.id)}
                    className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-white px-3 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Retry Loading Billing
                  </button>
                )}
              </div>
            ) : !billingData || billingData.invoices.length === 0 ? (
              <div className="rounded-lg border border-slate-200 bg-slate-50/40 py-6 text-center text-xs text-slate-500">
                No invoices recorded yet for this university.
              </div>
            ) : (
              <div className="max-h-[34vh] overflow-auto rounded-lg border border-slate-200">
                <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                  <thead className="sticky top-0 bg-slate-50 text-[10.5px] font-bold tracking-wide text-slate-500 uppercase">
                    <tr>
                      <th className="px-3 py-2">Invoice #</th>
                      <th className="px-3 py-2">Plan &amp; Period</th>
                      <th className="px-3 py-2">Method / Ref</th>
                      <th className="px-3 py-2">Amount</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2 text-right">Receipt PDF</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {billingData.invoices.map((inv) => (
                      <tr key={inv.id} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2 font-mono font-semibold text-slate-900">
                          {inv.invoiceNumber}
                        </td>
                        <td className="px-3 py-2 text-[11px] text-slate-600">
                          <div className="font-semibold text-slate-800">
                            {inv.planName} ({inv.billingCycle})
                            {inv.maxUsers ? ` · ${inv.maxUsers} users` : ''}
                          </div>
                          <div>
                            {inv.periodStart ?? '—'} &rarr; {inv.periodEnd ?? '—'}
                          </div>
                        </td>
                        <td className="px-3 py-2 text-[11px] text-slate-600">
                          <div>{inv.paymentMethod || '—'}</div>
                          <div className="font-mono text-[10px] text-slate-500">
                            {inv.transactionReference &&
                            inv.transactionReference.trim() !== '0'
                              ? inv.transactionReference
                              : inv.paymentStatus === 'PAID'
                                ? 'DIRECT / CASH'
                                : inv.paymentStatus === 'DUE' ||
                                    inv.paymentStatus === 'OVERDUE'
                                  ? 'Pending'
                                  : '—'}
                          </div>
                        </td>
                        <td className="px-3 py-2 font-semibold text-slate-900 tabular-nums">
                          {formatInr(inv.amount)}
                        </td>
                        <td className="px-3 py-2">
                          <Badge
                            tone={getPaymentBadgeTone(inv.paymentStatus)}
                            size="xs"
                            rounded="md"
                          >
                            {inv.paymentStatus}
                          </Badge>
                        </td>
                        <td className="px-3 py-2 text-right">
                          <button
                            type="button"
                            disabled={downloadingInvoiceId === inv.id}
                            onClick={() => void handleDownloadPdf(inv)}
                            className="inline-flex items-center gap-1 rounded border border-violet-200 bg-violet-50/70 px-2 py-1 text-[11px] font-semibold text-violet-800 transition hover:bg-violet-100 disabled:opacity-50"
                          >
                            {downloadingInvoiceId === inv.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Download className="h-3 w-3" />
                            )}
                            Receipt PDF
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
          <form
            onSubmit={(e) => void handleSavePlan(e)}
            className="space-y-3 rounded-lg border border-blue-200 bg-blue-50/30 p-3"
          >
            <p className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
              <FileText className="h-3.5 w-3.5 text-blue-700" />
              Update Plan Tier, Seat Quota &amp; Expiry Enforcement
            </p>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                  Plan Tier *
                </label>
                <select
                  value={planForm.planName}
                  onChange={(e) => {
                    const nextPlan = e.target.value as SubscriptionPlan;
                    setPlanForm((p) => ({
                      ...p,
                      planName: nextPlan,
                      maxUsers: String(PLAN_PRESET_QUOTAS[nextPlan]),
                    }));
                  }}
                  className={INPUT_CLASS}
                >
                  <option value="TRIAL">TRIAL</option>
                  <option value="STARTER">STARTER</option>
                  <option value="PRO">PRO</option>
                  <option value="ENTERPRISE">ENTERPRISE</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                  Max Users Quota *
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={planForm.maxUsers}
                  onChange={(e) =>
                    setPlanForm((p) => ({ ...p, maxUsers: e.target.value }))
                  }
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                  Billing Cycle
                </label>
                <select
                  value={planForm.billingCycle}
                  onChange={(e) =>
                    setPlanForm((p) => ({
                      ...p,
                      billingCycle: e.target.value as BillingCycle,
                    }))
                  }
                  className={INPUT_CLASS}
                >
                  <option value="MONTHLY">MONTHLY</option>
                  <option value="ANNUAL">ANNUAL</option>
                  <option value="CUSTOM">CUSTOM</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                  Annual / Plan Amount (INR)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={planForm.annualAmount}
                  onChange={(e) =>
                    setPlanForm((p) => ({ ...p, annualAmount: e.target.value }))
                  }
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                  Subscription Start Date
                </label>
                <input
                  type="date"
                  value={planForm.subscriptionStartDate}
                  onChange={(e) =>
                    setPlanForm((p) => ({
                      ...p,
                      subscriptionStartDate: e.target.value,
                    }))
                  }
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                  Subscription End Date
                </label>
                <input
                  type="date"
                  value={planForm.subscriptionEndDate}
                  onChange={(e) =>
                    setPlanForm((p) => ({
                      ...p,
                      subscriptionEndDate: e.target.value,
                    }))
                  }
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                  Payment Status
                </label>
                <select
                  value={planForm.paymentStatus}
                  onChange={(e) =>
                    setPlanForm((p) => ({
                      ...p,
                      paymentStatus: e.target.value as SubscriptionPaymentStatus,
                    }))
                  }
                  className={INPUT_CLASS}
                >
                  <option value="PAID">PAID</option>
                  <option value="TRIAL">TRIAL</option>
                  <option value="DUE">DUE</option>
                  <option value="OVERDUE">OVERDUE</option>
                </select>
              </div>
              <div className="flex items-end pb-1 sm:col-span-2">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={planForm.autoSuspendOnExpiry}
                    onChange={(e) =>
                      setPlanForm((p) => ({
                        ...p,
                        autoSuspendOnExpiry: e.target.checked,
                      }))
                    }
                    className="rounded border-slate-300"
                  />
                  <span>Auto-suspend university portal if subscription expires</span>
                </label>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingPlan}
                className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
              >
                {savingPlan && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {savingPlan ? 'Saving Plan...' : 'Save Subscription Settings'}
              </button>
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
}
