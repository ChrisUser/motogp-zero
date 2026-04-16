"use client";

import { useRaceStore } from "@/stores/raceStore";
import { useUiStore } from "@/stores/uiStore";

export default function ChampionshipStandings() {
  const standings = useRaceStore((s) => s.standings);
  const { selectedRiderNumber, selectRider } = useUiStore();

  return (
    <div className="flex flex-col h-full">
      <div className="px-3 py-1.5 border-b border-border-subtle">
        <h3 className="text-[10px] uppercase font-bold tracking-wider text-text-secondary">
          Championship
        </h3>
      </div>
      <div className="flex-1 overflow-y-auto">
        {standings.length === 0 && (
          <div className="flex items-center justify-center h-full text-text-secondary text-xs">
            No standings data
          </div>
        )}
        {standings.slice(0, 15).map((s) => {
          const isSelected = selectedRiderNumber === s.rider.number;
          return (
            <button
              key={s.rider.id}
              onClick={() => selectRider(isSelected ? null : s.rider.number)}
              className={`flex items-center w-full px-3 py-1 gap-2 text-xs text-left transition-colors ${
                isSelected ? "bg-surface-elevated" : "hover:bg-surface-elevated"
              }`}
            >
              <span className="w-5 text-right font-mono font-bold text-text-secondary">
                {s.position}
              </span>
              <span className="flex-1 truncate text-text-primary">
                {s.rider.full_name}
              </span>
              <span className="font-mono font-bold text-text-primary">
                {s.points}
              </span>
              <span className="w-6 text-right font-mono text-text-secondary">
                {s.race_wins}W
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
