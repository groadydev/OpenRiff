import { OCTAVES, type Analysis } from '../audio/analysis';
import type { Master } from './types';

/** Must match `MASTER` in `crates/engine/src/effects/mod.rs`, which also lists the order of settings. */
export const MASTER_ENGINE_ID = 10;
/** Seconds the master holds the sound back. Must match `DELAY_SECONDS` in `crates/engine/src/effects/master.rs`. */
export const MASTER_DELAY = 0.005;

export type MasterParams = Master['params'];

export interface MasterStyle {
  id: string;
  name: string;
  about: string;
  /** Loudness to aim for, in LUFS. */
  target: number;
  /** How far the limiter may push down peaks to get there, in dB. */
  push: number;
  params: Partial<MasterParams>;
}

export const MASTER_STYLES: MasterStyle[] = [
  { id: 'natural', name: 'Natural', about: 'Clean and open. Keeps the dynamics.', target: -14, push: 6, params: { glue: 0.35, warmth: 0.12, width: 1.05 } },
  { id: 'warm', name: 'Warm', about: 'Full lows, soft highs, a bit of tape.', target: -13, push: 7, params: { low: 1.5, body: 0.5, high: -1.5, glue: 0.45, warmth: 0.5, width: 1.05 } },
  { id: 'punchy', name: 'Punchy', about: 'Tight and driving. For pop, rock and beats.', target: -11, push: 9, params: { low: 1.5, body: -1.5, high: 1, glue: 0.55, warmth: 0.35, width: 1.12 } },
  { id: 'bright', name: 'Bright', about: 'Clear, airy and wide.', target: -12, push: 8, params: { body: -1, high: 2.5, glue: 0.4, warmth: 0.15, width: 1.25 } },
  { id: 'loud', name: 'Loud', about: 'As loud as it goes while staying clean.', target: -9, push: 12, params: { low: 1, body: -1, high: 1, glue: 0.75, warmth: 0.5, width: 1.12 } },
];

export const masterStyle = (id: string) => MASTER_STYLES.find((s) => s.id === id) ?? MASTER_STYLES[0];

const db = (v: number) => `${v < -0.05 ? '−' : v > 0.05 ? '+' : ''}${Math.abs(v).toFixed(1)} dB`;
const percent = (v: number) => `${Math.round(v * 100)}%`;

/** The dials, with the neutral value each one resets to. */
export const MASTER_DIALS: { name: keyof MasterParams; label: string; min: number; max: number; reset: number; text: (v: number) => string }[] = [
  { name: 'loudness', label: 'Loudness', min: -12, max: 24, reset: 0, text: db },
  { name: 'low', label: 'Lows', min: -6, max: 6, reset: 0, text: db },
  { name: 'body', label: 'Body', min: -6, max: 6, reset: 0, text: db },
  { name: 'high', label: 'Highs', min: -6, max: 6, reset: 0, text: db },
  { name: 'glue', label: 'Glue', min: 0, max: 1, reset: 0, text: percent },
  { name: 'warmth', label: 'Warmth', min: 0, max: 1, reset: 0, text: percent },
  { name: 'width', label: 'Width', min: 0, max: 2, reset: 1, text: percent },
];

/** The level the engine's compressor is made for. */
const WORKING_LEVEL = -18;
const CEILING = -1;

/**
 * Roughly how finished songs spread their energy over `OCTAVES`, in dB.
 * Pop, rock and electronic music lie close to this on average.
 */
export const TYPICAL = [-9, 0, 0, -2, -4, -6, -8.5, -11, -15, -23];

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Steers the tone part of the way to a typical balance. Parts the song doesn't have are left alone. */
export function toneFix({ bands }: Analysis): { low: number; body: number; high: number } {
  const off = bands.map((b, i) => b - TYPICAL[i]);
  const average = (...hz: number[]) => hz.reduce((sum, f) => sum + off[OCTAVES.indexOf(f)], 0) / hz.length;
  const middle = average(500, 1000, 2000);
  const fix = (level: number) => {
    const wrong = level - middle;
    // Far too quiet means there's no such instrument, not a bad balance.
    if (wrong < -12) return 0;
    const fade = wrong < -6 ? (wrong + 12) / 6 : 1;
    return clamp(-wrong * 0.4 * fade, -3, 2.5);
  };
  return { low: fix(average(62.5, 125)), body: fix(average(250)), high: fix(average(8000)) };
}

/** A first guess for a mix. `adjustLoudness` then brings it to its target. */
export function fitMaster(style: MasterStyle, mix: Analysis): MasterParams {
  const fix = toneFix(mix);
  const { low = 0, body = 0, high = 0, glue = 0, warmth = 0, width = 1 } = style.params;
  const params = {
    trim: clamp(WORKING_LEVEL - mix.lufs, -60, 60),
    low: clamp(low + fix.low, -6, 6), body: clamp(body + fix.body, -6, 6), high: clamp(high + fix.high, -6, 6),
    glue, warmth, width, loudness: 0, ceiling: CEILING,
  };
  return { ...params, loudness: limited(style, mix, params.trim, style.target - WORKING_LEVEL) };
}

const limited = (style: MasterStyle, mix: Analysis, trim: number, loudness: number) =>
  clamp(Math.min(loudness, CEILING + style.push - (mix.peak + trim)), -12, 24);

/** Corrects the loudness after hearing how loud the master came out. */
export const adjustLoudness = (style: MasterStyle, mix: Analysis, params: MasterParams, heard: number): MasterParams =>
  ({ ...params, loudness: limited(style, mix, params.trim, params.loudness + (style.target - heard)) });

export const engineMaster = ({ params: p }: Master) =>
  [p.trim, p.low, p.body, p.high, p.glue, p.warmth, p.width, p.loudness, p.ceiling];
