export const EVENT_TIMEZONE = 'America/Recife';
export const MAX_NEW_VAQUEJADA_PER_DAY = 3;
export const MAX_REMINDERS_PER_DAY = 2;

export function getBrasiliaNowParts(now = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: EVENT_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(now);
  const pick = (type: string) => parts.find((p) => p.type === type)?.value || '00';
  return {
    dateStr: `${pick('year')}-${pick('month')}-${pick('day')}`,
    hour: parseInt(pick('hour'), 10),
    minute: parseInt(pick('minute'), 10),
  };
}

export function isQuietHoursBrasilia(now = new Date()): boolean {
  const { hour } = getBrasiliaNowParts(now);
  return hour >= 22 || hour < 7;
}

export function getNextMorning08BrasiliaIso(now = new Date()): string {
  const { dateStr, hour } = getBrasiliaNowParts(now);
  // Recife/Sao_Paulo UTC-3 -> 08:00 BRT == 11:00 UTC
  const [y, m, d] = dateStr.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1, d, 11, 0, 0));
  if (hour >= 22) {
    target.setUTCDate(target.getUTCDate() + 1);
  }
  return target.toISOString();
}

export function formatEventDateBrasilia(startDate?: string | null, fallbackDay?: any, fallbackMonth?: any): string {
  if (startDate && /^\d{4}-\d{2}-\d{2}/.test(startDate)) {
    const [y, m, d] = startDate.slice(0, 10).split('-').map(Number);
    const utcDate = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: EVENT_TIMEZONE,
      day: '2-digit',
      month: 'short',
    }).format(utcDate);
  }
  if (fallbackDay && fallbackMonth) {
    return `${fallbackDay} de ${fallbackMonth}`;
  }
  return 'Em breve';
}

export function extractStateCode(location?: string | null): string | null {
  if (!location) return null;
  const match = location.toUpperCase().match(/\b(AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)\b/);
  return match ? match[1] : null;
}
