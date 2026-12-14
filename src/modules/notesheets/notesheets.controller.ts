import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import type { Request, Response } from 'express';
import {
  MAX_ATTACHMENTS_PER_UPLOAD,
  MAX_ATTACHMENT_SIZE_BYTES,
} from '../../common/constants';
import {
  CurrentTenant,
  CurrentTenantScope,
  CurrentUser,
  Public,
  Roles,
} from '../../common/decorators';
import { RoleCode } from '../../common/enums';
import type {
  AuthenticatedUser,
  TenantContext,
  TenantScope,
} from '../../common/interfaces';
import { extractRequestMeta } from '../../common/utils';
import {
  CreateLinkAttachmentDto,
  CreateNotesheetDto,
  ListNotesheetsQueryDto,
  RecordPaymentDto,
  RecordRoInwardDto,
  UpdateNotesheetDto,
  UploadAttachmentsMetaDto,
  WorkflowActionDto,
} from './dto';
import { Notesheet, NotesheetAttachment } from './entities';
import { sanitizeFileName } from './helpers/attachment-validation.helper';
import { NotesheetAttachmentsService } from './services/notesheet-attachments.service';
import { NotesheetPdfService } from './services/notesheet-pdf.service';
import {
  NotesheetDashboardSummaryResult,
  NotesheetsService,
  NotesheetVerificationSummary,
  PaginatedNotesheetsResult,
} from './services/notesheets.service';

@Controller('notesheets')
@Roles(
  RoleCode.FACULTY,
  RoleCode.HOD,
  RoleCode.HOI,
  RoleCode.RO_OFFICE,
  RoleCode.VICE_PRESIDENT,
  RoleCode.ACADEMIC_HEAD,
  RoleCode.ACCOUNTS,
  RoleCode.ADMIN,
)
export class NotesheetsController {
  constructor(
    private readonly notesheetsService: NotesheetsService,
    private readonly attachmentsService: NotesheetAttachmentsService,
    private readonly pdfService: NotesheetPdfService,
  ) {}

  @Public()
  @Get('verify')
  verifyByQuery(
    @Query('code') code: string,
    @CurrentUser() user?: AuthenticatedUser,
    @CurrentTenant() tenant?: TenantContext,
  ): Promise<NotesheetVerificationSummary> {
    return this.notesheetsService.verifyByCode(code ?? '', user, tenant?.id);
  }

  @Public()
  @Get('verify/:code')
  verify(
    @Param('code') code: string,
    @CurrentUser() user?: AuthenticatedUser,
    @CurrentTenant() tenant?: TenantContext,
  ): Promise<NotesheetVerificationSummary> {
    return this.notesheetsService.verifyByCode(code, user, tenant?.id);
  }

  @Post()
  @Roles(
    RoleCode.FACULTY,
    RoleCode.HOD,
    RoleCode.HOI,
    RoleCode.RO_OFFICE,
    RoleCode.VICE_PRESIDENT,
    RoleCode.ACADEMIC_HEAD,
    RoleCode.ADMIN,
  )
  create(
    @Body() dto: CreateNotesheetDto,
    @CurrentUser() user: AuthenticatedUser,
    @CurrentTenantScope() scope: TenantScope,
    @Req() req: Request,
  ): Promise<Notesheet> {
    return this.notesheetsService.create(
      dto,
      user,
      scope,
      extractRequestMeta(req),
    );
  }

  @Get('dashboard-summary')
  getDashboardSummary(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentTenantScope() scope: TenantScope,
  ): Promise<NotesheetDashboardSummaryResult> {
    return this.notesheetsService.getDashboardSummary(user, scope);
  }

  @Get()
  findAll(
    @Query() query: ListNotesheetsQueryDto,
    @CurrentUser() user: AuthenticatedUser,
    @CurrentTenantScope() scope: TenantScope,
  ): Promise<PaginatedNotesheetsResult> {
    return this.notesheetsService.findAll(query, user, scope);
  }

