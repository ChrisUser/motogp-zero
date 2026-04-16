"use client";

import { useUiStore } from "@/stores/uiStore";
import { useRaceStore } from "@/stores/raceStore";
import { useSessionStore } from "@/stores/sessionStore";
import { riderPhoto } from "@/types/motogp";
import { resolveTeamColor } from "@/lib/constants";
import { formatGap, formatLapTime } from "@/lib/formatters";
import Image from "next/image";

export default function RiderDetailPanel() {
  const { selectedRiderNumber } = useUiStore();
  const { liveTimingEntries, classification, standings, riders } = useRaceStore();
  const { isLive } = useSessionStore();

  if (!selectedRiderNumber) {
    return (
      <div className="flex items-center justify-center h-full text-text-secondary text-sm">
        Select a rider to view details
      </div>
    );
  }

  const liveEntry = liveTimingEntries.get(selectedRiderNumber);
  const classEntry = classification.find((c) => c.rider.number === selectedRiderNumber);
  const standing = standings.find((s) => s.rider.number === selectedRiderNumber);
  const rider = riders.get(selectedRiderNumber);
  const photoUrl = rider ? riderPhoto(rider) : null;
  const teamName = liveEntry?.team_name ?? classEntry?.team.name ?? rider?.current_career_step.team.name;
  const { color: teamColor } = resolveTeamColor(teamName);

  const name = rider
    ? `${rider.name} ${rider.surname}`
    : liveEntry
      ? `${liveEntry.rider_name} ${liveEntry.rider_surname}`
      : classEntry?.rider.full_name ?? `#${selectedRiderNumber}`;
  const team = rider?.current_career_step.sponsored_team ?? liveEntry?.team_name ?? classEntry?.team.name ?? "—";
  const constructor = rider?.current_career_step.team.constructor.name ?? liveEntry?.bike_name ?? classEntry?.constructor.name ?? "—";
  const position = liveEntry?.pos ?? classEntry?.position ?? "—";
  const gap = liveEntry?.gap_first ?? classEntry?.gap?.first;
  const lapTime = liveEntry?.last_lap_time ?? classEntry?.best_lap?.time;
  const numLap = liveEntry?.num_lap ?? classEntry?.total_laps;
  const totalLaps = classEntry?.total_laps;
  const onPit = liveEntry?.on_pit ?? false;
  const avgSpeed = classEntry?.average_speed;
  const topSpeed = classEntry?.top_speed;
  const bestLapTime = classEntry?.best_lap?.time;
  const bestLapNum = classEntry?.best_lap?.number;
  const raceTime = classEntry?.time;
  const points = classEntry?.points;
  const nationality = rider?.country.name ?? liveEntry?.rider_nation;

  return (
    <div className="h-full px-4 py-3 flex gap-5 overflow-x-auto">
      {/* Left: identity with photo */}
      <div className="flex items-center gap-3 shrink-0">
        <div
          className="w-14 h-14 rounded-full overflow-hidden shrink-0 border-[3px]"
          style={{ borderColor: teamColor, backgroundColor: teamColor + "15" }}
        >
          {photoUrl ? (
            <Image
              src={photoUrl}
              alt={name}
              width={56}
              height={56}
              className="w-full h-full object-cover"
              unoptimized
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <span className="text-lg font-mono font-bold" style={{ color: teamColor }}>
                {selectedRiderNumber}
              </span>
            </div>
          )}
        </div>
        <div className="flex flex-col justify-center min-w-0">
          <div className="flex items-baseline gap-2">
            <span className="text-xl font-mono font-bold" style={{ color: teamColor }}>
              #{selectedRiderNumber}
            </span>
            <span className="text-base font-bold text-text-primary truncate">{name}</span>
          </div>
          <div className="text-xs text-text-secondary">{team}</div>
          <div className="flex items-center gap-2 text-[10px] text-text-secondary">
            <span>{constructor}</span>
            {nationality && <span>· {nationality}</span>}
          </div>
        </div>
      </div>

      {/* Divider */}
      <div className="w-px bg-border-subtle shrink-0" />

      {/* Session stats */}
      <div className="flex gap-4 items-center shrink-0">
        <StatBlock label="Position" value={`P${position}`} large />
        <StatBlock label="Gap" value={formatGap(gap)} />
        {onPit && <StatBlock label="Status" value="IN PIT" accent />}
      </div>

      <div className="w-px bg-border-subtle shrink-0" />

      {/* Lap / speed data */}
      <div className="flex gap-4 items-center shrink-0">
        <StatBlock label="Laps" value={numLap != null ? `${numLap}${totalLaps ? `/${totalLaps}` : ""}` : "—"} />
        <StatBlock label="Best Lap" value={formatLapTime(bestLapTime)} highlight={!!bestLapTime} sub={bestLapNum ? `Lap ${bestLapNum}` : undefined} />
        <StatBlock label="Last Lap" value={formatLapTime(lapTime)} />
        {raceTime && <StatBlock label="Race Time" value={raceTime} />}
      </div>

      <div className="w-px bg-border-subtle shrink-0" />

      {/* Speed data */}
      <div className="flex gap-4 items-center shrink-0">
        {avgSpeed != null && <StatBlock label="Avg Speed" value={`${avgSpeed} km/h`} />}
        {topSpeed != null && <StatBlock label="Top Speed" value={`${topSpeed} km/h`} />}
        {points != null && points > 0 && <StatBlock label="Points" value={`+${points}`} />}
      </div>

      {/* Championship stats */}
      {standing && (
        <>
          <div className="w-px bg-border-subtle shrink-0" />
          <div className="flex gap-4 items-center shrink-0">
            <StatBlock label="Champ" value={`P${standing.position}`} large />
            <StatBlock label="Total Pts" value={String(standing.points)} />
            <StatBlock label="Wins" value={String(standing.race_wins)} />
            <StatBlock label="Podiums" value={String(standing.podiums)} />
            {standing.sprint_wins > 0 && (
              <StatBlock label="Sprint W" value={String(standing.sprint_wins)} />
            )}
          </div>
        </>
      )}
    </div>
  );
}

function StatBlock({
  label,
  value,
  accent,
  large,
  highlight,
  sub,
}: {
  label: string;
  value: string;
  accent?: boolean;
  large?: boolean;
  highlight?: boolean;
  sub?: string;
}) {
  return (
    <div className="flex flex-col items-center min-w-0">
      <span className="text-[9px] uppercase text-text-secondary font-bold tracking-wider whitespace-nowrap">
        {label}
      </span>
      <span
        className={`font-mono font-bold whitespace-nowrap ${
          large ? "text-base" : "text-sm"
        } ${accent ? "text-accent-secondary" : highlight ? "text-lap-purple" : "text-text-primary"}`}
      >
        {value}
      </span>
      {sub && (
        <span className="text-[9px] text-text-secondary">{sub}</span>
      )}
    </div>
  );
}
