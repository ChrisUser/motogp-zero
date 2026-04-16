// ── Season ──────────────────────────────────────────────────────────────────

export interface Season {
  id: string;
  name: string | null;
  year: number;
  current: boolean;
}

// ── Event (Grand Prix) ─────────────────────────────────────────────────────

export interface Event {
  id: string;
  name: string;
  short_name: string;
  additional_name: string;
  sponsored_name: string;
  circuit: {
    id: string;
    name: string;
    place: string;
    nation: string;
  };
  country: {
    iso: string;
    name: string;
  };
  date_start: string;
  date_end: string;
  status: string;
}

// ── Category ───────────────────────────────────────────────────────────────

export interface Category {
  id: string;
  name: string;
  legacy_id: number;
}

// ── Session ────────────────────────────────────────────────────────────────

export interface SessionCondition {
  track: string;
  air: string;
  humidity: string;
  ground: string;
  weather: string;
}

export interface Session {
  id: string;
  type: string;
  number: number;
  status: string;
  date: string;
  circuit: string;
  condition: SessionCondition | null;
}

// ── Classification (race results per rider) ────────────────────────────────

export interface Classification {
  id: string;
  position: number;
  rider: {
    id: string;
    full_name: string;
    number: number;
    country: { iso: string; name: string };
  };
  team: {
    id: string;
    name: string;
  };
  constructor: {
    id: string;
    name: string;
  };
  best_lap: {
    number: number;
    time: string;
  } | null;
  average_speed: number;
  total_laps: number;
  top_speed: number;
  time: string | null;
  points: number;
  gap: {
    first: string;
    lap: string;
  };
  status: string;
}

// ── Live Timing Entry ──────────────────────────────────────────────────────

export interface LiveTimingEntry {
  rider_number: number;
  rider_name: string;
  rider_surname: string;
  rider_nation: string;
  pos: number;
  lap_time: string;
  last_lap_time: string;
  gap_first: string;
  gap_prev: string;
  num_lap: number;
  team_name: string;
  bike_name: string;
  on_pit: boolean;
  color: string;
  text_color: string;
}

// ── Rider (from /riders endpoint) ──────────────────────────────────────────

export interface RiderPictures {
  profile: { main: string | null; secondary: string | null };
  bike: { main: string | null; secondary: string | null };
  helmet: { main: string | null; secondary: string | null };
  number: string | null;
  portrait: string | null;
}

export interface RiderCareerStep {
  season: number;
  number: number;
  sponsored_team: string;
  short_nickname: string;
  current: boolean;
  in_grid: boolean;
  team: {
    id: string;
    name: string;
    color: string;
    text_color: string;
    constructor: { id: string; name: string };
    category: { id: string; name: string };
    picture: string;
  };
  category: { id: string; name: string };
  pictures: RiderPictures;
}

export interface Rider {
  id: string;
  name: string;
  surname: string;
  nickname: string;
  country: {
    iso: string;
    name: string;
    flag: string;
  };
  birth_date: string;
  birth_city: string;
  current_career_step: RiderCareerStep;
}

/** Helper: get rider number from current career step */
export function riderNumber(r: Rider): number {
  return r.current_career_step.number;
}

/** Helper: get rider profile photo URL */
export function riderPhoto(r: Rider): string | null {
  return r.current_career_step.pictures?.profile?.main ?? null;
}

/** Helper: get rider team color */
export function riderTeamColor(r: Rider): string {
  return r.current_career_step.team.color;
}

// resolveTeamColor is exported from @/lib/constants

// ── Championship Standing ──────────────────────────────────────────────────

export interface Standing {
  id: string;
  position: number;
  rider: {
    id: string;
    full_name: string;
    number: number;
    country: { iso: string };
  };
  team: {
    id: string;
    name: string;
  };
  constructor: {
    id: string;
    name: string;
  };
  points: number;
  race_wins: number;
  podiums: number;
  sprint_wins: number;
  sprint_podiums: number;
}

// ── Race Control Message ───────────────────────────────────────────────────

export interface RaceControlMessage {
  timestamp: string;
  type: "RED_FLAG" | "YELLOW_FLAG" | "GREEN_FLAG" | "PENALTY" | "TRACK_LIMITS" | "SESSION_START" | "SESSION_END" | "RAIN" | "INFO";
  message: string;
}

// ── Session type display helpers ───────────────────────────────────────────

export const SESSION_TYPE_LABELS: Record<string, string> = {
  FP: "Practice",
  FP1: "Practice 1",
  FP2: "Practice 2",
  PR: "Practice",
  Q1: "Qualifying 1",
  Q2: "Qualifying 2",
  SPR: "Sprint",
  WUP: "Warm-Up",
  RAC: "Race",
};

export function getSessionLabel(type: string): string {
  return SESSION_TYPE_LABELS[type] ?? type;
}
