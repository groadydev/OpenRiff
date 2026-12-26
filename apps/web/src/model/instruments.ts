import type { Instrument, PadSettings, Track } from './types';

export interface InstrumentInfo {
  id: string;
  name: string;
  /** For synths, must match `def` in `crates/engine/src/instruments/synth.rs`. Drum kits start at 100. */
  engineId: number;
  group: string;
}

export const DRUM_GROUP = 'Drum kits';

export const INSTRUMENTS: InstrumentInfo[] = [
  { id: 'piano', name: 'Grand piano', engineId: 1, group: 'Keys' },
  { id: 'electric-piano', name: 'Electric piano', engineId: 2, group: 'Keys' },
  { id: 'organ', name: 'Pipe organ', engineId: 3, group: 'Keys' },
  { id: 'guitar', name: 'Classical guitar', engineId: 4, group: 'Guitar and bass' },
  { id: 'harp', name: 'Harp', engineId: 5, group: 'Orchestra' },
  { id: 'strings', name: 'String section', engineId: 13, group: 'Orchestra' },
  { id: 'bass', name: 'Bass guitar', engineId: 6, group: 'Guitar and bass' },
  { id: 'synth-bass', name: 'Synth bass', engineId: 7, group: 'Synths' },
  { id: 'sub-bass', name: 'Sub bass', engineId: 8, group: 'Synths' },
  { id: 'classic', name: 'Classic synth', engineId: 0, group: 'Synths' },
  { id: 'saw-lead', name: 'Saw lead', engineId: 9, group: 'Synths' },
  { id: 'square-lead', name: 'Square lead', engineId: 10, group: 'Synths' },
  { id: 'pad', name: 'Warm pad', engineId: 11, group: 'Synths' },
  { id: 'pluck', name: 'Pluck', engineId: 12, group: 'Synths' },
  { id: 'brass', name: 'Brass section', engineId: 14, group: 'Orchestra' },
  { id: 'bells', name: 'Glockenspiel', engineId: 15, group: 'Mallets' },
  { id: 'vibraphone', name: 'Vibraphone', engineId: 16, group: 'Mallets' },
  { id: 'marimba', name: 'Marimba', engineId: 17, group: 'Mallets' },
  { id: 'studio-kit', name: 'Studio kit', engineId: 100, group: DRUM_GROUP },
  { id: 'analog-kit', name: 'Analog kit', engineId: 101, group: DRUM_GROUP },
  { id: 'club-kit', name: 'Club kit', engineId: 102, group: DRUM_GROUP },
  { id: 'lofi-kit', name: 'Lo-fi kit', engineId: 103, group: DRUM_GROUP },
];

/** Tracks from before there were several instruments used the classic synth. */
const CLASSIC = INSTRUMENTS.find((i) => i.id === 'classic')!;

export const instrumentInfo = (i?: Instrument) => INSTRUMENTS.find((x) => x.id === i?.id) ?? CLASSIC;
export const isDrums = (t?: Track) => t?.kind === 'midi' && instrumentInfo(t.instrument).group === DRUM_GROUP;

/** The drums in a kit, in the engine's order, with the General MIDI notes that play them. */
export const PADS: { name: string; pitch: number; also: number[] }[] = [
  { name: 'Kick', pitch: 36, also: [35] },
  { name: 'Snare', pitch: 38, also: [40] },
  { name: 'Clap', pitch: 39, also: [] },
  { name: 'Closed hat', pitch: 42, also: [44] },
  { name: 'Open hat', pitch: 46, also: [] },
  { name: 'Rimshot', pitch: 37, also: [] },
  { name: 'Low tom', pitch: 41, also: [43] },
  { name: 'Mid tom', pitch: 45, also: [47] },
  { name: 'High tom', pitch: 50, also: [48] },
  { name: 'Crash', pitch: 49, also: [52, 55, 57] },
  { name: 'Ride', pitch: 51, also: [53, 59] },
  { name: 'Tambourine', pitch: 54, also: [58] },
  { name: 'Cowbell', pitch: 56, also: [] },
  { name: 'Shaker', pitch: 70, also: [69, 82] },
  { name: 'Claves', pitch: 75, also: [76, 77] },
  { name: 'Conga', pitch: 63, also: [60, 61, 62, 64] },
];
const padIndex = new Map(PADS.flatMap((p, i) => [p.pitch, ...p.also].map((n) => [n, i] as const)));
/** The pad a note plays, or -1. */
export const padFor = (pitch: number) => padIndex.get(pitch) ?? -1;

export const DEFAULT_PAD: PadSettings = { level: 1, tune: 0, decay: 0 };

/** The closest instrument to a General MIDI program number (0 to 127). */
export function fromProgram(program: number): string {
  const ranges: [number, string][] = [
    [3, 'piano'], [5, 'electric-piano'], [7, 'piano'], [10, 'bells'], [11, 'vibraphone'], [13, 'marimba'],
    [15, 'bells'], [23, 'organ'], [31, 'guitar'], [37, 'bass'], [39, 'synth-bass'], [44, 'strings'],
    [45, 'pluck'], [46, 'harp'], [54, 'strings'], [63, 'brass'], [79, 'square-lead'], [80, 'square-lead'],
    [87, 'saw-lead'], [103, 'pad'], [107, 'guitar'], [111, 'strings'], [115, 'marimba'],
  ];
  return ranges.find(([last]) => program <= last)?.[1] ?? 'classic';
}
