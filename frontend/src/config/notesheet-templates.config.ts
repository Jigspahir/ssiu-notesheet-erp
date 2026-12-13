import type { AttachmentCategory, NotesheetType } from '../types/notesheet.types';

export interface NotesheetTemplateFeatures {
  generalItems: boolean;
  remunerationTaRows: boolean;
  fundTransferDetails: boolean;
  enclosures: boolean;
}

export interface NotesheetTemplateConfig {
  type: NotesheetType;
  label: string;
  shortLabel: string;
  description: string;
  enabled: boolean;
  defaultFinancialRequired: boolean;
  defaultIncludeFundTransfer: boolean;
  features: NotesheetTemplateFeatures;
  recommendedEnclosures: AttachmentCategory[];
}

/**
 * Centralized Notesheet Type / Template Registry.
 * Toggle `enabled` or `features.*` flags here to show/hide template sections cleanly
 * without deleting historical notesheet data.
 */
export const NOTESHEET_TEMPLATES: Record<NotesheetType, NotesheetTemplateConfig> = {
  ACADEMIC: {
    type: 'ACADEMIC',
    label: 'Academic',
    shortLabel: 'Academic',
    description: 'Curriculum, Board of Studies, and academic approvals.',
    enabled: true,
    defaultFinancialRequired: false,
    defaultIncludeFundTransfer: false,
    features: {
      generalItems: true,
      remunerationTaRows: false,
      fundTransferDetails: false,
      enclosures: true,
    },
    recommendedEnclosures: ['SUPPORTING_DOCUMENT', 'APPROVAL_MEMO'],
  },
  ADMINISTRATIVE: {
    type: 'ADMINISTRATIVE',
    label: 'Administrative',
    shortLabel: 'Administrative',
    description: 'Office approvals, circulars, and general administrative sanctions.',
    enabled: true,
    defaultFinancialRequired: false,
    defaultIncludeFundTransfer: false,
    features: {
      generalItems: true,
      remunerationTaRows: false,
      fundTransferDetails: false,
      enclosures: true,
    },
    recommendedEnclosures: ['APPROVAL_MEMO', 'SUPPORTING_DOCUMENT'],
  },
  FINANCIAL: {
    type: 'FINANCIAL',
    label: 'Financial Sanction',
    shortLabel: 'Financial',
    description: 'Budget releases, vendor payments, and direct financial sanctions.',
    enabled: true,
    defaultFinancialRequired: true,
    defaultIncludeFundTransfer: true,
    features: {
      generalItems: true,
      remunerationTaRows: true,
      fundTransferDetails: true,
      enclosures: true,
    },
    recommendedEnclosures: [
      'VENDOR_BILL_INVOICE',
      'FUND_TRANSFER_FORM',
      'CANCELLED_CHEQUE_PASSBOOK',
    ],
  },
  PROCUREMENT: {
    type: 'PROCUREMENT',
    label: 'Lab & Equipment / Procurement',
    shortLabel: 'Lab & Equipment',
    description: 'Lab equipment, IT assets, consumables, and vendor quotation comparisons.',
    enabled: true,
    defaultFinancialRequired: true,
    defaultIncludeFundTransfer: false,
    features: {
      generalItems: true,
      remunerationTaRows: false,
      fundTransferDetails: false,
      enclosures: true,
    },
    recommendedEnclosures: [
      'QUOTATION_1',
      'QUOTATION_2',
      'QUOTATION_3',
      'VENDOR_BILL_INVOICE',
    ],
  },
  INFRASTRUCTURE: {
    type: 'INFRASTRUCTURE',
    label: 'Infrastructure & Maintenance',
    shortLabel: 'Infrastructure',
    description: 'Campus works, civil/electrical upgrades, and maintenance sanctions.',
    enabled: true,
    defaultFinancialRequired: true,
    defaultIncludeFundTransfer: false,
    features: {
      generalItems: true,
      remunerationTaRows: false,
      fundTransferDetails: false,
      enclosures: true,
    },
    recommendedEnclosures: ['QUOTATION_1', 'QUOTATION_2', 'SUPPORTING_DOCUMENT'],
  },
  EVENT: {
    type: 'EVENT',
    label: 'Event / Workshop / Seminar',
    shortLabel: 'Event',
    description: 'Workshops, seminars, conferences, and external speaker events.',
    enabled: true,
    defaultFinancialRequired: true,
    defaultIncludeFundTransfer: false,
    features: {
      generalItems: true,
      remunerationTaRows: true,
      fundTransferDetails: false,
      enclosures: true,
    },
    recommendedEnclosures: [
      'SUPPORTING_DOCUMENT',
      'QUOTATION_1',
      'TA_DA_HONORARIUM_BILL',
    ],
  },
  REMUNERATION_TA: {
    type: 'REMUNERATION_TA',
    label: 'Remuneration & TA/DA (BoS / Expert)',
    shortLabel: 'Remuneration & TA',
    description: 'External expert honorarium, BoS sitting remuneration, and TA/DA claims.',
    enabled: true,
    defaultFinancialRequired: true,
    defaultIncludeFundTransfer: true,
    features: {
      generalItems: true,
      remunerationTaRows: true,
      fundTransferDetails: true,
      enclosures: true,
    },
    recommendedEnclosures: [
      'FUND_TRANSFER_FORM',
      'TA_DA_HONORARIUM_BILL',
      'CANCELLED_CHEQUE_PASSBOOK',
      'RC_VEHICLE_PROOF',
    ],
  },
  REIMBURSEMENT_FUND_TRANSFER: {
    type: 'REIMBURSEMENT_FUND_TRANSFER',
    label: 'Reimbursement & Fund Transfer',
    shortLabel: 'Fund Transfer',
    description: 'Direct reimbursements and NEFT/RTGS bank transfer approvals.',
    enabled: true,
    defaultFinancialRequired: true,
    defaultIncludeFundTransfer: true,
    features: {
      generalItems: true,
      remunerationTaRows: true,
      fundTransferDetails: true,
      enclosures: true,
    },
    recommendedEnclosures: [
      'FUND_TRANSFER_FORM',
      'VENDOR_BILL_INVOICE',
      'CANCELLED_CHEQUE_PASSBOOK',
    ],
  },
  GENERAL: {
    type: 'GENERAL',
    label: 'General Notesheet',
    shortLabel: 'General',
    description: 'Flexible official notesheet with all optional financial/enclosure sections.',
    enabled: true,
    defaultFinancialRequired: false,
    defaultIncludeFundTransfer: false,
    features: {
      generalItems: true,
      remunerationTaRows: true,
      fundTransferDetails: true,
      enclosures: true,
    },
    recommendedEnclosures: ['SUPPORTING_DOCUMENT'],
  },
};

export const NOTESHEET_TYPE_LABELS: Record<NotesheetType, string> =
  Object.values(NOTESHEET_TEMPLATES).reduce(
    (acc, template) => {
      acc[template.type] = template.label;
      return acc;
    },
    {} as Record<NotesheetType, string>,
  );

export function getNotesheetTemplateConfig(
  type?: NotesheetType | null,
): NotesheetTemplateConfig {
  if (type && NOTESHEET_TEMPLATES[type]) {
    return NOTESHEET_TEMPLATES[type];
  }
  return NOTESHEET_TEMPLATES.GENERAL;
}

export function getNotesheetTypeOptions(
  includeSelectedType?: NotesheetType | null,
): Array<{ value: NotesheetType; label: string; disabledInConfig?: boolean }> {
  return Object.values(NOTESHEET_TEMPLATES)
    .filter((template) => template.enabled || template.type === includeSelectedType)
    .map((template) => ({
      value: template.type,
      label: template.enabled ? template.label : `${template.label} (Legacy)`,
      disabledInConfig: !template.enabled,
    }));
}
