"use client";

import { useEffect, useState } from "react";
import { fetchStandings } from "@/lib/api";
import { useSessionStore } from "@/stores/sessionStore";
import { useUiStore } from "@/stores/uiStore";
import type { GroupStanding } from "@/types/motogp";
import { TableSkeleton } from "./Skeleton";
import { SpoilerGuard } from "./SpoilerGuard";
import { Empty, Tabs } from "./ui";

const TABS = [
  { id: "rider", label: "Riders" },
  { id: "team", label: "Teams" },
  { id: "constructor", label: "Constructors" },
] as const;
type Kind = (typeof TABS)[number]["id"];

const cell = "py-1.5 text-right font-mono tabular-nums";

function GroupTable({ kind }: { kind: "team" | "constructor" }) {
  const seasonId = useSessionStore((s) => s.seasonId);
  const categoryId = useSessionStore((s) => s.data?.session.category.id);
  const key = `${seasonId}/${categoryId}/${kind}`;
  const [result, setResult] = useState<{ key: string; rows: GroupStanding[] } | null>(null);

  useEffect(() => {
    if (!seasonId || !categoryId) return;
    let stale = false;
    fetchStandings(seasonId, categoryId, kind)
      .catch(() => [])
      .then((rows) => !stale && setResult({ key, rows }));
    return () => {
      stale = true;
    };
  }, [key, seasonId, categoryId, kind]);

  if (result?.key !== key) return <TableSkeleton label="Loading standings" />;
  if (result.rows.length === 0) return <Empty>Standings are not available.</Empty>;
  const leader = result.rows[0].points;
  return (
    <table className="w-full text-[13px]">
      <thead className="text-[11px] text-text-secondary">
        <tr>
          <th scope="col" className="w-9 py-1.5 text-right font-normal">Pos</th>
          <th scope="col" className="px-3 text-left font-normal">{kind === "team" ? "Team" : "Constructor"}</th>
          <th scope="col" className="text-right font-normal">Points</th>
          <th scope="col" className="w-16 pr-3 text-right font-normal">Behind</th>
        </tr>
      </thead>
      <tbody>
        {result.rows.map((s) => (
          <tr key={s.id} className="border-t border-border-subtle">
            <td className={`${cell} text-text-secondary`}>{s.position}</td>
            <td className="px-3">{s.team ?? s.constructor?.name}</td>
            <td className={`${cell} font-semibold`}>{s.points}</td>
            <td className={`${cell} pr-3 text-text-secondary`}>{leader === s.points ? "–" : leader - s.points}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function RiderTable() {
  const standings = useSessionStore((s) => s.standings);
  const classification = useSessionStore((s) => s.data?.classification);
  const { selectedRider, selectRider } = useUiStore();
  if (!standings) return <TableSkeleton label="Loading standings" />;
  if (standings.length === 0) return <Empty>Standings are not available.</Empty>;
  const numberOf = new Map(classification?.map((e) => [e.rider.id, e.rider.number]));
  return (
    <table className="w-full text-[13px]">
      <thead className="text-[11px] text-text-secondary">
        <tr>
          <th scope="col" className="w-9 py-1.5 text-right font-normal">Pos</th>
          <th scope="col" className="px-3 text-left font-normal">Rider</th>
          <th scope="col" className="text-right font-normal">Wins</th>
          <th scope="col" className="w-14 text-right font-normal">Podiums</th>
          <th scope="col" className="w-14 text-right font-normal">Points</th>
          <th scope="col" className="w-14 pr-3 text-right font-normal">Behind</th>
        </tr>
      </thead>
      <tbody>
        {standings.map((s) => {
          const number = numberOf.get(s.rider.id);
          const selected = number !== undefined && number === selectedRider;
          return (
            <tr key={s.id} className={`border-t border-border-subtle ${selected ? "bg-surface-elevated" : ""}`}>
              <td className={`${cell} text-text-secondary`}>{s.position}</td>
              <td className="px-3">
                {number === undefined ? (
                  s.rider.full_name
                ) : (
                  <button type="button" onClick={() => selectRider(number)} className="text-left hover:underline">
                    {s.rider.full_name}
                  </button>
                )}
              </td>
              <td className={cell}>{s.race_wins ?? 0}</td>
              <td className={cell}>{s.podiums ?? 0}</td>
              <td className={`${cell} font-semibold`}>{s.points}</td>
              <td className={`${cell} pr-3 text-text-secondary`}>{s.pointsFromFirst || "–"}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function Standings() {
  const [kind, setKind] = useState<Kind>("rider");
  const season = useSessionStore((s) => s.data?.session.event.season);
  return (
    <section aria-label="Championship standings" className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 items-center justify-between gap-4 border-b border-border-subtle px-3">
        <Tabs tabs={TABS} active={kind} onChange={setKind} label="Championship" panelId="standings-panel" />
        {/* The service only offers the season's latest table */}
        <span className="text-[11px] text-text-secondary">{season}, latest</span>
      </div>
      <div id="standings-panel" role="tabpanel" aria-labelledby={`standings-panel-${kind}`} className="min-h-0 flex-1 overflow-y-auto">
        <SpoilerGuard>{kind === "rider" ? <RiderTable /> : <GroupTable kind={kind} />}</SpoilerGuard>
      </div>
    </section>
  );
}
