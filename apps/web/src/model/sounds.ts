import { instrumentInfo } from './instruments';
import sounds from './sounds.json';
import type { Project, SampleData } from './types';

/** The recordings behind an instrument, made by `tools/sounds/build.py`. */
export interface Sound {
  /** Seconds for a released note to fade away. */
  release: number;
  /** Which part of the file plays for which notes; see `Zone` in `crates/engine/src/instruments/sampler.rs`. */
  zones: number[][];
}

/** By instrument id. Instruments that aren't here are synthesizers, which need no recordings. */
export const SOUNDS = sounds as Record<string, Sound | undefined>;

/** The id the engine knows an instrument's recordings by. */
export const soundKey = (instrument: string) => `sound:${instrument}`;
export const soundUrl = (instrument: string) => `./sounds/${instrument}.mp3`;

/** The instruments in a project that play recordings. */
export const soundsUsed = (p: Project) =>
  new Set(p.tracks.filter((t) => t.kind === 'midi').map((t) => instrumentInfo(t.instrument).id).filter((id) => SOUNDS[id]));

/**
 * Drops what comes before the recordings. Each file starts with a click, because
 * browsers disagree on how much silence an MP3 begins with and drums must be on time.
 */
export function fromClick({ rate, channels }: SampleData): SampleData {
  const search = channels[0].subarray(0, Math.round(rate * 0.3));
  let click = 0;
  search.forEach((v, i) => { if (Math.abs(v) > Math.abs(search[click])) click = i; });
  return { rate, channels: channels.map((ch) => ch.slice(click)) };
}

/** Where a recorded instrument sounds natural: up to four semitones beyond its recordings. */
export function naturalRange(instrument: string): [number, number] | undefined {
  const roots = SOUNDS[instrument]?.zones.map((z) => z[2]);
  if (!roots || roots.some((r) => r < 16)) return undefined;
  return [Math.max(21, Math.round(Math.min(...roots)) - 4), Math.min(108, Math.round(Math.max(...roots)) + 4)];
}
