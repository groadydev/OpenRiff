import { newId } from './regions';
import type { Effect, EffectType, Project, Track } from './types';

export interface ParamInfo {
  name: string;
  label: string;
  /** The value of a new effect. */
  value: number;
  min: number;
  max: number;
  /** Spreads the dial evenly over octaves or multiples. */
  log?: boolean;
  /** For choices instead of a dial. */
  options?: string[];
  text?: (v: number) => string;
}

export interface EffectInfo {
  type: EffectType;
  name: string;
  about: string;
  /** Must match `create` in `crates/engine/src/effects/mod.rs`, which also lists the order of settings. */
  engineId: number;
  params: ParamInfo[];
}

const number = (v: number, digits: number) => v.toFixed(digits).replace(/^-(0\.?0*)$/, '$1').replace('-', '−');
const db = (v: number) => `${number(v, 1)} dB`;
const ms = (v: number) => (v < 10 ? `${number(v, 1)} ms` : `${Math.round(v)} ms`);
const seconds = (v: number) => (v < 1 ? `${Math.round(v * 1000)} ms` : `${v.toFixed(1)} s`);
const hz = (v: number) => (v < 1000 ? `${Math.round(v)} Hz` : `${(v / 1000).toFixed(1)} kHz`);
const percent = (v: number) => `${Math.round(v * 100)}%`;

const range = (name: string, label: string, value: number, min: number, max: number, text: (v: number) => string, log = false): ParamInfo =>
  ({ name, label, value, min, max, text, log });
const share = (name: string, label: string, value: number) => range(name, label, value, 0, 1, percent);
const boost = (name: string, label: string, most = 15) => range(name, label, 0, -most, most, db);
const choice = (name: string, label: string, value: number, options: string[]): ParamInfo =>
  ({ name, label, value, min: 0, max: options.length - 1, options });

/** Length in beats of each choice for the delay's rhythm; the first uses its time in seconds. */
const RHYTHMS: [string, number][] = [
  ['Free', 0], ['1/2', 2], ['1/4 dotted', 1.5], ['1/4', 1], ['1/8 dotted', 0.75], ['1/8', 0.5], ['1/8 triplet', 1 / 3], ['1/16', 0.25],
];
const LONGEST_ECHO = 4;

export const EFFECTS: EffectInfo[] = [
  { type: 'eq', name: 'EQ', about: 'Shapes bass, middle and treble', engineId: 1, params: [
    range('lowCut', 'Low cut', 20, 20, 1000, (v) => (v <= 20.5 ? 'Off' : hz(v)), true),
    boost('low', 'Low'), boost('mid', 'Mid'),
    range('midHz', 'Mid freq', 1000, 100, 12000, hz, true), boost('high', 'High'),
  ] },
  { type: 'compressor', name: 'Compressor', about: 'Evens out loud and quiet', engineId: 2, params: [
    range('threshold', 'Threshold', -20, -60, 0, db),
    range('ratio', 'Ratio', 4, 1, 20, (v) => `${v.toFixed(1)}:1`, true),
    range('attack', 'Attack', 10, 0.1, 200, ms, true), range('release', 'Release', 120, 10, 2000, ms, true),
    range('gain', 'Gain', 0, 0, 24, db),
  ] },
  { type: 'gate', name: 'Noise gate', about: 'Silences noise between sounds', engineId: 3, params: [
    range('threshold', 'Threshold', -45, -80, 0, db), range('release', 'Release', 120, 10, 2000, ms, true),
    range('range', 'Range', -80, -80, 0, (v) => (v <= -79.9 ? 'Silent' : db(v))),
  ] },
  { type: 'reverb', name: 'Reverb', about: 'Puts the sound in a room', engineId: 4, params: [
    range('decay', 'Decay', 2, 0.2, 12, seconds, true), share('size', 'Size', 0.5), share('tone', 'Tone', 0.5),
    range('preDelay', 'Pre-delay', 15, 0, 200, ms), share('mix', 'Mix', 0.25),
  ] },
  { type: 'delay', name: 'Delay', about: 'Repeats the sound as echoes', engineId: 5, params: [
    choice('rhythm', 'Rhythm', 5, RHYTHMS.map(([name]) => name)),
    range('time', 'Time', 0.35, 0.02, 2, seconds, true),
    range('feedback', 'Feedback', 0.35, 0, 0.95, percent), share('tone', 'Tone', 0.6), share('mix', 'Mix', 0.25),
    choice('pingPong', 'Stereo', 0, ['Normal', 'Ping-pong']),
  ] },
  { type: 'chorus', name: 'Chorus', about: 'Makes one voice sound like several', engineId: 6, params: [
    range('speed', 'Speed', 0.8, 0.05, 8, (v) => `${v.toFixed(2)} Hz`, true), share('depth', 'Depth', 0.5), share('mix', 'Mix', 0.4),
  ] },
  { type: 'distortion', name: 'Distortion', about: 'Adds warmth, grit or fuzz', engineId: 7, params: [
    choice('character', 'Type', 0, ['Warm', 'Hard', 'Fuzz']),
    range('drive', 'Drive', 18, 0, 48, db), share('tone', 'Tone', 0.6), boost('level', 'Level', 18), share('mix', 'Mix', 1),
  ] },
  { type: 'amp', name: 'Amp', about: 'A guitar or bass amp and speaker', engineId: 8, params: [
    choice('cabinet', 'Speaker', 0, ['Guitar', 'Bass', 'None']),
    share('gain', 'Gain', 0.35), boost('bass', 'Bass', 12), boost('mid', 'Middle', 12), boost('treble', 'Treble', 12), boost('level', 'Level', 18),
  ] },
  { type: 'de-esser', name: 'De-esser', about: 'Softens sharp S sounds in vocals', engineId: 9, params: [
    range('frequency', 'Above', 6000, 3000, 12000, hz, true), share('sensitivity', 'Sensitivity', 0.5), range('range', 'Range', 7, 0, 18, db),
  ] },
];

