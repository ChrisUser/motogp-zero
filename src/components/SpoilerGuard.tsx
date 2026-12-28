"use client";

import { useState, type ReactNode } from "react";
import { useSpoilerGuard } from "@/hooks/useTimingRows";

/** Covers results until the replay reaches the finish, unless asked */
export function SpoilerGuard({ children }: { children: ReactNode }) {
  const spoiler = useSpoilerGuard();
  const [revealed, setRevealed] = useState(false);
  if (!spoiler || revealed) return children;
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-8 text-center text-sm text-text-secondary">
      <p>Hidden until the replay ends: this gives the result away.</p>
      <button type="button" onClick={() => setRevealed(true)} className="h-9 rounded bg-surface-elevated px-4 text-text-primary hover:bg-border-subtle">
        Show anyway
      </button>
    </div>
  );
}
