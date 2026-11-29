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
