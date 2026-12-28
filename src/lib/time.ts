/**
 * Parse the time formats used across the MotoGP feeds to milliseconds:
 * "40:46.900", "08:30.404", "1:02:03.456", "1'29.271", "2.200", "59.812".
 */
export function parseTime(value: string | null | undefined): number | null {
  if (!value) return null;
  const match = value.trim().match(/^\+?(?:(?:(\d+):)?(\d+)[:'])?(\d+)(?:\.(\d{1,3}))?$/);
  if (!match) return null;
  const [, hours, minutes, seconds, fraction = "0"] = match;
  return (
    Number(hours ?? 0) * 3_600_000 +
    Number(minutes ?? 0) * 60_000 +
    Number(seconds) * 1000 +
    Number(fraction.padEnd(3, "0"))
  );
}

/** 89458 → "1:29.458" */
export function formatMs(ms: number | null | undefined): string {
  if (ms == null || !Number.isFinite(ms) || ms < 0) return "–";
  const total = Math.round(ms);
  const minutes = Math.floor(total / 60_000);
  const seconds = ((total % 60_000) / 1000).toFixed(3);
  return minutes > 0 ? `${minutes}:${seconds.padStart(6, "0")}` : seconds;
}

/** Signed difference: 412 → "+0.412" */
export function formatDelta(ms: number): string {
  return `${ms < 0 ? "−" : "+"}${(Math.abs(ms) / 1000).toFixed(3)}`;
}

/** Race clock without decimals: 2446900 → "40:46" */
export function formatClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, "0");
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}` : `${minutes}:${seconds}`;
}

const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

export function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : DATE.format(date);
}