const BY_TYPE = new Map(EFFECTS.map((e) => [e.type, e]));
/** `undefined` for effects from a newer version. */
export const effectInfo = (type: EffectType) => BY_TYPE.get(type);

export function newEffect(type: EffectType, params: Record<string, number> = {}): Effect {
  const values = Object.fromEntries(effectInfo(type)!.params.map((p) => [p.name, p.value]));
  return { id: newId(), type, on: true, params: { ...values, ...params } };
}

export function param(e: Effect, name: string): number {
  const info = effectInfo(e.type)!.params.find((p) => p.name === name)!;
  const v = e.params[name];
  return Number.isFinite(v) ? Math.min(info.max, Math.max(info.min, v)) : info.value;
}

const echoSeconds = (e: Effect, bpm: number) => {
  const beats = RHYTHMS[Math.round(param(e, 'rhythm'))][1];
  return beats ? Math.min(LONGEST_ECHO, (beats * 60) / bpm) : param(e, 'time');
};

/** An effect's settings in the order the engine reads them. */
export function engineParams(e: Effect, bpm: number): number[] {
  const of = (...names: string[]) => names.map((n) => param(e, n));
  switch (e.type) {
    case 'delay': return [echoSeconds(e, bpm), ...of('feedback', 'tone', 'pingPong', 'mix')];
    case 'distortion': return of('drive', 'character', 'tone', 'level', 'mix');
    case 'amp': return of('gain', 'bass', 'mid', 'treble', 'cabinet', 'level');
    default: return of(...effectInfo(e.type)!.params.map((p) => p.name));
  }
}

export const isEffectOn = (t: Track, e: Effect) => e.on && !t.effectsOff;

/** Seconds a track's effects keep sounding after the music ends. */
export function effectsTail(t: Track, p: Project): number {
  const tails = (t.effects ?? []).filter((e) => isEffectOn(t, e)).map((e) => {
    if (e.type === 'reverb') return param(e, 'decay') + param(e, 'preDelay') / 1000;
    if (e.type !== 'delay') return 0;
    const time = echoSeconds(e, p.bpm);
    // Until the echoes have fallen by 60 dB.
    return time * (1 + Math.log(0.001) / Math.log(Math.max(0.01, param(e, 'feedback'))));
  });
  return Math.min(30, tails.reduce((a, b) => a + b, 0));
}

// --- Presets ---------------------------------------------------------------

export interface PresetEffect {
  type: EffectType;
  on?: boolean;
  params?: Record<string, number>;
}
export interface Preset {
  id: string;
  name: string;
  group: string;
  effects: PresetEffect[];
}

const rhythm = (name: string) => RHYTHMS.findIndex(([n]) => n === name);
const fx = (type: EffectType, params?: Record<string, number>): PresetEffect => ({ type, params });
const preset = (id: string, name: string, group: string, ...effects: PresetEffect[]): Preset => ({ id, name, group, effects });

