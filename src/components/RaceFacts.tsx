"use client";

import { useMemo } from "react";
import { raceFacts } from "@/lib/facts";
import { useSessionStore } from "@/stores/sessionStore";
import { useUiStore } from "@/stores/uiStore";
import { Empty } from "./ui";

/** What the published results tell about the race */
export function RaceFacts() {
  const data = useSessionStore((s) => s.data);
  const { selectedRider, selectRider } = useUiStore();
  const facts = useMemo(() => (data ? raceFacts(data.classification, data.grid, data.fastest) : []), [data]);
  if (!data || facts.length === 0) return <Empty>No results published for this race yet.</Empty>;
  return (
    <ul>
      {facts.map((fact) => (
        <li key={`${fact.label}-${fact.number}`}>
          <button
            type="button"
            onClick={() => selectRider(fact.number)}
            aria-pressed={fact.number === selectedRider}
            className={`focus-inset flex w-full items-baseline gap-3 border-b border-border-subtle px-3 py-2 text-left text-[13px] transition-colors ${
              fact.number === selectedRider ? "bg-surface-elevated" : "hover:bg-surface"
            }`}
          >
            <span className="w-32 shrink-0 text-xs text-text-secondary">{fact.label}</span>
            <span className="flex-1 font-semibold">{fact.name}</span>
            <span className="text-right text-text-secondary">{fact.detail}</span>
          </button>
        </li>
      ))}
      {data.laps.size === 0 && (
        <li className="px-3 py-3 text-[11px] text-text-secondary">
          Lap by lap data exists only for sessions recorded live by this app.
        </li>
      )}
    </ul>
  );
}
