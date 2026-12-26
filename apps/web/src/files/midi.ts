import type { Note } from '../model/types';

export interface MidiFile {
  bpm?: number;
  beatsPerBar?: number;
  beatUnit?: number;
  tracks: { name: string; drums: boolean; program?: number; notes: Note[] }[];
}

/** Reads a Standard MIDI File (formats 0 and 1). */
export function parseMidi(data: ArrayBuffer): MidiFile {
  const view = new DataView(data);
  const bytes = new Uint8Array(data);
  const text = (at: number, n: number) => String.fromCharCode(...bytes.subarray(at, at + n));
  if (data.byteLength < 14 || text(0, 4) !== 'MThd') throw new Error("This isn't a MIDI file.");
  const division = view.getUint16(12);
  if (division & 0x8000) throw new Error('MIDI files with SMPTE timing are not supported.');

  const file: MidiFile = { tracks: [] };
  let at = 8 + view.getUint32(4);
  while (at + 8 <= bytes.length) {
    const isTrack = text(at, 4) === 'MTrk';
    const end = Math.min(at + 8 + view.getUint32(at + 4), bytes.length);
    if (isTrack) readTrack(bytes, at + 8, end, division, file);
    at = end;
  }
  return file;
}

function readTrack(b: Uint8Array, at: number, end: number, division: number, file: MidiFile) {
  const varint = () => {
    let v = 0;
    let c;
    do {
      c = b[at++];
      v = (v << 7) | (c & 0x7f);
    } while (c & 0x80 && at < end);
    return v;
  };
  let name = '';
  let beat = 0;
  let status = 0;
  const channels = new Map<number, Note[]>();
  const programs = new Map<number, number>();
  const held = new Map<number, Note[]>();

  while (at < end) {
    beat += varint() / division;
    if (b[at] & 0x80) status = b[at++];
    if (status === 0xff) {
      const type = b[at++];
      const n = varint();
      const d = b.subarray(at, at + n);
      if (type === 0x03 && !name) name = new TextDecoder().decode(d).replace(/\0/g, '').trim();
      if (type === 0x51 && n === 3) file.bpm ??= 6e7 / ((d[0] << 16) | (d[1] << 8) | d[2]);
      if (type === 0x58 && n >= 2 && file.beatsPerBar === undefined) {
        file.beatsPerBar = d[0];
        file.beatUnit = 2 ** d[1];
      }
      at += n;
    } else if (status === 0xf0 || status === 0xf7) {
      at += varint();
    } else {
      const kind = status & 0xf0;
      const channel = status & 0x0f;
      const pitch = b[at];
      const value = kind === 0xc0 || kind === 0xd0 ? 0 : b[at + 1];
      at += kind === 0xc0 || kind === 0xd0 ? 1 : 2;
      if (kind === 0xc0 && !programs.has(channel)) programs.set(channel, pitch);
      const key = channel * 128 + pitch;
      if (kind === 0x90 && value > 0) {
        const note = { pitch, start: beat, duration: 0, velocity: value / 127 };
        if (!channels.has(channel)) channels.set(channel, []);
        channels.get(channel)!.push(note);
        held.set(key, [...(held.get(key) ?? []), note]);
      } else if (kind === 0x80 || kind === 0x90) {
        const note = held.get(key)?.shift();
        if (note) note.duration = Math.max(beat - note.start, 1 / 64);
      }
    }
  }
  // Notes that were never released last until the end of the track.
  for (const note of [...held.values()].flat()) note.duration = Math.max(beat - note.start, 1 / 64);
  for (const [channel, notes] of channels) {
    const suffix = channels.size > 1 ? ` ${channel + 1}` : '';
    file.tracks.push({ name: name ? name + suffix : '', drums: channel === 9, program: programs.get(channel), notes });
  }
}
