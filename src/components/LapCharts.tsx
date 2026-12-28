"use client";

import { useCallback, useMemo, useState, type ReactNode } from "react";
import { useReplayTime, type Timing } from "@/hooks/useTimingRows";
import { formatDelta, formatMs } from "@/lib/time";
import { lapChart, lapEndOf, leaderLapAt } from "@/lib/replay";
import type { RecordedLap } from "@/lib/laps";
import { useSessionStore } from "@/stores/sessionStore";
import { useUiStore } from "@/stores/uiStore";
import { ChartSkeleton } from "./Skeleton";
import { Empty } from "./ui";

const HEIGHT_FALLBACK = 200;
const MARGIN = { top: 10, right: 92, bottom: 22, left: 34 };
const GRID = "#2a2a3a";
const CONTEXT = "#4a4a60";

function useSize() {
  const [size, setSize] = useState({ width: 0, height: HEIGHT_FALLBACK });
  // A callback ref: the box comes and goes with loading and the table view
  const ref = useCallback((box: HTMLDivElement | null) => {
    if (!box) return;
    const observer = new ResizeObserver(([entry]) =>
      setSize({ width: entry.contentRect.width, height: entry.contentRect.height }),
    );
    observer.observe(box);
    return () => observer.disconnect();
  }, []);
  return { ref, ...size };
}

