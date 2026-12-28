"use client";

import { useState } from "react";
import { categoryName, sentenceCase, sessionLabel } from "@/lib/session";
import { useSessionStore } from "@/stores/sessionStore";
import { useUiStore } from "@/stores/uiStore";
import { Icon } from "./icons";
import { IconButton } from "./ui";

function LiveBadge() {
  const live = useSessionStore((s) => s.live);
  const stale = useSessionStore((s) => s.liveStale);
  if (!live) return null;
  return (
    <span className="flex items-center gap-2 rounded bg-surface-elevated px-2 py-1 text-xs font-semibold">
      <span className={`size-2 rounded-full ${stale ? "bg-lap-yellow" : "animate-pulse bg-lap-green"}`} />
      {stale ? "Reconnecting" : "Live"}
    </span>
  );
}

export function Header() {
  const session = useSessionStore((s) => s.data?.session);
  const { setPickerOpen, setHelpOpen } = useUiStore();
  const [copied, setCopied] = useState(false);
  const condition = session?.condition;
  const weather = [
    condition?.weather?.replace("-", " "),
    condition?.track && `${condition.track} track`,
    condition?.air && `air ${condition.air}`,
    condition?.ground && `ground ${condition.ground}`,
  ].filter(Boolean);

  const share = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard refused (e.g. plain http): the address bar has the same link
      window.prompt("Copy this link", window.location.href);
    }
  };

  return (
    <header className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-b border-border-subtle bg-surface px-3 py-2 lg:px-4">
      <h1 className="text-lg font-bold tracking-tight">
        <span className="text-accent">MotoGP</span>Zero
      </h1>
      <button
        type="button"
        onClick={() => setPickerOpen(true)}
        className="order-last flex min-h-9 w-full min-w-0 items-center justify-between gap-3 rounded bg-surface-elevated px-3 text-sm transition-colors hover:bg-border-subtle sm:order-none sm:w-auto"
      >
        {session ? (
          <span className="truncate">
            <span className="text-text-secondary">
              {session.event.season} {sentenceCase(session.event.name)}, {categoryName(session.category.name)}
            </span>{" "}
            <span className="font-semibold">{sessionLabel(session)}</span>
          </span>
        ) : (
          "Choose a session"
        )}
        <Icon name="down" />
      </button>
      <LiveBadge />
      <div className="ml-auto flex items-center gap-2">
        {weather.length > 0 && (
          <p className="hidden text-xs text-text-secondary xl:block">{weather.join(", ")}</p>
        )}
        <span role="status" className="text-xs text-text-secondary">{copied && "Link copied"}</span>
        {session && <IconButton icon="link" label="Copy link to this session" onClick={share} />}
        <span className="hidden lg:block">
          <IconButton icon="help" label="Keyboard shortcuts" onClick={() => setHelpOpen(true)} />
        </span>
      </div>
    </header>
  );
}
