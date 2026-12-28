"use client";

import type { ReactNode } from "react";
import { useSpoilerGuard } from "@/hooks/useTimingRows";
import { useSessionStore } from "@/stores/sessionStore";
import { useUiStore } from "@/stores/uiStore";

/**
 * Covers results until the replay reaches the finish, unless asked. Asking once
 * uncovers every panel of that session; opening another one covers them again.
 */
export function SpoilerGuard({ children }: { children: ReactNode }) {
  const spoiler = useSpoilerGuard();
  const sessionId = useSessionStore((s) => s.data?.session.id);
  const { revealedSession, revealResult } = useUiStore();
  if (!spoiler || !sessionId || revealedSession === sessionId) return children;
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-8 text-center text-sm text-text-secondary">
      <p>Hidden until the replay ends: this gives the result away.</p>
      <button type="button" onClick={() => revealResult(sessionId)} className="h-9 rounded bg-surface-elevated px-4 text-text-primary hover:bg-border-subtle">
        Show anyway
      </button>
    </div>
  );
}
