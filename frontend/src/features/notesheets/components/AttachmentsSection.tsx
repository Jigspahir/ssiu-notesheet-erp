import {
  CheckCircle2,
  CircleDashed,
  ExternalLink,
  Eye,
  FileText,
  Link2,
  Paperclip,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useRef, useState } from 'react';
import {
  ALLOWED_ATTACHMENT_EXTENSIONS,
  ALLOWED_ATTACHMENT_MIME_TYPES,
  ATTACHMENT_CATEGORY_OPTIONS,
  MAX_ATTACHMENT_SIZE_BYTES,
} from '../../../constants/notesheet.constants';
import {
  Badge,
  EXCEL_GRID_CLASSES,
  TooltipButton,
} from '../../../shared/components';
import type {
  AttachmentCategory,
  NotesheetAttachment,
} from '../../../types/notesheet.types';
import { formatFileSize, toSafeHttpsUrl } from '../../../utils/formatters';

export interface PendingLocalFile {
  tempId: string;
  file: File;
  title: string;
  category: AttachmentCategory;
}

export interface PendingLinkEntry {
  tempId: string;
  title: string;
  category: AttachmentCategory;
  fileUrl: string;
}

interface AttachmentsSectionProps {
  existingAttachments: NotesheetAttachment[];
  pendingFiles: PendingLocalFile[];
  pendingLinks: PendingLinkEntry[];
  onAddPendingFiles: (files: PendingLocalFile[]) => void;
  onRemovePendingFile: (tempId: string) => void;
  onAddPendingLink: (link: PendingLinkEntry) => void;
  onRemovePendingLink: (tempId: string) => void;
  onDeleteExistingAttachment?: (attachmentId: number) => Promise<void>;
  recommendedEnclosures?: AttachmentCategory[];
  allowEnclosures?: boolean;
  attachmentUrl?: string;
  attachmentTitle?: string;
  onChangeAttachmentUrl?: (value: string) => void;
  onChangeAttachmentTitle?: (value: string) => void;
  attachmentUrlError?: string;
}

function validateFileClient(file: File): string | null {
  if (file.size <= 0) {
    return `File '${file.name}' is empty.`;
  }
  if (file.size > MAX_ATTACHMENT_SIZE_BYTES) {
    return `File '${file.name}' exceeds the 25MB size limit.`;
  }
  const ext = `.${file.name.split('.').pop()?.toLowerCase() ?? ''}`;
  if (
    !ALLOWED_ATTACHMENT_MIME_TYPES.has(file.type) &&
    !ALLOWED_ATTACHMENT_EXTENSIONS.includes(ext)
  ) {
    return `File '${file.name}' is unsupported. Allowed: PDF, JPG, PNG, WEBP, DOCX.`;
  }
  return null;
}