/** Line path that breaks where a value is missing */
function linePath(values: (number | null)[], x: (i: number) => number, y: (v: number) => number): string {
  let pen = "M";
  return values
    .map((v, i) => {
      if (v === null) {
        pen = "M";
        return "";
      }
      const command = `${pen}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
      pen = "L";
      return command;
    })
    .join("");
}

function useComparison(timing: Timing) {
  const { selectedRider, comparedRider } = useUiStore();
  const { rows } = timing;
  const first = rows.find((r) => r.number === selectedRider) ?? rows[0];
  // By default compare with the rider ahead, or with second place for the leader
  const index = rows.indexOf(first);
  const second = rows.find((r) => r.number === comparedRider && r !== first) ?? rows[index > 0 ? index - 1 : 1];
  return { first, second };
}

function CompareControls({ timing, table, onToggleTable }: { timing: Timing; table: boolean; onToggleTable: () => void }) {
  const compareWith = useUiStore((s) => s.compareWith);
  const { first, second } = useComparison(timing);
  if (!first) return null;
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 px-3 pt-2 text-xs">
      <span className="flex items-center gap-2">
        <span className="h-0.5 w-4 bg-series-1" />
        {first.label}
      </span>
      <label className="flex items-center gap-2">
        <span className="h-0.5 w-4 bg-series-2" />
        <span className="sr-only">Compare with</span>
        <select
          value={second?.number ?? ""}
          onChange={(e) => compareWith(Number(e.target.value))}
          className="h-7 rounded border border-border-subtle bg-surface-elevated px-1"
        >
          {timing.rows.filter((r) => r !== first).map((r) => (
            <option key={r.number} value={r.number}>{r.label}</option>
          ))}
        </select>
      </label>
      <button type="button" onClick={onToggleTable} aria-pressed={table} className="ml-auto h-7 text-text-secondary underline decoration-dotted underline-offset-4 hover:text-text-primary">
        {table ? "Show chart" : "Show table"}
      </button>
    </div>
  );
}

/** Crosshair + tooltip shared by both charts; arrow keys move it too */
function Plot({ width, height, laps, label, tooltip, stepName = String, children }: {
  width: number;
  height: number;
  /** Lap number at each x step */
  laps: number[];
  label: string;
  tooltip: (index: number) => ReactNode;
  stepName?: (lap: number) => string;
  children: ReactNode;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const plotWidth = width - MARGIN.left - MARGIN.right;
  const step = plotWidth / Math.max(1, laps.length - 1);
  const x = (i: number) => MARGIN.left + i * step;
  const clamp = (i: number) => Math.max(0, Math.min(laps.length - 1, i));
  const every = Math.max(1, Math.ceil(laps.length / Math.max(2, plotWidth / 36)));
  const active = hover === null ? null : clamp(hover);

  return (
    <div className="relative">
      <svg
        width={width}
        height={height}
        role="img"
        aria-label={`${label}. Use the table for exact values.`}
        tabIndex={0}
        onPointerMove={(e) => setHover(clamp(Math.round((e.nativeEvent.offsetX - MARGIN.left) / step)))}
        onPointerLeave={() => setHover(null)}
        onBlur={() => setHover(null)}
        onKeyDown={(e) => {
          const move = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
          if (move === 0) return;
          e.preventDefault();
          setHover((h) => (h === null ? 0 : clamp(h + move)));
        }}
        className="block touch-pan-y"
      >
        {children}
        {laps.map((lap, i) =>
          i % every === 0 ? (
            <text key={lap} x={x(i)} y={height - 6} textAnchor="middle" className="fill-text-secondary text-[11px]">
              {stepName(lap)}
            </text>
          ) : null,
        )}
        {active !== null && (
          <line x1={x(active)} x2={x(active)} y1={MARGIN.top} y2={height - MARGIN.bottom} stroke="#a3a3b5" />
        )}
      </svg>
      {active !== null && (
        <div
          role="status"
          className="pointer-events-none absolute top-2 z-10 min-w-36 rounded border border-border-subtle bg-surface-elevated px-2.5 py-2 text-xs"
          style={x(active) > width / 2 ? { right: width - x(active) + 10 } : { left: x(active) + 10 }}
        >
          <p className="mb-1 text-text-secondary">{/^\d/.test(stepName(laps[active])) ? `Lap ${laps[active]}` : stepName(laps[active])}</p>
          {tooltip(active)}
        </div>
      )}
    </div>
  );
}

function TooltipLine({ color, value, name }: { color: string; value: string; name: string }) {
  return (
    <p className="flex items-center gap-2">
      <span className="h-0.5 w-3 shrink-0" style={{ background: color }} />
      <span className="font-mono font-semibold tabular-nums">{value}</span>
      <span className="text-text-secondary">{name}</span>
    </p>
  );
}

function EndLabel({ x, y, children }: { x: number; y: number; children: ReactNode }) {
  return (
    <text x={x + 8} y={y} dominantBaseline="middle" className="fill-text-primary text-[11px]">
      {children}
    </text>
  );
}

export function PositionChart({ timing }: { timing: Timing }) {
  const { ref, width, height } = useSize();
  const [table, setTable] = useState(false);
  const data = useSessionStore((s) => s.data);
  const time = useReplayTime();
  const { first, second } = useComparison(timing);
  const chart = useMemo(() => {
    if (!data?.model) return null;
    if (data.laps.size > 0) return lapChart(data.model, data.entries);
    // Without recorded laps only the two ends are known
    return new Map(data.entries.map((e) => [e.number, [e.grid, e.position]]));
  }, [data]);
  if (!data?.model || !chart || !first) {
    if (data?.lapsStatus === "loading") return <ChartSkeleton label="Loading the lap chart" />;
    return <Empty>The lap chart starts when the first lap has been recorded.</Empty>;
  }
  const byLap = data.laps.size > 0;

  // While replaying, only draw the laps already run
  const completed = byLap ? data.model.leaderLapEnds.length : 1;
  const reached = !byLap || time === null || time >= data.model.totalMs ? completed : leaderLapAt(data.model, time) - 1;
  const total = byLap ? data.model.totalLaps : 1;
  const stepName = (step: number) => (step === 0 ? "Grid" : byLap ? String(step) : "Finish");
  const laps = Array.from({ length: total + 1 }, (_, i) => i);
  const riders = chart.size;
  const step = (width - MARGIN.left - MARGIN.right) / total;
  const x = (i: number) => MARGIN.left + i * step;
  const y = (p: number) => MARGIN.top + ((p - 1) / Math.max(1, riders - 1)) * (height - MARGIN.top - MARGIN.bottom);
  const upTo = (number: number) => (chart.get(number) ?? []).slice(0, reached + 1);
  const context = [...chart.keys()].filter((n) => n !== first.number && n !== second?.number);
  const focus = [...(second ? [{ row: second, color: "var(--series-2)" }] : []), { row: first, color: "var(--series-1)" }];
  const ends = focus.map(({ row, color }) => {
    const values = upTo(row.number);
    const last = values.findLastIndex((v) => v !== null);
    return { row, color, values, last };
  });
  const ticks = [1, 5, 10, 15, 20].filter((p) => p <= riders);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <CompareControls timing={timing} table={table} onToggleTable={() => setTable(!table)} />
      {table ? (
        byLap ? (
          <LapTable
            caption="Position at the end of each lap"
            columns={[first.label, second?.label ?? ""]}
            rows={laps.slice(0, reached + 1).map((lap) => [
              stepName(lap),
              String(chart.get(first.number)?.[lap] ?? "–"),
              String((second && chart.get(second.number)?.[lap]) ?? "–"),
            ])}
          />
        ) : (
          <LapTable
            caption="Grid and finish position"
            firstColumn="Rider"
            columns={["Grid", "Finish"]}
            rows={timing.rows.map((r) => [
              r.label,
              String(chart.get(r.number)?.[0] ?? "–"),
              String(chart.get(r.number)?.[1] ?? "Out"),
            ])}
          />
        )
      ) : (
        <div ref={ref} className="min-h-0 flex-1 overflow-hidden">
          {width > 0 && (
            <Plot
              width={width}
              height={height}
              laps={laps}
              label={byLap ? "Position by lap" : "From the grid to the finish"}
              stepName={stepName}
              tooltip={(i) =>
                i > reached ? <p className="text-text-secondary">Not reached yet</p> : (
                  <>
                    {[...ends].reverse().map(({ row, color, values }) => (
                      <TooltipLine key={row.number} color={color} value={values[i] ? `P${values[i]}` : "Out"} name={row.label} />
                    ))}
                    <TooltipLine
                      color={CONTEXT}
                      value="P1"
                      name={timing.rows.find((r) => chart.get(r.number)?.[i] === 1)?.surname ?? "–"}
                    />
                  </>
                )
              }
            >
              {ticks.map((p) => (
                <g key={p}>
                  <line x1={MARGIN.left} x2={width - MARGIN.right} y1={y(p)} y2={y(p)} stroke={GRID} />
                  <text x={MARGIN.left - 8} y={y(p)} textAnchor="end" dominantBaseline="middle" className="fill-text-secondary text-[11px]">{p}</text>
                </g>
              ))}
              {context.map((n) => (
                <path key={n} d={linePath(upTo(n), x, y)} fill="none" stroke={CONTEXT} strokeWidth={1} strokeLinejoin="round" />
              ))}
              {ends.map(({ row, color, values, last }) => (
                <g key={row.number}>
                  <path d={linePath(values, x, y)} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                  {last >= 0 && (
                    <>
                      <circle cx={x(last)} cy={y(values[last]!)} r={4} fill={color} stroke="var(--background)" strokeWidth={2} />
                      <EndLabel x={x(last)} y={y(values[last]!)}>{values[last]} {row.label}</EndLabel>
                    </>
                  )}
                </g>
              ))}
            </Plot>
          )}
        </div>
      )}
    </div>
  );
}

export function LapTimeChart({ timing }: { timing: Timing }) {
  const { ref, width, height } = useSize();
  const [table, setTable] = useState(false);
  const data = useSessionStore((s) => s.data);
  const time = useReplayTime();
  const { first, second } = useComparison(timing);
  if (!data || data.laps.size === 0 || !first) {
    if (data?.lapsStatus === "loading") return <ChartSkeleton label="Loading lap times" />;
    return <Empty>No laps were recorded for this session.</Empty>;
  }

  const elapsedLaps = (number: number) => {
    const all = data.laps.get(number)?.laps ?? [];
    const distance = data.entries.find((e) => e.number === number)?.totalLaps ?? all.length;
    const laps = all.slice(0, distance);
    const { model } = data;
    if (time === null || !model) return laps;
    return laps.filter((lap) => (lapEndOf(model, number, lap.n) ?? Infinity) <= time);
  };
  const series = [
    { row: first, color: "var(--series-1)", laps: elapsedLaps(first.number) },
    ...(second ? [{ row: second, color: "var(--series-2)", laps: elapsedLaps(second.number) }] : []),
  ];
  const [a, b] = series;
  const total = Math.max(...[...data.laps.values()].map((r) => r.laps.length), 2);

  // Scale on representative laps: pit, out and slow laps would flatten the rest
  const every = [...data.laps.values()]
    .flatMap((r) => r.laps)
    .flatMap((l) => (l.n > 1 && !l.pit && l.timeMs !== null ? [l.timeMs] : []))
    .sort((p, q) => p - q);
  const fastest = every[0] ?? 0;
  const slowest = Math.min(every[Math.floor(every.length * 0.92)] ?? fastest * 1.05, fastest * 1.06);
  const tick = [500, 1000, 2000, 5000, 10_000].find((t) => (slowest - fastest) / t <= 5) ?? 20_000;
  const low = Math.floor(fastest / tick) * tick;
  const high = Math.ceil(slowest / tick) * tick;
  const ticks = Array.from({ length: Math.round((high - low) / tick) + 1 }, (_, i) => low + i * tick);

  const margin = { ...MARGIN };
  const lapNumbers = Array.from({ length: total }, (_, i) => i + 1);
  const x = (i: number) => margin.left + (i * (width - margin.left - margin.right)) / (total - 1);
  const y = (ms: number) => margin.top + (1 - (ms - low) / (high - low)) * (height - margin.top - margin.bottom);
  const lapOf = (s: (typeof series)[number], n: number) => s.laps.find((l) => l.n === n);
  const inRange = (lap: RecordedLap | undefined) => lap !== undefined && !lap.pit && lap.timeMs !== null && lap.timeMs <= high;
  const describe = (lap: RecordedLap | undefined) =>
    !lap ? "–" : lap.timeMs === null ? "not recorded" : `${formatMs(lap.timeMs)}${lap.pit ? " pit" : ""}`;
  const difference = (p: RecordedLap | undefined, q: RecordedLap | undefined) =>
    p?.timeMs && q?.timeMs ? formatDelta(p.timeMs - q.timeMs) : null;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <CompareControls timing={timing} table={table} onToggleTable={() => setTable(!table)} />
      {table ? (
        <LapTable
          caption="Lap times"
          columns={[first.label, second?.label ?? "", "Difference"]}
          rows={lapNumbers
            .filter((n) => series.some((s) => lapOf(s, n)))
            .map((n) => {
              const [p, q] = [lapOf(a, n), b && lapOf(b, n)];
              return [String(n), describe(p), describe(q), difference(p, q) ?? "–"];
            })}
        />
      ) : (
        <div ref={ref} className="min-h-0 flex-1 overflow-hidden">
          {width > 0 && (
            <Plot
              width={width}
              height={height}
              laps={lapNumbers}
              label="Lap time by lap"
              tooltip={(i) => {
                const [p, q] = [lapOf(a, i + 1), b && lapOf(b, i + 1)];
                return (
                  <>
                    <TooltipLine color={a.color} value={describe(p)} name={a.row.label} />
                    {b && <TooltipLine color={b.color} value={describe(q)} name={b.row.label} />}
                    {difference(p, q) && <p className="mt-1 font-mono text-text-secondary">{difference(p, q)}</p>}
                  </>
                );
              }}
            >
              {ticks.map((t) => (
                <g key={t}>
                  <line x1={margin.left} x2={width - margin.right} y1={y(t)} y2={y(t)} stroke={GRID} />
                  <text x={margin.left - 5} y={y(t)} textAnchor="end" dominantBaseline="middle" className="fill-text-secondary text-[11px]">
                    {tick < 1000 ? formatMs(t).slice(0, -2) : formatMs(t).slice(0, -4)}
                  </text>
                </g>
              ))}
              {[...series].reverse().map((s) => {
                const values = lapNumbers.map((n) => (inRange(lapOf(s, n)) ? lapOf(s, n)!.timeMs : null));
                const last = values.findLastIndex((v) => v !== null);
                return (
                  <g key={s.row.number}>
                    <path d={linePath(values, x, y)} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                    {last >= 0 && <circle cx={x(last)} cy={y(values[last]!)} r={4} fill={s.color} stroke="var(--background)" strokeWidth={2} />}
                  </g>
                );
              })}
            </Plot>
          )}
        </div>
      )}
      <p className="shrink-0 px-3 pb-2 text-[11px] text-text-secondary">
        Lower is faster. Laps through the pits and very slow ones are left out; a break in the line is a lap that was not recorded.
      </p>
    </div>
  );
}

function LapTable({ caption, firstColumn = "Lap", columns, rows }: { caption: string; firstColumn?: string; columns: string[]; rows: string[][] }) {
  return (
    <div className="mt-2 min-h-0 flex-1 overflow-y-auto">
      <table className="w-full text-xs">
        <caption className="sr-only">{caption}</caption>
        <thead className="sticky top-0 bg-background text-[11px] text-text-secondary">
          <tr>
            {[firstColumn, ...columns].map((c) => (
              <th key={c} scope="col" className="px-3 py-1.5 text-right font-normal">{c}</th>
            ))}
          </tr>
        </thead>
        <tbody className="font-mono tabular-nums">
          {rows.map(([lap, ...cells]) => (
            <tr key={lap} className="border-t border-border-subtle">
              <th scope="row" className="px-3 py-1 text-right font-normal text-text-secondary">{lap}</th>
              {cells.map((c, i) => <td key={i} className="px-3 py-1 text-right">{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
