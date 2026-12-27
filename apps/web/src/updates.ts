import { useSyncExternalStore } from 'react';
import { openLink } from './ai/login';
import { inApp, platform } from './audio/backend';
import { studio } from './studio';

const MANUAL_KEY = 'openriff.updates.manual';
const SKIPPED_KEY = 'openriff.updates.skipped';
const DAY = 24 * 60 * 60 * 1000;

interface Offer {
  version: string;
  notes: string;
  /** Where to get it, when the app can't install this one itself. */
  page: string | null;
}

export interface UpdateState {
  /** The version that's running. Empty in a browser, which always has the newest. */
  version: string;
  offer: Offer | null;
  /** Whether to tell about the offer, or only show it in the settings. */
  notify: boolean;
  step: 'idle' | 'checking' | 'installing' | 'installed';
  /** How much is downloaded, from 0 to 1. */
  progress: number;
  message: string;
  problem: string;
  /** Looks for new versions when OpenRiff opens, and once a day after that. */
  automatic: boolean;
}

async function call<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<T>(command, args);
}

/** Keeps the apps up to date. `apps/desktop/src/update.rs` does the work. */
class Updates {
  state: UpdateState = {
    version: '', offer: null, notify: false, step: 'idle', progress: 0, message: '', problem: '',
    automatic: localStorage.getItem(MANUAL_KEY) === null,
  };
  private listeners = new Set<() => void>();

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  private set(patch: Partial<UpdateState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((fn) => fn());
  }

  async init() {
    if (!inApp) return;
    await call('app_ready');
    this.set({ version: await call<string>('app_version') });
    const look = () => { if (this.state.automatic && this.state.step === 'idle') void this.check(false); };
    look();
    setInterval(look, DAY);
  }

  setAutomatic(automatic: boolean) {
    if (automatic) localStorage.removeItem(MANUAL_KEY);
    else localStorage.setItem(MANUAL_KEY, '1');
    this.set({ automatic });
  }

  /** `asked` is false when nobody is waiting for the answer, so problems stay quiet. */
  async check(asked = true) {
    this.set({ step: 'checking', message: '', problem: '' });
    try {
      const offer = await call<Offer | null>('update_check');
      const notify = !!offer && (asked || localStorage.getItem(SKIPPED_KEY) !== offer.version);
      this.set({ offer, notify, message: offer ? '' : 'You have the newest version.' });
    } catch (e) {
      console.error(e);
      if (asked) this.set({ problem: "Couldn't look for updates. Check your connection and try again." });
    }
    this.set({ step: 'idle' });
  }

  /** Doesn't bring this version up again. It can still be installed from the settings. */
  later() {
    if (this.state.offer) localStorage.setItem(SKIPPED_KEY, this.state.offer.version);
    this.set({ notify: false });
  }

  async install() {
    const { offer, step } = this.state;
    if (!offer || step !== 'idle') return;
    if (offer.page) return openLink(offer.page);
    this.set({ step: 'installing', progress: 0, problem: '', notify: true });
    try {
      // On Windows and Android, installing closes the app.
      if (!await this.keepSong()) return;
      const { Channel } = await import('@tauri-apps/api/core');
      await call('update_install', { progress: new Channel<number>((progress) => this.set({ progress })) });
      // Android asks before it installs, and closes OpenRiff if the answer is yes.
      this.set({ step: platform === 'android' ? 'idle' : 'installed' });
    } catch (e) {
      this.set({ step: 'idle', problem: `The update didn't work: ${e instanceof Error ? e.message : e}` });
    }
  }

  private async keepSong() {
    await studio.save();
    if (!studio.state.unsaved) return true;
    this.set({ step: 'idle', problem: "Your song couldn't be saved, so updating now would lose changes." });
    return false;
  }

  async restart() {
    if (!await this.keepSong()) return;
    await call('update_restart');
    // On iPhones only the pages are new, so opening them again is enough.
    if (platform === 'ios') location.reload();
  }
}

export const updates = new Updates();

export function useUpdates<T>(pick: (s: UpdateState) => T): T {
  return useSyncExternalStore(updates.subscribe, () => pick(updates.state));
}
