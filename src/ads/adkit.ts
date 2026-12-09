/** Typed access to the AdKit layer that the build injects (one version per ad network). */
export interface AdKitApi {
  NET: string;
  init(o: { store: { android: string; ios: string }; onStart?: () => void; onPause?: () => void; onResume?: () => void }): void;
  gameplay(): void;
  canOpenStore(): boolean;
  openStore(): boolean;
  isPaused(): boolean;
  insets(): { top: number; bottom: number; left: number; right: number; landscape: boolean };
  end(): void;
  track(name: string, data?: unknown): void;
}
declare global { interface Window { AdKit?: AdKitApi; AC?: AudioContext } }

/** Local fallback so the game also runs in a plain browser during development. */
const devKit: AdKitApi = {
  NET: 'dev',
  init(o) { setTimeout(() => o.onStart?.(), 0); },
  gameplay() {}, canOpenStore: () => true, openStore() { console.log('[dev] open store'); return true; },
  isPaused: () => false, insets: () => ({ top: 0, bottom: 0, left: 0, right: 0, landscape: innerWidth > innerHeight }),
  end() { console.log('[dev] end'); }, track(n, d) { console.log('[dev] track', n, d ?? ''); },
};

export const ad: AdKitApi = window.AdKit ?? devKit;
export const STORE = { android: '__STORE_ANDROID__', ios: '__STORE_IOS__' };
