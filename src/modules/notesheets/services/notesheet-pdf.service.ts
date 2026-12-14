import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import * as fsPromises from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { promisify } from 'node:util';
import {
  PDFDocument as PdfLibDocument,
  StandardFonts,
  rgb,
} from 'pdf-lib';
import PDFDocument = require('pdfkit');
import * as QRCode from 'qrcode';
import { NOTESHEET_TYPE_LABELS } from '../../../common/constants';
import {
  NotesheetAction,
  NotesheetItemType,
  NotesheetStatus,
  RoleCode,
} from '../../../common/enums';
import {
  formatCurrencyINR,
  formatFileSize,
  formatPdfDate,
  formatPdfDateTime,
  numberToIndianWords,
} from '../../../common/utils';
import { Notesheet, NotesheetAttachment } from '../entities';
import {
  buildFinancialComparisonSummary,
  computeBreakdownFromEntities,
} from '../helpers/financial-calculation.helper';
import {
  ApprovalSignatureBlock,
  buildApprovalSummary,
} from '../helpers/notesheet-approval.helper';

const execFileAsync = promisify(execFile);

const ATTACHMENT_CATEGORY_LABELS: Record<string, string> = {
  FUND_TRANSFER_FORM: 'Fund Transfer Form',
  TA_DA_HONORARIUM_BILL: 'TA/DA/Honorarium Bill',
  CANCELLED_CHEQUE_PASSBOOK: 'Cancelled Cheque / Passbook',
  RC_VEHICLE_PROOF: 'RC / Vehicle Proof',
  VENDOR_BILL_INVOICE: 'Bill / Vendor Invoice',
  CHEQUE_RC_PROOF: 'Cheque / RC / Proof',
  QUOTATION_1: 'Quotation 1',
  QUOTATION_2: 'Quotation 2',
  QUOTATION_3: 'Quotation 3',
  QUOTATION: 'Quotation',
  SUPPORTING_DOCUMENT: 'Supporting Document',
  APPROVAL_MEMO: 'Approval Memo',
  OTHER: 'Other',
};

const BUDGET_STATUS_LABELS: Record<string, string> = {
  NOT_APPLICABLE: 'Not Applicable',
  SUBJECT_TO_ALLOCATION: 'Subject to Executive Allocation',
  ALLOCATED: 'Allocated in Department Budget',
  APPROVED: 'Budget Approved',
  REJECTED: 'Budget Rejected',
};

const NOTESHEET_STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Draft',
  SUBMITTED: 'Submitted',
  IN_REVIEW: 'In Review',
  ON_HOLD: 'On Hold',
  CHANGES_REQUESTED: 'Returned for Revision',
  APPROVED: 'Approved / Sanctioned',
  COMPLETED: 'Completed',
  REJECTED: 'Rejected (Returned)',
  CANCELLED: 'Cancelled',
};

