export type BonusGameResult = { cleared: boolean; points: number; survivedSeconds: number };
export type BonusGameOptions = {
  duration?: number;
  pointInterval?: number;
  maxPoints?: number;
  soundEnabled?: boolean;
  allowRetry?: boolean;
  onStart?: () => void;
  onPointChange?: (points: number) => void;
  onFinish?: (result: BonusGameResult) => void;
};
export type BonusGameController = {
  start: () => void;
  jump: () => void;
  setSoundEnabled: (enabled: boolean) => void;
  getState: () => { mode: string; points: number; timeLeft: number; elapsed: number };
  destroy: () => void;
};
export function createBonusMeteorGame(options?: BonusGameOptions): { mount: (container: HTMLElement) => BonusGameController };