const WARM = 0, HARD = 1, FUZZ = 2;
const BASS_SPEAKER = 1;

export const PRESETS: Preset[] = [
  preset('clear-vocal', 'Clear vocal', 'Vocals',
    fx('eq', { lowCut: 90, mid: -2, midHz: 350, high: 3 }), fx('compressor', { threshold: -24, ratio: 3, gain: 5 }), fx('reverb', { decay: 1.2, mix: 0.12 })),
  preset('pop-vocal', 'Pop vocal', 'Vocals',
    fx('eq', { lowCut: 110, mid: 2, midHz: 3500, high: 4 }), fx('compressor', { threshold: -28, ratio: 5, attack: 4, release: 90, gain: 8 }),
    fx('delay', { rhythm: rhythm('1/8'), feedback: 0.25, tone: 0.5, mix: 0.1 }), fx('reverb', { decay: 1.8, tone: 0.65, preDelay: 30, mix: 0.18 })),
  preset('rap-vocal', 'Rap vocal', 'Vocals',
    fx('gate', { threshold: -50 }), fx('eq', { lowCut: 100, mid: 3, midHz: 2500, high: 3 }), fx('compressor', { threshold: -30, ratio: 7, attack: 2, release: 70, gain: 10 })),
  preset('ballad', 'Ballad', 'Vocals',
    fx('eq', { lowCut: 90, high: 2 }), fx('compressor', { threshold: -24, ratio: 3, gain: 5 }), fx('reverb', { decay: 4, size: 0.8, preDelay: 45, mix: 0.3 })),
  preset('double-vocal', 'Doubled voice', 'Vocals',
    fx('eq', { lowCut: 110 }), fx('compressor', { threshold: -24, ratio: 4, gain: 5 }), fx('chorus', { speed: 0.4, depth: 0.45, mix: 0.45 })),
  preset('telephone', 'Telephone', 'Vocals',
    fx('eq', { lowCut: 500, low: -15, mid: 9, midHz: 1500, high: -15 }), fx('distortion', { character: HARD, drive: 14, tone: 0.35 }), fx('eq', { lowCut: 400, high: -15 })),

  preset('clean-guitar', 'Clean guitar', 'Guitar',
    fx('compressor', { threshold: -24, ratio: 3, gain: 4 }), fx('amp', { gain: 0.08, treble: 2, level: 3 }), fx('reverb', { decay: 1.5, mix: 0.16 })),
  preset('chorus-guitar', 'Shimmer', 'Guitar',
    fx('amp', { gain: 0.1, bass: -2, treble: 4, level: 3 }), fx('chorus', { speed: 0.6, depth: 0.55, mix: 0.45 }), fx('delay', { rhythm: rhythm('1/8 dotted'), feedback: 0.35, mix: 0.2 }), fx('reverb', { decay: 3, mix: 0.25 })),
  preset('blues-guitar', 'Blues drive', 'Guitar',
    fx('amp', { gain: 0.4, mid: 3, level: -2 }), fx('reverb', { decay: 1.3, mix: 0.14 })),
  preset('rock-guitar', 'Rock crunch', 'Guitar',
    fx('gate', { threshold: -52 }), fx('amp', { gain: 0.65, bass: 2, treble: 2, level: -3 }), fx('reverb', { decay: 0.9, mix: 0.1 })),
  preset('metal-guitar', 'Heavy metal', 'Guitar',
    fx('gate', { threshold: -42, release: 60 }), fx('distortion', { character: WARM, drive: 10, tone: 0.8 }), fx('amp', { gain: 0.95, bass: 5, mid: -5, treble: 4 })),
  preset('fuzz-guitar', 'Fuzz', 'Guitar',
    fx('gate', { threshold: -50 }), fx('distortion', { character: FUZZ, drive: 30, tone: 0.5 }), fx('amp', { gain: 0.2, mid: 2, level: -2 })),

  preset('clean-bass', 'Clean bass', 'Bass',
    fx('compressor', { threshold: -26, ratio: 4, attack: 15, gain: 6 }), fx('amp', { cabinet: BASS_SPEAKER, gain: 0.06, level: 3 })),
  preset('picked-bass', 'Punchy bass', 'Bass',
    fx('compressor', { threshold: -28, ratio: 6, attack: 25, gain: 7 }), fx('amp', { cabinet: BASS_SPEAKER, gain: 0.2, bass: 3, mid: 2, treble: 4, level: -1 })),
  preset('dirty-bass', 'Dirty bass', 'Bass',
    fx('compressor', { threshold: -28, ratio: 5, gain: 6 }), fx('distortion', { character: WARM, drive: 24, tone: 0.4, mix: 0.5 }), fx('amp', { cabinet: BASS_SPEAKER, gain: 0.35, bass: 4, level: -8 })),

  preset('punchy-drums', 'Punchy drums', 'Drums',
    fx('eq', { low: 3, mid: -3, midHz: 400, high: 2 }), fx('compressor', { threshold: -18, ratio: 4, attack: 25, release: 80, gain: 4 })),
  preset('room-drums', 'Live room', 'Drums',
    fx('compressor', { threshold: -20, ratio: 3, attack: 20, gain: 3 }), fx('reverb', { decay: 0.8, size: 0.35, tone: 0.6, preDelay: 5, mix: 0.2 })),
  preset('crushed-drums', 'Crushed', 'Drums',
    fx('distortion', { character: HARD, drive: 16, tone: 0.55, mix: 0.6 }), fx('compressor', { threshold: -30, ratio: 12, attack: 1, release: 60, gain: 8 })),

  preset('warm-keys', 'Warm keys', 'Instruments',
    fx('eq', { low: 2, high: -3 }), fx('chorus', { speed: 0.5, depth: 0.35, mix: 0.3 }), fx('reverb', { decay: 1.8, tone: 0.35, mix: 0.18 })),
  preset('concert-hall', 'Concert hall', 'Instruments',
    fx('eq', { lowCut: 40 }), fx('reverb', { decay: 3.5, size: 0.9, tone: 0.45, preDelay: 35, mix: 0.2 })),
  preset('wide-synth', 'Wide synth', 'Instruments',
    fx('chorus', { speed: 0.7, depth: 0.7, mix: 0.5 }), fx('delay', { rhythm: rhythm('1/8 dotted'), pingPong: 1, feedback: 0.4, mix: 0.22 }), fx('reverb', { decay: 2.5, mix: 0.2 })),

  preset('ping-pong', 'Ping-pong', 'Creative', fx('delay', { rhythm: rhythm('1/8'), pingPong: 1, feedback: 0.55, mix: 0.35 })),
  preset('dreamy', 'Dreamy', 'Creative',
    fx('eq', { lowCut: 180, high: -2 }), fx('chorus', { speed: 0.3, depth: 0.8, mix: 0.3 }), fx('delay', { rhythm: rhythm('1/4'), feedback: 0.5, tone: 0.35, mix: 0.2 }), fx('reverb', { decay: 8, size: 1, tone: 0.4, mix: 0.25 })),
  preset('lofi', 'Lo-fi', 'Creative',
    fx('eq', { lowCut: 180, mid: 3, midHz: 900, high: -15 }), fx('distortion', { character: WARM, drive: 16, tone: 0.3 }), fx('chorus', { speed: 0.9, depth: 0.25, mix: 0.3 })),
];

