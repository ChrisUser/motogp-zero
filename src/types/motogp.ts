/** Shapes returned by the MotoGP results and timing services (fields we use). */

export interface Season {
  id: string;
  year: number;
  current: boolean;
}

export interface GrandPrix {
  id: string;
  name: string;
  short_name: string;
  additional_name?: string;
  test: boolean;
  circuit: { id: string; name: string; place: string };
  country: { iso: string; name: string };
  date_start: string;
  date_end: string;
  status: string;
}

export interface Category {
  id: string;
  /** Carries a trademark sign: "MotoGP™" */
  name: string;
}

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
  number: number | null;
  status: string;
  date: string;
  circuit: string;
  condition: SessionCondition | null;
}

/** GET results/sessions/{id}: the session plus where it belongs */
export interface SessionDetail extends Session {
  category: Category;
  event: Pick<GrandPrix, "id" | "name" | "short_name" | "test" | "circuit" | "country"> & {
    /** Year, as a string */
    season: string;
  };
}

export interface ResultRider {
  id: string;
  full_name: string;
  number: number | null;
  /** Same id as in GET riders */
  riders_api_uuid?: string | null;
  country?: { iso: string; name?: string };
}

export interface Classification {
  id: string;
  /** null when not classified */
  position: number | null;
  rider: ResultRider & { number: number };
  team: { id: string; name: string } | null;
  constructor: { id: string; name: string } | null;
  /** Practice and qualifying only */
  best_lap?: { number: number | null; time: string } | null;
  average_speed?: number | null;
  top_speed?: number | null;
  total_laps: number;
  time?: string | null;
  points?: number | null;
  gap: { first: string; lap: string } | null;
  status: string;
}

export interface LapRecord {
  type: string;
  rider: { full_name: string } | null;
  bestLap: { number: number | null; time: string } | null;
  speed: string | null;
  year: number | null;
  isNewRecord: boolean;
}

export interface GridEntry {
  rider: ResultRider;
  qualifying_position: number | null;
}

export interface Rider {
  id: string;
  name: string;
  surname: string;
  country: { iso: string; name: string };
  current_career_step: {
    season: number;
    number: number;
    team: { name: string; color: string | null } | null;
    pictures?: { profile?: { main: string | null } | null } | null;
  } | null;
}

export interface RiderStanding {
  id: string;
  position: number;
  rider: ResultRider;
  team_name: string | null;
  points: number;
  pointsFromFirst: number | null;
  race_wins: number | null;
  podiums: number | null;
  sprint_wins: number | null;
}

export interface GroupStanding {
  id: string;
  position: number;
  points: number;
  team?: string;
  constructor?: { name: string };
}

export interface LiveHead {
  category: string;
  event_shortname: string;
  /** Day as a number, 20261201 */
  datet: number;
  session_shortname: string;
  session_name: string;
  session_status_id: string;
  num_laps: number;
  remaining: string;
}

export interface LiveRider {
  rider_number: string;
  color: string | null;
  text_color: string | null;
  pos: number;
  rider_name: string;
  rider_surname: string;
  /** Best lap so far, set on lap `num_lap` */
  lap_time?: string;
  num_lap?: number;
  /** Latest completed lap and its number; absent before the first one */
  last_lap_time?: string;
  last_lap?: number;
  team_name: string;
  gap_first: string;
  gap_prev: string;
  on_pit: boolean;
  status_name: string;
}

export interface LiveTiming {
  head: LiveHead;
  rider: Record<string, LiveRider>;
  event?: { season?: number };
}
