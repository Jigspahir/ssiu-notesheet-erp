import { Injectable } from '@nestjs/common';
import * as fs from 'node:fs';
import * as path from 'node:path';
import PDFDocument = require('pdfkit');
import { SaasInvoice, University } from '../core/entities';

function formatInr(amount: number | string): string {
  const num = Number(amount ?? 0);
  if (!Number.isFinite(num)) return 'INR 0.00';
  return `INR ${num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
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

@Injectable()
export class SaasInvoicePdfService {
  async generateReceiptBuffer(
    university: University,
    invoice: SaasInvoice,
  ): Promise<Buffer> {
    return new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({
        size: 'A4',
        margin: 40,
        info: {
          Title: `SaaS Receipt ${invoice.invoiceNumber} - ${university.code}`,
          Author: 'Jay Murlidhar Tech Solutions',
          Subject: `Commercial Subscription Receipt - ${university.name}`,
        },
      });

      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      this.renderReceipt(doc, university, invoice);
      doc.end();
    });
  }

  private renderReceipt(
    doc: PDFKit.PDFDocument,
    university: University,
    invoice: SaasInvoice,
  ): void {
    const pageWidth = doc.page.width - 80;
    const left = 40;
    let y = 40;

    // Top accent bar
    doc.rect(left, y, pageWidth, 4).fill('#7e22ce');
    y += 14;

    const logoCandidates = [
      path.resolve(process.cwd(), 'frontend/public/jmg-super-admin-logo.png'),
      path.resolve(process.cwd(), '../frontend/public/jmg-super-admin-logo.png'),
    ];
    const logoPath = logoCandidates.find((p) => fs.existsSync(p));
    let brandTextLeft = left;

    if (logoPath) {
      try {
        doc.image(logoPath, left, y, { fit: [120, 42] });
        brandTextLeft = left + 132;
      } catch {
        brandTextLeft = left;
      }
    }

    doc
      .fillColor('#0f172a')
      .font('Helvetica-Bold')
      .fontSize(15)
      .text('Jay Murlidhar Tech Solutions', brandTextLeft, y + 2, {
        width: 260,
      });
    doc
      .fillColor('#475569')
      .font('Helvetica')
      .fontSize(9)
      .text(
        'University ERP & Notesheet SaaS Platform',
        brandTextLeft,
        y + 20,
        { width: 260 },
      );

    // Receipt metadata top-right
    doc
      .fillColor('#6d28d9')
      .font('Helvetica-Bold')
      .fontSize(12)
      .text('COMMERCIAL RECEIPT', left + pageWidth - 185, y + 2, {
        width: 185,
        align: 'right',
      });
    doc
      .fillColor('#0f172a')
      .font('Helvetica-Bold')
      .fontSize(10)
      .text(invoice.invoiceNumber, left + pageWidth - 185, y + 18, {
        width: 185,
        align: 'right',
      });
    doc
      .fillColor('#64748b')
      .font('Helvetica')
      .fontSize(8.5)
      .text(
        `Issued: ${formatDateText(invoice.paidAt ?? invoice.createdAt)}`,
        left + pageWidth - 185,
        y + 32,
        { width: 185, align: 'right' },
      );

    y += 58;
    doc
      .moveTo(left, y)
      .lineTo(left + pageWidth, y)
      .lineWidth(0.75)
      .stroke('#cbd5e1');
    y += 16;

    // Two-column billing details
    const colW = (pageWidth - 16) / 2;
    const boxY = y;

    doc
      .roundedRect(left, boxY, colW, 92, 4)
      .fillAndStroke('#f8fafc', '#e2e8f0');
    doc
      .roundedRect(left + colW + 16, boxY, colW, 92, 4)
      .fillAndStroke('#f8fafc', '#e2e8f0');

    doc
      .fillColor('#64748b')
      .font('Helvetica-Bold')
      .fontSize(8)
      .text('BILLED TO (INSTITUTION)', left + 12, boxY + 10);
    doc
      .fillColor('#0f172a')
      .font('Helvetica-Bold')
      .fontSize(10)
      .text(university.name, left + 12, boxY + 23, { width: colW - 24 });
    doc
      .fillColor('#334155')
      .font('Helvetica')
      .fontSize(8.5)
      .text(
        `Code: ${university.code}  |  Portal: ${university.slug}.erp.jaymurlidhargroup.co.in`,
        left + 12,
        boxY + 42,
        { width: colW - 24 },
      );
    if (university.address) {
      doc.text(university.address, left + 12, boxY + 60, {
        width: colW - 24,
        ellipsis: true,
        height: 24,
      });
    }

    const rightX = left + colW + 28;
    doc
      .fillColor('#64748b')
      .font('Helvetica-Bold')
      .fontSize(8)
      .text('PAYMENT & SUBSCRIPTION SUMMARY', rightX, boxY + 10);
    doc
      .fillColor('#0f172a')
      .font('Helvetica')
      .fontSize(8.5)
      .text(
        `Status: ${invoice.paymentStatus}   |   Plan: ${invoice.planName}`,
        rightX,
        boxY + 24,
        { width: colW - 24 },
      )
      .text(
        `Billing Cycle: ${invoice.billingCycle}   |   User Quota: ${university.maxUsers} users`,
        rightX,
        boxY + 39,
        { width: colW - 24 },
      )
      .text(
        `Method: ${invoice.paymentMethod || 'Online / Bank Transfer'}`,
        rightX,
        boxY + 54,
        { width: colW - 24 },
      )
      .text(
        `Reference / UTR: ${invoice.transactionReference || '—'}`,
        rightX,
        boxY + 69,
        { width: colW - 24 },
      );

    y = boxY + 112;

    // Line-item table header
    doc
      .rect(left, y, pageWidth, 24)
      .fill('#1e293b');
    doc
      .fillColor('#ffffff')
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .text('DESCRIPTION', left + 12, y + 8, { width: 250 })
      .text('SERVICE PERIOD', left + 265, y + 8, { width: 130 })
      .text('AMOUNT', left + pageWidth - 115, y + 8, {
        width: 103,
        align: 'right',
      });

    y += 24;

    const periodText =
      invoice.periodStart || invoice.periodEnd
        ? `${formatDateText(invoice.periodStart)} to ${formatDateText(invoice.periodEnd)}`
        : `${invoice.billingCycle} Subscription`;

    doc
      .rect(left, y, pageWidth, 54)
      .fillAndStroke('#ffffff', '#e2e8f0');
    doc
      .fillColor('#0f172a')
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .text(
        `University ERP & Notesheet SaaS License (${invoice.planName} Plan)`,
        left + 12,
        y + 10,
        { width: 245 },
      );
    doc
      .fillColor('#475569')
      .font('Helvetica')
      .fontSize(8)
      .text(
        `Subdomain workspace provisioning & up to ${university.maxUsers} user seats`,
        left + 12,
        y + 26,
        { width: 245 },
      );
    doc
      .fillColor('#334155')
      .fontSize(8.5)
      .text(periodText, left + 265, y + 14, { width: 130 });
    doc
      .fillColor('#0f172a')
      .font('Helvetica-Bold')
      .fontSize(10)
      .text(formatInr(invoice.amount), left + pageWidth - 115, y + 14, {
        width: 103,
        align: 'right',
      });

    y += 66;

    // Total box
    doc
      .roundedRect(left + pageWidth - 220, y, 220, 42, 4)
      .fillAndStroke('#faf5ff', '#d8b4fe');
    doc
      .fillColor('#6b21a8')
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .text('TOTAL RECEIVED / BILLED', left + pageWidth - 208, y + 9);
    doc
      .fillColor('#0f172a')
      .font('Helvetica-Bold')
      .fontSize(13)
      .text(formatInr(invoice.amount), left + pageWidth - 208, y + 22, {
        width: 196,
        align: 'right',
      });

    if (invoice.notes) {
      doc
        .fillColor('#475569')
        .font('Helvetica-Bold')
        .fontSize(8)
        .text('NOTES / REMARKS', left, y + 4);
      doc
        .fillColor('#334155')
        .font('Helvetica')
        .fontSize(8.5)
        .text(invoice.notes, left, y + 16, { width: pageWidth - 236 });
    }

    y += 74;

    doc
      .moveTo(left, y)
      .lineTo(left + pageWidth, y)
      .lineWidth(0.5)
      .stroke('#cbd5e1');
    y += 14;

    doc
      .fillColor('#475569')
      .font('Helvetica')
      .fontSize(8)
      .text(
        'This is a computer-generated commercial subscription receipt issued by Jay Murlidhar Tech Solutions. No physical signature is required.',
        left,
        y,
        { width: pageWidth },
      );
    doc
      .fillColor('#64748b')
      .fontSize(8)
      .text(
        `Tenant ID: #${university.id}  |  Invoice: ${invoice.invoiceNumber}  |  Platform: admin.erp.jaymurlidhargroup.co.in`,
        left,
        y + 16,
        { width: pageWidth },
      );
  }
}
