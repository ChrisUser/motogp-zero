/** Oldest season offered: earlier timing sheets use layouts we do not parse */
export const MIN_SEASON_YEAR = 2020;

export const LIVE_POLL_MS = 5_000;

export const REPLAY_SPEEDS = [1, 2, 5, 10, 20] as const;
export type ReplaySpeed = (typeof REPLAY_SPEEDS)[number];
