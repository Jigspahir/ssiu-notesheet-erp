import { Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'node:fs';
import * as path from 'node:path';
import PDFDocument = require('pdfkit');
import { SubscriptionPaymentStatus } from '../../common/enums';
import { SaasInvoice, University } from '../core/entities';

function formatInr(amount: number | string): string {
  const num = Number(amount ?? 0);
  if (!Number.isFinite(num)) return 'INR 0.00';
  return `INR ${num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatAmountOnly(amount: number | string): string {
  const num = Number(amount ?? 0);
  if (!Number.isFinite(num)) return '0.00';
  return num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatDateText(value: Date | string | null | undefined): string {
  if (!value) return '—';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function sanitizeUtr(
  raw: string | null | undefined,
  status: SubscriptionPaymentStatus,
): string {
  const trimmed = (raw ?? '').trim();
  if (
    !trimmed ||
    trimmed === '0' ||
    trimmed.toLowerCase() === 'null' ||
    trimmed.toLowerCase() === 'undefined'
  ) {
    if (status === SubscriptionPaymentStatus.PAID) {
      return 'DIRECT / CASH';
    }
    if (
      status === SubscriptionPaymentStatus.DUE ||
      status === SubscriptionPaymentStatus.OVERDUE
    ) {
      return 'Pending';
    }
    return '—';
  }
  return trimmed;
}

function resolveEffectivePaymentStatus(
  invoice: SaasInvoice,
): SubscriptionPaymentStatus {
  const amountNum = Number(invoice.amount ?? 0);
  if (invoice.paidAt && amountNum > 0) {
    return SubscriptionPaymentStatus.PAID;
  }
  if (
    invoice.paymentStatus === SubscriptionPaymentStatus.PAID ||
    invoice.paymentStatus === SubscriptionPaymentStatus.TRIAL ||
    invoice.paymentStatus === SubscriptionPaymentStatus.DUE ||
    invoice.paymentStatus === SubscriptionPaymentStatus.OVERDUE
  ) {
    return invoice.paymentStatus;
  }
  return amountNum > 0
    ? SubscriptionPaymentStatus.PAID
    : SubscriptionPaymentStatus.TRIAL;
}

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];

const TENS = [
  '',
  '',
  'Twenty',
  'Thirty',
  'Forty',
  'Fifty',
  'Sixty',
  'Seventy',
  'Eighty',
  'Ninety',
];

function twoDigitsToWords(n: number): string {
  if (n < 20) return ONES[n];
  const tens = Math.floor(n / 10);
  const rem = n % 10;
  return rem ? `${TENS[tens]} ${ONES[rem]}` : TENS[tens];
}

function integerToIndianWords(num: number): string {
  if (num === 0) return 'Zero';
  const parts: string[] = [];

  const crore = Math.floor(num / 10_000_000);
  num %= 10_000_000;
  const lakh = Math.floor(num / 100_000);
  num %= 100_000;
  const thousand = Math.floor(num / 1000);
  num %= 1000;
  const hundred = Math.floor(num / 100);
  const rest = num % 100;

  if (crore > 0) parts.push(`${integerToIndianWords(crore)} Crore`);
  if (lakh > 0) parts.push(`${twoDigitsToWords(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${twoDigitsToWords(thousand)} Thousand`);
  if (hundred > 0) parts.push(`${ONES[hundred]} Hundred`);
  if (rest > 0) parts.push(twoDigitsToWords(rest));

  return parts.join(' ');
}

function amountToIndianWords(amount: number | string): string {
  const num = Number(amount ?? 0);
  if (!Number.isFinite(num) || num <= 0) {
    return 'Indian Rupees Zero Only';
  }
  const rupees = Math.floor(num);
  const paise = Math.round((num - rupees) * 100);
  const rupeeWords = integerToIndianWords(rupees);
  if (paise > 0) {
    return `Indian Rupees ${rupeeWords} and ${twoDigitsToWords(paise)} Paise Only`;
  }
  return `Indian Rupees ${rupeeWords} Only`;
}

@Injectable()
export class SaasInvoicePdfService {
  constructor(
    @Optional() private readonly configService?: ConfigService,
  ) {}

  private readConfig(key: string): string {
    const val = this.configService?.get<string>(key) ?? process.env[key] ?? '';
    return typeof val === 'string' ? val.trim() : String(val).trim();
  }

  async generateReceiptBuffer(
    university: University,
    invoice: SaasInvoice,
  ): Promise<Buffer> {
    return new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({
        size: 'A4',
        margin: 28,
        info: {
          Title: `Invoice ${invoice.invoiceNumber} - ${university.code}`,
          Author: 'Jay Murlidhar Tech Solutions',
          Subject: `Commercial SaaS Invoice - ${university.name}`,
        },
      });

      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      this.renderInvoice(doc, university, invoice);
      doc.end();
    });
  }

  private drawBox(
    doc: PDFKit.PDFDocument,
    x: number,
    y: number,
    w: number,
    h: number,
    fillColor?: string,
  ): void {
    doc.lineWidth(0.6).strokeColor('#111827');
    if (fillColor) {
      doc.rect(x, y, w, h).fillAndStroke(fillColor, '#111827');
    } else {
      doc.rect(x, y, w, h).stroke('#111827');
    }
  }

  private renderInvoice(
    doc: PDFKit.PDFDocument,
    university: University,
    invoice: SaasInvoice,
  ): void {
    const left = 32;
    const width = doc.page.width - left * 2; // ~531pt on A4
    const borderColor = '#111827';
    const textDark = '#0f172a';
    const textMuted = '#475569';

    const gstin =
      this.readConfig('SAAS_GSTIN') || this.readConfig('COMPANY_GSTIN');
    const sacCode =
      this.readConfig('SAAS_SAC_CODE') || this.readConfig('SAAS_SAC');
    const companyAddress =
      this.readConfig('SAAS_COMPANY_ADDRESS') ||
      'Gandhinagar, Gujarat, India';
    const supportEmail =
      this.readConfig('SAAS_SUPPORT_EMAIL') ||
      'support@jaymurlidhargroup.co.in';
    const supportPhone =
      this.readConfig('SAAS_SUPPORT_PHONE') || 'Admin Support Desk';
    const bankDetails = this.readConfig('SAAS_BANK_DETAILS');

    const snapshotPlan = invoice.planName || university.planName;
    const snapshotMaxUsers = Number(
      invoice.maxUsers ?? university.maxUsers ?? 100,
    );
    const snapshotCycle =
      String(invoice.billingCycle || university.billingCycle || 'ANNUAL');

    const invoiceTitle = gstin ? 'TAX INVOICE' : 'COMMERCIAL INVOICE';
    const effectiveStatus = resolveEffectivePaymentStatus(invoice);
    const utrDisplay = sanitizeUtr(invoice.transactionReference, effectiveStatus);
    const paymentMethodDisplay =
      invoice.paymentMethod?.trim() || 'Online / Bank Transfer';
    const amountNum = Number(invoice.amount ?? 0);
    const safeAmount = Number.isFinite(amountNum) ? amountNum : 0;

    let y = 26;

    // Top centered TallyPrime-style title
    doc
      .fillColor(textDark)
      .font('Helvetica-Bold')
      .fontSize(12)
      .text(invoiceTitle, left, y, { width, align: 'center' });
    y += 15;
    doc
      .fillColor(textMuted)
      .font('Helvetica')
      .fontSize(7.5)
      .text('(Original for Recipient)', left, y, {
        width,
        align: 'center',
      });
    y += 12;

    // Split top grid: Left Seller + Buyer, Right Invoice Metadata
    const leftColW = Math.round(width * 0.52);
    const rightColW = width - leftColW;
    const rightX = left + leftColW;

    // 1. Seller Box (Top Left)
    const sellerStartY = y;
    const logoCandidates = [
      path.resolve(process.cwd(), 'frontend/public/jmg-super-admin-logo.png'),
      path.resolve(process.cwd(), '../frontend/public/jmg-super-admin-logo.png'),
    ];
    const logoPath = logoCandidates.find((p) => fs.existsSync(p));

    let sellerTextY = sellerStartY + 7;
    let sellerTextX = left + 8;
    let sellerTextW = leftColW - 16;

    if (logoPath) {
      try {
        doc.image(logoPath, left + 8, sellerStartY + 7, { fit: [78, 28] });
        sellerTextX = left + 92;
        sellerTextW = leftColW - 100;
      } catch {
        // Fallback cleanly to full width text
      }
    }

    doc
      .fillColor(textDark)
      .font('Helvetica-Bold')
      .fontSize(10.5)
      .text('Jay Murlidhar Tech Solutions', sellerTextX, sellerTextY, {
        width: sellerTextW,
      });
    sellerTextY = doc.y + 1;
    doc
      .fillColor(textMuted)
      .font('Helvetica')
      .fontSize(7.6)
      .text(
        'University ERP & Notesheet SaaS Platform',
        sellerTextX,
        sellerTextY,
        { width: sellerTextW },
      );
    sellerTextY = doc.y + 2;

    const sellerMetaLines = [
      `Address: ${companyAddress}`,
      `Email: ${supportEmail}   |   Contact: ${supportPhone}`,
      gstin ? `GSTIN/UIN: ${gstin}` : null,
      'Portal: admin.erp.jaymurlidhargroup.co.in',
    ].filter((v): v is string => Boolean(v));

    const sellerMetaTop = Math.max(sellerTextY, sellerStartY + 38);
    doc
      .fillColor(textDark)
      .font('Helvetica')
      .fontSize(7.6)
      .text(sellerMetaLines.join('\n'), left + 8, sellerMetaTop, {
        width: leftColW - 16,
        lineGap: 1.5,
      });
    const sellerEndY = Math.max(doc.y + 7, sellerStartY + 74);
    const sellerH = sellerEndY - sellerStartY;

    // 2. Buyer (Billed To) Box (Below Seller on Left)
    const buyerStartY = sellerEndY;
    doc
      .fillColor(textMuted)
      .font('Helvetica-Bold')
      .fontSize(7.5)
      .text('Buyer (Billed To)', left + 8, buyerStartY + 6, {
        width: leftColW - 16,
      });
    let cursorY = doc.y + 2;

    doc
      .fillColor(textDark)
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .text(university.name, left + 8, cursorY, {
        width: leftColW - 16,
      });
    cursorY = doc.y + 2;

    const buyerDetails = [
      `University Code: ${university.code}   |   Subdomain: ${university.slug}.erp.jaymurlidhargroup.co.in`,
      university.domain ? `Official Domain: ${university.domain}` : null,
      university.address ? `Address: ${university.address}` : null,
      `Invoiced Plan: ${snapshotPlan}   |   Seat Quota: ${snapshotMaxUsers} Users`,
    ]
      .filter((v): v is string => Boolean(v))
      .join('\n');

    doc
      .fillColor(textDark)
      .font('Helvetica')
      .fontSize(7.6)
      .text(buyerDetails, left + 8, cursorY, {
        width: leftColW - 16,
        lineGap: 1.5,
      });
    const buyerEndY = Math.max(doc.y + 8, buyerStartY + 70);
    const totalTopBlockH = buyerEndY - sellerStartY;

    // Draw Seller & Buyer borders cleanly
    this.drawBox(doc, left, sellerStartY, leftColW, sellerH);
    this.drawBox(doc, left, buyerStartY, leftColW, buyerEndY - buyerStartY);

    // 3. Right Metadata Grid (matching exact totalTopBlockH)
    const metaSubW = rightColW / 2;
    const rowCount = 4;
    const rowH = totalTopBlockH / rowCount;

    const metaRows: Array<
      | {
          kind: 'split';
          lLabel: string;
          lVal: string;
          lMono?: boolean;
          rLabel: string;
          rVal: string;
          rMono?: boolean;
        }
      | { kind: 'full'; label: string; val: string }
    > = [
      {
        kind: 'split',
        lLabel: 'Invoice No.',
        lVal: invoice.invoiceNumber,
        lMono: true,
        rLabel: 'Dated',
        rVal: formatDateText(invoice.paidAt ?? invoice.createdAt),
      },
      {
        kind: 'split',
        lLabel: 'Payment Status',
        lVal: effectiveStatus,
        rLabel: 'Billing Cycle',
        rVal: snapshotCycle,
      },
      {
        kind: 'split',
        lLabel: 'Mode / Terms of Payment',
        lVal: paymentMethodDisplay,
        rLabel: 'UTR / Reference No.',
        rVal: utrDisplay,
        rMono:
          utrDisplay !== '—' &&
          utrDisplay !== 'Pending' &&
          utrDisplay !== 'DIRECT / CASH',
      },
      {
        kind: 'full',
        label: 'Subscription Service Period',
        val:
          invoice.periodStart || invoice.periodEnd
            ? `${formatDateText(invoice.periodStart)} to ${formatDateText(invoice.periodEnd)}`
            : `${snapshotCycle} Billing Period`,
      },
    ];

    metaRows.forEach((row, idx) => {
      const ry = sellerStartY + idx * rowH;
      if (row.kind === 'split') {
        this.drawBox(doc, rightX, ry, metaSubW, rowH);
        this.drawBox(doc, rightX + metaSubW, ry, metaSubW, rowH);

        doc
          .fillColor(textMuted)
          .font('Helvetica')
          .fontSize(7)
          .text(row.lLabel, rightX + 6, ry + 4, { width: metaSubW - 12 });
        doc
          .fillColor(textDark)
          .font(row.lMono ? 'Courier-Bold' : 'Helvetica-Bold')
          .fontSize(row.lMono ? 8.1 : 8.4)
          .text(row.lVal, rightX + 6, ry + 15, {
            width: metaSubW - 12,
            ellipsis: true,
          });

        doc
          .fillColor(textMuted)
          .font('Helvetica')
          .fontSize(7)
          .text(row.rLabel, rightX + metaSubW + 6, ry + 4, {
            width: metaSubW - 12,
          });
        doc
          .fillColor(textDark)
          .font(row.rMono ? 'Courier-Bold' : 'Helvetica-Bold')
          .fontSize(row.rMono ? 8.1 : 8.4)
          .text(row.rVal, rightX + metaSubW + 6, ry + 15, {
            width: metaSubW - 12,
            ellipsis: true,
          });
      } else {
        this.drawBox(doc, rightX, ry, rightColW, rowH);
        doc
          .fillColor(textMuted)
          .font('Helvetica')
          .fontSize(7)
          .text(row.label, rightX + 6, ry + 4, { width: rightColW - 12 });
        doc
          .fillColor(textDark)
          .font('Helvetica-Bold')
          .fontSize(8.4)
          .text(row.val, rightX + 6, ry + 15, {
            width: rightColW - 12,
            ellipsis: true,
          });
      }
    });

    y = buyerEndY;

    // 4. Line Items Table (TallyPrime strict grid)
    const cols = [
      { key: 'sl', label: 'Sl', w: 26, align: 'center' as const },
      {
        key: 'desc',
        label: 'Description of Services',
        w: 247,
        align: 'left' as const,
      },
      { key: 'sac', label: 'SAC', w: 54, align: 'center' as const },
      { key: 'qty', label: 'Qty', w: 42, align: 'center' as const },
      { key: 'rate', label: 'Rate', w: 76, align: 'right' as const },
      { key: 'amount', label: 'Amount', w: 86, align: 'right' as const },
    ];

    const headerH = 21;
    let cx = left;
    for (const col of cols) {
      this.drawBox(doc, cx, y, col.w, headerH, '#f1f5f9');
      doc
        .fillColor(textDark)
        .font('Helvetica-Bold')
        .fontSize(7.8)
        .text(col.label, cx + 4, y + 6, {
          width: col.w - 8,
          align: col.align,
        });
      cx += col.w;
    }
    y += headerH;

    // Compute dynamic item row height so description + subline wrap cleanly with zero overlap
    const descColW = cols[1].w - 10;
    const itemTitle = `University ERP & Notesheet SaaS Subscription (${snapshotPlan} Plan)`;
    const itemSub = [
      `Subdomain portal: ${university.slug}.erp.jaymurlidhargroup.co.in`,
      `Provisioned seat capacity: Up to ${snapshotMaxUsers} active users (${snapshotCycle} cycle)`,
      invoice.periodStart || invoice.periodEnd
        ? `Validity: ${formatDateText(invoice.periodStart)} to ${formatDateText(invoice.periodEnd)}`
        : null,
    ]
      .filter((v): v is string => Boolean(v))
      .join('\n');

    doc.font('Helvetica-Bold').fontSize(8.5);
    const titleH = doc.heightOfString(itemTitle, { width: descColW });
    doc.font('Helvetica').fontSize(7.5);
    const subH = doc.heightOfString(itemSub, { width: descColW, lineGap: 1.5 });

    const itemRowH = Math.max(76, titleH + subH + 22);
    const itemTopY = y;

    cx = left;
    for (const col of cols) {
      this.drawBox(doc, cx, itemTopY, col.w, itemRowH);
      cx += col.w;
    }

    // Populate item row cells
    let cellX = left;
    doc
      .fillColor(textDark)
      .font('Courier')
      .fontSize(8.2)
      .text('1', cellX + 4, itemTopY + 9, {
        width: cols[0].w - 8,
        align: 'center',
      });
    cellX += cols[0].w;

    doc
      .fillColor(textDark)
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .text(itemTitle, cellX + 5, itemTopY + 8, { width: descColW });
    doc
      .fillColor(textMuted)
      .font('Helvetica')
      .fontSize(7.5)
      .text(itemSub, cellX + 5, itemTopY + 8 + titleH + 3, {
        width: descColW,
        lineGap: 1.5,
      });
    cellX += cols[1].w;

    doc
      .fillColor(textDark)
      .font('Courier')
      .fontSize(8.2)
      .text(sacCode, cellX + 4, itemTopY + 9, {
        width: cols[2].w - 8,
        align: 'center',
      });
    cellX += cols[2].w;

    doc
      .fillColor(textDark)
      .font('Courier')
      .fontSize(8.2)
      .text('1 Nos', cellX + 4, itemTopY + 9, {
        width: cols[3].w - 8,
        align: 'center',
      });
    cellX += cols[3].w;

    doc
      .fillColor(textDark)
      .font('Courier')
      .fontSize(8.2)
      .text(formatAmountOnly(safeAmount), cellX + 4, itemTopY + 9, {
        width: cols[4].w - 8,
        align: 'right',
      });
    cellX += cols[4].w;

    doc
      .fillColor(textDark)
      .font('Courier-Bold')
      .fontSize(8.5)
      .text(formatAmountOnly(safeAmount), cellX + 4, itemTopY + 9, {
        width: cols[5].w - 8,
        align: 'right',
      });

    y = itemTopY + itemRowH;

    // 5. Tax & Subtotal Breakdown Rows inside table grid
    const summaryLabelW = width - cols[5].w;
    const summaryRows = [
      { label: 'Taxable Value', val: formatAmountOnly(safeAmount), bold: false },
      {
        label: gstin
          ? 'GST / Tax (Included or 0%)'
          : 'Tax / GST (Not Applicable - Non-GST)',
        val: '0.00',
        bold: false,
      },
      { label: 'Total Invoice Amount', val: formatInr(safeAmount), bold: true },
    ];

    for (const sRow of summaryRows) {
      const sh = sRow.bold ? 22 : 17;
      this.drawBox(
        doc,
        left,
        y,
        summaryLabelW,
        sh,
        sRow.bold ? '#f8fafc' : undefined,
      );
      this.drawBox(
        doc,
        left + summaryLabelW,
        y,
        cols[5].w,
        sh,
        sRow.bold ? '#f8fafc' : undefined,
      );

      doc
        .fillColor(textDark)
        .font(sRow.bold ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(sRow.bold ? 8.5 : 7.8)
        .text(sRow.label, left + 8, y + (sRow.bold ? 6 : 4), {
          width: summaryLabelW - 14,
          align: 'right',
        });
      doc
        .fillColor(textDark)
        .font(sRow.bold ? 'Courier-Bold' : 'Courier')
        .fontSize(sRow.bold ? 9 : 8)
        .text(sRow.val, left + summaryLabelW + 4, y + (sRow.bold ? 6 : 4), {
          width: cols[5].w - 8,
          align: 'right',
        });
      y += sh;
    }

    // 6. Amount in Words Box
    const wordsText = amountToIndianWords(safeAmount);
    doc.font('Helvetica-Bold').fontSize(8.2);
    const wordsH = Math.max(
      32,
      doc.heightOfString(wordsText, { width: width - 90 }) + 18,
    );
    this.drawBox(doc, left, y, width, wordsH);
    doc
      .fillColor(textMuted)
      .font('Helvetica')
      .fontSize(7.2)
      .text('Amount Chargeable (in Words)', left + 8, y + 5, {
        width: width - 90,
      });
    doc
      .fillColor(textDark)
      .font('Helvetica-Bold')
      .fontSize(8.2)
      .text(wordsText, left + 8, y + 15, { width: width - 90 });
    doc
      .fillColor(textMuted)
      .font('Helvetica-Oblique')
      .fontSize(7.5)
      .text('E. & O.E.', left + width - 70, y + 6, {
        width: 62,
        align: 'right',
      });
    y += wordsH;

    // 7. Bottom Split Block: Bank / Payment Details & Declaration (Left) vs Authorised Signatory (Right)
    const bottomLeftW = Math.round(width * 0.58);
    const bottomRightW = width - bottomLeftW;

    const paymentSummaryLines = [
      `Payment Status: ${effectiveStatus}   |   Method: ${paymentMethodDisplay}`,
      `UTR / Transaction Reference: ${utrDisplay}`,
      `Paid / Recorded Date: ${formatDateText(invoice.paidAt ?? invoice.createdAt)}`,
      bankDetails ? `Bank Details: ${bankDetails}` : null,
      invoice.notes ? `Remarks: ${invoice.notes}` : null,
    ]
      .filter((v): v is string => Boolean(v))
      .join('\n');

    doc.font('Helvetica').fontSize(7.6);
    const paySummaryH = doc.heightOfString(paymentSummaryLines, {
      width: bottomLeftW - 16,
      lineGap: 1.5,
    });
    const declText =
      'Declaration: We declare that this invoice shows the actual price of the SaaS subscription services described above and that all particulars are true and correct.';
    doc.font('Helvetica').fontSize(7);
    const declH = doc.heightOfString(declText, {
      width: bottomLeftW - 16,
      lineGap: 1.5,
    });
    const bottomH = Math.max(114, paySummaryH + declH + 42);

    this.drawBox(doc, left, y, bottomLeftW, bottomH);
    this.drawBox(doc, left + bottomLeftW, y, bottomRightW, bottomH);

    doc
      .fillColor(textMuted)
      .font('Helvetica-Bold')
      .fontSize(7.5)
      .text('Payment & Settlement Details', left + 8, y + 7, {
        width: bottomLeftW - 16,
      });
    doc
      .fillColor(textDark)
      .font('Helvetica')
      .fontSize(7.6)
      .text(paymentSummaryLines, left + 8, doc.y + 3, {
        width: bottomLeftW - 16,
        lineGap: 1.5,
      });

    doc
      .fillColor(textMuted)
      .font('Helvetica')
      .fontSize(7)
      .text(declText, left + 8, y + bottomH - declH - 8, {
        width: bottomLeftW - 16,
        lineGap: 1.5,
      });

    // Right: Authorised Signatory Box with generous signature gap & clear bottom padding
    const sigX = left + bottomLeftW;
    doc
      .fillColor(textDark)
      .font('Helvetica-Bold')
      .fontSize(8.2)
      .text('for Jay Murlidhar Tech Solutions', sigX + 10, y + 10, {
        width: bottomRightW - 20,
        align: 'right',
      });

    doc
      .moveTo(sigX + 52, y + bottomH - 30)
      .lineTo(sigX + bottomRightW - 12, y + bottomH - 30)
      .lineWidth(0.6)
      .stroke(borderColor);

    doc
      .fillColor(textDark)
      .font('Helvetica-Bold')
      .fontSize(8.2)
      .text('Authorised Signatory', sigX + 10, y + bottomH - 23, {
        width: bottomRightW - 20,
        align: 'right',
      });

    y += bottomH + 10;

    // Footer safely positioned inside bottom margin (A4 height = 841.89, margin = 28 => max 813)
    const footerY = Math.min(y, doc.page.height - 40);
    doc
      .fillColor(textMuted)
      .font('Helvetica')
      .fontSize(7.3)
      .text(
        `Computer-generated invoice  |  Tenant #${university.id} (${university.code})  |  ${invoice.invoiceNumber}`,
        left,
        footerY,
        { width, align: 'center', lineBreak: false },
      );
  }
}
