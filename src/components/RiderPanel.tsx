"use client";

import type { ReactNode } from "react";
import type { Timing } from "@/hooks/useTimingRows";
import { bestLapMs, riderPhoto } from "@/lib/rows";
import { isRace, sessionLabel } from "@/lib/session";
import { formatMs, parseTime } from "@/lib/time";
import { useSessionStore } from "@/stores/sessionStore";
import { useUiStore } from "@/stores/uiStore";
import { RiderBadge } from "./TimingTower";
import { Empty } from "./ui";

function Stat({ label, children, note, best }: { label: string; children: ReactNode; note?: string; best?: boolean }) {
  return (
    <div className="shrink-0">
      <dt className="text-[11px] text-text-secondary">{label}</dt>
      <dd className={`font-mono text-sm font-semibold tabular-nums ${best ? "text-lap-purple" : ""}`}>
        {children}
        {note && <span className="ml-1.5 text-[11px] font-normal text-text-secondary">{note}</span>}
      </dd>
    </div>
  );
}

const RECORD_LABELS: Record<string, string> = {
  fastestLap: "Fastest lap",
  bestLap: "Race lap record",
  recordLap: "All-time lap record",
  poleLap: "Pole",
};

export function RiderPanel({ timing }: { timing: Timing }) {
  const selected = useUiStore((s) => s.selectedRider);
  const data = useSessionStore((s) => s.data);
  const standings = useSessionStore((s) => s.standings);
  const riders = useSessionStore((s) => s.riders);

  const row = timing.rows.find((r) => r.number === selected);
  if (!data || !row) return <Empty>Select a rider in the timing table or on the map.</Empty>;

  const entry = data.classification.find((e) => e.rider.number === row.number);
  const photo = riderPhoto(riders.get(entry?.rider.riders_api_uuid ?? ""));
  const standing = standings?.find((s) => s.rider.id === entry?.rider.id);
  const laps = data.laps.get(row.number);
  const race = isRace(data.session);
  const result = timing.mode === "results";
  const fastest = data.fastest?.number === row.number ? data.fastest : null;
  const best = race ? (bestLapMs(laps) ?? fastest?.timeMs ?? null) : parseTime(entry?.best_lap?.time);
  const bestLap = laps?.laps.find((l) => l.timeMs === best)?.n ?? fastest?.lap ?? entry?.best_lap?.number;
  const grid = data.grid.get(row.number);

  return (
    <section aria-label="Selected rider" className="flex flex-wrap items-center gap-x-6 gap-y-3 px-3 py-3 lg:px-4">
      <div className="flex min-w-0 items-center gap-3">
        <RiderBadge row={row} size={56} photo={photo} />
        <div className="min-w-0">
          <h2 className="truncate text-base font-bold">
            {row.name} {row.surname} <span className="font-mono font-normal text-text-secondary">{row.number}</span>
          </h2>
          <p className="truncate text-xs text-text-secondary">
            {[row.team, entry?.constructor?.name].filter(Boolean).join(", ")}
          </p>
        </div>
      </div>
      <dl className="flex flex-wrap gap-x-6 gap-y-3">
        <Stat label="Position" note={grid ? `grid ${grid}` : undefined}>
          {row.status === "out" ? "Out" : (row.position ?? "–")}
        </Stat>
        {!result && row.lap !== null && <Stat label="Lap">{row.lap}</Stat>}
        {!result && <Stat label="Gap">{row.gap}</Stat>}
        {/* A replay does not give away how the race ends */}
        {result && race && entry?.time && (
          <Stat label="Race time" note={entry.points ? `${entry.points} pts` : undefined}>
            {formatMs(parseTime(entry.time))}
          </Stat>
        )}
        {result && best !== null && (
          <Stat label="Best lap" note={bestLap ? `lap ${bestLap}` : undefined} best={row.isBestTime || fastest !== null}>
            {formatMs(best)}
          </Stat>
        )}
        {result && race && entry && <Stat label="Laps">{entry.total_laps}</Stat>}
        {result && entry?.average_speed ? <Stat label="Average speed" note="km/h">{entry.average_speed}</Stat> : null}
        {result && entry?.top_speed ? <Stat label="Top speed" note="km/h">{entry.top_speed}</Stat> : null}
        {result && standing && (
          <Stat label={`${data.session.event.season} championship`} note={`${standing.points} pts, ${standing.race_wins ?? 0} ${standing.race_wins === 1 ? "win" : "wins"}`}>
            {standing.position}
          </Stat>
        )}
      </dl>
    </section>
  );
}

export function LapRecords() {
  const data = useSessionStore((s) => s.data);
  const records = data?.records.filter((r) => r.bestLap && r.rider) ?? [];
  if (!data || records.length === 0) return <Empty>No lap records published for this session.</Empty>;
  return (
    <table className="w-full text-sm">
      <caption className="sr-only">Lap records, {sessionLabel(data.session)}</caption>
      <tbody>
        {records.map((record) => (
          <tr key={record.type} className="border-b border-border-subtle">
            <th scope="row" className="py-2 pl-3 text-left text-xs font-normal text-text-secondary">
              {RECORD_LABELS[record.type] ?? record.type}
              {record.year ? ` (${record.year})` : ""}
            </th>
            <td className="px-3 py-2">
              {record.rider!.full_name}
              {record.isNewRecord && <span className="ml-2 text-xs text-lap-purple">New record</span>}
            </td>
            <td className="py-2 pr-3 text-right font-mono tabular-nums">{formatMs(parseTime(record.bestLap!.time))}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
