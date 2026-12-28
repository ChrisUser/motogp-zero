"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Timing } from "@/hooks/useTimingRows";
import { raceStateAt } from "@/lib/replay";
import { isRace } from "@/lib/session";
import { parseTime } from "@/lib/time";
import { findTrack, pointAt, trackPath, type Track } from "@/lib/tracks";
import { useReplayStore } from "@/stores/replayStore";
import { useSessionStore } from "@/stores/sessionStore";
import { useUiStore } from "@/stores/uiStore";
import { ReplayBar } from "./ReplayBar";
import { IconButton } from "./ui";

/** Room for the caption, the buttons and the labels */
const INSET = { top: 28, right: 64, bottom: 60, left: 28 };
const HIT_RADIUS = 18;
const clampZoom = (zoom: number) => Math.min(8, Math.max(0.6, zoom));

interface View {
  zoom: number;
  x: number;
  y: number;
}
const HOME: View = { zoom: 1, x: 0, y: 0 };

/** Typical lap, used to turn a gap in seconds into a distance around the lap */
function useTypicalLapMs(): number | null {
  const data = useSessionStore((s) => s.data);
  return useMemo(() => {
    const winner = data?.classification.find((e) => e.position === 1);
    const total = parseTime(winner?.time);
    if (winner && total && winner.total_laps > 0) return total / winner.total_laps;
    const recorded = [...(data?.laps.values() ?? [])]
      .flatMap((r) => r.laps.flatMap((l) => (l.timeMs !== null && !l.pit ? [l.timeMs] : [])))
      .sort((a, b) => a - b);
    return recorded[Math.floor(recorded.length / 2)] ?? null;
  }, [data]);
}

