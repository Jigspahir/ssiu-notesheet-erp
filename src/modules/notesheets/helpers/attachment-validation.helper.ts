import { BadRequestException } from '@nestjs/common';
import * as path from 'node:path';
import {
  ALLOWED_ATTACHMENT_MIME_TO_EXT,
  MAX_ATTACHMENT_SIZE_BYTES,
} from '../../../common/constants';

export interface ValidatedAttachmentFile {
  safeOriginalName: string;
  extension: string;
  mimeType: string;
  size: number;
  buffer: Buffer;
}

export function sanitizeFileName(rawName: string): string {
  const baseName = path.basename(rawName ?? '').replace(/\0/g, '').trim();
  const parsed = path.parse(baseName);
  const safeStem = parsed.name
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/^[._-]+/, '')
    .slice(0, 120);
  const safeExt = parsed.ext.toLowerCase().replace(/[^a-z0-9.]/g, '');

  return `${safeStem || 'attachment'}${safeExt}`;
}

/**
 * Validates and normalizes an optional external document link (Google Drive, etc.).
 * Enforces `https://` protocol only so unsafe schemes (`javascript:`, `data:`, `http:`) are rejected.
 */
export function normalizeOptionalHttpsUrl(
  rawUrl?: string | null,
): string | null {
  const trimmed = rawUrl?.trim();
  if (!trimmed) {
    return null;
  }
  if (trimmed.length > 1000) {
    throw new BadRequestException(
      'Attachment URL must not exceed 1000 characters',
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new BadRequestException(
      'Attachment URL must be a valid https:// URL',
    );
  }

  if (parsed.protocol !== 'https:') {
    throw new BadRequestException(
      'Attachment URL must start with https://',
    );
  }

  return parsed.toString();
}

export function validateAttachmentFile(
  file: Express.Multer.File,
): ValidatedAttachmentFile {
  if (!file) {
    throw new BadRequestException('Uploaded file is empty');
  }

  if (!file.size || file.size <= 0) {
    throw new BadRequestException(
      `File '${file.originalname}' cannot be empty`,
    );
  }

  if (file.size > MAX_ATTACHMENT_SIZE_BYTES) {
    throw new BadRequestException(
      `File '${file.originalname}' exceeds the 25MB limit`,
    );
  }

  const mimeType = file.mimetype?.toLowerCase();
  const allowedExtensions = mimeType
    ? ALLOWED_ATTACHMENT_MIME_TO_EXT[mimeType]
    : undefined;
  if (!allowedExtensions) {
    throw new BadRequestException(
      `Unsupported file type '${file.mimetype}'. Allowed: PDF, JPG, PNG, WEBP, DOCX`,
    );
  }

  const safeOriginalName = sanitizeFileName(file.originalname);
  const extension = path.extname(safeOriginalName).toLowerCase();
  if (!allowedExtensions.includes(extension)) {
    throw new BadRequestException(
      `File extension '${extension || 'unknown'}' does not match MIME type '${mimeType}'`,
    );
  }

  assertMagicBytesMatch(file.buffer, mimeType, safeOriginalName);

  return {
    safeOriginalName,
    extension,
    mimeType,
    size: file.size,
    buffer: file.buffer,
  };
}

function assertMagicBytesMatch(
  buffer: Buffer | undefined,
  mimeType: string,
  fileName: string,
): void {
  if (!buffer || buffer.length < 4) {
    throw new BadRequestException(
      `File '${fileName}' has invalid or truncated binary content`,
    );
  }

  switch (mimeType) {
    case 'application/pdf': {
      if (buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
        throw new BadRequestException(
          `File '${fileName}' does not have a valid PDF signature`,
        );
      }
      return;
    }
    case 'image/png': {
      const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
      if (buffer.length < 8 || sig.some((b, idx) => buffer[idx] !== b)) {
        throw new BadRequestException(
          `File '${fileName}' does not have a valid PNG signature`,
        );
      }
      return;
    }
    case 'image/jpeg': {
      if (buffer[0] !== 0xff || buffer[1] !== 0xd8 || buffer[2] !== 0xff) {
        throw new BadRequestException(
          `File '${fileName}' does not have a valid JPEG signature`,
        );
      }
      return;
    }
    case 'image/webp': {
      if (
        buffer.length < 12 ||
        buffer.subarray(0, 4).toString('ascii') !== 'RIFF' ||
        buffer.subarray(8, 12).toString('ascii') !== 'WEBP'
      ) {
        throw new BadRequestException(
          `File '${fileName}' does not have a valid WEBP signature`,
        );
      }
      return;
    }
    case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': {
      if (
        buffer[0] !== 0x50 ||
        buffer[1] !== 0x4b ||
        buffer[2] !== 0x03 ||
        buffer[3] !== 0x04
      ) {
        throw new BadRequestException(
          `File '${fileName}' does not have a valid DOCX signature`,
        );
      }
      return;
    }
    default:
      throw new BadRequestException(`Unsupported file type '${mimeType}'`);
  }
}
