"use client";

import Image from "next/image";
import { memo, useState } from "react";
import type { Timing } from "@/hooks/useTimingRows";
import type { TimingRow } from "@/lib/rows";
import { isRace } from "@/lib/session";
import { useSessionStore } from "@/stores/sessionStore";
import { useUiStore } from "@/stores/uiStore";
import { Icon } from "./icons";
import { Empty } from "./ui";

const COLUMNS = "grid grid-cols-[1.5rem_1.75rem_minmax(0,1fr)_2rem_5.25rem_4.75rem] items-center gap-x-2 px-2";

/** Race number on the team colour, with the rider's photo on top when given */
export function RiderBadge({ row, size, photo }: {
  row: Pick<TimingRow, "number" | "color" | "textColor">;
  size: number;
  photo?: string | null;
}) {
  const [loaded, setLoaded] = useState<string | null>(null);
  return (
    <span
      className="relative flex shrink-0 items-center justify-center overflow-hidden rounded-full font-mono font-bold ring-1 ring-white/25"
      style={{ width: size, height: size, fontSize: Math.max(11, size * 0.38), backgroundColor: row.color, color: row.textColor }}
    >
      {row.number}
      {photo && (
        // The number stays visible until the photo arrives, or if it never does
        <Image
          key={photo}
          src={photo}
          alt=""
          width={size}
          height={size}
          onLoad={() => setLoaded(photo)}
          className={`absolute inset-0 size-full origin-top scale-150 object-cover object-top ${loaded === photo ? "" : "opacity-0"}`}
          style={{ backgroundColor: row.color }}
        />
      )}
    </span>
  );
}

function Gained({ places }: { places: number | null }) {
  if (places === null) return <span />;
  if (places === 0) return <span className="text-center text-text-secondary" aria-label="Same as grid">=</span>;
  const up = places > 0;
  return (
    <span
      className={`flex items-center justify-end font-mono text-[11px] tabular-nums ${up ? "text-lap-green" : "text-warning"}`}
      aria-label={`${Math.abs(places)} ${up ? "gained" : "lost"} from the grid`}
    >
      <Icon name={up ? "gained" : "lost"} size={10} />
      {Math.abs(places)}
    </span>
  );
}

const Row = memo(function Row({ row, selected, gapMode }: { row: TimingRow; selected: boolean; gapMode: "gap" | "interval" }) {
  const selectRider = useUiStore((s) => s.selectRider);
  const out = row.status === "out";
  return (
    <li>
      <button
        type="button"
        onClick={() => selectRider(selected ? null : row.number)}
        aria-pressed={selected}
        className={`focus-inset h-9 w-full text-left text-xs transition-colors ${COLUMNS} ${
          selected ? "bg-surface-elevated" : "hover:bg-surface"
        }`}
      >
        <span className="text-right font-mono font-bold tabular-nums text-text-secondary">{row.position ?? "–"}</span>
        <RiderBadge row={row} size={28} />
        <span className={`truncate text-[13px] font-semibold ${out ? "text-text-secondary" : ""}`}>
          {row.label}
          {row.status === "pit" && <span className="ml-1.5 text-[11px] text-warning">Pit</span>}
        </span>
        <Gained places={row.gained} />
        <span className="truncate text-right font-mono tabular-nums text-text-secondary">
          {gapMode === "gap" ? row.gap : row.interval}
        </span>
        <span className={`text-right font-mono tabular-nums ${row.isBestTime ? "text-lap-purple" : ""}`}>{row.time}</span>
      </button>
    </li>
  );
});

export function TimingTower({ timing }: { timing: Timing }) {
  const { gapMode, toggleGapMode, selectedRider } = useUiStore();
  const session = useSessionStore((s) => s.data?.session);
  const race = session ? isRace(session) : false;
  const { rows, column } = timing;

  return (
    <section aria-label="Timing" className="flex h-full min-h-0 flex-col">
      <div className={`h-9 shrink-0 border-b border-border-subtle text-[11px] text-text-secondary ${COLUMNS}`}>
        <span className="text-right">Pos</span>
        <span className="col-span-2">Rider</span>
        <span className="text-right">{race && <abbr title="Places gained or lost from the grid" className="no-underline">Grid</abbr>}</span>
        <button
          type="button"
          onClick={toggleGapMode}
          title="Switch between gap to the leader and interval to the rider ahead (G)"
          className="-my-1 rounded py-1 text-right underline decoration-dotted underline-offset-4 hover:text-text-primary"
        >
          {gapMode === "gap" ? "Gap" : "Interval"}
        </button>
        <span className="text-right">{column}</span>
      </div>
      {rows.length === 0 ? (
        <Empty>No results published for this session yet.</Empty>
      ) : (
        <ol className="min-h-0 flex-1 lg:overflow-y-auto">
          {rows.map((row) => (
            <Row key={row.number} row={row} selected={row.number === selectedRider} gapMode={gapMode} />
          ))}
        </ol>
      )}
    </section>
  );
}

export function TimingSkeleton() {
  return (
    <div aria-hidden="true" className="animate-pulse space-y-2 p-2 pt-11">
      {Array.from({ length: 20 }, (_, i) => (
        <div key={i} className="h-7 rounded bg-surface" />
      ))}
    </div>
  );
}
