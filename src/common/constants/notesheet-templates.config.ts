import { AttachmentCategory, NotesheetType } from '../enums';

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

export const NOTESHEET_TEMPLATES: Record<
  NotesheetType,
  NotesheetTemplateConfig
> = {
  [NotesheetType.ACADEMIC]: {
    type: NotesheetType.ACADEMIC,
    label: 'Academic',
    shortLabel: 'Academic',
    description:
      'Curriculum, Board of Studies, academic approvals, and faculty academic requests.',
    enabled: true,
    defaultFinancialRequired: false,
    defaultIncludeFundTransfer: false,
    features: {
      generalItems: true,
      remunerationTaRows: true,
      fundTransferDetails: true,
      enclosures: true,
    },
    recommendedEnclosures: [
      AttachmentCategory.SUPPORTING_DOCUMENT,
      AttachmentCategory.APPROVAL_MEMO,
    ],
  },
  [NotesheetType.ADMINISTRATIVE]: {
    type: NotesheetType.ADMINISTRATIVE,
    label: 'Administrative',
    shortLabel: 'Administrative',
    description:
      'General administrative sanctions, policy approvals, and office circulars.',
    enabled: true,
    defaultFinancialRequired: false,
    defaultIncludeFundTransfer: false,
    features: {
      generalItems: true,
      remunerationTaRows: false,
      fundTransferDetails: false,
      enclosures: true,
    },
    recommendedEnclosures: [
      AttachmentCategory.APPROVAL_MEMO,
      AttachmentCategory.SUPPORTING_DOCUMENT,
    ],
  },
  [NotesheetType.FINANCIAL]: {
    type: NotesheetType.FINANCIAL,
    label: 'Financial Sanction',
    shortLabel: 'Financial',
    description:
      'Budget releases, advances, direct payments, and general financial approvals.',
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
      AttachmentCategory.VENDOR_BILL_INVOICE,
      AttachmentCategory.FUND_TRANSFER_FORM,
      AttachmentCategory.CANCELLED_CHEQUE_PASSBOOK,
    ],
  },
  [NotesheetType.PROCUREMENT]: {
    type: NotesheetType.PROCUREMENT,
    label: 'Lab & Equipment / Procurement',
    shortLabel: 'Lab & Equipment',
    description:
      'Laboratory equipment, IT hardware, consumables, and vendor quotation comparisons.',
    enabled: true,
    defaultFinancialRequired: true,
    defaultIncludeFundTransfer: false,
    features: {
      generalItems: true,
      remunerationTaRows: false,
      fundTransferDetails: true,
      enclosures: true,
    },
    recommendedEnclosures: [
      AttachmentCategory.QUOTATION_1,
      AttachmentCategory.QUOTATION_2,
      AttachmentCategory.QUOTATION_3,
      AttachmentCategory.VENDOR_BILL_INVOICE,
    ],
  },
  [NotesheetType.INFRASTRUCTURE]: {
    type: NotesheetType.INFRASTRUCTURE,
    label: 'Infrastructure & Maintenance',
    shortLabel: 'Infrastructure',
    description:
      'Civil works, electrical/campus upgrades, and facility maintenance proposals.',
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
      AttachmentCategory.QUOTATION_1,
      AttachmentCategory.QUOTATION_2,
      AttachmentCategory.SUPPORTING_DOCUMENT,
    ],
  },
  [NotesheetType.EVENT]: {
    type: NotesheetType.EVENT,
    label: 'Event / Workshop / Seminar',
    shortLabel: 'Event',
    description:
      'Workshops, conferences, cultural/technical fests, and guest speaker events.',
    enabled: true,
    defaultFinancialRequired: true,
    defaultIncludeFundTransfer: false,
    features: {
      generalItems: true,
      remunerationTaRows: true,
      fundTransferDetails: true,
      enclosures: true,
    },
    recommendedEnclosures: [
      AttachmentCategory.SUPPORTING_DOCUMENT,
      AttachmentCategory.QUOTATION_1,
      AttachmentCategory.TA_DA_HONORARIUM_BILL,
    ],
  },
  [NotesheetType.REMUNERATION_TA]: {
    type: NotesheetType.REMUNERATION_TA,
    label: 'Remuneration & TA/DA (BoS / Expert)',
    shortLabel: 'Remuneration & TA',
    description:
      'External expert honorarium, BoS sitting remuneration, and travel allowance settlements.',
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
      AttachmentCategory.FUND_TRANSFER_FORM,
      AttachmentCategory.TA_DA_HONORARIUM_BILL,
      AttachmentCategory.CANCELLED_CHEQUE_PASSBOOK,
      AttachmentCategory.RC_VEHICLE_PROOF,
    ],
  },
  [NotesheetType.REIMBURSEMENT_FUND_TRANSFER]: {
    type: NotesheetType.REIMBURSEMENT_FUND_TRANSFER,
    label: 'Reimbursement & Fund Transfer',
    shortLabel: 'Fund Transfer',
    description:
      'Direct bank reimbursements and NEFT/RTGS fund transfer approvals with bank proof.',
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
      AttachmentCategory.FUND_TRANSFER_FORM,
      AttachmentCategory.VENDOR_BILL_INVOICE,
      AttachmentCategory.CANCELLED_CHEQUE_PASSBOOK,
    ],
  },
  [NotesheetType.GENERAL]: {
    type: NotesheetType.GENERAL,
    label: 'General Notesheet',
    shortLabel: 'General',
    description:
      'General-purpose official notesheet with flexible optional financial and enclosure blocks.',
    enabled: true,
    defaultFinancialRequired: false,
    defaultIncludeFundTransfer: false,
    features: {
      generalItems: true,
      remunerationTaRows: true,
      fundTransferDetails: true,
      enclosures: true,
    },
    recommendedEnclosures: [AttachmentCategory.SUPPORTING_DOCUMENT],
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
  return NOTESHEET_TEMPLATES[NotesheetType.GENERAL];
}
