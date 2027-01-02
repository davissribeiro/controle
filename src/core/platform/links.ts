import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';

/**
 * Validates and normalizes an external URL, allowing strictly http:// and https:// protocols.
 * Returns null for unsafe or malformed URLs (e.g. javascript:, data:, file:).
 */
export function sanitizeExternalUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const candidate = /^www\./i.test(trimmed) ? `https://${trimmed}` : trimmed;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.href;
  } catch {
    return null;
  }
}

/**
 * Opens an external http/https URL safely.
 * On native Capacitor (Android/iOS), opens with @capacitor/browser so links stay responsive
 * outside the WebView; on web, opens in a new tab with noopener/noreferrer.
 */
export async function openExternalUrl(rawUrl: string): Promise<boolean> {
  const safeUrl = sanitizeExternalUrl(rawUrl);
  if (!safeUrl) return false;

  try {
    if (Capacitor.isNativePlatform()) {
      await Browser.open({ url: safeUrl });
      return true;
    }
  } catch {
    // Fall back to standard browser tab if Capacitor Browser plugin is unavailable
  }

  if (typeof window !== 'undefined' && typeof window.open === 'function') {
    window.open(safeUrl, '_blank', 'noopener,noreferrer');
    return true;
  }

  return false;
}
