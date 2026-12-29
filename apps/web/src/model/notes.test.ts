import { expect, it } from 'vitest';
import { fromProgram, INSTRUMENTS, padFor, PADS } from './instruments';
import { naturalRange, SOUNDS } from './sounds';
import { clipPosition, growTo, moveNotes, quantize, resizeNotes, scale, setPatternLength, setStep, stepNotes } from './notes';
import { midiRegion } from './project';
import { loopTo, playedNotes } from './regions';
import type { MidiRegion, Note } from './types';

const note = (start: number, pitch = 60, duration = 0.5): Note => ({ pitch, start, duration, velocity: 0.8 });
const region = (...notes: Note[]) => midiRegion(notes, 4, 'R', 8);
const starts = (r: MidiRegion) => r.notes.map((n) => n.start);
const all = new Set([0, 1]);

it('moves notes together and stops at the edges', () => {
  const r = region(note(1), note(2, 64));
  expect(starts(moveNotes(r, all, -5, 0))).toEqual([0, 1]);
  expect(starts(moveNotes(r, new Set([1]), 1, 0))).toEqual([1, 3]);
  expect(moveNotes(r, all, 0, 100).notes.map((n) => n.pitch)).toEqual([123, 127]);
  const looped = loopTo(r, 20, 120) as MidiRegion;
  expect(Math.max(...starts(moveNotes(looped, all, 9, 0)))).toBeLessThan(4);
});

it('resizes, quantizes and grows in whole bars', () => {
  const r = region(note(0.9), note(2.2));
  expect(resizeNotes(r, all, -3).notes.every((n) => n.duration > 0)).toBe(true);
  expect(starts(quantize(r, new Set(), 0.5))).toEqual([1, 2]);
  expect(starts(quantize(r, new Set([0]), 0.5))).toEqual([1, 2.2]);
  // A region that starts between grid lines still snaps to the song's grid.
  expect(starts(quantize(r, new Set(), 0.5, 8.1)).map((n) => +n.toFixed(6))).toEqual([0.9, 2.4]);
  expect(growTo(r, 3, 4)).toBe(r);
  expect(growTo(r, 4.5, 4)).toMatchObject({ length: 8, clipLength: 8 });
});

it('follows the playhead through a loop', () => {
  const r = loopTo(region(note(0)), 18, 120) as MidiRegion;
  expect([7, 8, 13, 17.5, 18].map((b) => clipPosition(r, b))).toEqual([null, 0, 1, 1.5, null]);
});

it('programs drum steps', () => {
  let r = setStep(region(), 0, 4, 0.25, 0.8);
  expect(r.notes).toMatchObject([{ pitch: 36, start: 1, velocity: 0.8 }]);
  // A hit played slightly off the grid still belongs to its step, and is replaced rather than doubled.
  r = { ...r, notes: [{ ...note(1.06, 35), velocity: 0.5 }] };
  expect(stepNotes(r, 0, 4, 0.25)).toHaveLength(1);
  expect(setStep(r, 0, 4, 0.25, 1).notes).toHaveLength(1);
  expect(setStep(r, 0, 4, 0.25, 0).notes).toHaveLength(0);
  expect(setStep(r, 1, 4, 0.25, 1).notes).toHaveLength(2);
});

it('repeats a pattern when it gets longer and keeps the song length when it loops', () => {
  const r = region(note(0), note(3));
  expect(starts(setPatternLength(r, 8))).toEqual([0, 3, 4, 7]);
  expect(setPatternLength(r, 8).length).toBe(8);
  const looped = loopTo(r, 24, 120) as MidiRegion;
  const longer = setPatternLength(looped, 8);
  expect(longer.length).toBe(16);
  expect(playedNotes(longer).map((n) => n.start)).toEqual(playedNotes(looped).map((n) => n.start));
});

it('knows its drums, programs and keys', () => {
  expect(new Set(INSTRUMENTS.map((i) => i.engineId)).size).toBe(INSTRUMENTS.length);
  expect(PADS).toHaveLength(16);
  expect([35, 44, 20].map(padFor)).toEqual([0, 3, -1]);
  for (let p = 0; p < 128; p++) expect(INSTRUMENTS.some((i) => i.id === fromProgram(p))).toBe(true);
  expect([...scale('G min')!].sort((a, b) => a - b)).toEqual([0, 2, 3, 5, 7, 9, 10]);
  expect(scale(undefined)).toBeNull();
});

it('has recordings for every instrument that needs them', () => {
  const files = Object.keys(import.meta.glob('../../public/sounds/*.mp3', { query: '?url' }));
  for (const { id, engineId, about } of INSTRUMENTS) {
    expect(about, id).toBeTruthy();
    // Numbers from 18 to 59 and from 87 belong to no synthesizer.
    if (engineId >= 87) expect(SOUNDS[id], id).toBeTruthy();
    if (SOUNDS[id]) expect(files, id).toContain(`../../public/sounds/${id}.mp3`);
  }
  expect(Object.keys(SOUNDS).filter((id) => !INSTRUMENTS.some((i) => i.id === id))).toEqual([]);
  const [low, high] = naturalRange('bass')!;
  expect(low).toBeLessThan(high);
});
