export interface PlatformDriverApp {
  label: string;
  url: string;
}

/**
 * Registry of external platform driver app links (Google Play Store / web links).
 * Add any new platform here and it automatically appears in Driver Duty Slip WhatsApp messages.
 */
export const PLATFORM_DRIVER_APP_LINKS: Record<string, PlatformDriverApp> = {
  savaari: {
    label: 'Open Savaari Driver App',
    url: 'https://play.google.com/store/apps/details?id=com.savaari.driver.app&pcampaignid=web_share',
  },
};

export function resolvePlatformDriverApp(source?: string | null): PlatformDriverApp | null {
  const s = String(source || '').trim().toLowerCase();
  if (!s) return null;
  for (const [key, info] of Object.entries(PLATFORM_DRIVER_APP_LINKS)) {
    if (s.includes(key)) return info;
  }
  return null;
}
