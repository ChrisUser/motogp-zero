"use client";

import { useSessionStore } from "@/stores/sessionStore";
import { useUiStore } from "@/stores/uiStore";
import { useRaceStore } from "@/stores/raceStore";
import { getSessionLabel } from "@/types/motogp";
import ReplayControls from "./ReplayControls";

export default function Header() {
  const { currentEvent, currentSession, isLive } = useSessionStore();
  const weather = useRaceStore((s) => s.weather);
  const setSessionPickerOpen = useUiStore((s) => s.setSessionPickerOpen);

  return (
    <header className="flex items-center justify-between h-12 px-4 bg-surface border-b border-border-subtle shrink-0">
      <div className="flex items-center gap-3">
        <h1 className="text-lg font-bold tracking-tight shrink-0">
          <span className="text-accent">MotoGP</span>
          <span className="text-text-primary">Zero</span>
        </h1>

        {currentEvent && (
          <button
            onClick={() => setSessionPickerOpen(true)}
            className="flex items-center gap-2 px-3 py-1 rounded bg-surface-elevated hover:bg-border-subtle transition-colors text-sm shrink-0"
          >
            <span className="text-text-secondary">{currentEvent.additional_name || currentEvent.short_name}</span>
            {currentSession && (
              <>
                <span className="text-border-subtle">|</span>
                <span className="text-text-primary">
                  {getSessionLabel(currentSession.type)}
                </span>
              </>
            )}
          </button>
        )}

        {currentSession && (
          <div className="flex-1 min-w-0">
            <ReplayControls />
          </div>
        )}
      </div>

      <div className="flex items-center gap-3 shrink-0">
        {weather && (
          <span className="text-xs text-text-secondary font-mono">
            {weather.weather} · Air {weather.air}
          </span>
        )}

        {isLive && (
          <div className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-accent/10 border border-accent/30">
            <span className="w-2 h-2 rounded-full bg-lap-green animate-pulse" />
            <span className="text-xs font-semibold text-accent uppercase tracking-wider">
              Live
            </span>
          </div>
        )}

        {!currentEvent && (
          <button
            onClick={() => setSessionPickerOpen(true)}
            className="px-3 py-1 rounded bg-accent text-white text-sm font-medium hover:bg-accent/80 transition-colors"
          >
            Select Session
          </button>
        )}
      </div>
    </header>
  );
}
