import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';

export type ShareSummaryOutcome =
  | 'native'
  | 'web-share'
  | 'clipboard'
  | 'unsupported';

export interface ShareSummaryOptions {
  title: string;
  text: string;
}

export async function shareSummaryText({
  title,
  text,
}: ShareSummaryOptions): Promise<ShareSummaryOutcome> {
  if (Capacitor.isNativePlatform()) {
    try {
      await Share.share({
        title,
        text,
        dialogTitle: title,
      });
      return 'native';
    } catch {
      // User cancelled native share or plugin unavailable; try clipboard
    }
  }

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text });
      return 'web-share';
    } catch {
      // Fall back to clipboard when Web Share fails or is dismissed
    }
  }

  if (
    typeof navigator !== 'undefined' &&
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === 'function'
  ) {
    try {
      await navigator.clipboard.writeText(text);
      return 'clipboard';
    } catch {
      return 'unsupported';
    }
  }

  return 'unsupported';
}
