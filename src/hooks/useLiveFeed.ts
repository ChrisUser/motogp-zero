"use client";

import { useEffect } from "react";
import { fetchLaps, fetchLiveTiming } from "@/lib/api";
import { LIVE_POLL_MS } from "@/lib/constants";
import { isLiveFeedFor, mayBeLive } from "@/lib/session";
import { useSessionStore } from "@/stores/sessionStore";

const REFRESH_MS = 60_000;

/** Polls live timing and the laps recorded so far while the open session may be running. Mount once. */
export function useLiveFeed() {
  const session = useSessionStore((s) => s.data?.session);

  useEffect(() => {
    if (!session) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    let wasLive = false;
    let nextRefresh = Date.now() + REFRESH_MS;

    const poll = async () => {
      if (mayBeLive(session, Date.now()) && !document.hidden) {
        const store = useSessionStore.getState();
        try {
          const feed = await fetchLiveTiming();
          if (stopped) return;
          const live = isLiveFeedFor(feed.head, session);
          store.setLive(live ? feed : null);
          if (live) {
            const recording = await fetchLaps(session.id).catch(() => null);
            if (stopped) return;
            store.setRecording(session.id, recording);
          } else if (wasLive || (Date.now() > nextRefresh && store.data?.classification.length === 0)) {
            // Just finished, or finished with the results still to come
            nextRefresh = Date.now() + REFRESH_MS;
            await store.refresh();
            if (stopped) return;
          }
          wasLive = live;
        } catch {
          if (stopped) return;
          store.setLive(store.live, wasLive);
        }
      }
      timer = setTimeout(poll, LIVE_POLL_MS);
    };
    void poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [session]);
}
