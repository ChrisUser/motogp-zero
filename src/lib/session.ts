import type { Category, LiveHead, Session, SessionDetail } from "@/types/motogp";

const LABELS: Record<string, string> = {
  FP: "Practice",
  PR: "Practice",
  P: "Practice",
  Q: "Qualifying",
  SPR: "Sprint",
  WUP: "Warm-up",
  RAC: "Race",
  RAC1: "Race 1",
  RAC2: "Race 2",
};

type SessionId = Pick<Session, "type" | "number">;

export function sessionLabel({ type, number }: SessionId): string {
  if (type === "FP") return number ? `Free Practice ${number}` : "Free Practice";
  const label = LABELS[type] ?? type;
  return number ? `${label} ${number}` : label;
}

/** Races are the only sessions with a replayable running order */
export const isRace = ({ type }: Pick<Session, "type">) => /^(RAC|SPR)/.test(type);

/** The feeds spell categories "MotoGP™", "MotoGP" and "MOTOGP" */
export const categoryName = (name: string) => name.replace(/[™®]/g, "").trim();

export function preferredCategory(categories: Category[]): Category | undefined {
  return categories.find((c) => categoryName(c.name) === "MotoGP") ?? categories[0];
}

const FEED_NAMES: Record<string, string> = { RACE: "RAC", SPRINT: "SPR", WARMUP: "WUP" };

/** The live feed names a session "FP2" or "RAC"; results split type and number */
export function matchesFeed(shortName: string, { type, number }: SessionId): boolean {
  const name = shortName.trim().toUpperCase();
  return (FEED_NAMES[name] ?? name) === `${type}${number ?? ""}`;
}

/** Whether the live feed is about this very session, and it is still running */
export function isLiveFeedFor(head: LiveHead, session: SessionDetail): boolean {
  return (
    head.session_status_id !== "F" &&
    categoryName(head.category).toLowerCase() === categoryName(session.category.name).toLowerCase() &&
    head.event_shortname === session.event.short_name &&
    matchesFeed(head.session_shortname, session)
  );
}

/** Worth polling: from shortly before the start until well after the end */
export function mayBeLive(session: Pick<Session, "date" | "status">, now: number): boolean {
  const start = new Date(session.date).getTime();
  return session.status !== "FINISHED" && now > start - 15 * 60_000 && now < start + 4 * 3_600_000;
}

export function sentenceCase(name: string): string {
  if (/^\p{L}{2,3}$/u.test(name.trim())) return name.trim(); // USA, UAE
  return name
    .trim()
    .toLowerCase()
    .replace(/(^|[\s-])\p{L}/gu, (c) => c.toUpperCase())
    .replace(/ (Of|The|And|De|Di) /g, (word) => word.toLowerCase());
}
