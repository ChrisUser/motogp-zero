import { create } from "zustand";

interface UiState {
  selectedRiderNumber: number | null;
  /** "gap" = gap to leader, "interval" = gap to rider ahead */
  gapMode: "gap" | "interval";
  trackLabelsVisible: boolean;
  sessionPickerOpen: boolean;

  selectRider: (number: number | null) => void;
  toggleGapMode: () => void;
  setTrackLabelsVisible: (visible: boolean) => void;
  setSessionPickerOpen: (open: boolean) => void;
}

export const useUiStore = create<UiState>()((set) => ({
  selectedRiderNumber: null,
  gapMode: "gap",
  trackLabelsVisible: true,
  sessionPickerOpen: true,

  selectRider: (number) => set({ selectedRiderNumber: number }),
  toggleGapMode: () =>
    set((s) => ({ gapMode: s.gapMode === "gap" ? "interval" : "gap" })),
  setTrackLabelsVisible: (visible) => set({ trackLabelsVisible: visible }),
  setSessionPickerOpen: (open) => set({ sessionPickerOpen: open }),
}));
