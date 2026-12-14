import { Building2, IndianRupee, Plus, Trash2, UserCheck } from 'lucide-react';
import { BUDGET_STATUS_OPTIONS } from '../../../constants/notesheet.constants';
import { EXCEL_GRID_CLASSES, TooltipButton } from '../../../shared/components';
import type {
  BudgetStatus,
  FundTransferDetails,
  NotesheetItem,
} from '../../../types/notesheet.types';
import {
  computeExpertTaAmount,
  computeFinancialBreakdown,
  computeItemRowTotal,
  computeItemsTotal,
  hasFundTransferValues,
} from '../../../utils/financial-calculations';
import {
  formatCurrencyINR,
  numberToIndianWords,
} from '../../../utils/formatters';

export {
  computeExpertTaAmount,
  computeFinancialBreakdown,
  computeItemRowTotal,
  computeItemsTotal,
};

interface FinancialExpenditureSectionProps {
  hasFinancialExpenditure: boolean;
  onToggleFinancial: (enabled: boolean) => void;
  items: NotesheetItem[];
  onChangeItems: (items: NotesheetItem[]) => void;
  requestedAmount?: string;
  onChangeRequestedAmount?: (value: string) => void;
  budgetHead: string;
  onChangeBudgetHead: (value: string) => void;
  expenseCategory: string;
  onChangeExpenseCategory: (value: string) => void;
  expensePurpose?: string;
  onChangeExpensePurpose?: (value: string) => void;
  payeeName?: string;
  onChangePayeeName?: (value: string) => void;
  budgetStatus: BudgetStatus;
  onChangeBudgetStatus: (value: BudgetStatus) => void;
  includeFundTransfer: boolean;
  onToggleFundTransfer: (enabled: boolean) => void;
  fundTransferDetails: FundTransferDetails;
  onChangeFundTransferDetails: (patch: Partial<FundTransferDetails>) => void;
  allowGeneralItems?: boolean;
  allowRemunerationTaRows?: boolean;
  allowFundTransferDetails?: boolean;
  itemError?: string;
  fundTransferError?: string;
}

const CELL_INPUT_CLASS =
  'w-full rounded border border-transparent bg-transparent px-2 py-1 text-[12px] text-slate-900 focus:border-blue-400 focus:bg-white focus:outline-none';

