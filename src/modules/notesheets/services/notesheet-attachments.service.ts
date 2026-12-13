import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { DataSource, Repository } from 'typeorm';
import {
  EDITABLE_NOTESHEET_STATUSES,
  TABLE_NAMES,
  TERMINAL_NOTESHEET_STATUSES,
} from '../../../common/constants';
import {
  AttachmentCategory,
  AuditAction,
  NotesheetStatus,
  RoleCode,
} from '../../../common/enums';
import {
  AuthenticatedUser,
  RequestMeta,
  TenantScope,
} from '../../../common/interfaces';
import {
  assertEntityEffectiveFrom,
  assertNotesheetScopeAccess,
} from '../../../common/utils';
import { AuditService } from '../../audit-logs';
import { UserAssignmentHistory } from '../../core/entities';
import { CreateLinkAttachmentDto, UploadAttachmentsMetaDto } from '../dto';
import { Notesheet, NotesheetAttachment } from '../entities';
import { validateAttachmentFile } from '../helpers/attachment-validation.helper';
import {
  matchesPriorWindow,
  resolvePriorAssignmentWindows,
} from '../helpers/prior-history.helper';

@Injectable()
export class NotesheetAttachmentsService {
  constructor(
    @InjectRepository(Notesheet)
    private readonly notesheetRepository: Repository<Notesheet>,
    @InjectRepository(NotesheetAttachment)
    private readonly attachmentRepository: Repository<NotesheetAttachment>,
    @InjectRepository(UserAssignmentHistory)
    private readonly assignmentHistoryRepository: Repository<UserAssignmentHistory>,
    private readonly dataSource: DataSource,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
  ) {}

  async uploadFiles(
    notesheetId: number,
    files: Express.Multer.File[],
    dto: UploadAttachmentsMetaDto,
    actor: AuthenticatedUser,
    scope: TenantScope,
    meta?: RequestMeta,
  ): Promise<NotesheetAttachment[]> {
    if (!files || files.length === 0) {
      throw new BadRequestException('At least one file must be uploaded');
    }

    const notesheet = await this.loadAndAuthorizeAttachmentMutation(
      notesheetId,
      actor,
      scope,
    );

    const validatedFiles = files.map((file) => validateAttachmentFile(file));
    const uploadRoot = path.resolve(
      this.configService.get<string>('UPLOAD_DIR') ?? './uploads/notesheets',
    );
    const targetDir = path.join(
      uploadRoot,
      String(notesheet.universityId),
      String(notesheet.id),
    );
    await fs.mkdir(targetDir, { recursive: true });

    const writtenPaths: string[] = [];

    try {
      for (const item of validatedFiles) {
        const storageName = `${randomUUID()}_${item.safeOriginalName}`;
        const absolutePath = path.join(targetDir, storageName);
        await fs.writeFile(absolutePath, item.buffer);
        writtenPaths.push(absolutePath);
      }

      return await this.dataSource.transaction(async (manager) => {
        const repo = manager.getRepository(NotesheetAttachment);
        const created: NotesheetAttachment[] = [];

        for (let i = 0; i < validatedFiles.length; i++) {
          const item = validatedFiles[i];
          const relativePath = path.relative(uploadRoot, writtenPaths[i]);
          const saved = await repo.save(
            repo.create({
              universityId: notesheet.universityId,
              notesheetId: notesheet.id,
              title: dto.title?.trim() || item.safeOriginalName,
              fileName: item.safeOriginalName,
              category: dto.category ?? AttachmentCategory.SUPPORTING_DOCUMENT,
              fileUrl: null,
              storagePath: relativePath,
              mimeType: item.mimeType,
              fileSize: item.size,
              uploadedBy: actor.userId,
            }),
          );
          created.push(saved);

          await this.auditService.log(
            {
              universityId: notesheet.universityId,
              userId: actor.userId,
              action: AuditAction.CREATE,
              tableName: TABLE_NAMES.NOTESHEET_ATTACHMENTS,
              recordId: saved.id,
              newValues: {
                notesheetId: notesheet.id,
                fileName: saved.fileName,
                category: saved.category,
                mimeType: saved.mimeType,
                fileSize: saved.fileSize,
                actorRole: actor.role,
              },
              ipAddress: meta?.ipAddress ?? null,
              userAgent: meta?.userAgent ?? null,
            },
            manager,
          );
        }

        return created;
      });
    } catch (error) {
      await Promise.all(
        writtenPaths.map((p) => fs.unlink(p).catch(() => undefined)),
      );
      throw error;
    }
  }

