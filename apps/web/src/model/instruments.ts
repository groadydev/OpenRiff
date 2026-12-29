import { DRUM_GROUP, INSTRUMENTS } from './catalog';
import type { Instrument, PadSettings, Track } from './types';

export { DRUM_GROUP, INSTRUMENTS };
export type { InstrumentInfo } from './catalog';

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

/** Instruments for the General MIDI program numbers 0 to 127, eight on each line. */
const GENERAL_MIDI = `
piano piano electric-grand honky-tonk rhodes fm-piano harpsichord clavinet
celesta bells music-box vibraphone marimba xylophone tubular-bells strumstick
jazz-organ jazz-organ rock-organ organ chamber-organ accordion harmonica accordion
guitar acoustic-guitar jazz-guitar clean-guitar muted-guitar crunch-guitar distorted-guitar clean-guitar
upright-bass bass picked-bass bass bright-bass bright-bass synth-bass digital-bass
violin violin cello contrabass tremolo-strings pizzicato harp timpani
strings strings string-machine string-machine choir voice synth-choir rave-stab
trumpet trombone tuba muted-trumpet french-horn brass synth-brass synth-brass
soprano-sax alto-sax tenor-sax bari-sax oboe oboe bassoon clarinet
piccolo flute recorder flute recorder flute whistle-lead ocarina
square-lead saw-lead soft-lead chip-lead hard-lead voice supersaw reese-bass
air-pad pad string-machine synth-choir glass-harmonica glass-pad air-pad sweep-pad
music-box dark-pad dark-bell air-pad glass-pad dark-pad pad glass-pad
zither banjo zither zither kalimba bagpipes violin erhu
hand-chimes balafon steel-drums balafon timpani timpani impact fall
muted-guitar air-pad riser music-box riser impact riser impact`.trim().split(/\s+/);

/** The closest instrument to a General MIDI program number (0 to 127). */
export const fromProgram = (program: number): string => GENERAL_MIDI[program] ?? 'piano';
