"use client";

import { useEffect, useState } from "react";
import { useLiveFeed } from "@/hooks/useLiveFeed";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useReplayClock } from "@/hooks/useReplayClock";
import { useShortcuts } from "@/hooks/useShortcuts";
import { useTiming, type Timing } from "@/hooks/useTimingRows";
import { isRace } from "@/lib/session";
import { useSessionStore, type SessionData } from "@/stores/sessionStore";
import { useUiStore } from "@/stores/uiStore";
import { Header } from "./Header";
import { LapTimeChart, PositionChart } from "./LapCharts";
import { RaceFacts } from "./RaceFacts";
import { RaceStory } from "./RaceStory";
import { LapRecords, RiderPanel } from "./RiderPanel";
import { SessionPicker } from "./SessionPicker";
import { ShortcutsDialog } from "./ShortcutsDialog";
import { SpoilerGuard } from "./SpoilerGuard";
import { Standings } from "./Standings";
import { TimingSkeleton, TimingTower } from "./TimingTower";
import { TrackMap } from "./TrackMap";
import { Tabs } from "./ui";

const TABS = {
  positions: "Lap chart",
  grid: "Grid to finish",
  facts: "Race facts",
  laps: "Lap times",
  story: "Key moments",
  records: "Records",
};
type AnalysisTab = keyof typeof TABS;

/** Only offer what there is real data for */
function tabsFor(data: SessionData, live: boolean): AnalysisTab[] {
  const recorded = data.laps.size > 0;
  if (!isRace(data.session)) return recorded ? ["laps", "records"] : ["records"];
  if (live || data.classification.length === 0) return ["positions", "laps", "story"];
  return recorded ? ["positions", "laps", "story", "facts", "records"] : ["facts", "grid", "records"];
}

const SPOILERS: AnalysisTab[] = ["grid", "facts", "records"];

function Analysis({ timing }: { timing: Timing }) {
  const data = useSessionStore((s) => s.data);
  const live = useSessionStore((s) => s.live !== null);
  const [choice, setChoice] = useState<AnalysisTab | null>(null);
  if (!data) return null;
  const tabs = tabsFor(data, live);
  const active = choice && tabs.includes(choice) ? choice : tabs[0];
  const panel = {
    positions: <PositionChart timing={timing} />,
    grid: <PositionChart timing={timing} />,
    facts: <RaceFacts />,
    laps: <LapTimeChart timing={timing} />,
    story: <RaceStory />,
    records: <LapRecords />,
  }[active];
  return (
    <section aria-label="Analysis" className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 border-b border-border-subtle px-3">
        <Tabs tabs={tabs.map((id) => ({ id, label: TABS[id] }))} active={active} onChange={setChoice} label="Analysis" panelId="analysis-panel" />
      </div>
      <div id="analysis-panel" role="tabpanel" aria-labelledby={`analysis-panel-${active}`} className="min-h-0 flex-1 overflow-y-auto">
        {SPOILERS.includes(active) ? <SpoilerGuard key={active}>{panel}</SpoilerGuard> : panel}
      </div>
    </section>
  );
}

const MOBILE_TABS = [
  { id: "timing", label: "Timing" },
  { id: "track", label: "Track" },
  { id: "analysis", label: "Analysis" },
  { id: "standings", label: "Standings" },
] as const;
type MobileTab = (typeof MOBILE_TABS)[number]["id"];

function Wide({ timing }: { timing: Timing }) {
  return (
    <main className="grid min-h-0 flex-1 grid-cols-[25.5rem_minmax(0,1fr)]">
      <div className="min-h-0 border-r border-border-subtle">
        <TimingTower timing={timing} />
      </div>
      <div className="grid min-h-0 grid-rows-[minmax(0,1fr)_auto_minmax(15rem,34%)]">
        <TrackMap timing={timing} />
        <div className="border-t border-border-subtle">
          <RiderPanel timing={timing} />
        </div>
        <div className="grid min-h-0 grid-cols-[3fr_2fr] border-t border-border-subtle">
          <div className="min-h-0 min-w-0 border-r border-border-subtle">
            <Analysis timing={timing} />
          </div>
          <Standings />
        </div>
      </div>
    </main>
  );
}

