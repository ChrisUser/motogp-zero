"use client";

import Header from "@/components/Header";
import TimingTower from "@/components/timing-tower/TimingTower";
import TrackMap from "@/components/track-map/TrackMap";
import RiderDetailPanel from "@/components/rider-detail/RiderDetailPanel";
import RaceControlFeed from "@/components/race-control/RaceControlFeed";
import ChampionshipStandings from "@/components/standings/ChampionshipStandings";
import SessionPickerModal from "@/components/session/SessionPickerModal";
import { useUiStore } from "@/stores/uiStore";

export default function Home() {
  const sessionPickerOpen = useUiStore((s) => s.sessionPickerOpen);

  return (
    <div className="flex flex-col h-screen bg-background text-text-primary overflow-hidden">
      <Header />

      <main className="flex flex-1 overflow-hidden">
        {/* Left: Timing Tower */}
        <aside className="w-[320px] shrink-0 border-r border-border-subtle overflow-y-auto hidden lg:block">
          <TimingTower />
        </aside>

        {/* Right: Track + Panels */}
        <div className="flex flex-col flex-1 overflow-hidden">
          {/* Track Map */}
          <div className="flex-1 min-h-0">
            <TrackMap />
          </div>

          {/* Rider Detail */}
          <div className="h-48 shrink-0 border-t border-border-subtle overflow-y-auto">
            <RiderDetailPanel />
          </div>

          {/* Bottom Panels */}
          <div className="h-40 shrink-0 border-t border-border-subtle grid grid-cols-2 overflow-hidden">
            <div className="border-r border-border-subtle overflow-y-auto">
              <RaceControlFeed />
            </div>
            <div className="overflow-y-auto">
              <ChampionshipStandings />
            </div>
          </div>
        </div>
      </main>

      {/* Mobile: stacked single column */}
      <main className="flex flex-col flex-1 overflow-y-auto lg:hidden">
        <div className="p-2">
          <TimingTower />
        </div>
      </main>

      {sessionPickerOpen && <SessionPickerModal />}
    </div>
  );
}
