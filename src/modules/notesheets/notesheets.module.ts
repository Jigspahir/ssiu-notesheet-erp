import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CoreModule } from '../core/core.module';
import { NOTESHEET_ENTITIES } from './entities';
import { NotesheetsController } from './notesheets.controller';
import { DocumentSequenceService } from './services/document-sequence.service';
import { NotesheetAttachmentsService } from './services/notesheet-attachments.service';
import { NotesheetPdfService } from './services/notesheet-pdf.service';
import { NotesheetsService } from './services/notesheets.service';

@Module({
  imports: [CoreModule, TypeOrmModule.forFeature([...NOTESHEET_ENTITIES])],
  controllers: [NotesheetsController],
  providers: [
    DocumentSequenceService,
    NotesheetsService,
    NotesheetAttachmentsService,
    NotesheetPdfService,
  ],
  exports: [
    TypeOrmModule,
    NotesheetsService,
    DocumentSequenceService,
    NotesheetPdfService,
  ],
})
export class NotesheetsModule {}
