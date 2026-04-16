"use client";

import { useRaceStore } from "@/stores/raceStore";
import { useRef, useEffect, useState } from "react";
import type { RaceControlMessage } from "@/types/motogp";

const TYPE_ICONS: Record<RaceControlMessage["type"], string> = {
  RED_FLAG: "🔴",
  YELLOW_FLAG: "🟡",
  GREEN_FLAG: "🟢",
  PENALTY: "⚠️",
  TRACK_LIMITS: "🚧",
  SESSION_START: "▶",
  SESSION_END: "⏹",
  RAIN: "🌧",
  INFO: "ℹ",
};

export default function RaceControlFeed() {
  const messages = useRaceStore((s) => s.raceControlMessages);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [autoScroll, setAutoScroll] = useState(true);

  useEffect(() => {
    if (autoScroll && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, autoScroll]);

  const handleScroll = () => {
    if (!scrollRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = scrollRef.current;
    setAutoScroll(scrollHeight - scrollTop - clientHeight < 40);
  };

  return (
    <div className="flex flex-col h-full">
      <div className="px-3 py-1.5 border-b border-border-subtle">
        <h3 className="text-[10px] uppercase font-bold tracking-wider text-text-secondary">
          Race Control
        </h3>
      </div>
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto"
      >
        {messages.length === 0 && (
          <div className="flex items-center justify-center h-full text-text-secondary text-xs">
            No messages yet
          </div>
        )}
        {messages.map((msg, i) => (
          <div
            key={i}
            className="flex items-start gap-2 px-3 py-1 text-xs border-b border-border-subtle/50 animate-in"
          >
            <span className="shrink-0">{TYPE_ICONS[msg.type]}</span>
            <span className="text-text-primary">{msg.message}</span>
            <span className="ml-auto text-text-secondary font-mono shrink-0">
              {new Date(msg.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
