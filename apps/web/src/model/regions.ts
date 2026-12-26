import type { MidiRegion, Note, Region } from './types';

const EPS = 1e-6;
/** Regions can't be trimmed shorter than this many beats. */
const MIN_BEATS = 1 / 32;

export const newId = () => crypto.randomUUID();

/** How many of a region's own units (seconds or beats) fit in one beat. */
export const unitsPerBeat = (r: Region, bpm: number) => (r.kind === 'audio' ? 60 / bpm : 1);

export const lengthInBeats = (r: Region, bpm: number) => r.length / unitsPerBeat(r, bpm);
export const endBeat = (r: Region, bpm: number) => r.start + lengthInBeats(r, bpm);

export const isLooped = (r: Region) => r.phase > EPS || r.length > r.clipLength + EPS;

const mod = (a: number, b: number) => {
  const m = ((a % b) + b) % b;
  return b - m < EPS ? 0 : m;
};

/** Turns a looped region that no longer wraps around back into a plain one. */
function settle<R extends Region>(r: R): R {
  if (r.phase + r.length > r.clipLength + EPS) return r;
  return { ...r, clipStart: r.clipStart + r.phase, clipLength: r.length, phase: 0 };
}

/** Drops `units` from the front without moving the rest on the timeline. */
function dropFront<R extends Region>(r: R, units: number, bpm: number): R {
  const start = r.start + units / unitsPerBeat(r, bpm);
  const length = r.length - units;
  if (isLooped(r)) return settle({ ...r, start, length, phase: mod(r.phase + units, r.clipLength) });
  return { ...r, start, length, clipStart: r.clipStart + units, clipLength: length };
}

function keepFront<R extends Region>(r: R, units: number): R {
  if (isLooped(r)) return settle({ ...r, length: units });
  return { ...r, length: units, clipLength: units };
}

export function moveStart(r: Region, beat: number, bpm: number): Region {
  const u = unitsPerBeat(r, bpm);
  let units = (Math.max(0, beat) - r.start) * u;
  units = Math.min(units, r.length - MIN_BEATS * u);
  // Audio can't be uncovered past the start of the recording.
  if (r.kind === 'audio' && !isLooped(r)) units = Math.max(units, -r.clipStart);
  return clampFades(dropFront(r, units, bpm));
}

export function moveEnd(r: Region, beat: number, bpm: number): Region {
  const u = unitsPerBeat(r, bpm);
  let units = Math.max((beat - r.start) * u, MIN_BEATS * u);
  if (r.kind === 'audio' && !isLooped(r)) units = Math.min(units, r.sourceLength - r.clipStart);
  return clampFades(keepFront(r, units));
}

/** Extends (or shortens) a region by repeating its content. */
export function loopTo(r: Region, beat: number, bpm: number): Region {
  const u = unitsPerBeat(r, bpm);
  const length = Math.max((beat - r.start) * u, MIN_BEATS * u);
  if (!isLooped(r) && length < r.clipLength) return clampFades(keepFront(r, length));
  return clampFades({ ...r, length });
}

function clampFades(r: Region): Region {
  if (r.kind !== 'audio') return r;
  const fadeIn = Math.min(r.fadeIn, r.length);
  return { ...r, fadeIn, fadeOut: Math.min(r.fadeOut, r.length - fadeIn) };
}

/** Cuts a region in two. Returns it unchanged if `beat` isn't inside it. */
export function slice(r: Region, beat: number, bpm: number): Region[] {
  const units = (beat - r.start) * unitsPerBeat(r, bpm);
  if (units < EPS || units > r.length - EPS) return [r];
  let a = keepFront(r, units);
  let b: Region = { ...dropFront(r, units, bpm), id: newId() };
  if (a.kind === 'audio') a = { ...a, fadeOut: 0 };
  if (b.kind === 'audio') b = { ...b, fadeIn: 0 };
  return [clampFades(a), clampFades(b)];
}

/** Clears a stretch of a track, trimming regions that stick into it. */
export function carve(regions: Region[], from: number, to: number, bpm: number): Region[] {
  return regions.flatMap((r) => {
    const end = endBeat(r, bpm);
    if (end <= from + EPS || r.start >= to - EPS) return [r];
    const before = r.start < from - EPS ? [slice(r, from, bpm)[0]] : [];
    const after = end > to + EPS ? [slice(r, to, bpm).at(-1)!] : [];
    return [...before, ...after];
  });
}

/** The notes a region actually plays, relative to its start, with loops written out. */
export function playedNotes(r: MidiRegion): Note[] {
  const out: Note[] = [];
  const repeats = Math.ceil((r.length + r.phase) / r.clipLength);
  for (let k = 0; k < repeats; k++) {
    for (const n of r.notes) {
      const at = n.start - r.clipStart;
      if (at < -EPS || at >= r.clipLength - EPS) continue;
      const start = at + k * r.clipLength - r.phase;
      if (start < -EPS || start >= r.length - EPS) continue;
      const duration = Math.min(n.duration, r.clipLength - at, r.length - start);
      out.push({ ...n, start: Math.max(0, start), duration });
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

export function mergeMidi(regions: MidiRegion[]): MidiRegion {
  const start = Math.min(...regions.map((r) => r.start));
  const length = Math.max(...regions.map((r) => r.start + r.length)) - start;
  const notes = regions.flatMap((r) =>
    playedNotes(r).map((n) => ({ ...n, start: n.start + r.start - start })),
  );
  notes.sort((a, b) => a.start - b.start);
  return {
    kind: 'midi', id: newId(), name: regions[0].name,
    start, length, clipStart: 0, clipLength: length, phase: 0, notes,
  };
}
