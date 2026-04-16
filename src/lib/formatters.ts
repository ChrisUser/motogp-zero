/** Format a gap string for display (e.g. "+1.234", "1 LAP", or leader time) */
export function formatGap(gap: string | null | undefined): string {
  if (!gap || gap === "0" || gap === "") return "LEADER";
  return gap;
}

/** Format a lap time string for display */
export function formatLapTime(time: string | null | undefined): string {
  if (!time || time === "") return "—";
  return time;
}

/** Format a date string to readable format */
export function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** Days until a future date */
export function daysUntil(dateStr: string): number {
  const now = new Date();
  const target = new Date(dateStr);
  const diff = target.getTime() - now.getTime();
  return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
}