function toTitleCaseLabel(value: string): string {
  return value
    .toLowerCase()
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

interface PdfSemanticTheme {
  fill: string;
  border: string;
  text: string;
}

function getPdfStatusTheme(status: NotesheetStatus | string): PdfSemanticTheme {
  if (
    status === NotesheetStatus.APPROVED ||
    status === NotesheetStatus.COMPLETED
  ) {
    return { fill: '#ecfdf5', border: '#047857', text: '#064e3b' };
  }
  if (status === NotesheetStatus.REJECTED) {
    return { fill: '#fef2f2', border: '#b91c1c', text: '#7f1d1d' };
  }
  if (
    status === NotesheetStatus.DRAFT ||
    status === NotesheetStatus.CANCELLED
  ) {
    return { fill: '#f1f5f9', border: '#475569', text: '#0f172a' };
  }
  return { fill: '#fffbeb', border: '#b45309', text: '#78350f' };
}

function getPdfRemarkTheme(action: string, tagLabel: string): PdfSemanticTheme {
  if (action === NotesheetAction.APPROVED || tagLabel === 'FINAL SANCTION') {
    return { fill: '#ecfdf5', border: '#047857', text: '#064e3b' };
  }
  if (tagLabel === 'POST-SANCTION ROUTING') {
    return { fill: '#ffffff', border: '#047857', text: '#065f46' };
  }
  if (action === NotesheetAction.INWARD_ASSIGNED || tagLabel === 'R.O INWARD') {
    return { fill: '#ffffff', border: '#4338ca', text: '#312e81' };
  }
  if (action === NotesheetAction.REJECTED) {
    return { fill: '#ffffff', border: '#b91c1c', text: '#7f1d1d' };
  }
  if (
    action === NotesheetAction.HELD ||
    action === NotesheetAction.RETURNED_FOR_REVISION ||
    tagLabel === 'RETURNED' ||
    tagLabel === 'REVISION'
  ) {
    return { fill: '#ffffff', border: '#b45309', text: '#78350f' };
  }
  return { fill: '#ffffff', border: '#64748b', text: '#1e293b' };
}

@Injectable()
export class NotesheetPdfService {
  private readonly logoBuffer: Buffer | null;

  constructor(private readonly configService: ConfigService) {
    this.logoBuffer = this.loadLogoBuffer();
  }

  private loadLogoBuffer(): Buffer | null {
    const candidates = [
      path.resolve(__dirname, '../../../assets/swarrnim-square-logo.png'),
      path.resolve(process.cwd(), 'src/assets/swarrnim-square-logo.png'),
      path.resolve(
        process.cwd(),
        'frontend/src/assets/swarrnim-square-logo.png',
      ),
      path.resolve(__dirname, '../../../assets/swarrnim-logo.png'),
    ];
    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) {
        return fs.readFileSync(candidate);
      }
    }
    return null;
  }

  async generatePdfBuffer(notesheet: Notesheet): Promise<Buffer> {
    const verifyToken =
      notesheet.verificationCode ??
      notesheet.outwardNumber ??
      `NS-${notesheet.id}`;
    const publicBaseUrl =
      this.configService.get<string>('APP_PUBLIC_URL') ??
      'http://localhost:5173';
    const verifyUrl = `${publicBaseUrl.replace(/\/$/, '')}/verify?code=${encodeURIComponent(verifyToken)}`;
    const qrBuffer = await QRCode.toBuffer(verifyUrl, {
      type: 'png',
      width: 140,
      margin: 1,
    });

    const approvalSummary = buildApprovalSummary(notesheet);

    return new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({
        size: 'A4',
        margin: 28,
        bufferPages: true,
        info: {
          Title: `Official Notesheet - ${notesheet.outwardNumber ?? `Draft-${notesheet.id}`}`,
          Author: notesheet.university?.name ?? 'University ERP',
          Subject: notesheet.subject,
        },
      });

      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      this.renderDocument(doc, notesheet, verifyToken, qrBuffer, approvalSummary);
      this.renderFooters(doc, notesheet, verifyToken);

      doc.end();
    });
  }

  async generateCombinedPdfBuffer(notesheet: Notesheet): Promise<Buffer> {
    const basePdfBuffer = await this.generatePdfBuffer(notesheet);
    const attachments = notesheet.attachments ?? [];
    if (attachments.length === 0) {
      return basePdfBuffer;
    }

    const mergedPdf = await PdfLibDocument.load(basePdfBuffer);
    const fontBold = await mergedPdf.embedFont(StandardFonts.HelveticaBold);
    const fontRegular = await mergedPdf.embedFont(StandardFonts.Helvetica);
    const uploadRoot = path.resolve(
      this.configService.get<string>('UPLOAD_DIR') ?? './uploads/notesheets',
    );
    const docLabel = notesheet.outwardNumber ?? `Draft #${notesheet.id}`;

    for (let idx = 0; idx < attachments.length; idx++) {
      const att = attachments[idx];
      const enclosureIndex = idx + 1;
      const categoryLabel =
        ATTACHMENT_CATEGORY_LABELS[att.category] ?? toTitleCaseLabel(att.category);
      const title = att.title || att.fileName;

      if (att.fileUrl || !att.storagePath) {
        this.appendEnclosureNoticePage(mergedPdf, fontBold, fontRegular, {
          enclosureIndex,
          docLabel,
          title,
          categoryLabel,
          fileName: att.fileName,
          fileSize: att.fileSize,
          detailLine: att.fileUrl
            ? `External Document URL: ${att.fileUrl}`
            : 'No local binary file stored for this enclosure.',
        });
        continue;
      }

      const absPath = path.resolve(uploadRoot, att.storagePath);
      if (!absPath.startsWith(`${uploadRoot}${path.sep}`)) {
        this.appendEnclosureNoticePage(mergedPdf, fontBold, fontRegular, {
          enclosureIndex,
          docLabel,
          title,
          categoryLabel,
          fileName: att.fileName,
          fileSize: att.fileSize,
          detailLine: 'Enclosure skipped due to invalid storage path.',
        });
        continue;
      }

      let fileBytes: Buffer;
      try {
        fileBytes = await fsPromises.readFile(absPath);
      } catch {
        this.appendEnclosureNoticePage(mergedPdf, fontBold, fontRegular, {
          enclosureIndex,
          docLabel,
          title,
          categoryLabel,
          fileName: att.fileName,
          fileSize: att.fileSize,
          detailLine: 'Attached file could not be located on storage.',
        });
        continue;
      }

      const kind = this.detectAttachmentKind(att, fileBytes);
      if (kind === 'pdf') {
        try {
          const attachedPdf = await PdfLibDocument.load(fileBytes, {
            ignoreEncryption: true,
          });
          const copiedPages = await mergedPdf.copyPages(
            attachedPdf,
            attachedPdf.getPageIndices(),
          );
          copiedPages.forEach((page) => mergedPdf.addPage(page));
        } catch {
          this.appendEnclosureNoticePage(mergedPdf, fontBold, fontRegular, {
            enclosureIndex,
            docLabel,
            title,
            categoryLabel,
            fileName: att.fileName,
            fileSize: att.fileSize,
            detailLine:
              'PDF enclosure is encrypted or malformed and could not be merged inline.',
          });
        }
        continue;
      }

      if (kind === 'png' || kind === 'jpg' || kind === 'webp') {
        try {
          const pngOrJpgBytes =
            kind === 'webp' ? await this.convertWebpToPng(absPath) : fileBytes;
          const isPng =
            kind === 'png' ||
            kind === 'webp' ||
            this.hasPngSignature(pngOrJpgBytes);
          const embeddedImg = isPng
            ? await mergedPdf.embedPng(pngOrJpgBytes)
            : await mergedPdf.embedJpg(pngOrJpgBytes);

          const page = mergedPdf.addPage([595.28, 841.89]);
          const margin = 36;
          const maxW = 595.28 - margin * 2;
          const headerBandY = 841.89 - margin - 26;

          page.drawText(
            `Enclosure #${enclosureIndex}: ${title} (${categoryLabel})`,
            {
              x: margin,
              y: headerBandY + 12,
              size: 9.5,
              font: fontBold,
              color: rgb(0, 0, 0),
            },
          );
          page.drawText(`${docLabel} • File: ${att.fileName}`, {
            x: margin,
            y: headerBandY + 1,
            size: 7.5,
            font: fontRegular,
            color: rgb(0.28, 0.33, 0.41),
          });
          page.drawLine({
            start: { x: margin, y: headerBandY - 5 },
            end: { x: 595.28 - margin, y: headerBandY - 5 },
            thickness: 0.75,
            color: rgb(0, 0, 0),
          });

          const availH = headerBandY - margin - 14;
          const scale = Math.min(
            maxW / embeddedImg.width,
            availH / embeddedImg.height,
            1,
          );
          const drawW = embeddedImg.width * scale;
          const drawH = embeddedImg.height * scale;
          const drawX = margin + (maxW - drawW) / 2;
          const drawY = margin + (availH - drawH) / 2;

          page.drawImage(embeddedImg, {
            x: drawX,
            y: drawY,
            width: drawW,
            height: drawH,
          });
        } catch {
          this.appendEnclosureNoticePage(mergedPdf, fontBold, fontRegular, {
            enclosureIndex,
            docLabel,
            title,
            categoryLabel,
            fileName: att.fileName,
            fileSize: att.fileSize,
            detailLine:
              'Image enclosure could not be decoded for inline PDF embedding.',
          });
        }
        continue;
      }

      this.appendEnclosureNoticePage(mergedPdf, fontBold, fontRegular, {
        enclosureIndex,
        docLabel,
        title,
        categoryLabel,
        fileName: att.fileName,
        fileSize: att.fileSize,
        detailLine:
          'Non-PDF/image enclosure (e.g., DOCX) — download the original file from the ERP Notesheet view.',
      });
    }

    const combinedBytes = await mergedPdf.save();
    return Buffer.from(combinedBytes);
  }

  private hasPngSignature(bytes: Buffer): boolean {
    return (
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47
    );
  }

  private detectAttachmentKind(
    att: NotesheetAttachment,
    bytes: Buffer,
  ): 'pdf' | 'png' | 'jpg' | 'webp' | 'other' {
    if (bytes.subarray(0, 4).toString('ascii') === '%PDF') return 'pdf';
    if (this.hasPngSignature(bytes)) return 'png';
    if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      return 'jpg';
    }
    if (
      bytes.length >= 12 &&
      bytes.subarray(0, 4).toString('ascii') === 'RIFF' &&
      bytes.subarray(8, 12).toString('ascii') === 'WEBP'
    ) {
      return 'webp';
    }

    const mime = (att.mimeType ?? '').toLowerCase();
    const ext = path.extname(att.fileName || '').toLowerCase();
    if (mime === 'application/pdf' || ext === '.pdf') return 'pdf';
    if (mime === 'image/png' || ext === '.png') return 'png';
    if (mime === 'image/jpeg' || ext === '.jpg' || ext === '.jpeg') return 'jpg';
    if (mime === 'image/webp' || ext === '.webp') return 'webp';
    return 'other';
  }

  private async convertWebpToPng(sourcePath: string): Promise<Buffer> {
    const tempOut = path.join(os.tmpdir(), `webp-to-png-${randomUUID()}.png`);
    try {
      await execFileAsync(
        'python3',
        [
          '-c',
          'import sys; from PIL import Image; Image.MAX_IMAGE_PIXELS = 25000000; Image.open(sys.argv[1]).convert("RGBA").save(sys.argv[2], "PNG")',
          sourcePath,
          tempOut,
        ],
        { timeout: 10000 },
      );
      return await fsPromises.readFile(tempOut);
    } finally {
      await fsPromises.unlink(tempOut).catch(() => undefined);
    }
  }

  private appendEnclosureNoticePage(
    mergedPdf: PdfLibDocument,
    fontBold: Awaited<ReturnType<PdfLibDocument['embedFont']>>,
    fontRegular: Awaited<ReturnType<PdfLibDocument['embedFont']>>,
    info: {
      enclosureIndex: number;
      docLabel: string;
      title: string;
      categoryLabel: string;
      fileName: string;
      fileSize: number | null;
      detailLine: string;
    },
  ): void {
    const page = mergedPdf.addPage([595.28, 841.89]);
    const margin = 42;
    const boxW = 595.28 - margin * 2;
    const topY = 841.89 - margin;

    page.drawRectangle({
      x: margin,
      y: topY - 140,
      width: boxW,
      height: 140,
      borderWidth: 1,
      borderColor: rgb(0, 0, 0),
    });
    page.drawText(
      `ENCLOSURE #${info.enclosureIndex} REFERENCE (${info.docLabel})`,
      {
        x: margin + 14,
        y: topY - 26,
        size: 11,
        font: fontBold,
        color: rgb(0, 0, 0),
      },
    );
    page.drawText(`Title / Label: ${info.title}`, {
      x: margin + 14,
      y: topY - 50,
      size: 9.5,
      font: fontRegular,
      color: rgb(0.1, 0.1, 0.1),
    });
    page.drawText(`Enclosure Type: ${info.categoryLabel}`, {
      x: margin + 14,
      y: topY - 68,
      size: 9.5,
      font: fontRegular,
      color: rgb(0.1, 0.1, 0.1),
    });
    page.drawText(
      `File: ${info.fileName}${info.fileSize ? ` (${formatFileSize(info.fileSize)})` : ''}`,
      {
        x: margin + 14,
        y: topY - 86,
        size: 9.5,
        font: fontRegular,
        color: rgb(0.1, 0.1, 0.1),
      },
    );
    page.drawText(info.detailLine, {
      x: margin + 14,
      y: topY - 110,
      size: 8.5,
      font: fontRegular,
      color: rgb(0.28, 0.33, 0.41),
      maxWidth: boxW - 28,
    });
  }

  private renderDocument(
    doc: PDFKit.PDFDocument,
    notesheet: Notesheet,
    verifyToken: string,
    qrBuffer: Buffer,
    approvalSummary: ReturnType<typeof buildApprovalSummary>,
  ): void {
    const pageWidth =
      doc.page.width - doc.page.margins.left - doc.page.margins.right;
    const leftX = doc.page.margins.left;

    // 1. Top 3-Column Bordered Header Grid
    const headerTop = doc.y;
    const sideColW = 76;
    const centerBoxX = leftX + sideColW;
    const centerBoxW = pageWidth - sideColW * 2;
    const headerH = 74;

    doc.rect(leftX, headerTop, sideColW, headerH).lineWidth(0.6).stroke('#000000');
    doc.rect(centerBoxX, headerTop, centerBoxW, headerH).lineWidth(0.6).stroke('#000000');
    doc
      .rect(centerBoxX + centerBoxW, headerTop, sideColW, headerH)
      .lineWidth(0.6)
      .stroke('#000000');

    if (this.logoBuffer) {
      doc.image(this.logoBuffer, leftX + 10, headerTop + 9, {
        fit: [56, 56],
        align: 'center',
        valign: 'center',
      });
    }

    const qrX = centerBoxX + centerBoxW + (sideColW - 56) / 2;
    doc.image(qrBuffer, qrX, headerTop + 4, {
      width: 56,
      height: 56,
    });
    doc
      .font('Helvetica')
      .fontSize(6.5)
      .fillColor('#334155')
      .text('Scan to Verify', centerBoxX + centerBoxW, headerTop + 62, {
        width: sideColW,
        align: 'center',
      });

    const universityName = (
      notesheet.university?.name ?? 'UNIVERSITY ERP SYSTEM'
    ).toUpperCase();
    const instituteName = (
      notesheet.institute?.name ??
      notesheet.department?.name ??
      'ACADEMIC & ADMINISTRATIVE DIVISION'
    ).toUpperCase();

    doc
      .font('Helvetica-Bold')
      .fontSize(11)
      .fillColor('#0f172a')
      .text(universityName, centerBoxX + 6, headerTop + 10, {
        width: centerBoxW - 12,
        align: 'center',
      });
    doc
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .fillColor('#1e293b')
      .text(instituteName, centerBoxX + 6, doc.y + 2, {
        width: centerBoxW - 12,
        align: 'center',
      });
    const titleBandW = 148;
    const titleBandX = centerBoxX + (centerBoxW - titleBandW) / 2;
    const titleBandY = doc.y + 6;
    doc
      .rect(titleBandX, titleBandY, titleBandW, 18)
      .fillAndStroke('#f1f5f9', '#0f172a');
    doc
      .font('Helvetica-Bold')
      .fontSize(10.5)
      .fillColor('#0f172a')
      .text('OFFICIAL NOTESHEET', titleBandX + 4, titleBandY + 3.5, {
        width: titleBandW - 8,
        align: 'center',
      });

    doc.y = headerTop + headerH + 5;

    const statusTheme = getPdfStatusTheme(notesheet.status);

    // Metadata 4-column Excel-style bordered table
    const metaRows: Array<{
      l1: string;
      v1: string;
      v1Bold?: boolean;
      l2: string;
      v2: string;
      v2Bold?: boolean;
      v2IsStatus?: boolean;
    }> = [
      {
        l1: 'Notesheet Number:',
        v1: notesheet.outwardNumber ?? 'DRAFT (NOT YET SUBMITTED)',
        v1Bold: true,
        l2: 'Date:',
        v2: formatPdfDate(notesheet.submittedAt ?? notesheet.createdAt),
      },
      {
        l1: 'R.O Inward Number:',
        v1: notesheet.inwardNumber ?? 'Not Assigned Yet',
        l2: 'Priority:',
        v2: toTitleCaseLabel(notesheet.priority),
      },
      {
        l1: 'Initiated By:',
        v1: `${notesheet.initiatorUser?.fullName ?? `User #${notesheet.initiatorUserId}`}${
          notesheet.initiatorUser?.designation
            ? ` (${notesheet.initiatorUser.designation})`
            : ''
        }`,
        l2: 'Status:',
        v2:
          NOTESHEET_STATUS_LABELS[notesheet.status] ??
          toTitleCaseLabel(notesheet.status),
        v2Bold: true,
        v2IsStatus: true,
      },
      {
        l1: 'Department / Office:',
        v1: notesheet.department?.name ?? `Dept #${notesheet.departmentId}`,
        l2: 'Verification ID:',
        v2: verifyToken,
        v2Bold: true,
      },
      {
        l1: 'Document Version:',
        v1: `v${notesheet.version}`,
        l2: 'Notesheet Type:',
        v2:
          NOTESHEET_TYPE_LABELS[notesheet.notesheetType] ??
          toTitleCaseLabel(notesheet.notesheetType),
      },
    ];

    const col1LabelW = 96;
    const col1ValW = 174;
    const col2LabelW = 84;
    const col2ValW = pageWidth - col1LabelW - col1ValW - col2LabelW;
    const metaCols = [col1LabelW, col1ValW, col2LabelW, col2ValW];

    for (const row of metaRows) {
      doc.font(row.v1Bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(7.6);
      const h1 = doc.heightOfString(row.v1, { width: col1ValW - 10 });
      doc.font(row.v2Bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(7.6);
      const h2 = doc.heightOfString(row.v2, { width: col2ValW - 10 });
      const rowH = Math.max(15, Math.ceil(Math.max(h1, h2)) + 6);
      const rowY = doc.y;

      const cellSpecs: Array<{
        text: string;
        w: number;
        isLabel: boolean;
        isBold: boolean;
        isStatus?: boolean;
      }> = [
        { text: row.l1, w: metaCols[0], isLabel: true, isBold: true },
        { text: row.v1, w: metaCols[1], isLabel: false, isBold: Boolean(row.v1Bold) },
        { text: row.l2, w: metaCols[2], isLabel: true, isBold: true },
        {
          text: row.v2,
          w: metaCols[3],
          isLabel: false,
          isBold: Boolean(row.v2Bold),
          isStatus: Boolean(row.v2IsStatus),
        },
      ];

      let cx = leftX;
      for (const cell of cellSpecs) {
        if (cell.isLabel) {
          doc
            .rect(cx, rowY, cell.w, rowH)
            .lineWidth(0.45)
            .fillAndStroke('#f8fafc', '#cbd5e1');
        } else {
          doc.rect(cx, rowY, cell.w, rowH).lineWidth(0.45).stroke('#cbd5e1');
        }
        if (cell.isStatus) {
          const pillW = Math.min(
            cell.w - 8,
            Math.ceil(
              doc.font('Helvetica-Bold').fontSize(7.2).widthOfString(cell.text) + 10,
            ),
          );
          doc
            .rect(cx + 4, rowY + 2, pillW, rowH - 4)
            .lineWidth(0.65)
            .fillAndStroke(statusTheme.fill, statusTheme.border);
          doc
            .font('Helvetica-Bold')
            .fontSize(7.2)
            .fillColor(statusTheme.text)
            .text(cell.text, cx + 6, rowY + 3.5, {
              width: pillW - 4,
              align: 'center',
              lineBreak: false,
              ellipsis: true,
            });
        } else {
          doc
            .font(cell.isBold ? 'Helvetica-Bold' : 'Helvetica')
            .fontSize(7.6)
            .fillColor(cell.isBold ? '#0f172a' : '#1e293b')
            .text(cell.text, cx + 5, rowY + 3, { width: cell.w - 10 });
        }
        cx += cell.w;
      }

    doc.y = rowY + rowH;
    }

    // Crisp outer frame around metadata table
    const metaRowCount = metaRows.length;
    if (metaRowCount > 0) {
      // Top-level outer framing preserved via individual edges on header/sections; keep light inner cells clean
    }

    doc.y += 5;

    // 2.5 Sanction & Amount Progression Callout Strip (Semantic Color + B&W Contrast Safe)
    const cmp = buildFinancialComparisonSummary(notesheet);
    const isRejected = notesheet.status === NotesheetStatus.REJECTED;
    const calloutH = notesheet.hasFinancialExpenditure ? 44 : 30;
    this.ensureSpace(doc, calloutH + 6);
    const calloutY = doc.y;
    doc
      .rect(leftX, calloutY, pageWidth, 17)
      .lineWidth(0.75)
      .fillAndStroke(statusTheme.fill, statusTheme.border);
    doc
      .rect(leftX, calloutY, pageWidth, calloutH)
      .lineWidth(1.25)
      .stroke(statusTheme.border);

    const statusTag = cmp.isFinalSanctioned
      ? '[FINAL SANCTION] APPROVED & LOCKED · R.O FOLLOW-UP'
      : isRejected
        ? `[REJECTED AT ${notesheet.currentStepRole ?? 'REVIEW'}] -> RETURNED`
        : `[PENDING FINAL SANCTION] STAGE: ${notesheet.currentStepRole ?? toTitleCaseLabel(notesheet.status).toUpperCase()} (RO CHANNEL)`;

    doc
      .font('Helvetica-Bold')
      .fontSize(7.8)
      .fillColor(statusTheme.text)
      .text('SANCTION & FINAL APPROVAL SUMMARY', leftX + 6, calloutY + 4.5, {
        width: 185,
        lineBreak: false,
      })
      .text(statusTag, leftX + 190, calloutY + 4.5, {
        width: pageWidth - 196,
        align: 'right',
        lineBreak: false,
        ellipsis: true,
      });

    if (notesheet.hasFinancialExpenditure) {
      const gap = 4;
      const cardTop = calloutY + 20;
      const cardH = calloutH - 23;
      const cardW = (pageWidth - gap * 4) / 3;
      const hasRev = cmp.hasRevisedAmount && cmp.revisedAmount !== null;
      const revText = hasRev
        ? `${formatCurrencyINR(cmp.revisedAmount!)}${cmp.revisedVersion ? ` (v${cmp.revisedVersion})` : ''}`
        : 'No Revision';
      const finalText =
        cmp.isFinalSanctioned && cmp.finalSanctionedAmount !== null
          ? `${formatCurrencyINR(cmp.finalSanctionedAmount)} [LOCKED]`
          : 'Pending VP Sanction';

      const summaryCards: Array<{
        label: string;
        value: string;
        x: number;
        fill: string;
        border: string;
        textColor: string;
        isFinal?: boolean;
      }> = [
        {
          label: 'REQUESTED AMOUNT (v1)',
          value: formatCurrencyINR(cmp.originalRequestedAmount),
          x: leftX + gap,
          fill: '#f8fafc',
          border: '#334155',
          textColor: '#0f172a',
        },
        {
          label: 'REVISED / ENDORSED',
          value: revText,
          x: leftX + gap * 2 + cardW,
          fill: hasRev ? '#fffbeb' : '#eff6ff',
          border: hasRev ? '#b45309' : '#1d4ed8',
          textColor: hasRev ? '#78350f' : '#1e3a8a',
        },
        {
          label: 'FINAL SANCTIONED AMOUNT (VP)',
          value: finalText,
          x: leftX + gap * 3 + cardW * 2,
          fill: isRejected ? '#fef2f2' : '#ecfdf5',
          border: isRejected ? '#b91c1c' : '#047857',
          textColor: isRejected ? '#7f1d1d' : '#064e3b',
          isFinal: true,
        },
      ];

      for (const sc of summaryCards) {
        doc
          .rect(sc.x, cardTop, cardW, cardH)
          .lineWidth(sc.isFinal ? 1.3 : 0.65)
          .fillAndStroke(sc.fill, sc.border);
        doc
          .font('Helvetica-Bold')
          .fontSize(6.4)
          .fillColor(sc.textColor)
          .text(sc.label, sc.x + 5, cardTop + 3, { width: cardW - 10 });
        doc
          .font('Helvetica-Bold')
          .fontSize(sc.isFinal ? 8.5 : 8)
          .fillColor(sc.textColor)
          .text(sc.value, sc.x + 5, cardTop + 13, {
            width: cardW - 10,
            lineBreak: false,
            ellipsis: true,
          });
      }
    } else {
      doc
        .font('Helvetica-Bold')
        .fontSize(7.5)
        .fillColor('#0f172a')
        .text(
          'Financial Implication: Non-Financial / Final Sanction Authority: Vice President.',
          leftX + 6,
          calloutY + 21,
          { width: pageWidth - 12 },
        );
    }

    doc.y = calloutY + calloutH + 8;

    // 3. Subject 2-Cell Bordered Row
    const subjectLabelW = 96;
    const subjectValW = pageWidth - subjectLabelW;
    const subjectTextH = doc
      .font('Helvetica-Bold')
      .fontSize(9)
      .heightOfString(notesheet.subject, { width: subjectValW - 12 });
    const subjectRowH = Math.max(20, Math.ceil(subjectTextH) + 8);
    this.ensureSpace(doc, subjectRowH + 8);
    const subjY = doc.y;
    doc
      .rect(leftX, subjY, subjectLabelW, subjectRowH)
      .lineWidth(0.55)
      .fillAndStroke('#f1f5f9', '#0f172a');
    doc
      .rect(leftX + subjectLabelW, subjY, subjectValW, subjectRowH)
      .lineWidth(0.55)
      .stroke('#0f172a');
    doc
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .fillColor('#0f172a')
      .text('SUBJECT:', leftX + 5, subjY + 5, { width: subjectLabelW - 10 });
    doc
      .font('Helvetica-Bold')
      .fontSize(9)
      .fillColor('#0f172a')
      .text(notesheet.subject, leftX + subjectLabelW + 6, subjY + 5, {
        width: subjectValW - 12,
      });
    doc.y = subjY + subjectRowH + 8;

    // Section 1: Bordered Header + Content Box
    this.renderBorderedTextSection(
      doc,
      '1. PROPOSAL & REQUIREMENT SUMMARY',
      notesheet.description,
      leftX,
      pageWidth,
    );

    // Section 2: Bordered Header + Content Box
    this.renderBorderedTextSection(
      doc,
      '2. PURPOSE & ACADEMIC / ADMINISTRATIVE JUSTIFICATION',
      notesheet.detailedJustification,
      leftX,
      pageWidth,
      notesheet.requestedAction
        ? `Requested Action / Sanction Sought: ${notesheet.requestedAction}`
        : undefined,
    );

    // Section 3: Financial & Budget Grid
    this.renderSectionHeading(
      doc,
      '3. FINANCIAL IMPLICATION & ITEMIZED BREAKDOWN',
      leftX,
      pageWidth,
    );

    if (!notesheet.hasFinancialExpenditure) {
      const naH = 22;
      this.ensureSpace(doc, naH + 8);
      const naY = doc.y;
      doc.rect(leftX, naY, pageWidth, naH).lineWidth(0.55).stroke('#000000');
      doc
        .font('Helvetica-Oblique')
        .fontSize(8.5)
        .fillColor('#475569')
        .text(
          'Not Applicable / No Financial Expenditure Involved.',
          leftX + 6,
          naY + 6,
          { width: pageWidth - 12 },
        );
      doc.y = naY + naH + 8;
    } else {
      this.renderFinancialTable(doc, notesheet, leftX, pageWidth);
    }

    // Section 4: Approval & Signature Blocks (keep all blocks together on one page)
    const signatureRows = Math.ceil(approvalSummary.blocks.length / 3);
    const signatureSectionHeight = 16 + signatureRows * 72 + 5;
    this.ensureSpace(doc, signatureSectionHeight);
    this.renderSectionHeading(
      doc,
      '4. OFFICIAL APPROVAL & SIGNATURE BLOCKS',
      leftX,
      pageWidth,
    );
    this.renderSignatureBlocks(doc, approvalSummary.blocks, leftX, pageWidth);

    // Section 5: Remarks / Modification Box (Concise Print Format)
    this.renderRemarksSection(
      doc,
      notesheet,
      approvalSummary,
      cmp.isFinalSanctioned,
      leftX,
      pageWidth,
    );

    // Section 6: Annexures
    this.ensureSpace(doc, 38);
    this.renderSectionHeading(
      doc,
      '6. ENCLOSED SUPPORTING DOCUMENTS / ANNEXURES',
      leftX,
      pageWidth,
    );
    this.renderAnnexuresTable(doc, notesheet, leftX, pageWidth);

    // Authenticity statement
    this.ensureSpace(doc, 22);
    doc.y += 4;
    doc
      .font('Helvetica-Oblique')
      .fontSize(7)
      .fillColor('#475569')
      .text(
        `"This document is an authentic electronic administrative record of ${
          notesheet.university?.name ?? 'the University'
        }. The recorded cryptographic approval trail is legally valid and binding under University administrative statutes."`,
        leftX,
        doc.y,
        { width: pageWidth, align: 'center' },
      );
  }

  private renderSectionHeading(
    doc: PDFKit.PDFDocument,
    title: string,
    leftX: number,
    pageWidth: number,
  ): void {
    const barH = 15;
    this.ensureSpace(doc, barH + 26);
    const barY = doc.y;
    doc
      .rect(leftX, barY, pageWidth, barH)
      .lineWidth(0.55)
      .fillAndStroke('#f1f5f9', '#0f172a');
    doc
      .font('Helvetica-Bold')
      .fontSize(8)
      .fillColor('#0f172a')
      .text(title, leftX + 6, barY + 3.5, { width: pageWidth - 12 });
    doc.y = barY + barH;
  }

  private renderRemarksSection(
    doc: PDFKit.PDFDocument,
    notesheet: Notesheet,
    approvalSummary: ReturnType<typeof buildApprovalSummary>,
    isFinalSanctioned: boolean,
    leftX: number,
    pageWidth: number,
  ): void {
    const remarksNotes = approvalSummary.remarksNotes;
    const entries: Array<{
      action: string;
      tag: string;
      prefix: string | null;
      message: string;
    }> = [];

    if (notesheet.routingNotes?.trim()) {
      entries.push({
        action: 'ROUTING',
        tag: 'ROUTING NOTES',
        prefix: null,
        message: notesheet.routingNotes.trim(),
      });
    }
    for (const r of remarksNotes) {
      const tag =
        r.action === NotesheetAction.APPROVED
          ? 'FINAL SANCTION'
          : r.action === NotesheetAction.INWARD_ASSIGNED
            ? 'R.O INWARD'
            : r.hasRevision || r.remarks.includes('[Revised')
              ? 'REVISION'
              : r.action === NotesheetAction.RETURNED_FOR_REVISION
                ? 'RETURNED'
                : r.action;
      entries.push({
        action: r.action,
        tag,
        prefix: `[v${r.version} | ${r.role ?? 'SYSTEM'} — ${r.actorName ?? 'User'}]:`,
        message: r.remarks,
      });
    }
    if (isFinalSanctioned) {
      const roBlock = approvalSummary.blocks.find(
        (b) => b.role === RoleCode.RO_OFFICE,
      );
      const roActorName = roBlock?.actorName ?? 'Registrar Office';
      entries.push({
        action: 'POST_SANCTION',
        tag: 'POST-SANCTION ROUTING',
        prefix: `[v${notesheet.version} | ${RoleCode.RO_OFFICE} — ${roActorName}]:`,
        message:
          'Sanctioned by Vice President -> Routed to R.O Office for follow-up.',
      });
    }

    if (entries.length === 0) {
      const boxH = 18;
      this.ensureSpace(doc, boxH + 18);
      this.renderSectionHeading(
        doc,
        '5. REMARKS / MODIFICATION, IF ANY',
        leftX,
        pageWidth,
      );
      const boxY = doc.y;
      doc
        .rect(leftX, boxY, pageWidth, boxH)
        .lineWidth(0.55)
        .stroke('#0f172a');
      doc
        .font('Helvetica-Oblique')
        .fontSize(7.5)
        .fillColor('#64748b')
        .text('None recorded.', leftX + 6, boxY + 5, {
          width: pageWidth - 12,
        });
      doc.y = boxY + boxH + 5;
      return;
    }

    const badgeColW = 104;
    const textX = leftX + badgeColW + 8;
    const textW = pageWidth - badgeColW - 14;

    const rowLayouts = entries.map((entry) => {
      const combinedText = entry.prefix
        ? `${entry.prefix} ${entry.message}`
        : entry.message;
      const bodyFont =
        entry.action === NotesheetAction.APPROVED
          ? 'Helvetica-Bold'
          : 'Helvetica';
      const textH = doc
        .font(bodyFont)
        .fontSize(7.3)
        .heightOfString(combinedText, { width: textW });
      const rowH = Math.max(15, Math.ceil(textH) + 5);
      return {
        ...entry,
        combinedText,
        bodyFont,
        theme: getPdfRemarkTheme(entry.action, entry.tag),
        rowH,
      };
    });

    const totalH =
      rowLayouts.reduce((sum, r) => sum + r.rowH, 0) + 4;
    this.ensureSpace(doc, Math.min(totalH + 20, 220));
    this.renderSectionHeading(
      doc,
      '5. REMARKS / MODIFICATION, IF ANY',
      leftX,
      pageWidth,
    );

    let containerTop = doc.y;
    let cursorY = containerTop + 2;

    rowLayouts.forEach((row, index) => {
      if (cursorY + row.rowH > doc.page.height - doc.page.margins.bottom - 28) {
        doc
          .rect(leftX, containerTop, pageWidth, cursorY - containerTop + 2)
          .lineWidth(0.55)
          .stroke('#0f172a');
        doc.addPage();
        containerTop = doc.y;
        cursorY = containerTop + 2;
      }

      if (index > 0 && cursorY > containerTop + 2) {
        doc
          .moveTo(leftX, cursorY)
          .lineTo(leftX + pageWidth, cursorY)
          .lineWidth(0.35)
          .stroke('#e2e8f0');
      }

      const pillW = Math.min(
        badgeColW - 4,
        Math.max(
          44,
          Math.ceil(
            doc.font('Helvetica-Bold').fontSize(5.7).widthOfString(row.tag) + 8,
          ),
        ),
      );
      doc
        .rect(leftX + 5, cursorY + 2.5, pillW, 10)
        .lineWidth(row.action === NotesheetAction.APPROVED ? 0.9 : 0.55)
        .fillAndStroke(row.theme.fill, row.theme.border);
      doc
        .font('Helvetica-Bold')
        .fontSize(5.7)
        .fillColor(row.theme.text)
        .text(row.tag, leftX + 6, cursorY + 5, {
          width: pillW - 2,
          align: 'center',
          lineBreak: false,
        });

      doc
        .font(row.bodyFont)
        .fontSize(7.3)
        .fillColor('#0f172a')
        .text(row.combinedText, textX, cursorY + 3.5, {
          width: textW,
        });

      cursorY += row.rowH;
    });

    const boxBottom = cursorY + 2;
    doc
      .rect(leftX, containerTop, pageWidth, boxBottom - containerTop)
      .lineWidth(0.55)
      .stroke('#0f172a');
    doc.y = boxBottom + 5;
  }

  private renderBorderedTextSection(
    doc: PDFKit.PDFDocument,
    title: string,
    bodyText: string,
    leftX: number,
    pageWidth: number,
    footerNote?: string,
  ): void {
    const textH = doc
      .font('Helvetica')
      .fontSize(8.5)
      .heightOfString(bodyText, { width: pageWidth - 12 });
    const bodyH = Math.max(24, Math.ceil(textH) + 10);
    const noteH = footerNote
      ? Math.max(
          18,
          Math.ceil(
            doc
              .font('Helvetica')
              .fontSize(8)
              .heightOfString(footerNote, { width: pageWidth - 12 }),
          ) + 8,
        )
      : 0;

    this.ensureSpace(doc, 17 + bodyH + noteH + 8);
    this.renderSectionHeading(doc, title, leftX, pageWidth);
    const contentY = doc.y;
    doc.rect(leftX, contentY, pageWidth, bodyH).lineWidth(0.55).stroke('#000000');
    doc
      .font('Helvetica')
      .fontSize(8.5)
      .fillColor('#1e293b')
      .text(bodyText, leftX + 6, contentY + 5, {
        width: pageWidth - 12,
        align: 'justify',
      });
    doc.y = contentY + bodyH;

    if (footerNote) {
      const noteY = doc.y;
      doc
        .rect(leftX, noteY, pageWidth, noteH)
        .lineWidth(0.55)
        .stroke('#000000');
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor('#1e293b')
        .text(footerNote, leftX + 6, noteY + 4, { width: pageWidth - 12 });
      doc.y = noteY + noteH;
    }

    doc.y += 5;
  }

  private renderFinancialTable(
    doc: PDFKit.PDFDocument,
    notesheet: Notesheet,
    leftX: number,
    pageWidth: number,
  ): void {
    const items = notesheet.items ?? [];
    const generalItems = items.filter(
      (item) => item.itemType !== NotesheetItemType.EXPERT_TA,
    );
    const expertItems = items.filter(
      (item) => item.itemType === NotesheetItemType.EXPERT_TA,
    );

    if (generalItems.length > 0 || expertItems.length === 0) {
      const colWidths = [38, pageWidth - 38 - 68 - 90 - 95, 68, 90, 95];
      const headers = [
        'Sr. No.',
        'Item Description',
        'Qty.',
        'Unit Rate (Rs.)',
        'Total Amount (Rs.)',
      ];

      this.drawTableRow(doc, leftX, colWidths, headers, true);

      for (const item of generalItems) {
        const qtyStr = `${Number(item.qty)}${item.unitLabel ? ` (${item.unitLabel})` : ''}`;
        this.drawTableRow(
          doc,
          leftX,
          colWidths,
          [
            String(item.srNo),
            item.itemDescription,
            qtyStr,
            formatCurrencyINR(item.unitRate),
            formatCurrencyINR(item.totalAmount),
          ],
          false,
        );
      }
    }

    if (expertItems.length > 0) {
      const expertColWidths = [
        30,
        92,
        pageWidth - 30 - 92 - 64 - 40 - 48 - 58 - 68,
        64,
        40,
        48,
        58,
        68,
      ];
      const expertHeaders = [
        'Sr.',
        'Expert Name',
        'Designation / Inst. / Purpose',
        'Honorarium',
        'km',
        'Rate/km',
        'TA (Rs.)',
        'Row Total',
      ];

      this.drawTableRow(doc, leftX, expertColWidths, expertHeaders, true);

      for (const item of expertItems) {
        const km = Number(item.travelDistanceKm ?? 0);
        const rate = Number(item.taRatePerKm ?? 0);
        const taAmt = item.taAmount ?? (km * rate).toFixed(2);
        this.drawTableRow(
          doc,
          leftX,
          expertColWidths,
          [
            String(item.srNo),
            item.expertName || item.itemDescription,
            item.expertDetails || '—',
            formatCurrencyINR(item.honorariumAmount ?? 0),
            String(km),
            formatCurrencyINR(rate),
            formatCurrencyINR(taAmt),
            formatCurrencyINR(item.totalAmount),
          ],
          false,
        );
      }
    }

    if (expertItems.length > 0) {
      const {
        generalTotalA,
        honorariumTotalB,
        taTotalC,
        grandTotal: grandTotalAbc,
      } = computeBreakdownFromEntities(items);

      this.ensureSpace(doc, 22);
      const stripY = doc.y;
      const stripH = 18;
      doc
        .rect(leftX, stripY, pageWidth, stripH)
        .lineWidth(0.55)
        .stroke('#000000');
      doc
        .font('Helvetica-Bold')
        .fontSize(7.5)
        .fillColor('#000000')
        .text(
          `General Items (A): ${formatCurrencyINR(generalTotalA)}  |  Honorarium (B): ${formatCurrencyINR(honorariumTotalB)}  |  TA (C): ${formatCurrencyINR(taTotalC)}  |  Grand Total (A+B+C): ${formatCurrencyINR(grandTotalAbc)}`,
          leftX + 6,
          stripY + 5,
          { width: pageWidth - 12 },
        );
      doc.y = stripY + stripH;
    }

    // Single compact Budget Metadata & Amount in Words strip (avoids duplicating top Section 2.5 amounts)
    const comparison = buildFinancialComparisonSummary(notesheet);
    const isFinalWordsAmt =
      comparison.isFinalSanctioned && comparison.finalSanctionedAmount !== null;
    const isRevWordsAmt =
      !isFinalWordsAmt &&
      comparison.hasRevisedAmount &&
      comparison.revisedAmount !== null;
    const amountForWords = isFinalWordsAmt
      ? comparison.finalSanctionedAmount!
      : isRevWordsAmt
        ? comparison.revisedAmount!
        : comparison.originalRequestedAmount;
    const wordsLabel = isFinalWordsAmt
      ? 'Final Sanctioned in Words:'
      : isRevWordsAmt
        ? 'Revised Amount in Words:'
        : 'Requested Amount in Words:';
    const budgetStatusText =
      BUDGET_STATUS_LABELS[notesheet.budgetStatus] ??
      toTitleCaseLabel(notesheet.budgetStatus);
    const metaParts: string[] = [];
    if (notesheet.budgetHead?.trim()) {
      metaParts.push(`Budget Head: ${notesheet.budgetHead.trim()}`);
    }
    if (notesheet.expenseCategory?.trim()) {
      metaParts.push(`Category: ${notesheet.expenseCategory.trim()}`);
    }
    if (notesheet.payeeName?.trim()) {
      metaParts.push(`Payee: ${notesheet.payeeName.trim()}`);
    }
    metaParts.push(`Budget Status: ${budgetStatusText}`);
    if (notesheet.paymentStatus && notesheet.paymentStatus !== 'NOT_APPLICABLE') {
      metaParts.push(
        notesheet.paymentStatus === 'PAID'
          ? `Payment: PAID${notesheet.paymentReference ? ` (${notesheet.paymentReference})` : ''}`
          : 'Payment: PENDING PAYMENT',
      );
    }
    if (notesheet.expensePurpose?.trim()) {
      metaParts.push(`Purpose: ${notesheet.expensePurpose.trim()}`);
    }
    const metaLine = metaParts.join('   |   ');
    const wordsLine = `${wordsLabel} ${numberToIndianWords(amountForWords)}`;
    const stripTextH = Math.ceil(
      doc
        .font('Helvetica')
        .fontSize(7.4)
        .heightOfString(`${wordsLine}\n${metaLine}`, { width: pageWidth - 12 }),
    );
    const summaryStripH = Math.max(22, stripTextH + 7);
    this.ensureSpace(doc, summaryStripH + 6);
    const boxY = doc.y;
    doc
      .rect(leftX, boxY, pageWidth, summaryStripH)
      .lineWidth(0.5)
      .stroke('#334155');
    doc
      .font('Helvetica-Bold')
      .fontSize(7.4)
      .fillColor('#0f172a')
      .text(wordsLine, leftX + 6, boxY + 3.5, { width: pageWidth - 12 });
    doc
      .font('Helvetica')
      .fontSize(7.2)
      .fillColor('#334155')
      .text(metaLine, leftX + 6, boxY + 13.5, { width: pageWidth - 12 });

    doc.y = boxY + summaryStripH + 5;

    const ft = notesheet.fundTransferDetails;
    if (ft && Object.values(ft).some((v) => v !== null && v !== undefined && v !== '')) {
      this.renderFundTransferDetailsGrid(doc, ft, leftX, pageWidth);
    }
  }

  private renderFundTransferDetailsGrid(
    doc: PDFKit.PDFDocument,
    ft: NonNullable<Notesheet['fundTransferDetails']>,
    leftX: number,
    pageWidth: number,
  ): void {
    this.ensureSpace(doc, 105);
    this.renderSectionHeading(
      doc,
      'FUND TRANSFER / REIMBURSEMENT & POLICY DETAILS',
      leftX,
      pageWidth,
    );
    const ftRows: Array<[string, string, string, string]> = [
      [
        'Beneficiary Name:',
        ft.beneficiaryName || '—',
        'Account Type:',
        ft.accountType ? (ft.accountType === 'SB' ? 'Savings (SB)' : 'Current (CB)') : '—',
      ],
      [
        'Account Number:',
        ft.accountNumber || '—',
        'IFSC Code:',
        ft.ifscCode || '—',
      ],
      [
        'Bank & Branch:',
        ft.bankBranchName || '—',
        'Concerned Person:',
        ft.concernedPersonContact || '—',
      ],
    ];
    const col1L = 96;
    const col1V = 174;
    const col2L = 86;
    const col2V = pageWidth - col1L - col1V - col2L;
    const widths = [col1L, col1V, col2L, col2V];

    for (const [l1, v1, l2, v2] of ftRows) {
      this.drawTableRow(doc, leftX, widths, [l1, v1, l2, v2], false);
    }

    if (ft.purpose || ft.policyRateReference) {
      const noteText = [
        ft.purpose ? `Purpose: ${ft.purpose}` : null,
        ft.policyRateReference ? `Policy Rate Ref / Notes: ${ft.policyRateReference}` : null,
      ]
        .filter(Boolean)
        .join('\n');
      const noteH = Math.max(
        20,
        Math.ceil(
          doc.font('Helvetica').fontSize(7.5).heightOfString(noteText, { width: pageWidth - 12 }),
        ) + 8,
      );
      this.ensureSpace(doc, noteH + 6);
      const ny = doc.y;
      doc.rect(leftX, ny, pageWidth, noteH).lineWidth(0.55).stroke('#000000');
      doc
        .font('Helvetica')
        .fontSize(7.5)
        .fillColor('#1e293b')
        .text(noteText, leftX + 6, ny + 4, { width: pageWidth - 12 });
      doc.y = ny + noteH;
    }

    doc.y += 8;
  }

  private renderSignatureBlocks(
    doc: PDFKit.PDFDocument,
    blocks: ApprovalSignatureBlock[],
    leftX: number,
    pageWidth: number,
  ): void {
    const cols = 3;
    const baseCardW = pageWidth / cols;
    const cardH = 72;

    for (let i = 0; i < blocks.length; i += cols) {
      this.ensureSpace(doc, cardH + 2);
      const rowY = doc.y;
      const rowBlocks = blocks.slice(i, i + cols);

      let cursorX = leftX;
      rowBlocks.forEach((block, idx) => {
        const isLastInShortRow =
          idx === rowBlocks.length - 1 && rowBlocks.length < cols;
        const w = isLastInShortRow ? leftX + pageWidth - cursorX : baseCardW;
        this.drawSignatureCard(doc, block, cursorX, rowY, w, cardH);
        cursorX += w;
      });

      doc.y = rowY + cardH;
    }

    doc.y += 5;
  }

  private drawSignatureCard(
    doc: PDFKit.PDFDocument,
    block: ApprovalSignatureBlock,
    x: number,
    y: number,
    w: number,
    h: number,
  ): void {
    const isVpBlock = block.role === RoleCode.VICE_PRESIDENT;
    const cardFill = isVpBlock
      ? block.status === 'SIGNED'
        ? '#ecfdf5'
        : block.status === 'REJECTED'
          ? '#fef2f2'
          : '#eff6ff'
      : block.status === 'REJECTED'
        ? '#fef2f2'
        : block.status === 'ON_HOLD' || block.status === 'RETURNED'
          ? '#fffbeb'
          : '#ffffff';
    const cardBorder = isVpBlock
      ? block.status === 'SIGNED'
        ? '#047857'
        : '#0f172a'
      : '#cbd5e1';

    doc
      .rect(x, y, w, h)
      .lineWidth(isVpBlock ? 1.35 : 0.45)
      .fillAndStroke(cardFill, cardBorder);

    doc
      .rect(x, y, w, 17)
      .lineWidth(isVpBlock ? 1.0 : 0.45)
      .fillAndStroke(isVpBlock ? '#0f172a' : '#f1f5f9', cardBorder);

    const headerTitle = isVpBlock
      ? `${block.stepNumber}. ${block.title} [FINAL AUTHORITY]`
      : `${block.stepNumber}. ${block.title}`;

    doc
      .font('Helvetica-Bold')
      .fontSize(isVpBlock ? 7.0 : 7.5)
      .fillColor(isVpBlock ? '#ffffff' : '#0f172a')
      .text(headerTitle, x + 6, y + 5, {
        width: w - 12,
        ellipsis: true,
        lineBreak: false,
      });

    if (block.status === 'SIGNED') {
      const signedPrefix =
        block.stepNumber === 1
          ? '[ INITIATED & SIGNED ]'
          : isVpBlock
            ? '[FINAL SANCTION] LOCKED'
            : '[ ENDORSED & FORWARDED ]';
      doc
        .font('Helvetica-Bold')
        .fontSize(7)
        .fillColor('#0f172a')
        .text(
          `${block.actorName ?? 'Authorized Signatory'} (${block.role})`,
          x + 6,
          y + 21,
          { width: w - 12, ellipsis: true, lineBreak: false },
        );
      doc
        .font('Helvetica')
        .fontSize(6.5)
        .fillColor('#1e293b')
        .text(
          `Designation: ${block.actorDesignation ?? block.role}`,
          x + 6,
          y + 30,
          { width: w - 12, ellipsis: true, lineBreak: false },
        )
        .text(`Signed: ${formatPdfDateTime(block.actedAt)}`, x + 6, y + 38, {
          width: w - 12,
        });
      doc
        .font('Helvetica-Bold')
        .fontSize(6.2)
        .fillColor(isVpBlock ? '#064e3b' : '#065f46')
        .text(signedPrefix, x + 6, y + 45, {
          width: w - 12,
          lineBreak: false,
          ellipsis: true,
        });
      if (block.signatureTag) {
        doc
          .font('Courier-Bold')
          .fontSize(6.0)
          .fillColor(isVpBlock ? '#064e3b' : '#065f46')
          .text(`(${block.signatureTag})`, x + 6, y + 53, {
            width: w - 12,
            lineBreak: false,
            ellipsis: true,
          });
      }
      if (block.remarks) {
        doc
          .font('Helvetica-Oblique')
          .fontSize(6.0)
          .fillColor('#334155')
          .text(`Remarks: ${block.remarks}`, x + 6, y + 61, {
            width: w - 12,
            height: 10,
            ellipsis: true,
          });
      }
    } else if (block.status === 'SKIPPED') {
      doc
        .font('Helvetica-Oblique')
        .fontSize(7)
        .fillColor('#64748b')
        .text('[ NOT APPLICABLE — INITIATED AT HIGHER STAGE ]', x + 6, y + 28, {
          width: w - 12,
        });
    } else if (
      block.status === 'ON_HOLD' ||
      block.status === 'RETURNED' ||
      block.status === 'REJECTED'
    ) {
      doc
        .font('Helvetica-Bold')
        .fontSize(7)
        .fillColor(block.status === 'REJECTED' ? '#991b1b' : '#92400e')
        .text(
          `[ ${block.status === 'ON_HOLD' ? 'ON HOLD' : block.status} ] by ${block.actorName ?? block.role}`,
          x + 6,
          y + 21,
          { width: w - 12 },
        );
      if (block.remarks) {
        doc
          .font('Helvetica')
          .fontSize(6.3)
          .fillColor('#334155')
          .text(`Remarks: ${block.remarks}`, x + 6, y + 36, {
            width: w - 12,
            height: 28,
            ellipsis: true,
          });
      }
    } else {
      doc
        .font('Helvetica-Bold')
        .fontSize(6.6)
        .fillColor('#475569')
        .text('[ PENDING SIGNATURE & ENDORSEMENT ]', x + 6, y + 22, {
          width: w - 12,
        });
      doc
        .font('Helvetica')
        .fontSize(6.5)
        .fillColor('#64748b')
        .text('Signature / Stamp:', x + 6, y + 55, { width: w - 12 });
    }
  }

  private renderAnnexuresTable(
    doc: PDFKit.PDFDocument,
    notesheet: Notesheet,
    leftX: number,
    pageWidth: number,
  ): void {
    const attachments = notesheet.attachments ?? [];
    const hasPrimaryUrl = Boolean(notesheet.attachmentUrl?.trim());
    if (attachments.length === 0 && !hasPrimaryUrl) {
      const boxH = 16;
      const boxY = doc.y;
      doc.rect(leftX, boxY, pageWidth, boxH).lineWidth(0.55).stroke('#0f172a');
      doc
        .font('Helvetica')
        .fontSize(7.5)
        .fillColor('#334155')
        .text('Enclosures: None (0 Attached)', leftX + 6, boxY + 4.5, {
          width: pageWidth - 12,
          lineBreak: false,
          ellipsis: true,
        });
      doc.y = boxY + boxH + 4;
      return;
    }

    if (hasPrimaryUrl && notesheet.attachmentUrl) {
      const linkLabel =
        notesheet.attachmentTitle?.trim() || 'External Document / Google Drive Link';
      const linkText = `${linkLabel}: ${notesheet.attachmentUrl}`;
      const textH = doc.font('Helvetica').fontSize(7.5).heightOfString(linkText, {
        width: pageWidth - 12,
      });
      const boxH = Math.max(18, Math.ceil(textH) + 8);
      this.ensureSpace(doc, boxH + 4);
      const boxY = doc.y;
      doc.rect(leftX, boxY, pageWidth, boxH).lineWidth(0.5).stroke('#cbd5e1');
      doc
        .font('Helvetica-Bold')
        .fontSize(7.5)
        .fillColor('#1d4ed8')
        .text(linkLabel, leftX + 6, boxY + 4, {
          width: pageWidth - 12,
          continued: true,
        })
        .font('Helvetica')
        .fillColor('#334155')
        .text(`: ${notesheet.attachmentUrl}`, {
          link: notesheet.attachmentUrl,
        });
      doc.y = boxY + boxH + (attachments.length > 0 ? 3 : 4);
      if (attachments.length === 0) {
        return;
      }
    }

    const colWidths = [24, 145, 95, 45, 52, 65, pageWidth - 426];
    this.drawTableRow(
      doc,
      leftX,
      colWidths,
      ['#', 'Document Title / Filename', 'Category / Ref', 'Format', 'Size', 'Date', 'Uploaded By'],
      true,
    );

    attachments.forEach((att, idx) => {
      const ext = att.fileUrl
        ? 'URL'
        : path.extname(att.fileName || '').replace('.', '').toUpperCase() || 'FILE';
      const categoryLabel =
        ATTACHMENT_CATEGORY_LABELS[att.category] ?? toTitleCaseLabel(att.category);
      this.drawTableRow(
        doc,
        leftX,
        colWidths,
        [
          String(idx + 1),
          att.title || att.fileName,
          categoryLabel,
          ext,
          att.fileUrl ? 'External' : formatFileSize(att.fileSize),
          formatPdfDate(att.createdAt),
          att.uploadedByUser?.fullName ?? `User #${att.uploadedBy}`,
        ],
        false,
      );
    });
  }

  private drawTableRow(
    doc: PDFKit.PDFDocument,
    leftX: number,
    colWidths: number[],
    cells: string[],
    isHeader: boolean,
  ): void {
    doc.font(isHeader ? 'Helvetica-Bold' : 'Helvetica').fontSize(7.5);
    const heights = cells.map((text, idx) =>
      doc.heightOfString(text, { width: colWidths[idx] - 8 }),
    );
    const rowHeight = Math.max(20, Math.max(...heights) + 10);

    this.ensureSpace(doc, rowHeight + 4);
    const rowY = doc.y;
    let cursorX = leftX;

    cells.forEach((text, idx) => {
      const w = colWidths[idx];
      if (isHeader) {
        doc
          .rect(cursorX, rowY, w, rowHeight)
          .lineWidth(0.5)
          .fillAndStroke('#f1f5f9', '#cbd5e1');
      } else {
        doc.rect(cursorX, rowY, w, rowHeight).lineWidth(0.45).stroke('#cbd5e1');
      }
      doc.fillColor(isHeader ? '#0f172a' : '#1e293b');

      doc.text(text, cursorX + 4, rowY + 5, { width: w - 8 });
      cursorX += w;
    });

    doc.y = rowY + rowHeight;
  }

  private ensureSpace(doc: PDFKit.PDFDocument, neededHeight: number): void {
    const bottomLimit = doc.page.height - doc.page.margins.bottom - 28;
    if (doc.y + neededHeight > bottomLimit) {
      doc.addPage();
    }
  }

  private renderFooters(
    doc: PDFKit.PDFDocument,
    notesheet: Notesheet,
    verifyToken: string,
  ): void {
    const range = doc.bufferedPageRange();
    const framePad = 10;
    const documentNo = notesheet.outwardNumber ?? `Draft #${notesheet.id}`;
    const departmentLabel =
      notesheet.department?.name ?? `Dept #${notesheet.departmentId}`;
    const notesheetDate = formatPdfDate(
      notesheet.submittedAt ?? notesheet.createdAt,
    );
    const generatedAt = formatPdfDateTime(new Date());

    for (let i = 0; i < range.count; i++) {
      doc.switchToPage(i);
      const savedBottomMargin = doc.page.margins.bottom;
      const footerTopY = doc.page.height - savedBottomMargin - 22;
      const pageWidth =
        doc.page.width - doc.page.margins.left - doc.page.margins.right;

      doc.page.margins.bottom = 0;

      doc
        .save()
        .rect(
          doc.page.margins.left - framePad,
          doc.page.margins.top - framePad,
          pageWidth + framePad * 2,
          doc.page.height -
            doc.page.margins.top -
            savedBottomMargin +
            framePad * 2,
        )
        .lineWidth(0.85)
        .stroke('#000000')
        .restore();

      doc
        .moveTo(doc.page.margins.left, footerTopY)
        .lineTo(doc.page.margins.left + pageWidth, footerTopY)
        .lineWidth(0.5)
        .stroke('#000000');

      doc
        .font('Helvetica-Bold')
        .fontSize(7)
        .fillColor('#1e293b')
        .text(
          `${documentNo} • v${notesheet.version} • ${departmentLabel}`,
          doc.page.margins.left,
          footerTopY + 4,
          { width: pageWidth * 0.68, align: 'left', ellipsis: true, lineBreak: false },
        );

      doc
        .font('Helvetica')
        .fontSize(7)
        .fillColor('#334155')
        .text(
          `Verification ID: ${verifyToken}`,
          doc.page.margins.left + pageWidth * 0.68,
          footerTopY + 4,
          { width: pageWidth * 0.32, align: 'right', lineBreak: false },
        );

      doc
        .font('Helvetica')
        .fontSize(6.8)
        .fillColor('#475569')
        .text(
          `Notesheet Date: ${notesheetDate} • Generated: ${generatedAt}`,
          doc.page.margins.left,
          footerTopY + 13,
          { width: pageWidth * 0.72, align: 'left', lineBreak: false },
        );

      doc
        .font('Helvetica-Bold')
        .fontSize(7)
        .fillColor('#334155')
        .text(
          `Page ${i + 1} of ${range.count}`,
          doc.page.margins.left + pageWidth * 0.72,
          footerTopY + 13,
          { width: pageWidth * 0.28, align: 'right', lineBreak: false },
        );

      doc.page.margins.bottom = savedBottomMargin;
    }
  }
}
