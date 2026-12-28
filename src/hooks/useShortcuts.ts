"use client";

import { useEffect, useRef } from "react";
import type { TimingRow } from "@/lib/rows";
import { useReplayStore } from "@/stores/replayStore";
import { useSessionStore } from "@/stores/sessionStore";
import { useUiStore } from "@/stores/uiStore";

export function toggleReplay() {
  const replay = useReplayStore.getState();
  const { data, live } = useSessionStore.getState();
  if (replay.active) replay.togglePlaying();
  else if (data?.model && !live) replay.start(data.model.totalMs);
}

export function useShortcuts(rows: TimingRow[]) {
  const latest = useRef(rows);
  useEffect(() => {
    latest.current = rows;
  }, [rows]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const ui = useUiStore.getState();
      const target = event.target as HTMLElement;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      // Open dialogs handle their own keys
      if (ui.pickerOpen || ui.helpOpen || target.closest("input, select, textarea")) return;

      const numbers = latest.current.map((r) => r.number);
      const move = (step: number) => {
        if (numbers.length === 0) return;
        const index = ui.selectedRider === null ? -1 : numbers.indexOf(ui.selectedRider);
        const next = index < 0 ? (step > 0 ? 0 : numbers.length - 1) : index + step;
        if (numbers[next] !== undefined) ui.selectRider(numbers[next]);
      };

      switch (event.key) {
        case "ArrowUp": move(-1); break;
        case "ArrowDown": move(1); break;
        case "g": case "G": ui.toggleGapMode(); break;
        case "l": case "L": ui.toggleLabels(); break;
        case "?": ui.setHelpOpen(true); break;
        case "Escape": ui.selectRider(null); return;
        case " ":
          // Space on a focused button already activates it
          if (target.closest("button, a, summary")) return;
          toggleReplay();
          break;
        default: {
          if (!/^\d$/.test(event.key)) return;
          const number = numbers[event.key === "0" ? 9 : Number(event.key) - 1];
          if (number !== undefined) ui.selectRider(number);
        }
      }
      event.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
