export const PHT_OFFSET_MS = 8 * 3600_000;

export function phtDayString(timestamp: number): string {
  return new Date(timestamp + PHT_OFFSET_MS).toISOString().slice(0, 10);
}

export function phtMonthString(timestamp: number): string {
  return new Date(timestamp + PHT_OFFSET_MS).toISOString().slice(0, 7);
}

function phtFormatter(options: Intl.DateTimeFormatOptions) {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Manila",
    hour: "numeric",
    minute: "2-digit",
    hourCycle: "h12",
    ...options,
  });
  return (timestamp: number) => formatter.format(timestamp).replace(/\b[ap]m\b/g, (period) => period.toUpperCase());
}

export const formatCaptureTime = phtFormatter({ day: "2-digit", month: "short", year: "numeric", second: "2-digit" });
export const formatCaptureClock = phtFormatter({ second: "2-digit" });
export const formatShortTime = phtFormatter({ day: "2-digit", month: "short" });
