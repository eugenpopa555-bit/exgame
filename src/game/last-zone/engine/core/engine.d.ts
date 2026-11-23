export interface LastZoneEngineGame {
  start: () => void;
  pause: () => void;
  resume: () => void;
  dispose: () => void;
  getSystem: (name: string) => unknown;
  services?: {
    get?: (name: string) => unknown;
  };
}

export interface LastZoneLoading {
  warmup: (game: LastZoneEngineGame) => Promise<void>;
  hide: () => Promise<void>;
}

export function createGame(options?: {
  canvas?: HTMLCanvasElement | null;
  uiRoot?: HTMLElement | null;
}): Promise<{ game: LastZoneEngineGame; loading: LastZoneLoading }>;