export const fromPreset = (p: Preset): Effect[] =>
  p.effects.filter((e) => effectInfo(e.type)).map((e) => ({ ...newEffect(e.type, e.params), on: e.on ?? true }));

/** Whether a track's effects are still just as the preset has them. */
export function matchesPreset(effects: Effect[], p: Preset): boolean {
  const wanted = fromPreset(p);
  return wanted.length === effects.length && wanted.every((w, i) => {
    const e = effects[i];
    return e.type === w.type && e.on === w.on && Object.keys(w.params).every((k) => Math.abs((e.params[k] ?? NaN) - w.params[k]) < 1e-6);
  });
}

/** How much reverb a track has, for its quick dial. */
export const reverbAmount = (t: Track) => {
  const reverb = t.effects?.find((e) => e.type === 'reverb');
  return reverb && isEffectOn(t, reverb) ? param(reverb, 'mix') : 0;
};

/** Turns the track's reverb up or down, adding one if needed. */
export function withReverb(t: Track, mix: number): Track {
  const effects = t.effects ?? [];
  const found = effects.find((e) => e.type === 'reverb');
  if (!found && mix === 0) return t;
  // Switching everything back on just for the reverb would bring the others along.
  const others = t.effectsOff ? effects.map((e) => ({ ...e, on: false })) : effects;
  const reverb = { ...(found ?? newEffect('reverb')), on: true };
  reverb.params = { ...reverb.params, mix };
  return { ...t, effectsOff: false, effects: found ? others.map((e) => (e.id === found.id ? reverb : e)) : [...others, reverb] };
}
