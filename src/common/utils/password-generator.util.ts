import { randomInt } from 'node:crypto';

const UPPER_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const LOWER_CHARS = 'abcdefghijkmnopqrstuvwxyz';
const DIGIT_CHARS = '23456789';
const SYMBOL_CHARS = '@#$%&*!';
const ALL_CHARS = `${UPPER_CHARS}${LOWER_CHARS}${DIGIT_CHARS}${SYMBOL_CHARS}`;

/**
 * Generates a cryptographically random temporary password containing uppercase,
 * lowercase, digits, and special characters. Used only on creation/reset and
 * never persisted in plaintext.
 */
export function generateStrongTemporaryPassword(length = 12): string {
  const targetLen = Math.max(8, Math.min(32, length));
  const picks = [
    UPPER_CHARS[randomInt(UPPER_CHARS.length)],
    LOWER_CHARS[randomInt(LOWER_CHARS.length)],
    DIGIT_CHARS[randomInt(DIGIT_CHARS.length)],
    SYMBOL_CHARS[randomInt(SYMBOL_CHARS.length)],
  ];

  while (picks.length < targetLen) {
    picks.push(ALL_CHARS[randomInt(ALL_CHARS.length)]);
  }

  for (let i = picks.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    const tmp = picks[i];
    picks[i] = picks[j];
    picks[j] = tmp;
  }

  return picks.join('');
}

export interface OneTimeCredentialExportItem {
  university: string;
  name: string;
  email: string;
  role: string;
  department: string;
  portalUrl: string;
  temporaryPassword: string;
}

export function buildTenantPortalLoginUrl(slug: string): string {
  const normalizedSlug = (slug || 'ssiu').trim().toLowerCase();
  const baseDomain = (
    process.env.APP_PORTAL_BASE_DOMAIN?.trim() || 'erp.jaymurlidhargroup.co.in'
  ).replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  return `https://${normalizedSlug}.${baseDomain}/login`;
}
