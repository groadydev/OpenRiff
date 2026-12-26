import type { SampleData } from '../model/types';

export type WavFormat = 16 | 24 | 'float';

export function encodeWav({ rate, channels }: SampleData, format: WavFormat): Uint8Array<ArrayBuffer> {
  const bytes = format === 'float' ? 4 : format / 8;
  const frames = channels[0].length;
  const block = bytes * channels.length;
  const size = frames * block;
  const out = new Uint8Array(44 + size + (size & 1));
  const v = new DataView(out.buffer);
  const tag = (at: number, s: string) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  tag(0, 'RIFF');
  v.setUint32(4, out.length - 8, true);
  tag(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, format === 'float' ? 3 : 1, true);
  v.setUint16(22, channels.length, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * block, true);
  v.setUint16(32, block, true);
  v.setUint16(34, bytes * 8, true);
  tag(36, 'data');
  v.setUint32(40, size, true);
  let at = 44;
  for (let i = 0; i < frames; i++) {
    for (const ch of channels) {
      if (format === 'float') {
        v.setFloat32(at, ch[i], true);
      } else if (format === 16) {
        // Dither hides the rounding error of 16-bit audio.
        const s = ch[i] * 32767 + (ch[i] === 0 ? 0 : Math.random() - Math.random());
        v.setInt16(at, Math.max(-32768, Math.min(32767, Math.round(s))), true);
      } else {
        const s = Math.max(-8388608, Math.min(8388607, Math.round(ch[i] * 8388607)));
        v.setUint16(at, s & 0xffff, true);
        v.setInt8(at + 2, s >> 16);
      }
      at += bytes;
    }
  }
  return out;
}

/** Reads back the 32-bit float files written by `encodeWav`. */
export function decodeFloatWav(data: Uint8Array): SampleData {
  const v = new DataView(data.buffer, data.byteOffset, data.byteLength);
  if (data.length < 44 || v.getUint16(20, true) !== 3) throw new Error('Unexpected audio format in project file.');
  const count = v.getUint16(22, true);
  const frames = Math.floor(v.getUint32(40, true) / (4 * count));
  const channels = Array.from({ length: count }, () => new Float32Array(frames));
  for (let i = 0, at = 44; i < frames; i++) {
    for (const ch of channels) {
      ch[i] = v.getFloat32(at, true);
      at += 4;
    }
  }
  return { rate: v.getUint32(24, true), channels };
}
