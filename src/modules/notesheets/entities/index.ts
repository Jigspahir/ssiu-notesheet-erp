import { DocumentSequence } from './document-sequence.entity';
import { NotesheetAttachment } from './notesheet-attachment.entity';
import {
  NotesheetHistory,
  type NotesheetRevisionChangeField,
  type NotesheetRevisionChangeSummary,
} from './notesheet-history.entity';
import { NotesheetItem } from './notesheet-item.entity';
import { Notesheet, type FundTransferDetails } from './notesheet.entity';

export {
  DocumentSequence,
  Notesheet,
  NotesheetAttachment,
  NotesheetHistory,
  NotesheetItem,
  type FundTransferDetails,
  type NotesheetRevisionChangeField,
  type NotesheetRevisionChangeSummary,
};

export const NOTESHEET_ENTITIES = [
  Notesheet,
  NotesheetItem,
  NotesheetAttachment,
  NotesheetHistory,
  DocumentSequence,
] as const;
