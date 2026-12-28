"use client";

import { useUiStore } from "@/stores/uiStore";
import { Dialog } from "./ui";

const SHORTCUTS = [
  ["Space", "Play or pause the replay"],
  ["↑ ↓", "Previous or next rider"],
  ["1–9, 0", "Rider by position"],
  ["G", "Gap or interval"],
  ["L", "Names on the map"],
  ["Esc", "Clear the selection"],
  ["?", "This list"],
];

export function ShortcutsDialog() {
  const setHelpOpen = useUiStore((s) => s.setHelpOpen);
  return (
    <Dialog title="Keyboard shortcuts" onClose={() => setHelpOpen(false)}>
      <dl className="space-y-3 overflow-y-auto p-4 text-sm">
        {SHORTCUTS.map(([key, action]) => (
          <div key={key} className="flex items-center justify-between gap-4">
            <dt>
              <kbd className="rounded border border-border-subtle bg-surface-elevated px-2 py-1 font-mono text-xs">{key}</kbd>
            </dt>
            <dd className="text-text-secondary">{action}</dd>
          </div>
        ))}
      </dl>
    </Dialog>
  );
}