  @Get(':id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Query('scope') viewScope: 'active' | 'prior' | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @CurrentTenantScope() scope: TenantScope,
  ): Promise<Notesheet> {
    return this.notesheetsService.findOne(id, scope, user, viewScope);
  }

  @Get(':id/pdf')
  async exportPdf(
    @Param('id', ParseIntPipe) id: number,
    @Query('combined') combined: string | undefined,
    @Query('scope') viewScope: 'active' | 'prior' | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @CurrentTenantScope() scope: TenantScope,
    @Res() res: Response,
  ): Promise<void> {
    if (
      user.role !== RoleCode.ADMIN &&
      user.permissions?.notesheets?.export === false
    ) {
      throw new ForbiddenException(
        'Your account does not have permission to export notesheet PDFs',
      );
    }
    const notesheet = await this.notesheetsService.findOne(
      id,
      scope,
      user,
      viewScope,
    );
    const isCombined = combined === 'true' || combined === '1';
    const pdfBuffer = isCombined
      ? await this.pdfService.generateCombinedPdfBuffer(notesheet)
      : await this.pdfService.generatePdfBuffer(notesheet);
    this.sendPdfResponse(
      res,
      notesheet,
      pdfBuffer,
      isCombined ? '-combined' : '',
    );
  }

  @Get(':id/combined-pdf')
  async exportCombinedPdf(
    @Param('id', ParseIntPipe) id: number,
    @Query('scope') viewScope: 'active' | 'prior' | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @CurrentTenantScope() scope: TenantScope,
    @Res() res: Response,
  ): Promise<void> {
    if (
      user.role !== RoleCode.ADMIN &&
      user.permissions?.notesheets?.export === false
    ) {
      throw new ForbiddenException(
        'Your account does not have permission to export combined PDFs',
      );
    }
    const notesheet = await this.notesheetsService.findOne(
      id,
      scope,
      user,
      viewScope,
    );
    const pdfBuffer = await this.pdfService.generateCombinedPdfBuffer(notesheet);
    this.sendPdfResponse(res, notesheet, pdfBuffer, '-combined');
  }

