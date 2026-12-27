import { expect, it } from 'vitest';
import { encodeProject } from '../audio/encode';
import { audioRegion, midiRegion, newInstrument, newProject, newTrack } from '../model/project';
import { SOUNDS } from '../model/sounds';
import { parseMidi } from './midi';
import { packProject, unpackProject } from './projectFile';
import { encodeWav } from './wav';

const chunk = (tag: string, body: number[]) => [
  ...[...tag].map((c) => c.charCodeAt(0)), 0, 0, body.length >> 8, body.length & 255, ...body,
];

it('reads tempo, time signature, running status and zero-velocity note offs', () => {
  const header = chunk('MThd', [0, 1, 0, 2, 0, 96]);
  const meta = chunk('MTrk', [
    0, 0xff, 0x51, 3, 0x0a, 0x2c, 0x2b, 0, 0xff, 0x58, 4, 6, 3, 24, 8, 0, 0xff, 0x2f, 0,
  ]);
  const notes = chunk('MTrk', [
    0, 0xff, 0x03, 4, 0x42, 0x61, 0x73, 0x73,
    0, 0xc0, 33, 0, 0x90, 40, 127, 96, 40, 0, // one beat, using running status
    0x81, 0x40, 0x90, 43, 64, 48, 0x80, 43, 0, // two beats later, half a beat long
    0, 0xff, 0x2f, 0,
  ]);
  const file = parseMidi(new Uint8Array([...header, ...meta, ...notes]).buffer);
  expect(file.bpm).toBeCloseTo(90, 1);
  expect([file.beatsPerBar, file.beatUnit]).toEqual([6, 8]);
  expect(file.tracks).toHaveLength(1);
  expect(file.tracks[0].name).toBe('Bass');
  expect(file.tracks[0].program).toBe(33);
  expect(file.tracks[0].notes).toMatchObject([
    { pitch: 40, start: 0, duration: 1, velocity: 1 }, { pitch: 43, start: 3, duration: 0.5 },
  ]);
  expect(() => parseMidi(new ArrayBuffer(20))).toThrow();
});

it('writes valid PCM wav files and clips instead of wrapping', () => {
  const s = { rate: 44100, channels: [new Float32Array([0, 2, -2])] };
  const v = new DataView(encodeWav(s, 24).buffer);
  expect(v.byteLength).toBe(44 + 10); // padded to an even size
  expect(v.getUint32(24, true)).toBe(44100);
  const at = (i: number) => (v.getInt8(44 + i * 3 + 2) << 16) | v.getUint16(44 + i * 3, true);
  expect([at(0), at(1), at(2)]).toEqual([0, 8388607, -8388608]);
  const w = new DataView(encodeWav(s, 16).buffer);
  expect([w.getInt16(44, true), w.getInt16(46, true), w.getInt16(48, true)]).toEqual([0, 32767, -32768]);
});

it('round-trips a project file', () => {
  const p = newProject();
  const audio = newTrack('audio', p);
  audio.regions = [audioRegion('abc', 1, 'Take', 2)];
  p.tracks = [audio];
  const sample = { rate: 48000, channels: [new Float32Array([0.1, -0.2]), new Float32Array([0.3, 1.5])] };
  const zip = packProject(p, new Map([['abc', sample]]));
  const back = unpackProject(new Uint8Array(zip).buffer);
  expect(back.project.tracks).toEqual(p.tracks);
  expect(back.project.id).not.toBe(p.id);
  expect(back.samples.get('abc')).toEqual(sample);
  expect(() => unpackProject(new ArrayBuffer(30))).toThrow(/isn't an OpenRiff/);
});

it('encodes the layout the engine reads', () => {
  const p = { ...newProject(), beatsPerBar: 6, beatUnit: 8 };
  const t = newTrack('midi', p);
  t.regions = [midiRegion([{ pitch: 60, start: 1, duration: 2, velocity: 0.5 }], 4, 'R', 8)];
  p.tracks = [{ ...t, instrument: newInstrument('classic') }];
  const start = [5, 120, 0.5, 6, 1, 0, 1, expect.any(Number), 1, 1, 0, 1];
  const end = [0, 1, 8, 4, 0, 4, 0, 1, 60, 1, 2, 0.5];
  expect([...encodeProject(p)]).toEqual([...start, 0, 0, 0, 0, 0, 0, 0, ...end]);
  // Recorded instruments also carry which part of their file plays for which notes.
  p.tracks = [t];
  const { release, zones } = SOUNDS.piano!;
  expect([...encodeProject(p)]).toEqual([...start, 1, 0, 0, 0, 0, 0, zones.length, expect.any(Number), release, ...zones.flat(), ...end]);
});