function Narrow({ timing }: { timing: Timing }) {
  const [tab, setTab] = useState<MobileTab>("timing");
  return (
    <>
      <main id="mobile-panel" role="tabpanel" aria-labelledby={`mobile-panel-${tab}`} className="min-h-0 flex-1 overflow-y-auto">
        {tab === "timing" && <TimingTower timing={timing} />}
        {tab === "track" && (
          <div className="flex min-h-full flex-col">
            <div className="h-[62dvh] min-h-80"><TrackMap timing={timing} /></div>
            <div className="border-t border-border-subtle"><RiderPanel timing={timing} /></div>
          </div>
        )}
        {tab === "analysis" && (
          <div className="flex min-h-full flex-col">
            <div className="h-[56dvh] min-h-80"><Analysis timing={timing} /></div>
            <div className="border-t border-border-subtle"><RiderPanel timing={timing} /></div>
          </div>
        )}
        {tab === "standings" && <Standings />}
      </main>
      <nav className="shrink-0 border-t border-border-subtle bg-surface pb-[env(safe-area-inset-bottom)]">
        <Tabs tabs={MOBILE_TABS} active={tab} onChange={setTab} label="Sections" panelId="mobile-panel" large />
      </nav>
    </>
  );
}

const RETRY_MS = 8_000;

/** The session in the address bar, or the latest race */
function openInitial() {
  const store = useSessionStore.getState();
  const id = new URLSearchParams(window.location.search).get("session");
  return id ? store.load(id) : store.loadLatestRace();
}

function Problem({ message }: { message: string }) {
  const loadLatestRace = useSessionStore((s) => s.loadLatestRace);
  const outage = useSessionStore((s) => s.outage);
  useEffect(() => {
    if (!outage) return;
    const timer = setTimeout(() => void openInitial(), RETRY_MS);
    return () => clearTimeout(timer);
  }, [outage]);
  const setPickerOpen = useUiStore((s) => s.setPickerOpen);
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <p role="alert" className="max-w-sm">{message}</p>
      <div className="flex gap-2 text-sm font-semibold">
        <button type="button" onClick={() => void loadLatestRace()} className="h-10 rounded bg-accent-fill px-4 text-white hover:bg-[#b80000]">Open the latest race</button>
        <button type="button" onClick={() => setPickerOpen(true)} className="h-10 rounded bg-surface-elevated px-4 hover:bg-border-subtle">Choose a session</button>
      </div>
    </main>
  );
}

export function Dashboard() {
  const status = useSessionStore((s) => s.status);
  const error = useSessionStore((s) => s.error);
  const { pickerOpen, helpOpen } = useUiStore();
  const wide = useMediaQuery("(min-width: 1024px)");
  const timing = useTiming();
  useReplayClock();
  useLiveFeed();
  useShortcuts(timing.rows);

  useEffect(() => {
    if (useSessionStore.getState().status === "idle") void openInitial();
  }, []);

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <Header />
      {status === "error" ? (
        <Problem message={error ?? "Something went wrong."} />
      ) : status !== "ready" ? (
        <main className="min-h-0 flex-1 overflow-hidden lg:w-[25.5rem]">
          <p role="status" className="absolute px-3 py-2 text-xs text-text-secondary">Loading session…</p>
          <TimingSkeleton />
        </main>
      ) : wide ? (
        <Wide timing={timing} />
      ) : (
        <Narrow timing={timing} />
      )}
      {pickerOpen && <SessionPicker />}
      {helpOpen && <ShortcutsDialog />}
    </div>
  );
}
