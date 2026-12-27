import type { SampleData } from '../model/types';

export interface Status {
  beat: number;
  /** Master left, master right, then one level per track. */
  peaks: ArrayLike<number>;
}

export interface Take {
  sample: SampleData;
  /**
   * When the first recorded frame belongs on the timeline, in seconds after
   * playback started. Already corrected for the sound card's delay.
   */
  offset: number;
}

export interface InputDevice {
  id: string;
  name: string;
  channels: number;
}

export interface InputOptions {
  /** Empty for the system's default input. */
  device: string;
  /** Which channel to use, counted from 1, or 0 for the first two in stereo. */
  channel: number;
  /** Whether to store the sound for `closeInput`, or only report its level. */
  keep: boolean;
}

/**
 * Everything the studio needs from an audio system. The browser and desktop
 * versions both run the Rust engine; they differ in how sound gets in and out.
 */
export interface AudioBackend {
  readonly rate: number;
  /** Browsers only allow sound after a click or key press. */
  resume(): Promise<void>;
  decode(file: ArrayBuffer): Promise<SampleData>;
  addSample(id: number, sample: SampleData): void;
  dropSample(id: number): void;
  setArrangement(data: Float64Array<ArrayBuffer>): void;
  play(beat: number, countIn: number): void;
  stop(): void;
  seek(beat: number): void;
  /** `null` turns the cycle off. */
  setCycle(range: { start: number; end: number } | null): void;
  setMetronome(on: boolean): void;
  noteOn(track: number, pitch: number, velocity: number): void;
  noteOff(track: number, pitch: number): void;
  /** Called with regular reports from the engine. Outdated ones are dropped. */
  onStatus: ((s: Status) => void) | null;
  /** Called when the sound card stops working. */
  onLost: (() => void) | null;
  /** How far behind the engine the speakers are, in seconds. */
  outputDelay(): number;

  inputs(): Promise<InputDevice[]>;
  /** Starts capturing. Call `play` right after it resolves. */
  openInput(options: InputOptions): Promise<void>;
  /** Called with the peak level of each new bit of input, and its length in seconds. */
  onInput: ((peak: number, seconds: number) => void) | null;
  /** Ends the capture; `null` if nothing arrived. */
  closeInput(): Promise<Take | null>;

  /** Plays the open input this loudly through a track and its effects; 0 is off. */
  setMonitor(gain: number, track: number): void;

  /** Renders an arrangement offline, in stereo. */
  render(
    data: Float64Array<ArrayBuffer>,
    samples: Map<number, SampleData>,
    startBeat: number,
    frames: number,
  ): Promise<SampleData>;
}

/** Set by the apps before the page loads: `windows`, `macos`, `linux`, `android` or `ios`. */
export const platform = (window as { __OPENRIFF_PLATFORM__?: string }).__OPENRIFF_PLATFORM__ ?? 'web';
/** Any of the apps, instead of a browser. */
export const inApp = '__TAURI_INTERNALS__' in window;
export const isPhone = platform === 'android' || platform === 'ios';
/** The apps for computers, which play sound themselves. On phones, that works as in a browser. */
export const isDesktop = inApp && !isPhone;

export async function createBackend(): Promise<{ backend: AudioBackend; problem?: string }> {
  let problem: string | undefined;
  if (isDesktop) {
    try {
      return { backend: await (await import('./native')).NativeBackend.create() };
    } catch (e) {
      problem = `Couldn't open the sound card (${e}). Using basic audio instead.`;
    }
  }
  return { backend: await (await import('./web')).WebBackend.create(), problem };
}

/** Many inputs deliver a mono microphone as stereo. This keeps just the useful channel. */
export function simplifyChannels(channels: Float32Array[]): Float32Array[] {
  if (channels.length < 2) return channels;
  const [a, b] = channels;
  let peakA = 0;
  let peakB = 0;
  let difference = 0;
  for (let i = 0; i < a.length; i++) {
    peakA = Math.max(peakA, Math.abs(a[i]));
    peakB = Math.max(peakB, Math.abs(b[i]));
    difference = Math.max(difference, Math.abs(a[i] - b[i]));
  }
  if (difference < 1e-5 || peakB < peakA * 1e-3) return [a];
  if (peakA < peakB * 1e-3) return [b];
  return [a, b];
}
