import { Injectable, PipeTransform } from '@nestjs/common';

const SKIP_SANITIZE_KEYS = new Set(['password', 'refreshToken']);
const URL_KEYS = new Set(['imageUrl', 'avatarUrl', 'tastingWheelUrl']);

export function sanitizeString(value: string, isUrl = false): string {
  const trimmed = value.trim();
  if (isUrl) {
    if (/^\s*(javascript|vbscript|data:text\/html)\s*:/i.test(trimmed)) {
      return '';
    }
    return trimmed;
  }

  return trimmed
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<\/?[a-zA-Z][^>]*>/g, '')
    .replace(/javascript\s*:/gi, '')
    .trim();
}

function sanitizeValue(value: unknown, key?: string): unknown {
  if (key && SKIP_SANITIZE_KEYS.has(key)) {
    return value;
  }

  if (typeof value === 'string') {
    return sanitizeString(value, Boolean(key && URL_KEYS.has(key)));
  }

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item));
  }

  if (value !== null && typeof value === 'object') {
    const sanitized: Record<string, unknown> = {};
    for (const [entryKey, entryVal] of Object.entries(value as Record<string, unknown>)) {
      sanitized[entryKey] = sanitizeValue(entryVal, entryKey);
    }
    return sanitized;
  }

  return value;
}

@Injectable()
export class SanitizePipe implements PipeTransform {
  transform(value: unknown): unknown {
    return sanitizeValue(value);
  }
}