export function TrackMap({ timing }: { timing: Timing }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const viewRef = useRef<View>(HOME);
  const dotsRef = useRef<{ number: number; x: number; y: number }[]>([]);

  const session = useSessionStore((s) => s.data?.session);
  const model = useSessionStore((s) => s.data?.model ?? null);
  const { selectedRider, selectRider, labelsVisible, toggleLabels } = useUiStore();
  const [track, setTrack] = useState<{ circuit: string; track: Track | null } | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const typicalLapMs = useTypicalLapMs();

  const circuit = session?.event.circuit.name;
  const current = track?.circuit === circuit ? track : null;
  const path = useMemo(() => (current?.track ? trackPath(current.track.points) : null), [current]);

  useEffect(() => {
    if (!circuit) return;
    let stale = false;
    viewRef.current = HOME;
    findTrack(circuit)
      .catch(() => null)
      .then((found) => !stale && setTrack({ circuit, track: found }));
    return () => {
      stale = true;
    };
  }, [circuit]);

  const { mode, rows } = timing;
  const race = session ? isRace(session) : false;

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const { clientWidth: width, clientHeight: height } = canvas;
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    dotsRef.current = [];
    if (!path || width === 0) return;

    const { bounds } = path;
    const view = viewRef.current;
    const scale =
      Math.min(
        (width - INSET.left - INSET.right) / bounds.width,
        (height - INSET.top - INSET.bottom) / bounds.height,
      ) * view.zoom;
    const centerX = (width + INSET.left - INSET.right) / 2;
    const centerY = (height + INSET.top - INSET.bottom) / 2;
    const toScreen = ([x, y]: readonly [number, number]) => ({
      x: centerX + view.x + (x - bounds.minX - bounds.width / 2) * scale,
      y: centerY + view.y + (y - bounds.minY - bounds.height / 2) * scale,
    });

    const outline = new Path2D();
    path.points.forEach((p, i) => {
      const { x, y } = toScreen(p);
      if (i === 0) outline.moveTo(x, y);
      else outline.lineTo(x, y);
    });
    outline.closePath();
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#3a3a50";
    ctx.lineWidth = 9;
    ctx.stroke(outline);
    ctx.strokeStyle = "#1e1e2e";
    ctx.lineWidth = 5;
    ctx.stroke(outline);

    // Finish line, across the track, with an arrow for the direction of travel
    const start = toScreen(path.points[0]);
    const ahead = toScreen(pointAt(path, 0.004));
    const angle = Math.atan2(ahead.y - start.y, ahead.x - start.x);
    ctx.save();
    ctx.translate(start.x, start.y);
    ctx.rotate(angle);
    ctx.fillStyle = "#f0f0f5";
    ctx.fillRect(-1.5, -9, 3, 18);
    ctx.beginPath();
    ctx.moveTo(8, -13);
    ctx.lineTo(15, -10);
    ctx.lineTo(8, -7);
    ctx.fill();
    ctx.restore();

    // Fraction of the lap for every rider that can be placed
    const fractions = new Map<number, number>();
    if (mode === "replay" && model) {
      for (const state of raceStateAt(model, useReplayStore.getState().elapsedMs)) {
        if (state.status === "running") fractions.set(state.number, state.fraction);
      }
    } else if (race && typicalLapMs) {
      for (const row of rows) {
        if (row.status === "ok" && row.gapMs !== null) fractions.set(row.number, -row.gapMs / typicalLapMs);
      }
    }

    const placed = rows.filter((r) => fractions.has(r.number));
    // Back markers first, so the leaders and the selection end up on top
    const ordered = [...placed].reverse().sort((a, b) => Number(a.number === selectedRider) - Number(b.number === selectedRider));
    ctx.textBaseline = "middle";
    const family = getComputedStyle(canvas).fontFamily;
    const dots = ordered.map((row) => ({ row, ...toScreen(pointAt(path, fractions.get(row.number)!)) }));

    for (const { row, x, y } of dots) {
      const selected = row.number === selectedRider;
      const radius = selected ? 13 : 9;
      ctx.beginPath();
      ctx.arc(x, y, radius + 2, 0, Math.PI * 2);
      ctx.fillStyle = selected ? "#f0f0f5" : "#0a0a14";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fillStyle = row.color;
      ctx.fill();
      ctx.fillStyle = row.textColor;
      ctx.textAlign = "center";
      ctx.font = `700 ${selected ? 13 : 10}px ${family}`;
      ctx.fillText(String(row.number), x, y + 0.5);
      dotsRef.current.push({ number: row.number, x, y });
    }

    if (labelsVisible || selectedRider !== null) {
      // Best placed first: a label that would cover another one is skipped
      const taken: { x: number; y: number; w: number }[] = [];
      for (const { row, x, y } of [...dots].reverse()) {
        const selected = row.number === selectedRider;
        if (!labelsVisible && !selected) continue;
        ctx.font = `${selected ? 700 : 500} 11px ${family}`;
        const text = row.position ? `${row.position} ${row.label}` : row.label;
        const w = ctx.measureText(text).width + 8;
        // Near the right edge the label goes on the other side of the dot
        const side = selected ? 18 : 14;
        const left = x + side + w > width - 48 ? x - side - w : x + side;
        const collides =
          taken.some((t) => Math.abs(t.y - y) < 16 && left < t.x + t.w && t.x < left + w) ||
          dots.some((d) => d.row !== row && Math.abs(d.y - y) < 14 && d.x > left - 14 && d.x < left + w + 10);
        if (collides && !selected) continue;
        taken.push({ x: left, y, w });
        ctx.fillStyle = "rgba(10,10,20,0.85)";
        ctx.beginPath();
        ctx.roundRect(left, y - 8, w, 16, 3);
        ctx.fill();
        ctx.fillStyle = selected ? "#ffffff" : "#c9c9d6";
        ctx.textAlign = "left";
        ctx.fillText(text, left + 4, y + 0.5);
      }
    }
  }, [path, mode, model, rows, race, typicalLapMs, selectedRider, labelsVisible]);

  // Redraw on any input change, and at frame rate while the replay clock moves
  useEffect(() => {
    let frame = 0;
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(draw);
    };
    schedule();
    const unsubscribe = useReplayStore.subscribe(schedule);
    const observer = new ResizeObserver(schedule);
    if (boxRef.current) observer.observe(boxRef.current);
    return () => {
      cancelAnimationFrame(frame);
      unsubscribe();
      observer.disconnect();
    };
  }, [draw]);

  const zoomBy = useCallback((factor: number, at?: { x: number; y: number }) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const view = viewRef.current;
    const zoom = clampZoom(view.zoom * factor);
    const applied = zoom / view.zoom;
    // Keep the point under the cursor still
    const cx = at ? at.x - (canvas.clientWidth + INSET.left - INSET.right) / 2 : 0;
    const cy = at ? at.y - (canvas.clientHeight + INSET.top - INSET.bottom) / 2 : 0;
    viewRef.current = { zoom, x: cx - (cx - view.x) * applied, y: cy - (cy - view.y) * applied };
    draw();
  }, [draw]);

  // React attaches wheel listeners as passive, which would ignore preventDefault
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      zoomBy(Math.exp(-event.deltaY * 0.002), { x: event.offsetX, y: event.offsetY });
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, [zoomBy]);

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === sectionRef.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const travelled = useRef(0);

  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    if (pointers.current.size === 0) travelled.current = 0;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
  };
  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const last = pointers.current.get(event.pointerId);
    if (!last) return;
    const next = { x: event.clientX, y: event.clientY };
    const spread = () => {
      const [a, b] = [...pointers.current.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    if (pointers.current.size === 2) {
      const before = spread();
      pointers.current.set(event.pointerId, next);
      travelled.current = Infinity;
      if (before > 0) zoomBy(spread() / before);
      return;
    }
    pointers.current.set(event.pointerId, next);
    travelled.current += Math.hypot(next.x - last.x, next.y - last.y);
    const view = viewRef.current;
    viewRef.current = { ...view, x: view.x + next.x - last.x, y: view.y + next.y - last.y };
    draw();
  };
  const onPointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const wasClick = pointers.current.delete(event.pointerId) && travelled.current < 5;
    if (!wasClick || event.type === "pointercancel") return;
    const { offsetX, offsetY } = event.nativeEvent;
    const nearest = dotsRef.current
      .map((d) => ({ number: d.number, distance: Math.hypot(d.x - offsetX, d.y - offsetY) }))
      .sort((a, b) => a.distance - b.distance)[0];
    if (nearest && nearest.distance <= HIT_RADIUS) selectRider(nearest.number);
  };

  const toggleFullscreen = () => {
    const change = document.fullscreenElement ? document.exitFullscreen() : sectionRef.current?.requestFullscreen();
    change?.catch(() => {});
  };

  let note = "";
  if (mode === "replay") {
    note = model?.source === "recorded"
      ? `Laps recorded live; positions within a lap are interpolated${model.partial ? ". Some laps were missed and are placed approximately" : ""}`
      : "Estimate at constant pace from the grid and the final result. Overtakes are not real";
  } else if (race && rows.length > 0) {
    note = mode === "live" ? "Spaced by gap to the leader, not actual positions" : "Gaps at the finish, leader on the line";
  }
  if (current?.track?.finish === "unverified") note += `${note && ". "}Finish line position not verified`;

  return (
    <section ref={sectionRef} aria-label="Track map" className="flex h-full min-h-0 flex-col bg-background">
      <div ref={boxRef} className="relative min-h-0 flex-1">
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={`Map of ${circuit ?? "the circuit"}. The timing table lists the same riders.`}
          className="absolute inset-0 size-full cursor-grab touch-pan-y active:cursor-grabbing lg:touch-none"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        />
        <div className="absolute top-2 right-2 flex flex-col gap-1">
          <IconButton icon={fullscreen ? "collapse" : "expand"} label={fullscreen ? "Exit full screen" : "Full screen"} onClick={toggleFullscreen} />
          <IconButton icon="plus" label="Zoom in" onClick={() => zoomBy(1.3)} />
          <IconButton icon="minus" label="Zoom out" onClick={() => zoomBy(1 / 1.3)} />
          <IconButton icon="reset" label="Reset view" onClick={() => { viewRef.current = HOME; draw(); }} />
          <IconButton icon="tag" label="Rider names" pressed={labelsVisible} onClick={toggleLabels} />
        </div>
        <div className="pointer-events-none absolute bottom-2 left-3 max-w-[calc(100%-5rem)] text-[11px] text-text-secondary">
          {circuit && (
            <p className="text-xs font-medium text-text-primary">
              {circuit}
              {current?.track && <span className="font-normal text-text-secondary">, {(current.track.lengthM / 1000).toFixed(3)} km</span>}
            </p>
          )}
          {note && <p className={mode === "replay" && model?.source === "estimated" ? "text-lap-yellow" : ""}>{note}</p>}
        </div>
        {current && !current.track && (
          <p className="absolute inset-0 flex items-center justify-center p-8 text-center text-sm text-text-secondary">
            No outline available for this circuit. Timing and charts work as usual.
          </p>
        )}
      </div>
      <ReplayBar />
    </section>
  );
}
