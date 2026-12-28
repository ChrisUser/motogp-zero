export interface TeamColor {
  color: string;
  textColor: string;
}

const LIGHT = "#ffffff";
const DARK = "#1c1c24";

/**
 * Broadcast team colours, matched on the stable part of the team name:
 * title sponsors change every season. More specific entries first.
 */
const TEAMS: [string, TeamColor][] = [
  ["aprilia racing", { color: "#5f259f", textColor: LIGHT }],
  ["trackhouse", { color: "#0086d6", textColor: LIGHT }],
  ["ducati lenovo", { color: "#ad0000", textColor: LIGHT }],
  ["gresini", { color: "#9baee4", textColor: DARK }],
  ["vr46", { color: "#e1ff00", textColor: DARK }],
  ["lcr", { color: "#fafafa", textColor: DARK }],
  ["honda hrc", { color: "#e50000", textColor: LIGHT }],
  ["repsol honda", { color: "#e50000", textColor: LIGHT }],
  ["tech3", { color: "#ff6600", textColor: DARK }],
  ["ktm factory", { color: "#ff7e27", textColor: DARK }],
  ["pramac", { color: "#0046d3", textColor: LIGHT }],
  ["monster energy yamaha", { color: "#0a2d82", textColor: LIGHT }],
];

const NEUTRAL: TeamColor = { color: "#5b5b70", textColor: LIGHT };

/** Black or white, whichever reads better on the given background */
export function readableOn(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.2 ? DARK : LIGHT;
}

export function normalizeHex(value: string | null | undefined): string | null {
  const hex = value?.replace(/^#/, "") ?? "";
  return /^[0-9a-f]{6}$/i.test(hex) ? `#${hex.toLowerCase()}` : null;
}

export function teamColor(team: string | null | undefined, feedColor?: string | null): TeamColor {
  const fromFeed = normalizeHex(feedColor);
  if (fromFeed) return { color: fromFeed, textColor: readableOn(fromFeed) };
  const name = team?.toLowerCase() ?? "";
  return TEAMS.find(([key]) => name.includes(key))?.[1] ?? NEUTRAL;
}
