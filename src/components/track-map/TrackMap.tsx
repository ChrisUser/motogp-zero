"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { useSessionStore } from "@/stores/sessionStore";
import { useRaceStore } from "@/stores/raceStore";
import { useUiStore } from "@/stores/uiStore";
import { useReplayStore } from "@/stores/replayStore";
import { riderPhoto } from "@/types/motogp";
import { resolveTeamColor } from "@/lib/constants";
import { geoToCanvas, pointAtFraction } from "@/lib/trackUtils";
import { computeReplayState } from "@/hooks/useReplay";

interface TrackData {
  circuit: string;
  coordinates: [number, number][];
}

// Cache loaded images
const imageCache = new Map<string, HTMLImageElement>();
let imageCacheVersion = 0;

function loadImage(url: string): HTMLImageElement | null {
  if (imageCache.has(url)) return imageCache.get(url)!;
  const img = new window.Image();
  img.crossOrigin = "anonymous";
  img.src = url;
  img.onload = () => {
    imageCache.set(url, img);
    imageCacheVersion++;
  };
  return null;
}

export default function TrackMap() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const { currentEvent, currentSession } = useSessionStore();
  const { liveTimingEntries, classification, riders } = useRaceStore();
  const { selectedRiderNumber, selectRider, trackLabelsVisible } = useUiStore();
  const { active: replayActive, elapsedMs, totalMs } = useReplayStore();

  const [trackData, setTrackData] = useState<TrackData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [imgVersion, setImgVersion] = useState(0);
  const dragStart = useRef({ x: 0, y: 0 });
  const panStart = useRef({ x: 0, y: 0 });

  // Pre-load rider photos
  useEffect(() => {
    riders.forEach((rider) => {
      const url = riderPhoto(rider);
      if (url) loadImage(url);
    });
    // Poll for image load completion
    const interval = setInterval(() => {
      if (imageCacheVersion !== imgVersion) {
        setImgVersion(imageCacheVersion);
      }
    }, 300);
    return () => clearInterval(interval);
  }, [riders, imgVersion]);

  // Fetch track data when event changes
  useEffect(() => {
    if (!currentEvent?.circuit.name) return;
    setLoading(true);
    setError(null);

    fetch(`/api/tracks/${encodeURIComponent(currentEvent.circuit.name)}`)
      .then((res) => {
        if (!res.ok) throw new Error("Track not found");
        return res.json();
      })
      .then(setTrackData)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [currentEvent?.circuit.name]);

  // Fullscreen toggle
  const toggleFullscreen = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;

    if (!document.fullscreenElement) {
      container.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false)).catch(() => {});
    }
  }, []);

  useEffect(() => {
    const handler = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", handler);
    return () => document.removeEventListener("fullscreenchange", handler);
  }, []);

  // Canvas rendering
  const render = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = container.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    canvas.style.width = `${rect.width}px`;
    canvas.style.height = `${rect.height}px`;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, rect.width, rect.height);

    // Apply zoom and pan
    ctx.save();
    ctx.translate(rect.width / 2 + pan.x, rect.height / 2 + pan.y);
    ctx.scale(zoom, zoom);
    ctx.translate(-rect.width / 2, -rect.height / 2);

    if (!trackData?.coordinates.length) {
      ctx.restore();
      return;
    }

    const points = geoToCanvas(trackData.coordinates, rect.width, rect.height);

    // Draw track outline (shadow)
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      ctx.lineTo(points[i].x, points[i].y);
    }
    ctx.strokeStyle = "#1a1a2e";
    ctx.lineWidth = 16;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.stroke();

    // Track surface
    ctx.strokeStyle = "#2a2a3a";
    ctx.lineWidth = 10;
    ctx.stroke();

    // Track centerline
    ctx.strokeStyle = "#3a3a4a";
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 8]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Build rider dot entries
    type DotEntry = {
      rider_number: number;
      rider_surname: string;
      pos: number;
      num_lap: number;
      on_pit: boolean;
      lapFraction?: number;
    };

    // If replay is active, compute replay positions
    const replayStates = replayActive
      ? computeReplayState(classification, elapsedMs, totalMs)
      : null;

    const entries: DotEntry[] = replayStates
      ? replayStates.map((rs) => ({
          rider_number: rs.riderNumber,
          rider_surname: rs.name.split(" ").pop() ?? "",
          pos: rs.position,
          num_lap: rs.currentLap,
          on_pit: false,
          lapFraction: rs.lapFraction,
        }))
      : liveTimingEntries.size > 0
        ? [...liveTimingEntries.values()].map((e) => ({
            rider_number: e.rider_number,
            rider_surname: e.rider_surname,
            pos: e.pos,
            num_lap: e.num_lap,
            on_pit: e.on_pit,
          }))
        : classification.map((c) => ({
            rider_number: c.rider.number,
            rider_surname: c.rider.full_name.split(" ").pop() ?? "",
            pos: c.position,
            num_lap: c.total_laps,
            on_pit: false,
          }));

    const totalRiders = entries.length || 25;

    // Draw non-selected riders first, then selected on top
    const sorted = [...entries].sort((a, b) => {
      const aSelected = selectedRiderNumber === a.rider_number ? 1 : 0;
      const bSelected = selectedRiderNumber === b.rider_number ? 1 : 0;
      return aSelected - bSelected;
    });

    sorted.forEach((entry) => {
      // In replay mode, use lapFraction for actual track position
      const fraction = entry.lapFraction != null
        ? entry.lapFraction
        : ((entry.pos - 1) / totalRiders) * 0.9 + 0.05;
      const pt = pointAtFraction(points, fraction);
      const isSelected = selectedRiderNumber === entry.rider_number;
      const radius = isSelected ? 16 : 10;

      // Get team color from broadcast color map
      const rider = riders.get(entry.rider_number);
      const liveEntry = liveTimingEntries.get(entry.rider_number);
      const classEntry = classification.find((c) => c.rider.number === entry.rider_number);
      const teamName = liveEntry?.team_name ?? classEntry?.team.name ?? rider?.current_career_step.team.name;
      const { color: teamColor, textColor: teamTextColor } = resolveTeamColor(teamName);

      const photoUrl = rider ? riderPhoto(rider) : null;

      // Glow for selected
      if (isSelected) {
        ctx.shadowColor = teamColor;
        ctx.shadowBlur = 20;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, radius + 4, 0, Math.PI * 2);
        ctx.fillStyle = `${teamColor}50`;
        ctx.fill();
        ctx.shadowBlur = 0;
      }

      // Try to draw rider photo inside dot
      const img = photoUrl ? imageCache.get(photoUrl) : null;
      if (img) {
        // Team color ring behind photo
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, radius + 2, 0, Math.PI * 2);
        ctx.fillStyle = teamColor;
        ctx.fill();

        // Clip photo to circle
        ctx.save();
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(img, pt.x - radius, pt.y - radius, radius * 2, radius * 2);
        ctx.restore();
      } else {
        // Fallback: team-colored dot with number
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
        ctx.fillStyle = teamColor;
        ctx.fill();

        // Dark outline
        ctx.strokeStyle = "#000";
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Number text
        ctx.fillStyle = teamTextColor;
        ctx.font = `bold ${isSelected ? 11 : 8}px sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(entry.rider_number), pt.x, pt.y);
      }

      // Pit indicator
      if (entry.on_pit) {
        ctx.beginPath();
        ctx.arc(pt.x + radius, pt.y - radius, 4, 0, Math.PI * 2);
        ctx.fillStyle = "#ff6600";
        ctx.fill();
      }

      // Label
      if (trackLabelsVisible || isSelected) {
        // Background pill for readability
        const label = `P${entry.pos} ${entry.rider_surname}`;
        ctx.font = `${isSelected ? "bold " : ""}10px sans-serif`;
        const textWidth = ctx.measureText(label).width;
        ctx.fillStyle = "rgba(10, 10, 20, 0.8)";
        ctx.beginPath();
        ctx.roundRect(pt.x + radius + 3, pt.y - 7, textWidth + 6, 14, 3);
        ctx.fill();

        ctx.fillStyle = isSelected ? "#fff" : "#bbb";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(label, pt.x + radius + 6, pt.y);
      }
    });

    ctx.restore();
  }, [trackData, liveTimingEntries, classification, selectedRiderNumber, trackLabelsVisible, zoom, pan, riders, replayActive, elapsedMs, totalMs, imgVersion]);

  // Render loop
  useEffect(() => {
    render();
  }, [render]);

  // ResizeObserver
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver(() => render());
    observer.observe(container);
    return () => observer.disconnect();
  }, [render]);

  // Canvas click handler — find clicked rider
  const handleCanvasClick = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (dragging) return;
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container || !trackData?.coordinates.length) return;

    const rect = container.getBoundingClientRect();
    const points = geoToCanvas(trackData.coordinates, rect.width, rect.height);

    // Transform click position to account for zoom/pan
    const cx = (e.clientX - rect.left - rect.width / 2 - pan.x) / zoom + rect.width / 2;
    const cy = (e.clientY - rect.top - rect.height / 2 - pan.y) / zoom + rect.height / 2;

    const replayStates = replayActive
      ? computeReplayState(classification, elapsedMs, totalMs)
      : null;

    const entries = replayStates
      ? replayStates.map((rs) => ({
          rider_number: rs.riderNumber,
          pos: rs.position,
          lapFraction: rs.lapFraction,
        }))
      : liveTimingEntries.size > 0
        ? [...liveTimingEntries.values()].map((e) => ({ rider_number: e.rider_number, pos: e.pos, lapFraction: undefined as number | undefined }))
        : classification.map((c) => ({ rider_number: c.rider.number, pos: c.position, lapFraction: undefined as number | undefined }));

    const totalRiders = entries.length || 25;

    for (const entry of entries) {
      const fraction = entry.lapFraction != null
        ? entry.lapFraction
        : ((entry.pos - 1) / totalRiders) * 0.9 + 0.05;
      const pt = pointAtFraction(points, fraction);
      const dx = cx - pt.x;
      const dy = cy - pt.y;
      if (dx * dx + dy * dy < 20 * 20) {
        selectRider(selectedRiderNumber === entry.rider_number ? null : entry.rider_number);
        return;
      }
    }
    // Clicked empty space — deselect
    selectRider(null);
  }, [trackData, liveTimingEntries, classification, selectedRiderNumber, selectRider, zoom, pan, dragging, replayActive, elapsedMs, totalMs]);

  // Mouse handlers for pan
  const handleMouseDown = (e: React.MouseEvent) => {
    setDragging(true);
    dragStart.current = { x: e.clientX, y: e.clientY };
    panStart.current = { ...pan };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!dragging) return;
    setPan({
      x: panStart.current.x + (e.clientX - dragStart.current.x),
      y: panStart.current.y + (e.clientY - dragStart.current.y),
    });
  };

  const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (dragging) {
      const dx = e.clientX - dragStart.current.x;
      const dy = e.clientY - dragStart.current.y;
      // Only treat as click if barely moved
      if (Math.abs(dx) < 3 && Math.abs(dy) < 3) {
        handleCanvasClick(e);
      }
    }
    setDragging(false);
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    setZoom((z) => Math.max(0.5, Math.min(10, z * (e.deltaY > 0 ? 0.9 : 1.1))));
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  if (!currentSession) {
    return (
      <div className="flex items-center justify-center h-full text-text-secondary text-sm">
        Select a session to view the track map
      </div>
    );
  }

  return (
    <div ref={containerRef} className={`relative w-full h-full ${isFullscreen ? "bg-background" : "bg-background"}`}>
      <canvas
        ref={canvasRef}
        className={`w-full h-full ${dragging ? "cursor-grabbing" : "cursor-grab"}`}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={() => setDragging(false)}
        onWheel={handleWheel}
      />

      {/* Controls overlay */}
      <div className="absolute top-3 right-3 flex flex-col gap-1">
        <button
          onClick={toggleFullscreen}
          className="w-7 h-7 rounded bg-surface/80 text-text-secondary hover:text-text-primary text-xs font-bold hover:bg-surface-elevated transition-colors"
          title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
        >
          {isFullscreen ? (
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4 mx-auto">
              <path fillRule="evenodd" d="M3.28 2.22a.75.75 0 00-1.06 1.06L5.44 6.5H2.75a.75.75 0 000 1.5h4.5A.75.75 0 008 7.25v-4.5a.75.75 0 00-1.5 0v2.69L3.28 2.22zM16.72 2.22a.75.75 0 010 1.06L13.56 6.5h2.69a.75.75 0 010 1.5h-4.5A.75.75 0 0111 7.25v-4.5a.75.75 0 011.5 0v2.69l3.22-3.22a.75.75 0 011.06 0zM3.28 17.78a.75.75 0 001.06 0L7.5 14.56v2.69a.75.75 0 001.5 0v-4.5a.75.75 0 00-.75-.75h-4.5a.75.75 0 000 1.5h2.69l-3.22 3.22a.75.75 0 000 1.06zM16.72 17.78a.75.75 0 01-1.06 0L12.5 14.56v2.69a.75.75 0 01-1.5 0v-4.5a.75.75 0 01.75-.75h4.5a.75.75 0 010 1.5h-2.69l3.22 3.22a.75.75 0 010 1.06z" clipRule="evenodd" />
            </svg>
          ) : (
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4 mx-auto">
              <path d="M13.28 7.78l3.22-3.22v2.69a.75.75 0 001.5 0v-4.5a.75.75 0 00-.75-.75h-4.5a.75.75 0 000 1.5h2.69l-3.22 3.22a.75.75 0 001.06 1.06zM2 17.25v-4.5a.75.75 0 011.5 0v2.69l3.22-3.22a.75.75 0 011.06 1.06L4.56 16.5h2.69a.75.75 0 010 1.5h-4.5a.75.75 0 01-.75-.75zM2 2.75A.75.75 0 012.75 2h4.5a.75.75 0 010 1.5H4.56l3.22 3.22a.75.75 0 01-1.06 1.06L3.5 4.56v2.69a.75.75 0 01-1.5 0v-4.5zm15.5 14.5a.75.75 0 01-.75.75h-4.5a.75.75 0 010-1.5h2.69l-3.22-3.22a.75.75 0 111.06-1.06l3.22 3.22v-2.69a.75.75 0 011.5 0v4.5z" />
            </svg>
          )}
        </button>
        <button onClick={() => setZoom((z) => Math.min(10, z * 1.3))} className="w-7 h-7 rounded bg-surface/80 text-text-primary text-sm font-bold hover:bg-surface-elevated transition-colors">+</button>
        <button onClick={() => setZoom((z) => Math.max(0.5, z * 0.7))} className="w-7 h-7 rounded bg-surface/80 text-text-primary text-sm font-bold hover:bg-surface-elevated transition-colors">-</button>
        <button onClick={resetView} className="w-7 h-7 rounded bg-surface/80 text-text-secondary text-[10px] font-bold hover:bg-surface-elevated transition-colors">R</button>
      </div>

      {/* Lap counter overlay */}
      {(() => {
        const lap = replayActive
          ? computeReplayState(classification, elapsedMs, totalMs)[0]?.currentLap
          : liveTimingEntries.size > 0
            ? [...liveTimingEntries.values()][0]?.num_lap
            : null;
        const total = classification[0]?.total_laps;
        return lap != null ? (
          <div className="absolute top-3 left-3 px-3 py-1.5 rounded bg-surface/90 text-text-primary font-mono text-sm font-bold">
            Lap {lap}{total ? ` / ${total}` : ""}
          </div>
        ) : null;
      })()}

      {/* Circuit name */}
      {currentEvent && (
        <div className="absolute bottom-3 left-3 px-2 py-1 rounded bg-surface/70 text-text-secondary text-[10px] font-medium">
          {currentEvent.circuit.name}
        </div>
      )}

      {loading && (
        <div className="absolute inset-0 flex items-center justify-center bg-background/80">
          <div className="flex items-center gap-3">
            <div className="w-5 h-5 border-2 border-accent border-t-transparent rounded-full animate-spin" />
            <span className="text-sm text-text-secondary">Loading track data...</span>
          </div>
        </div>
      )}

      {error && (
        <div className="absolute inset-0 flex items-center justify-center bg-background/80">
          <span className="text-sm text-lap-red">{error}</span>
        </div>
      )}
    </div>
  );
}
