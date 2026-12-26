import { describe, expect, it } from 'vitest';
import { audioRegion, midiRegion } from './project';
import { carve, endBeat, isLooped, loopTo, mergeMidi, moveEnd, moveStart, playedNotes, slice } from './regions';
import type { Region } from './types';

const BPM = 120; // half a second per beat
const take = () => audioRegion('s', 4, 'Take', 8); // beats 8 to 16

/** Which second of the recording is heard at `beat`. */
function heard(regions: Region[], beat: number) {
  const r = regions.find((r) => beat >= r.start && beat < endBeat(r, BPM))!;
  return r.clipStart + ((r.phase + (beat - r.start) / 2) % r.clipLength);
}

describe('regions', () => {
  it('slices without changing what is heard', () => {
    const parts = slice(take(), 11, BPM);
    expect(parts).toHaveLength(2);
    expect(parts[0].id).not.toBe(parts[1].id);
    expect(endBeat(parts[0], BPM)).toBe(11);
    for (const b of [8, 10.5, 11, 15.5]) expect(heard(parts, b)).toBeCloseTo((b - 8) / 2);
    expect(slice(take(), 8, BPM)).toHaveLength(1);
    expect(slice(take(), 20, BPM)).toHaveLength(1);
  });

  it('slices looped regions anywhere', () => {
    const looped = loopTo(take(), 28, BPM);
    for (const at of [9, 16, 19, 24, 27]) {
      const parts = slice(looped, at, BPM);
      for (let b = 8.25; b < 28; b += 0.5) expect(heard(parts, b)).toBeCloseTo(heard([looped], b));
    }
    expect(isLooped(slice(looped, 9, BPM)[0])).toBe(false);
  });

  it('trims inside the recording only, and can restore what was trimmed', () => {
    const short = moveEnd(moveStart(take(), 10, BPM), 12, BPM);
    expect([short.start, short.clipStart, short.length]).toEqual([10, 1, 1]);
    const back = moveEnd(moveStart(short, 0, BPM), 99, BPM);
    expect([back.start, back.clipStart, back.length]).toEqual([8, 0, 4]);
    expect(moveStart(take(), 99, BPM).length).toBeGreaterThan(0);
  });

  it('carves a hole and keeps both sides', () => {
    const left = carve([take()], 10, 12, BPM);
    expect(left.map((r) => [r.start, endBeat(r, BPM)])).toEqual([[8, 10], [12, 16]]);
    expect(new Set(left.map((r) => r.id)).size).toBe(2);
    expect(heard(left, 13)).toBeCloseTo(2.5);
    expect(carve([take()], 0, 99, BPM)).toEqual([]);
    expect(carve([take()], 16, 20, BPM)).toHaveLength(1);
  });

  it('merges looped and trimmed MIDI into the notes that were playing', () => {
    const note = (start: number) => ({ pitch: 60, start, duration: 0.5, velocity: 1 });
    const a = loopTo(midiRegion([note(0)], 1, 'A', 0), 3, BPM);
    const b = moveStart(midiRegion([note(0), note(1)], 2, 'B', 4), 5, BPM);
    if (a.kind !== 'midi' || b.kind !== 'midi') throw new Error();
    expect(playedNotes(b).map((n) => n.start)).toEqual([0]);
    const merged = mergeMidi([a, b]);
    expect([merged.start, merged.length]).toEqual([0, 6]);
    expect(merged.notes.map((n) => n.start)).toEqual([0, 1, 2, 5]);
  });
});