export function FinancialExpenditureSection({
  hasFinancialExpenditure,
  onToggleFinancial,
  items,
  onChangeItems,
  requestedAmount = '',
  onChangeRequestedAmount,
  budgetHead,
  onChangeBudgetHead,
  expenseCategory,
  onChangeExpenseCategory,
  expensePurpose = '',
  onChangeExpensePurpose,
  payeeName = '',
  onChangePayeeName,
  budgetStatus,
  onChangeBudgetStatus,
  includeFundTransfer,
  onToggleFundTransfer,
  fundTransferDetails,
  onChangeFundTransferDetails,
  allowGeneralItems = true,
  allowRemunerationTaRows = true,
  allowFundTransferDetails = true,
  itemError,
  fundTransferError,
}: FinancialExpenditureSectionProps) {
  const breakdown = computeFinancialBreakdown(items);
  const directNumeric = Number(requestedAmount || 0);
  const effectiveDirectAmount =
    Number.isFinite(directNumeric) && directNumeric > 0 ? directNumeric : 0;
  const totalAmount =
    items.length > 0 ? breakdown.grandTotal : effectiveDirectAmount;

  const indexedRows = items.map((row, idx) => ({ row, idx }));
  const generalRows = indexedRows.filter(
    ({ row }) => row.itemType !== 'EXPERT_TA',
  );
  const expertRows = indexedRows.filter(
    ({ row }) => row.itemType === 'EXPERT_TA',
  );

  const showGeneralButton = allowGeneralItems || generalRows.length > 0;
  const showExpertButton = allowRemunerationTaRows || expertRows.length > 0;
  const showFundTransferBox =
    allowFundTransferDetails ||
    includeFundTransfer ||
    hasFundTransferValues(fundTransferDetails);

  const addGeneralRow = () => {
    onChangeItems([
      ...items,
      {
        srNo: items.length + 1,
        itemType: 'GENERAL',
        itemDescription: '',
        qty: 1,
        unitLabel: 'Nos',
        unitRate: 0,
      },
    ]);
  };

  const addExpertRow = () => {
    onChangeItems([
      ...items,
      {
        srNo: items.length + 1,
        itemType: 'EXPERT_TA',
        itemDescription: '',
        qty: 1,
        unitLabel: 'Expert',
        unitRate: 0,
        expertName: '',
        expertDetails: '',
        honorariumAmount: 0,
        travelDistanceKm: 0,
        taRatePerKm: 0,
      },
    ]);
  };

  const updateRow = (index: number, patch: Partial<NotesheetItem>) => {
    onChangeItems(
      items.map((row, i) => {
        if (i !== index) return row;
        const next = { ...row, ...patch };
        if (next.itemType === 'EXPERT_TA') {
          const name = (next.expertName ?? '').trim();
          const details = (next.expertDetails ?? '').trim();
          next.itemDescription = details ? `${name} — ${details}` : name;
        }
        return next;
      }),
    );
  };

  const removeRow = (index: number) => {
    onChangeItems(
      items
        .filter((_, i) => i !== index)
        .map((row, i) => ({ ...row, srNo: i + 1 })),
    );
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
            <IndianRupee className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold tracking-wide text-slate-900 uppercase">
              3. Financial Expenditure Requirement
            </h3>
            <p className="text-[11px] text-slate-500">
              Does this Notesheet involve financial expenditure or budgetary sanction?
            </p>
          </div>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5">
          <button
            type="button"
            onClick={() => onToggleFinancial(false)}
            className={`rounded-md px-3.5 py-1 text-[11px] font-bold transition ${
              !hasFinancialExpenditure
                ? 'bg-slate-800 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            NO
          </button>
          <button
            type="button"
            onClick={() => {
              onToggleFinancial(true);
              if (items.length === 0) {
                if (!allowGeneralItems && allowRemunerationTaRows) {
                  addExpertRow();
                } else {
                  onChangeItems([
                    {
                      srNo: 1,
                      itemType: 'GENERAL',
                      itemDescription: '',
                      qty: 1,
                      unitLabel: 'Set',
                      unitRate: 0,
                    },
                  ]);
                }
              }
            }}
            className={`rounded-md px-3.5 py-1 text-[11px] font-bold transition ${
              hasFinancialExpenditure
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            YES
          </button>
        </div>
      </div>

      {hasFinancialExpenditure && (
        <div className="mt-3.5 space-y-3 border-t border-slate-100 pt-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold tracking-wider text-slate-600 uppercase">
              Itemized Financial Breakdown (General &amp; Expert / TA)
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {showGeneralButton && (
                <button
                  type="button"
                  onClick={addGeneralRow}
                  className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Item Row
                </button>
              )}
              {showExpertButton && (
                <button
                  type="button"
                  onClick={addExpertRow}
                  className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100"
                >
                  <UserCheck className="h-3.5 w-3.5" />
                  Add Expert / TA Row
                </button>
              )}
            </div>
          </div>

          {items.length === 0 && onChangeRequestedAmount && (
            <div className="rounded-lg border border-blue-200 bg-blue-50/40 p-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                <div className="flex-1">
                  <label className="mb-1 block text-[11.5px] font-semibold text-slate-800">
                    Direct / Lump-Sum Requested Amount (₹)
                    <span className="ml-1.5 text-[10.5px] font-normal text-slate-500">
                      (Or add itemized rows above)
                    </span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={requestedAmount}
                    onChange={(e) => onChangeRequestedAmount(e.target.value)}
                    placeholder="e.g. 25000.00"
                    className="w-full max-w-xs rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold tabular-nums focus:border-blue-500 focus:outline-none"
                  />
                </div>
                {totalAmount > 0 && (
                  <p className="text-[11px] font-medium text-emerald-800">
                    {formatCurrencyINR(totalAmount)} &mdash;{' '}
                    {numberToIndianWords(totalAmount)}
                  </p>
                )}
              </div>
            </div>
          )}

          {generalRows.length > 0 && (
            <div className={EXCEL_GRID_CLASSES.wrapper}>
              <div className="border-b border-slate-200 bg-slate-50 px-2.5 py-1 text-[10.5px] font-bold tracking-wide text-slate-700 uppercase">
                General Items / Goods / Services
              </div>
              <div className="overflow-x-auto">
                <table className={EXCEL_GRID_CLASSES.table}>
                  <thead className={EXCEL_GRID_CLASSES.thead}>
                    <tr>
                      <th className={`${EXCEL_GRID_CLASSES.th} w-12 text-center`}>
                        Sr. No.
                      </th>
                      <th className={`${EXCEL_GRID_CLASSES.th} min-w-[220px] text-left`}>
                        Item Description <span className="text-rose-500">*</span>
                      </th>
                      <th className={`${EXCEL_GRID_CLASSES.th} w-20 text-right`}>
                        Qty <span className="text-rose-500">*</span>
                      </th>
                      <th className={`${EXCEL_GRID_CLASSES.th} w-24 text-left`}>
                        Unit
                      </th>
                      <th className={`${EXCEL_GRID_CLASSES.th} w-32 text-right`}>
                        Unit Rate (₹)
                      </th>
                      <th className={`${EXCEL_GRID_CLASSES.th} w-32 text-right`}>
                        Total Amount (₹)
                      </th>
                      <th className={`${EXCEL_GRID_CLASSES.th} w-12 text-center`}>
                        Del
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {generalRows.map(({ row, idx }) => {
                      const lineTotal = computeItemRowTotal(row);
                      return (
                        <tr key={idx} className={EXCEL_GRID_CLASSES.tr}>
                          <td
                            className={`${EXCEL_GRID_CLASSES.td} text-center font-semibold text-slate-500 tabular-nums`}
                          >
                            {idx + 1}
                          </td>
                          <td className={`${EXCEL_GRID_CLASSES.td} !p-1`}>
                            <input
                              type="text"
                              value={row.itemDescription}
                              onChange={(e) =>
                                updateRow(idx, {
                                  itemDescription: e.target.value,
                                })
                              }
                              placeholder="e.g. Stage & LED Backdrop Wall Setup"
                              className={CELL_INPUT_CLASS}
                            />
                          </td>
                          <td className={`${EXCEL_GRID_CLASSES.td} !p-1`}>
                            <input
                              type="number"
                              min="0.01"
                              step="0.01"
                              value={row.qty}
                              onChange={(e) =>
                                updateRow(idx, { qty: e.target.value })
                              }
                              className={`${CELL_INPUT_CLASS} text-right tabular-nums`}
                            />
                          </td>
                          <td className={`${EXCEL_GRID_CLASSES.td} !p-1`}>
                            <input
                              type="text"
                              value={row.unitLabel ?? ''}
                              onChange={(e) =>
                                updateRow(idx, { unitLabel: e.target.value })
                              }
                              placeholder="Set/Nos"
                              className={CELL_INPUT_CLASS}
                            />
                          </td>
                          <td className={`${EXCEL_GRID_CLASSES.td} !p-1`}>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={row.unitRate}
                              onChange={(e) =>
                                updateRow(idx, { unitRate: e.target.value })
                              }
                              className={`${CELL_INPUT_CLASS} text-right tabular-nums`}
                            />
                          </td>
                          <td
                            className={`${EXCEL_GRID_CLASSES.td} text-right font-semibold text-slate-900 tabular-nums`}
                          >
                            {formatCurrencyINR(lineTotal)}
                          </td>
                          <td className={`${EXCEL_GRID_CLASSES.td} text-center`}>
                            <TooltipButton
                              tooltip="Remove item row"
                              disabled={items.length <= 1}
                              onClick={() => removeRow(idx)}
                            >
                              <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                            </TooltipButton>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {expertRows.length > 0 && (
            <div className={EXCEL_GRID_CLASSES.wrapper}>
              <div className="border-b border-slate-200 bg-indigo-50/70 px-2.5 py-1 text-[10.5px] font-bold tracking-wide text-indigo-900 uppercase">
                Expert / Remuneration + Travel Allowance (TA)
              </div>
              <div className="overflow-x-auto">
                <table className={EXCEL_GRID_CLASSES.table}>
                  <thead className={EXCEL_GRID_CLASSES.thead}>
                    <tr>
                      <th className={`${EXCEL_GRID_CLASSES.th} w-12 text-center`}>
                        Sr. No.
                      </th>
                      <th className={`${EXCEL_GRID_CLASSES.th} min-w-[165px] text-left`}>
                        Person / Expert Name <span className="text-rose-500">*</span>
                      </th>
                      <th className={`${EXCEL_GRID_CLASSES.th} min-w-[200px] text-left`}>
                        Designation / Institute / Purpose
                      </th>
                      <th className={`${EXCEL_GRID_CLASSES.th} w-28 text-right`}>
                        Honorarium (₹)
                      </th>
                      <th className={`${EXCEL_GRID_CLASSES.th} w-24 text-right`}>
                        Distance (km)
                      </th>
                      <th className={`${EXCEL_GRID_CLASSES.th} w-24 text-right`}>
                        Rate / km (₹)
                      </th>
                      <th className={`${EXCEL_GRID_CLASSES.th} w-28 text-right`}>
                        TA (₹)
                      </th>
                      <th className={`${EXCEL_GRID_CLASSES.th} w-28 text-right`}>
                        Row Total (₹)
                      </th>
                      <th className={`${EXCEL_GRID_CLASSES.th} w-12 text-center`}>
                        Del
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {expertRows.map(({ row, idx }) => {
                      const taAmount = computeExpertTaAmount(row);
                      const rowTotal = computeItemRowTotal(row);
                      return (
                        <tr key={idx} className={EXCEL_GRID_CLASSES.tr}>
                          <td
                            className={`${EXCEL_GRID_CLASSES.td} text-center font-semibold text-slate-500 tabular-nums`}
                          >
                            {idx + 1}
                          </td>
                          <td className={`${EXCEL_GRID_CLASSES.td} !p-1`}>
                            <input
                              type="text"
                              value={row.expertName ?? ''}
                              onChange={(e) =>
                                updateRow(idx, { expertName: e.target.value })
                              }
                              placeholder="e.g. Dr. Ramesh Sharma"
                              className={CELL_INPUT_CLASS}
                            />
                          </td>
                          <td className={`${EXCEL_GRID_CLASSES.td} !p-1`}>
                            <input
                              type="text"
                              value={row.expertDetails ?? ''}
                              onChange={(e) =>
                                updateRow(idx, {
                                  expertDetails: e.target.value,
                                })
                              }
                              placeholder="e.g. External Examiner, GTU — Viva Voce"
                              className={CELL_INPUT_CLASS}
                            />
                          </td>
                          <td className={`${EXCEL_GRID_CLASSES.td} !p-1`}>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={row.honorariumAmount ?? 0}
                              onChange={(e) =>
                                updateRow(idx, {
                                  honorariumAmount: e.target.value,
                                })
                              }
                              className={`${CELL_INPUT_CLASS} text-right tabular-nums`}
                            />
                          </td>
                          <td className={`${EXCEL_GRID_CLASSES.td} !p-1`}>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={row.travelDistanceKm ?? 0}
                              onChange={(e) =>
                                updateRow(idx, {
                                  travelDistanceKm: e.target.value,
                                })
                              }
                              className={`${CELL_INPUT_CLASS} text-right tabular-nums`}
                            />
                          </td>
                          <td className={`${EXCEL_GRID_CLASSES.td} !p-1`}>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={row.taRatePerKm ?? 0}
                              onChange={(e) =>
                                updateRow(idx, {
                                  taRatePerKm: e.target.value,
                                })
                              }
                              className={`${CELL_INPUT_CLASS} text-right tabular-nums`}
                            />
                          </td>
                          <td
                            className={`${EXCEL_GRID_CLASSES.td} text-right text-slate-700 tabular-nums`}
                          >
                            {formatCurrencyINR(taAmount)}
                          </td>
                          <td
                            className={`${EXCEL_GRID_CLASSES.td} text-right font-semibold text-slate-900 tabular-nums`}
                          >
                            {formatCurrencyINR(rowTotal)}
                          </td>
                          <td className={`${EXCEL_GRID_CLASSES.td} text-center`}>
                            <TooltipButton
                              tooltip="Remove expert row"
                              disabled={items.length <= 1}
                              onClick={() => removeRow(idx)}
                            >
                              <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                            </TooltipButton>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Unified A + B + C & Grand Total Bar */}
          <div className="space-y-1.5 rounded-lg border border-slate-300 bg-slate-100/90 px-3 py-2 text-xs text-slate-900">
            {expertRows.length > 0 && (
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
                    {formatCurrencyINR(breakdown.honorariumTotalB)}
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
            <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
              <span>
                {expertRows.length > 0 ? 'Grand Total (A + B + C)' : 'Grand Total'}{' '}
                ({items.length} row{items.length === 1 ? '' : 's'} —{' '}
                {numberToIndianWords(totalAmount)})
              </span>
              <span className="text-sm text-emerald-800 tabular-nums">
                {formatCurrencyINR(totalAmount)}
              </span>
            </div>
          </div>

          {itemError && (
            <p className="text-[11px] font-medium text-rose-600">{itemError}</p>
          )}

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11.5px] font-semibold text-slate-700">
                Budget Head
              </label>
              <input
                type="text"
                value={budgetHead}
                onChange={(e) => onChangeBudgetHead(e.target.value)}
                placeholder="e.g. General Operational"
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11.5px] font-semibold text-slate-700">
                Expense Category
              </label>
              <input
                type="text"
                value={expenseCategory}
                onChange={(e) => onChangeExpenseCategory(e.target.value)}
                placeholder="e.g. Operating Expense"
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11.5px] font-semibold text-slate-700">
                Budget Status
              </label>
              <select
                value={budgetStatus}
                onChange={(e) =>
                  onChangeBudgetStatus(e.target.value as BudgetStatus)
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
              >
                {BUDGET_STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {onChangePayeeName && (
              <div>
                <label className="mb-1 block text-[11.5px] font-semibold text-slate-700">
                  Payee / Vendor / Beneficiary (Optional)
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={payeeName}
                  onChange={(e) => onChangePayeeName(e.target.value)}
                  placeholder="e.g. Vendor Name, Expert, or Faculty"
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                />
              </div>
            )}

            {onChangeExpensePurpose && (
              <div className={onChangePayeeName ? 'md:col-span-2' : 'md:col-span-3'}>
                <label className="mb-1 block text-[11.5px] font-semibold text-slate-700">
                  Expense Purpose (What &amp; Why &mdash; Visible on Accounts Verification)
                </label>
                <input
                  type="text"
                  maxLength={500}
                  value={expensePurpose}
                  onChange={(e) => onChangeExpensePurpose(e.target.value)}
                  placeholder="Clearly state what this payment is for and why it is needed"
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                />
              </div>
            )}
          </div>

          {/* Optional Fund Transfer / Reimbursement & Policy Rate Details */}
          {showFundTransferBox && (
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Building2 className="h-3.5 w-3.5 text-slate-600" />
                <div>
                  <p className="text-[11.5px] font-bold text-slate-800">
                    Fund Transfer / Reimbursement &amp; Policy Rate Details (Optional)
                  </p>
                  <p className="text-[10.5px] text-slate-500">
                    Bank account details for BoS / Expert Honorarium / TA reimbursement or vendor transfer.
                  </p>
                </div>
              </div>

              <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={includeFundTransfer}
                  onChange={(e) => onToggleFundTransfer(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                Include Fund Transfer Details
              </label>
            </div>

            {includeFundTransfer && (
              <div className="mt-3 grid grid-cols-1 gap-2.5 border-t border-slate-200 pt-3 md:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Beneficiary Name
                  </label>
                  <input
                    type="text"
                    value={fundTransferDetails.beneficiaryName ?? ''}
                    onChange={(e) =>
                      onChangeFundTransferDetails({
                        beneficiaryName: e.target.value,
                      })
                    }
                    placeholder="Account holder / Payee name"
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Account Number
                  </label>
                  <input
                    type="text"
                    value={fundTransferDetails.accountNumber ?? ''}
                    onChange={(e) =>
                      onChangeFundTransferDetails({
                        accountNumber: e.target.value,
                      })
                    }
                    placeholder="e.g. 309123456789"
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Account Type (SB / CB)
                  </label>
                  <select
                    value={fundTransferDetails.accountType ?? ''}
                    onChange={(e) =>
                      onChangeFundTransferDetails({
                        accountType: (e.target.value as 'SB' | 'CB' | '') || null,
                      })
                    }
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                  >
                    <option value="">Select Account Type</option>
                    <option value="SB">Savings Bank (SB)</option>
                    <option value="CB">Current Bank (CB)</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Bank &amp; Branch Name
                  </label>
                  <input
                    type="text"
                    value={fundTransferDetails.bankBranchName ?? ''}
                    onChange={(e) =>
                      onChangeFundTransferDetails({
                        bankBranchName: e.target.value,
                      })
                    }
                    placeholder="e.g. SBI, Gandhinagar Branch"
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    IFSC Code
                  </label>
                  <input
                    type="text"
                    maxLength={11}
                    value={fundTransferDetails.ifscCode ?? ''}
                    onChange={(e) =>
                      onChangeFundTransferDetails({
                        ifscCode: e.target.value.toUpperCase(),
                      })
                    }
                    placeholder="e.g. SBIN0001234"
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs uppercase focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Concerned Person (Name / Contact)
                  </label>
                  <input
                    type="text"
                    value={fundTransferDetails.concernedPersonContact ?? ''}
                    onChange={(e) =>
                      onChangeFundTransferDetails({
                        concernedPersonContact: e.target.value,
                      })
                    }
                    placeholder="e.g. Prof. Patel (+91 98XXXXXXXX)"
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div className="md:col-span-1">
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Purpose of Transfer
                  </label>
                  <input
                    type="text"
                    value={fundTransferDetails.purpose ?? ''}
                    onChange={(e) =>
                      onChangeFundTransferDetails({ purpose: e.target.value })
                    }
                    placeholder="e.g. BoS Expert Honorarium & TA"
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Policy Rate Reference / Notes
                  </label>
                  <input
                    type="text"
                    value={fundTransferDetails.policyRateReference ?? ''}
                    onChange={(e) =>
                      onChangeFundTransferDetails({
                        policyRateReference: e.target.value,
                      })
                    }
                    placeholder="e.g. BoS Remuneration Policy & TA @ Rs. 10/km (own vehicle with RC proof)"
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                  />
                </div>
                {fundTransferError && (
                  <p className="text-[11px] font-medium text-rose-600 md:col-span-3">
                    {fundTransferError}
                  </p>
                )}
              </div>
            )}
          </div>
          )}

          {(!showExpertButton || !showFundTransferBox) && (
            <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px]">
              <span className="font-medium text-slate-500">
                Need specialized entries?
              </span>
              {!showExpertButton && (
                <button
                  type="button"
                  onClick={addExpertRow}
                  className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50/70 px-2 py-0.5 font-semibold text-indigo-700 hover:bg-indigo-100"
                >
                  <UserCheck className="h-3 w-3" />+ Add Expert / Remuneration + TA
                </button>
              )}
              {!showFundTransferBox && (
                <button
                  type="button"
                  onClick={() => onToggleFundTransfer(true)}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-0.5 font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Building2 className="h-3 w-3" />+ Add Bank / Fund Transfer Details
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
