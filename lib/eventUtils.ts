import { EventItem } from '../types';

const MONTHS_PT = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];
const MONTH_ABBRS_PT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

function parseIsoDateLocal(dateStr?: string): { year: number; month: number; day: number } | null {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const match = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10) - 1;
  const day = parseInt(match[3], 10);
  if (Number.isNaN(year) || Number.isNaN(month) || Number.isNaN(day)) return null;
  return { year, month, day };
}

function resolveMonthIndex(monthRaw?: string): number {
  if (!monthRaw) return -1;
  const normalized = monthRaw.toString().toLowerCase().trim();
  if (!normalized) return -1;
  return MONTHS_PT.findIndex(
    (m, i) =>
      m === normalized ||
      m.startsWith(normalized) ||
      MONTH_ABBRS_PT[i] === normalized ||
      normalized.startsWith(MONTH_ABBRS_PT[i])
  );
}

/**
 * Determines the occurrence year of an event from start_date, end_date, or created_at.
 */
export function getEventYear(event: Partial<EventItem> & { created_at?: string }): number {
  const startParts = parseIsoDateLocal(event?.start_date);
  if (startParts) return startParts.year;

  const endParts = parseIsoDateLocal(event?.end_date);
  if (endParts) return endParts.year;

  if (event?.created_at) {
    const created = new Date(event.created_at);
    if (!Number.isNaN(created.getTime())) {
      return created.getFullYear();
    }
  }

  return new Date().getFullYear();
}

/**
 * Returns true when an event's final calendar day is strictly before today.
 * Events occurring today remain active until the end of the day.
 */
export function isEventPast(
  event: Partial<EventItem> & { created_at?: string },
  referenceDate: Date = new Date()
): boolean {
  if (!event) return false;

  const todayStart = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );

  const endParts = parseIsoDateLocal(event.end_date) || parseIsoDateLocal(event.start_date);
  if (endParts) {
    const eventEnd = new Date(endParts.year, endParts.month, endParts.day, 23, 59, 59, 999);
    return todayStart > eventEnd;
  }

  if (event.status === 'encerrado') {
    return true;
  }

  const monthRaw = event.date_month || event.date?.month;
  const dayRaw = event.date_day || event.date?.day;
  const monthIdx = resolveMonthIndex(monthRaw);

  if (monthIdx >= 0 && dayRaw != null) {
    const matches = dayRaw.toString().match(/\d+/g);
    if (matches && matches.length > 0) {
      const days = matches.map((d) => parseInt(d, 10)).filter((n) => !Number.isNaN(n) && n >= 1 && n <= 31);
      if (days.length > 0) {
        const firstDay = days[0];
        const lastDay = days[days.length - 1];
        let endYear = getEventYear(event);
        let endMonth = monthIdx;

        // Cross-month range such as "28 a 03"
        if (lastDay < firstDay) {
          endMonth = (monthIdx + 1) % 12;
          if (monthIdx === 11) endYear += 1;
        }

        const eventEnd = new Date(endYear, endMonth, lastDay, 23, 59, 59, 999);
        return todayStart > eventEnd;
      }
    }
  }

  return false;
}

export function isAdminMasterUser(user: any): boolean {
  return Boolean(user?.isMaster || user?.role === 'ADMIN_MASTER');
}

export type ControllableModuleKey = 'market_module_hidden' | 'auction_module_hidden' | 'news_module_hidden';

/**
 * Returns true when a module is hidden in `app_settings` for regular/non-master users.
 * Admin Master always keeps access behind the scenes to test and adjust features.
 */
export function isModuleHiddenForUser(
  view: string,
  appSettings: Record<string, any> | undefined,
  user: any
): boolean {
  if (isAdminMasterUser(user)) return false;
  if (view === 'MERCADO' || view === 'STORE_DETAILS' || view === 'AD_CREATION') {
    return Boolean(appSettings?.market_module_hidden?.enabled);
  }
  if (view === 'LEILAO') {
    return Boolean(appSettings?.auction_module_hidden?.enabled);
  }
  if (view === 'NEWS') {
    return Boolean(appSettings?.news_module_hidden?.enabled);
  }
  return false;
}

export function getAvailableEventYears(events: any[], isAdminMaster: boolean): number[] {
  const years = new Set<number>();
  for (const ev of events || []) {
    if (!ev) continue;
    if (!isAdminMaster && ev.is_paused) continue;
    years.add(getEventYear(ev));
  }
  return Array.from(years).sort((a, b) => a - b);
}

export function getDefaultSelectedYear(
  availableYears: number[],
  currentYear: number = new Date().getFullYear()
): number {
  if (!availableYears || availableYears.length === 0) return currentYear;
  if (availableYears.includes(currentYear)) return currentYear;
  const nextOrCurrent = availableYears.find((y) => y >= currentYear);
  return nextOrCurrent ?? availableYears[availableYears.length - 1];
}

/**
 * Extracts a shared event ID from a path or URL like `/v/<id>` or `https://.../v/<id>`.
 */
export function extractSharedEventId(urlOrPath?: string | null): string | null {
  if (!urlOrPath || typeof urlOrPath !== 'string') return null;
  const match = urlOrPath.match(/\/v\/([^/?#]+)/i);
  if (!match || !match[1]) return null;
  try {
    return decodeURIComponent(match[1].trim()) || null;
  } catch {
    return match[1].trim() || null;
  }
}