export function AttachmentsSection({
  existingAttachments,
  pendingFiles,
  pendingLinks,
  onAddPendingFiles,
  onRemovePendingFile,
  onAddPendingLink,
  onRemovePendingLink,
  onDeleteExistingAttachment,
  recommendedEnclosures = [],
  allowEnclosures = true,
  attachmentUrl = '',
  attachmentTitle = '',
  onChangeAttachmentUrl,
  onChangeAttachmentTitle,
  attachmentUrlError,
}: AttachmentsSectionProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [activeCategory, setActiveCategory] =
    useState<AttachmentCategory>('SUPPORTING_DOCUMENT');
  const [manualTitle, setManualTitle] = useState('');
  const [manualCategory, setManualCategory] =
    useState<AttachmentCategory>(recommendedEnclosures[0] ?? 'SUPPORTING_DOCUMENT');
  const [manualUrl, setManualUrl] = useState('');
  const [showManualLinkRow, setShowManualLinkRow] = useState(false);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const safePrimaryLinkUrl = toSafeHttpsUrl(attachmentUrl);
  const hasPrimaryUrlValue = Boolean(attachmentUrl.trim());
  const totalAttached =
    existingAttachments.length +
    pendingFiles.length +
    pendingLinks.length +
    (hasPrimaryUrlValue ? 1 : 0);

  const mergeablePdfCount = [
    ...existingAttachments.map((a) => ({
      name: a.fileName,
      mime: a.mimeType,
      isUrl: Boolean(a.fileUrl),
    })),
    ...pendingFiles.map((f) => ({
      name: f.file.name,
      mime: f.file.type,
      isUrl: false,
    })),
  ].filter(
    (entry) =>
      !entry.isUrl &&
      (entry.mime === 'application/pdf' ||
        entry.mime?.startsWith('image/') ||
        /\.(pdf|jpg|jpeg|png|webp)$/i.test(entry.name)),
  ).length;

  const quickUploadSlots: AttachmentCategory[] =
    recommendedEnclosures.length > 0
      ? recommendedEnclosures
      : ['SUPPORTING_DOCUMENT', 'QUOTATION_1', 'VENDOR_BILL_INVOICE'];

  const attachedCategorySet = new Set<AttachmentCategory>([
    ...existingAttachments.map((a) => a.category),
    ...pendingFiles.map((f) => f.category),
    ...pendingLinks.map((l) => l.category),
  ]);

  const triggerFilePicker = (category: AttachmentCategory) => {
    setActiveCategory(category);
    setAttachmentError(null);
    fileInputRef.current?.click();
  };

  const handleFilesSelected = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const accepted: PendingLocalFile[] = [];
    const errors: string[] = [];

    for (const file of Array.from(fileList)) {
      const err = validateFileClient(file);
      if (err) {
        errors.push(err);
        continue;
      }
      accepted.push({
        tempId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        title: file.name,
        category: activeCategory,
      });
    }

    setAttachmentError(errors.length > 0 ? errors.join(' ') : null);
    if (accepted.length > 0) {
      onAddPendingFiles(accepted);
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleAddManualEntry = () => {
    setAttachmentError(null);
    const title = manualTitle.trim();
    const url = manualUrl.trim();

    if (!title) {
      setAttachmentError('Please enter a Document Title / File Name.');
      return;
    }

    if (!url) {
      setAttachmentError(
        'Provide a Document URL or upload a file using the upload buttons above.',
      );
      return;
    }

    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        setAttachmentError('URL must start with http:// or https://');
        return;
      }
    } catch {
      setAttachmentError('Please enter a valid Document URL.');
      return;
    }

    onAddPendingLink({
      tempId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      title,
      category: manualCategory,
      fileUrl: url,
    });
    setManualTitle('');
    setManualUrl('');
  };

  const previewLocalFile = (file: File) => {
    const objectUrl = URL.createObjectURL(file);
    window.open(objectUrl, '_blank', 'noopener,noreferrer');
    setTimeout(() => URL.revokeObjectURL(objectUrl), 10000);
  };

  const getCategoryLabel = (cat: AttachmentCategory) =>
    ATTACHMENT_CATEGORY_OPTIONS.find((o) => o.value === cat)?.label ?? cat;

  type UnifiedRow =
    | { kind: 'saved'; item: NotesheetAttachment }
    | { kind: 'file'; item: PendingLocalFile }
    | { kind: 'link'; item: PendingLinkEntry };

  const unifiedRows: UnifiedRow[] = [
    ...existingAttachments.map((item) => ({ kind: 'saved' as const, item })),
    ...pendingFiles.map((item) => ({ kind: 'file' as const, item })),
    ...pendingLinks.map((item) => ({ kind: 'link' as const, item })),
  ];

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Paperclip className="h-4 w-4 text-blue-600" />
          <div>
            <h3 className="text-xs font-bold tracking-wide text-slate-900 uppercase">
              4. Enclosures &amp; Supporting Attachments
            </h3>
            {totalAttached > 0 && (
              <p className="text-[10.5px] text-slate-500">
                Combined PDF puts Official Notesheet first, followed by {mergeablePdfCount}{' '}
                mergeable PDF/image enclosure(s).
              </p>
            )}
          </div>
        </div>
        <Badge tone="blue" size="xs">
          {totalAttached} Attached
        </Badge>
      </div>

      {/* Primary Google Drive / External Document Link (Optional) */}
      {onChangeAttachmentUrl && (
        <div className="mb-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-slate-800 uppercase">
              <Link2 className="h-3.5 w-3.5 text-blue-600" />
              Google Drive / External Document Link (Optional)
            </span>
            <span className="text-[11px] text-slate-500">
              Paste a shared <code className="font-mono">https://</code> link instead of uploading heavy files
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-12">
            <div className="md:col-span-7">
              <label
                htmlFor="notesheet-attachment-url"
                className="mb-1 block text-[11px] font-semibold text-slate-700"
              >
                Document URL (https://)
              </label>
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1">
                  <input
                    id="notesheet-attachment-url"
                    type="url"
                    value={attachmentUrl}
                    onChange={(e) => onChangeAttachmentUrl(e.target.value)}
                    placeholder="https://drive.google.com/file/d/... or https://docs.google.com/..."
                    aria-invalid={Boolean(attachmentUrlError)}
                    className={`w-full rounded-lg border bg-white py-1.5 pr-7 pl-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none ${
                      attachmentUrlError
                        ? 'border-rose-400 focus:border-rose-500'
                        : 'border-slate-300 focus:border-blue-500'
                    }`}
                  />
                  {attachmentUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        onChangeAttachmentUrl('');
                        onChangeAttachmentTitle?.('');
                      }}
                      title="Clear attachment link"
                      aria-label="Clear attachment link"
                      className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {safePrimaryLinkUrl && (
                  <a
                    href={safePrimaryLinkUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
                  >
                    <ExternalLink className="h-3 w-3" />
                    Open Link
                  </a>
                )}
              </div>
              {attachmentUrlError && (
                <p className="mt-1 text-[11px] font-medium text-rose-600">
                  {attachmentUrlError}
                </p>
              )}
            </div>

            {onChangeAttachmentTitle && (
              <div className="md:col-span-5">
                <label
                  htmlFor="notesheet-attachment-title"
                  className="mb-1 block text-[11px] font-semibold text-slate-700"
                >
                  Document Label / Title (Optional)
                </label>
                <input
                  id="notesheet-attachment-title"
                  type="text"
                  maxLength={255}
                  value={attachmentTitle}
                  onChange={(e) => onChangeAttachmentTitle(e.target.value)}
                  placeholder="e.g. Google Drive Bills & Quotations Folder"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
                />
              </div>
            )}
          </div>
        </div>
      )}

      {!allowEnclosures && totalAttached === 0 && (
        <div className="mb-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11.5px] text-slate-600">
          Enclosures are disabled for this notesheet template configuration.
        </div>
      )}

      {allowEnclosures && (
        <>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.jpg,.jpeg,.png,.webp,.docx"
            onChange={(e) => handleFilesSelected(e.target.files)}
            className="hidden"
          />

          <div className="rounded-lg border border-blue-100 bg-blue-50/40 p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-[10.5px] font-bold tracking-wider text-blue-800 uppercase">
                <FileText className="h-3.5 w-3.5" />
                {recommendedEnclosures.length > 0
                  ? 'Recommended Enclosures (Click to Upload)'
                  : 'Quick Add Enclosures'}
              </span>
              <span className="text-[11px] italic text-slate-500">
                PDF, JPG, PNG, WEBP or DOCX (Max 25MB)
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {quickUploadSlots.map((cat) => {
                  const isAttached = attachedCategorySet.has(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => triggerFilePicker(cat)}
                      className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-semibold transition ${
                        isAttached
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                          : 'border-blue-200 bg-white text-blue-700 hover:bg-blue-50'
                      }`}
                    >
                      {isAttached ? (
                        <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                      ) : (
                        <CircleDashed className="h-3 w-3 text-blue-500" />
                      )}
                      {isAttached
                        ? `${getCategoryLabel(cat)} (Add)`
                        : `+ ${getCategoryLabel(cat)}`}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowManualLinkRow((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Link2 className="h-3.5 w-3.5 text-slate-500" />
                  {showManualLinkRow ? 'Hide Link Entry' : '+ Add Link / Other'}
                </button>
                <button
                  type="button"
                  onClick={() => triggerFilePicker('SUPPORTING_DOCUMENT')}
                  className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-[11.5px] font-semibold text-white shadow-xs transition hover:bg-blue-700"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Upload Files
                </button>
              </div>
            </div>
          </div>

          {(showManualLinkRow || pendingLinks.length > 0) && (
            <div className="mt-2.5 grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 md:grid-cols-12">
              <div className="md:col-span-4">
                <input
                  type="text"
                  value={manualTitle}
                  onChange={(e) => setManualTitle(e.target.value)}
                  placeholder="Enclosure Title / Label"
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div className="md:col-span-3">
                <select
                  value={manualCategory}
                  onChange={(e) =>
                    setManualCategory(e.target.value as AttachmentCategory)
                  }
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                >
                  {ATTACHMENT_CATEGORY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-3">
                <input
                  type="url"
                  value={manualUrl}
                  onChange={(e) => setManualUrl(e.target.value)}
                  placeholder="Document URL / Cloud link"
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div className="md:col-span-2">
                <button
                  type="button"
                  onClick={handleAddManualEntry}
                  className="inline-flex w-full items-center justify-center gap-1 rounded-md bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-900"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Entry
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {attachmentError && (
        <p className="mt-2 text-[11px] font-medium text-rose-600">
          {attachmentError}
        </p>
      )}

      {unifiedRows.length > 0 && (
        <div className={`${EXCEL_GRID_CLASSES.wrapper} mt-3`}>
          <div className="overflow-x-auto">
            <table className={EXCEL_GRID_CLASSES.table}>
              <thead className={EXCEL_GRID_CLASSES.thead}>
                <tr>
                  <th className={`${EXCEL_GRID_CLASSES.th} w-10 text-center`}>
                    #
                  </th>
                  <th className={`${EXCEL_GRID_CLASSES.th} text-left`}>
                    Document Title / Filename
                  </th>
                  <th className={`${EXCEL_GRID_CLASSES.th} text-left`}>
                    Category
                  </th>
                  <th className={`${EXCEL_GRID_CLASSES.th} text-left`}>
                    Format / Size
                  </th>
                  <th className={`${EXCEL_GRID_CLASSES.th} text-center`}>
                    State
                  </th>
                  <th className={`${EXCEL_GRID_CLASSES.th} w-20 text-right`}>
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {unifiedRows.map((entry, idx) => {
                  const isLink =
                    entry.kind === 'link' ||
                    (entry.kind === 'saved' && Boolean(entry.item.fileUrl));
                  const title =
                    entry.kind === 'saved'
                      ? entry.item.title || entry.item.fileName
                      : entry.item.title;
                  const metaText =
                    entry.kind === 'saved'
                      ? entry.item.fileUrl
                        ? 'External Link'
                        : formatFileSize(entry.item.fileSize)
                      : entry.kind === 'file'
                        ? formatFileSize(entry.item.file.size)
                        : 'External Link';

                  return (
                    <tr
                      key={
                        entry.kind === 'saved'
                          ? `s-${entry.item.id}`
                          : entry.item.tempId
                      }
                      className={EXCEL_GRID_CLASSES.tr}
                    >
                      <td
                        className={`${EXCEL_GRID_CLASSES.td} text-center text-slate-500 tabular-nums`}
                      >
                        {idx + 1}
                      </td>
                      <td
                        className={`${EXCEL_GRID_CLASSES.td} max-w-[240px] truncate font-medium text-slate-900`}
                        title={title}
                      >
                        <span className="inline-flex items-center gap-1.5">
                          {isLink ? (
                            <Link2 className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                          ) : (
                            <FileText className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                          )}
                          <span className="truncate">{title}</span>
                        </span>
                      </td>
                      <td className={`${EXCEL_GRID_CLASSES.td} text-slate-700`}>
                        {getCategoryLabel(entry.item.category)}
                      </td>
                      <td className={`${EXCEL_GRID_CLASSES.td} text-slate-600`}>
                        {metaText}
                      </td>
                      <td className={`${EXCEL_GRID_CLASSES.td} text-center`}>
                        <Badge
                          size="xs"
                          tone={entry.kind === 'saved' ? 'emerald' : 'amber'}
                        >
                          {entry.kind === 'saved' ? 'Saved' : 'Queued'}
                        </Badge>
                      </td>
                      <td className={`${EXCEL_GRID_CLASSES.td} text-right`}>
                        <div className="flex items-center justify-end gap-0.5">
                          {entry.kind === 'file' && (
                            <TooltipButton
                              tooltip="Preview file"
                              onClick={() => previewLocalFile(entry.item.file)}
                            >
                              <Eye className="h-3.5 w-3.5 text-blue-600" />
                            </TooltipButton>
                          )}
                          {(entry.kind === 'link' ||
                            (entry.kind === 'saved' && entry.item.fileUrl)) && (
                            <TooltipButton
                              tooltip="Open link"
                              onClick={() =>
                                window.open(
                                  entry.kind === 'link'
                                    ? entry.item.fileUrl
                                    : entry.item.fileUrl!,
                                  '_blank',
                                  'noopener,noreferrer',
                                )
                              }
                            >
                              <ExternalLink className="h-3.5 w-3.5 text-blue-600" />
                            </TooltipButton>
                          )}

                          {entry.kind === 'saved' &&
                            onDeleteExistingAttachment && (
                              <TooltipButton
                                tooltip="Remove attachment"
                                disabled={deletingId === entry.item.id}
                                onClick={async () => {
                                  setDeletingId(entry.item.id);
                                  try {
                                    await onDeleteExistingAttachment(
                                      entry.item.id,
                                    );
                                  } finally {
                                    setDeletingId(null);
                                  }
                                }}
                              >
                                <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                              </TooltipButton>
                            )}

                          {entry.kind === 'file' && (
                            <TooltipButton
                              tooltip="Remove queued file"
                              onClick={() =>
                                onRemovePendingFile(entry.item.tempId)
                              }
                            >
                              <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                            </TooltipButton>
                          )}

                          {entry.kind === 'link' && (
                            <TooltipButton
                              tooltip="Remove queued link"
                              onClick={() =>
                                onRemovePendingLink(entry.item.tempId)
                              }
                            >
                              <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                            </TooltipButton>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
