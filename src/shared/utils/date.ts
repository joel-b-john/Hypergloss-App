export function formatDurationMinutes(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined || minutes < 0) {
    return '--';
  }
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs === 0) {
    return `${mins}m`;
  }
  return `${hrs}h ${mins.toString().padStart(2, '0')}m`;
}

export function formatShortDateTime(
  isoString: string | null | undefined,
  locale = 'en-US',
): string {
  if (!isoString) {
    return '--';
  }
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return '--';
  }
  try {
    return new Intl.DateTimeFormat(locale, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(date);
  } catch {
    return date.toLocaleString();
  }
}

export function formatTimeOnly(isoString: string | null | undefined, locale = 'en-US'): string {
  if (!isoString) {
    return '--';
  }
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return '--';
  }
  try {
    return new Intl.DateTimeFormat(locale, {
      hour: 'numeric',
      minute: '2-digit',
    }).format(date);
  } catch {
    return date.toLocaleTimeString();
  }
}

export function formatFriendlyTodayHeader(locale = 'en-US'): string {
  const now = new Date();
  try {
    return new Intl.DateTimeFormat(locale, {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
    }).format(now);
  } catch {
    return now.toDateString();
  }
}

export function getGreetingForHour(date = new Date()): string {
  const hour = date.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export function toIsoDateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getDateRangeForPreset(preset: 'today' | 'week' | 'month'): {
  startDate: string;
  endDate: string;
} {
  const now = new Date();
  const endDate = toIsoDateString(now);

  if (preset === 'today') {
    return { startDate: endDate, endDate };
  }

  const start = new Date(now);
  if (preset === 'week') {
    start.setDate(now.getDate() - 6);
  } else {
    start.setDate(1);
  }
  return { startDate: toIsoDateString(start), endDate };
}
