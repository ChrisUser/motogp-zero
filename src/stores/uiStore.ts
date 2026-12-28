import { create } from "zustand";

interface UiState {
  selectedRider: number | null;
  /** Second rider in the lap-time comparison; null follows the running order */
  comparedRider: number | null;
  gapMode: "gap" | "interval";
  labelsVisible: boolean;
  pickerOpen: boolean;
  helpOpen: boolean;
  /** Session whose result the viewer chose to see during its replay */
  revealedSession: string | null;

  selectRider: (number: number | null) => void;
  compareWith: (number: number | null) => void;
  toggleGapMode: () => void;
  toggleLabels: () => void;
  setPickerOpen: (open: boolean) => void;
  setHelpOpen: (open: boolean) => void;
  revealResult: (sessionId: string) => void;
}

export const useUiStore = create<UiState>()((set) => ({
  selectedRider: null,
  comparedRider: null,
  gapMode: "gap",
  labelsVisible: true,
  pickerOpen: false,
  helpOpen: false,
  revealedSession: null,

  selectRider: (number) =>
    set((s) => ({
      selectedRider: number,
      comparedRider: s.comparedRider === number ? null : s.comparedRider,
    })),
  compareWith: (number) => set({ comparedRider: number }),
  toggleGapMode: () => set((s) => ({ gapMode: s.gapMode === "gap" ? "interval" : "gap" })),
  toggleLabels: () => set((s) => ({ labelsVisible: !s.labelsVisible })),
  setPickerOpen: (pickerOpen) => set({ pickerOpen }),
  setHelpOpen: (helpOpen) => set({ helpOpen }),
  revealResult: (revealedSession) => set({ revealedSession }),
}));