  private sendPdfResponse(
    res: Response,
    notesheet: Notesheet,
    pdfBuffer: Buffer,
    suffix: string,
  ): void {
    const baseName = sanitizeFileName(
      `${notesheet.outwardNumber ?? `notesheet-${notesheet.id}`}-v${notesheet.version}${suffix}.pdf`,
    );

    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${baseName}"`,
      'Content-Length': pdfBuffer.length,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    });
    res.send(pdfBuffer);
  }

  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateNotesheetDto,
    @CurrentUser() user: AuthenticatedUser,
    @CurrentTenantScope() scope: TenantScope,
    @Req() req: Request,
  ): Promise<Notesheet> {
    return this.notesheetsService.update(
      id,
      dto,
      user,
      scope,
      extractRequestMeta(req),
    );
  }

  @Post(':id/submit')
  submitDraft(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthenticatedUser,
    @CurrentTenantScope() scope: TenantScope,
    @Req() req: Request,
  ): Promise<Notesheet> {
    return this.notesheetsService.submitDraft(
      id,
      user,
      scope,
      extractRequestMeta(req),
    );
  }

  @Post(':id/ro-inward')
  @Roles(RoleCode.RO_OFFICE)
  recordRoInward(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RecordRoInwardDto,
    @CurrentUser() user: AuthenticatedUser,
    @CurrentTenantScope() scope: TenantScope,
    @Req() req: Request,
  ): Promise<Notesheet> {
    return this.notesheetsService.recordRoInward(
      id,
      dto,
      user,
      scope,
      extractRequestMeta(req),
    );
  }

  @Post(':id/payment')
  @Roles(RoleCode.ACCOUNTS, RoleCode.ADMIN)
  recordPayment(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RecordPaymentDto,
    @CurrentUser() user: AuthenticatedUser,
    @CurrentTenantScope() scope: TenantScope,
    @Req() req: Request,
  ): Promise<Notesheet> {
    return this.notesheetsService.recordPayment(
      id,
      dto,
      user,
      scope,
      extractRequestMeta(req),
    );
  }

  @Post(':id/action')
  performAction(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: WorkflowActionDto,
    @CurrentUser() user: AuthenticatedUser,
    @CurrentTenantScope() scope: TenantScope,
    @Req() req: Request,
  ): Promise<Notesheet> {
    return this.notesheetsService.performWorkflowAction(
      id,
      dto,
      user,
      scope,
      extractRequestMeta(req),
    );
  }

  @Delete(':id')
  softDelete(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthenticatedUser,
    @CurrentTenantScope() scope: TenantScope,
    @Req() req: Request,
  ): Promise<{ deleted: true; id: number }> {
    return this.notesheetsService.softDelete(
      id,
      user,
      scope,
      extractRequestMeta(req),
    );
  }

  @Post(':id/attachments/upload')
  @UseInterceptors(
    FilesInterceptor('files', MAX_ATTACHMENTS_PER_UPLOAD, {
      limits: { fileSize: MAX_ATTACHMENT_SIZE_BYTES },
    }),
  )
  uploadAttachments(
    @Param('id', ParseIntPipe) id: number,
    @UploadedFiles() files: Express.Multer.File[],
    @Body() dto: UploadAttachmentsMetaDto,
    @CurrentUser() user: AuthenticatedUser,
    @CurrentTenantScope() scope: TenantScope,
    @Req() req: Request,
  ): Promise<NotesheetAttachment[]> {
    return this.attachmentsService.uploadFiles(
      id,
      files,
      dto,
      user,
      scope,
      extractRequestMeta(req),
    );
  }

  @Post(':id/attachments/link')
  addLinkAttachment(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateLinkAttachmentDto,
    @CurrentUser() user: AuthenticatedUser,
    @CurrentTenantScope() scope: TenantScope,
    @Req() req: Request,
  ): Promise<NotesheetAttachment> {
    return this.attachmentsService.addLink(
      id,
      dto,
      user,
      scope,
      extractRequestMeta(req),
    );
  }

  @Get(':id/attachments/:attachmentId/download')
  async downloadAttachment(
    @Param('id', ParseIntPipe) id: number,
    @Param('attachmentId', ParseIntPipe) attachmentId: number,
    @Query('scope') viewScope: 'active' | 'prior' | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @CurrentTenantScope() scope: TenantScope,
    @Res() res: Response,
  ): Promise<void> {
    const { attachment, buffer, mimeType } =
      await this.attachmentsService.getAttachmentFile(
        id,
        attachmentId,
        scope,
        user,
        viewScope,
      );
    const safeName = sanitizeFileName(attachment.fileName || attachment.title);
    const allowInlinePreview =
      mimeType === 'application/pdf' ||
      mimeType === 'image/jpeg' ||
      mimeType === 'image/png' ||
      mimeType === 'image/webp';
    const disposition = allowInlinePreview ? 'inline' : 'attachment';

    res.set({
      'Content-Type': mimeType,
      'Content-Disposition': `${disposition}; filename="${safeName}"`,
      'Content-Length': buffer.length,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    });
    res.send(buffer);
  }

  @Delete(':id/attachments/:attachmentId')
  removeAttachment(
    @Param('id', ParseIntPipe) id: number,
    @Param('attachmentId', ParseIntPipe) attachmentId: number,
    @CurrentUser() user: AuthenticatedUser,
    @CurrentTenantScope() scope: TenantScope,
    @Req() req: Request,
  ): Promise<{ deleted: true; id: number }> {
    return this.attachmentsService.remove(
      id,
      attachmentId,
      user,
      scope,
      extractRequestMeta(req),
    );
  }
}
