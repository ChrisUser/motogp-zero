"use client";

import { useEffect, useRef, useState } from "react";
import { useSessionStore } from "@/stores/sessionStore";
import { useRaceStore } from "@/stores/raceStore";
import { fetchLiveTiming, fetchClassification } from "@/lib/motogp";
import { LIVE_TIMING_POLL_MS, CLASSIFICATION_POLL_MS } from "@/lib/constants";

export function useLiveTiming() {
  const { currentSession, isLive } = useSessionStore();
  const { setLiveTimingEntries, setClassification } = useRaceStore();
  const [isPolling, setIsPolling] = useState(false);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
  const [isStale, setIsStale] = useState(false);
  const liveIntervalRef = useRef<ReturnType<typeof setInterval>>(null);
  const classIntervalRef = useRef<ReturnType<typeof setInterval>>(null);

  useEffect(() => {
    if (!currentSession) return;

    if (isLive) {
      // Poll live timing every 5s
      setIsPolling(true);
      const pollLive = async () => {
        try {
          const entries = await fetchLiveTiming();
          setLiveTimingEntries(entries);
          setLastUpdate(new Date());
          setIsStale(false);
        } catch {
          setIsStale(true);
        }
      };

      const pollClassification = async () => {
        try {
          const data = await fetchClassification(currentSession.id);
          setClassification(data);
        } catch {
          // Classification is secondary, don't mark stale
        }
      };

      pollLive();
      pollClassification();
      liveIntervalRef.current = setInterval(pollLive, LIVE_TIMING_POLL_MS);
      classIntervalRef.current = setInterval(pollClassification, CLASSIFICATION_POLL_MS);
    } else {
      // Historical session: fetch classification once
      setIsPolling(false);
      fetchClassification(currentSession.id)
        .then((data) => {
          setClassification(data);
          setLastUpdate(new Date());
        })
        .catch(() => setIsStale(true));
    }

    return () => {
      if (liveIntervalRef.current) clearInterval(liveIntervalRef.current);
      if (classIntervalRef.current) clearInterval(classIntervalRef.current);
      setIsPolling(false);
    };
  }, [currentSession, isLive, setLiveTimingEntries, setClassification]);

  return { isPolling, lastUpdate, isStale };
}
