import { padFor, PADS } from './instruments';
import { isLooped } from './regions';
import type { MidiRegion, Note } from './types';

const EPS = 1e-6;
/** Shortest note, in beats. */
export const MIN_NOTE = 1 / 32;

// The editors show a region's clip: the part of its notes that plays, starting at 0.

/** Whether a note starts inside the part that plays. */
export const inClip = (r: MidiRegion, n: Note) =>
  n.start >= r.clipStart - EPS && n.start < r.clipStart + r.clipLength - EPS;

/** Where in the clip the playhead is, or `null` when the region isn't playing. */
export function clipPosition(r: MidiRegion, beat: number): number | null {
  const at = beat - r.start;
  return at < 0 || at >= r.length ? null : (r.phase + at) % r.clipLength;
}

/** Makes a region long enough for `end` beats of its clip, in whole bars. Looped regions keep their length. */
export function growTo(r: MidiRegion, end: number, bar: number): MidiRegion {
  if (isLooped(r) || end <= r.clipLength + EPS) return r;
  const length = Math.ceil((r.start + end) / bar - EPS) * bar - r.start;
  return { ...r, length, clipLength: length };
}

/** Moves notes together, stopping when any of them reaches an edge. */
export function moveNotes(r: MidiRegion, ids: ReadonlySet<number>, beats: number, semitones: number): MidiRegion {
  const moved = r.notes.filter((_, i) => ids.has(i));
  if (!moved.length) return r;
  const first = Math.min(...moved.map((n) => n.start)) - r.clipStart;
  const last = Math.max(...moved.map((n) => n.start)) - r.clipStart;
  // Notes can't leave the clip, or they would vanish from the editor.
  const by = Math.max(-first, isLooped(r) ? Math.min(beats, r.clipLength - MIN_NOTE - last) : beats);
  const up = Math.min(127 - Math.max(...moved.map((n) => n.pitch)), Math.max(-Math.min(...moved.map((n) => n.pitch)), semitones));
  return { ...r, notes: r.notes.map((n, i) => (ids.has(i) ? { ...n, start: n.start + by, pitch: n.pitch + up } : n)) };
}

export const resizeNotes = (r: MidiRegion, ids: ReadonlySet<number>, by: number): MidiRegion =>
  ({ ...r, notes: r.notes.map((n, i) => (ids.has(i) ? { ...n, duration: Math.max(MIN_NOTE, n.duration + by) } : n)) });

/**
 * Moves note starts to the closest grid line: the listed notes, or all of them if none are.
 * `origin` is the clip's place on the timeline, so the grid follows the song's bars.
 */
export function quantize(r: MidiRegion, ids: ReadonlySet<number>, grid: number, origin = 0): MidiRegion {
  return {
    ...r,
    notes: r.notes.map((n, i) => {
      if (ids.size ? !ids.has(i) : !inClip(r, n)) return n;
      let at = Math.round((n.start - r.clipStart + origin) / grid) * grid - origin;
      if (at < -EPS) at += grid;
      if (at >= r.clipLength - EPS && isLooped(r)) at = Math.max(0, at - grid);
      return { ...n, start: r.clipStart + at };
    }),
  };
}

/** The end of the last note, in beats from the start of the clip. */
export const notesEnd = (r: MidiRegion) =>
  Math.max(0, ...r.notes.filter((n) => inClip(r, n)).map((n) => n.start + n.duration - r.clipStart));

/** The hits of one drum within one step of the pattern. */
export const stepNotes = (r: MidiRegion, pad: number, step: number, size: number) =>
  r.notes.filter((n) => padFor(n.pitch) === pad && inClip(r, n) && Math.round((n.start - r.clipStart) / size - 0.01) === step);

/** Puts a hit on a step of a drum pattern, or clears it with a velocity of 0. */
export function setStep(r: MidiRegion, pad: number, step: number, size: number, velocity: number): MidiRegion {
  const old = new Set(stepNotes(r, pad, step, size));
  const notes = r.notes.filter((n) => !old.has(n));
  if (velocity > 0) notes.push({ pitch: PADS[pad].pitch, start: r.clipStart + step * size, duration: Math.min(size, 0.25), velocity });
  return { ...r, notes };
}

/** Changes how long a drum pattern is. New bars repeat the old ones; the region keeps covering at least the pattern. */
export function setPatternLength(r: MidiRegion, beats: number): MidiRegion {
  const old = r.clipLength;
  const looped = isLooped(r);
  const clip = r.notes.filter((n) => inClip(r, n)).map((n) => ({ ...n, start: n.start - r.clipStart }));
  const notes: Note[] = [];
  for (let at = 0; at < beats - EPS; at += old) {
    for (const n of clip) if (n.start + at < beats - EPS) notes.push({ ...n, start: n.start + at });
  }
  return { ...r, notes, clipStart: 0, clipLength: beats, phase: looped ? r.phase % beats : 0, length: looped ? Math.max(r.length, beats) : beats };
}

const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
export const pitchName = (p: number) => `${NAMES[p % 12]}${Math.floor(p / 12) - 1}`;
export const isBlack = (p: number) => [1, 3, 6, 8, 10].includes(p % 12);

/** The pitches in a key such as "G min", as numbers from 0 (C) to 11. */
export function scale(key?: string): ReadonlySet<number> | null {
  const [tonic, mode] = key?.split(' ') ?? [];
  const root = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'].indexOf(tonic);
  if (root < 0) return null;
  const steps = mode === 'min' ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11];
  return new Set(steps.map((s) => (s + root) % 12));
}
