interface YTGameAPI {
  IN_PLAYABLES_ENV?: boolean;
  game?: {
    firstFrameReady?: () => void;
    gameReady?: () => void;
    loadData?: () => Promise<string>;
    saveData?: (data: string) => Promise<void>;
  };
  system?: {
    isAudioEnabled?: () => boolean;
    onAudioEnabledChange?: (cb: (enabled: boolean) => void) => void;
    onPause?: (cb: () => void) => void;
    onResume?: (cb: () => void) => void;
  };
  ads?: {
    requestInterstitialAd?: () => Promise<void>;
    requestRewardedAd?: (rewardId: string) => Promise<boolean>;
  };
}

declare global {
  interface Window {
    ytgame?: YTGameAPI;
  }
}

export class PlayablesSDK {
  readonly inPlayablesEnv: boolean;
  private readySent = false;
  private firstFrameSent = false;
  private loaded = false;

  constructor() {
    this.inPlayablesEnv = Boolean(window.ytgame && window.ytgame.IN_PLAYABLES_ENV);
  }

  firstFrameReady(): void {
    if (this.firstFrameSent) return;
    this.firstFrameSent = true;
    try {
      window.ytgame?.game?.firstFrameReady?.();
    } catch {
      // Safe fallback outside Playables host
    }
  }

  gameReady(): void {
    if (this.readySent) return;
    this.readySent = true;
    try {
      window.ytgame?.game?.gameReady?.();
    } catch {
      // Safe fallback outside Playables host
    }
  }

  isAudioEnabled(): boolean {
    if (!this.inPlayablesEnv) return true;
    try {
      return window.ytgame?.system?.isAudioEnabled?.() ?? true;
    } catch {
      return true;
    }
  }

  onAudioEnabledChange(cb: (enabled: boolean) => void): void {
    if (!this.inPlayablesEnv) return;
    try {
      window.ytgame?.system?.onAudioEnabledChange?.(cb);
    } catch {
      // ignore
    }
  }

  onPause(cb: () => void): void {
    if (!this.inPlayablesEnv) return;
    try {
      window.ytgame?.system?.onPause?.(cb);
    } catch {
      // ignore
    }
  }

  onResume(cb: () => void): void {
    if (!this.inPlayablesEnv) return;
    try {
      window.ytgame?.system?.onResume?.(cb);
    } catch {
      // ignore
    }
  }

  async loadData(): Promise<string | null> {
    if (!this.inPlayablesEnv || !window.ytgame?.game?.loadData) {
      this.loaded = true;
      return null;
    }
    try {
      const data = await window.ytgame.game.loadData();
      this.loaded = true;
      return data || null;
    } catch {
      this.loaded = true;
      return null;
    }
  }

  async saveData(serialized: string): Promise<boolean> {
    if (!this.inPlayablesEnv || !window.ytgame?.game?.saveData || !this.loaded) {
      return false;
    }
    // Enforce safe margin below YouTube Playables 3 MiB cloud save cap
    if (serialized.length > 2_500_000) return false;
    try {
      await window.ytgame.game.saveData(serialized);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Requests an official YouTube Playables rewarded ad.
   * Returns `{ earned: boolean; unavailable?: boolean; error?: string }`.
   * Outside YouTube Playables env, signals `unavailable: true` so local dev can show a preview prompt.
   */
  async requestRewardedAd(rewardId: string): Promise<{ earned: boolean; unavailable?: boolean; error?: string }> {
    if (!this.inPlayablesEnv || !window.ytgame?.ads?.requestRewardedAd) {
      return { earned: false, unavailable: true };
    }
    try {
      const earned = await window.ytgame.ads.requestRewardedAd(rewardId);
      return { earned: Boolean(earned) };
    } catch (err) {
      return {
        earned: false,
        error: err instanceof Error ? err.message : 'Ad unavailable right now.',
      };
    }
  }
}