  async addLink(
    notesheetId: number,
    dto: CreateLinkAttachmentDto,
    actor: AuthenticatedUser,
    scope: TenantScope,
    meta?: RequestMeta,
  ): Promise<NotesheetAttachment> {
    const notesheet = await this.loadAndAuthorizeAttachmentMutation(
      notesheetId,
      actor,
      scope,
    );

    return this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(NotesheetAttachment);
      const saved = await repo.save(
        repo.create({
          universityId: notesheet.universityId,
          notesheetId: notesheet.id,
          title: dto.title.trim(),
          fileName: dto.title.trim(),
          category: dto.category ?? AttachmentCategory.QUOTATION,
          fileUrl: dto.fileUrl.trim(),
          storagePath: null,
          mimeType: null,
          fileSize: null,
          uploadedBy: actor.userId,
        }),
      );

      await this.auditService.log(
        {
          universityId: notesheet.universityId,
          userId: actor.userId,
          action: AuditAction.CREATE,
          tableName: TABLE_NAMES.NOTESHEET_ATTACHMENTS,
          recordId: saved.id,
          newValues: {
            notesheetId: notesheet.id,
            title: saved.title,
            category: saved.category,
            fileUrl: saved.fileUrl,
            actorRole: actor.role,
          },
          ipAddress: meta?.ipAddress ?? null,
          userAgent: meta?.userAgent ?? null,
        },
        manager,
      );

      return saved;
    });
  }

  async remove(
    notesheetId: number,
    attachmentId: number,
    actor: AuthenticatedUser,
    scope: TenantScope,
    meta?: RequestMeta,
  ): Promise<{ deleted: true; id: number }> {
    const notesheet = await this.loadAndAuthorizeAttachmentMutation(
      notesheetId,
      actor,
      scope,
    );

    const attachment = await this.attachmentRepository.findOne({
      where: {
        id: attachmentId,
        notesheetId: notesheet.id,
        universityId: notesheet.universityId,
      },
    });
    if (!attachment) {
      throw new NotFoundException(`Attachment #${attachmentId} not found`);
    }

    if (
      attachment.uploadedBy !== actor.userId &&
      notesheet.initiatorUserId !== actor.userId &&
      actor.role !== RoleCode.ADMIN
    ) {
      throw new ForbiddenException(
        'You do not have permission to remove this attachment',
      );
    }

    await this.dataSource.transaction(async (manager) => {
      await manager
        .getRepository(NotesheetAttachment)
        .softDelete({ id: attachment.id });

      await this.auditService.log(
        {
          universityId: notesheet.universityId,
          userId: actor.userId,
          action: AuditAction.SOFT_DELETE,
          tableName: TABLE_NAMES.NOTESHEET_ATTACHMENTS,
          recordId: attachment.id,
          oldValues: {
            notesheetId: notesheet.id,
            fileName: attachment.fileName,
            category: attachment.category,
          },
          newValues: {
            deletedAt: new Date().toISOString(),
            actorRole: actor.role,
          },
          ipAddress: meta?.ipAddress ?? null,
          userAgent: meta?.userAgent ?? null,
        },
        manager,
      );
    });

    return { deleted: true, id: attachmentId };
  }

  async getAttachmentFile(
    notesheetId: number,
    attachmentId: number,
    scope: TenantScope,
    actor?: AuthenticatedUser,
    viewScope?: 'active' | 'prior',
  ): Promise<{
    attachment: NotesheetAttachment;
    buffer: Buffer;
    mimeType: string;
  }> {
    const notesheet = await this.notesheetRepository.findOne({
      where: { id: notesheetId },
      relations: { institute: true, department: true, history: true },
    });
    if (!notesheet) {
      throw new NotFoundException(`Notesheet #${notesheetId} not found`);
    }

    if (viewScope === 'prior') {
      if (
        !actor ||
        (actor.role !== RoleCode.ADMIN && !actor.canViewPriorHistory)
      ) {
        throw new ForbiddenException(
          'Read-only access to prior assignment history is not enabled for your account',
        );
      }
      if (notesheet.universityId !== scope.universityId) {
        throw new ForbiddenException(
          'Notesheet does not belong to your university',
        );
      }
      const historyRows = await this.assignmentHistoryRepository.find({
        where: { universityId: scope.universityId, userId: actor.userId },
        order: { effectiveFrom: 'ASC', id: 'ASC' },
      });
      const priorWindows = resolvePriorAssignmentWindows(
        historyRows,
        scope.assignmentEffectiveFrom ?? null,
      );
      if (!priorWindows.some((w) => matchesPriorWindow(notesheet, w))) {
        throw new ForbiddenException(
          'Attachment does not fall within your authorized prior assignment history',
        );
      }
    } else {
      assertNotesheetScopeAccess(scope, notesheet, actor, 'Notesheet');
      assertEntityEffectiveFrom(scope, notesheet, 'Notesheet');
    }

    if (
      notesheet.status === NotesheetStatus.DRAFT &&
      actor &&
      notesheet.initiatorUserId !== actor.userId &&
      notesheet.coInitiatorUserId !== actor.userId &&
      actor.role !== RoleCode.ADMIN
    ) {
      throw new ForbiddenException(
        'Draft enclosures are only accessible to the notesheet initiator',
      );
    }

    const attachment = await this.attachmentRepository.findOne({
      where: {
        id: attachmentId,
        notesheetId: notesheet.id,
        universityId: notesheet.universityId,
      },
    });
    if (!attachment) {
      throw new NotFoundException(`Attachment #${attachmentId} not found`);
    }
    if (!attachment.storagePath) {
      throw new BadRequestException(
        'This attachment is an external link and has no stored binary file',
      );
    }

    const uploadRoot = path.resolve(
      this.configService.get<string>('UPLOAD_DIR') ?? './uploads/notesheets',
    );
    const absPath = path.resolve(uploadRoot, attachment.storagePath);
    if (!absPath.startsWith(`${uploadRoot}${path.sep}`)) {
      throw new ForbiddenException('Invalid attachment storage path');
    }

    let buffer: Buffer;
    try {
      buffer = await fs.readFile(absPath);
    } catch {
      throw new NotFoundException('Stored attachment file could not be found');
    }

    return {
      attachment,
      buffer,
      mimeType: attachment.mimeType || 'application/octet-stream',
    };
  }

  private async loadAndAuthorizeAttachmentMutation(
    notesheetId: number,
    actor: AuthenticatedUser,
    scope: TenantScope,
  ): Promise<Notesheet> {
    const notesheet = await this.notesheetRepository.findOne({
      where: { id: notesheetId },
      relations: { institute: true, department: true, history: true },
    });
    if (!notesheet) {
      throw new NotFoundException(`Notesheet #${notesheetId} not found`);
    }

    assertNotesheetScopeAccess(scope, notesheet, actor, 'Notesheet');
    assertEntityEffectiveFrom(scope, notesheet, 'Notesheet');

    if (TERMINAL_NOTESHEET_STATUSES.has(notesheet.status)) {
      throw new BadRequestException(
        `Attachments cannot be modified when notesheet is '${notesheet.status}'`,
      );
    }

    const canInitiatorEdit =
      EDITABLE_NOTESHEET_STATUSES.has(notesheet.status) &&
      notesheet.initiatorUserId === actor.userId &&
      (notesheet.status === NotesheetStatus.DRAFT ||
        notesheet.currentStepRole === actor.role);

    const canEdit =
      actor.role === RoleCode.ADMIN ||
      canInitiatorEdit ||
      notesheet.currentStepRole === actor.role;

    if (!canEdit) {
      throw new ForbiddenException(
        'You are not authorized to modify attachments at the current notesheet stage',
      );
    }

    return notesheet;
  }
}
