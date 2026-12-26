import { playedNotes } from '../model/regions';
import type { AudioRegion, MidiRegion, SampleData } from '../model/types';

const BUCKET = 256;
const cache = new WeakMap<SampleData, Float32Array>();

/** Lowest and highest value of every 256 frames, across channels. */
function overview(s: SampleData): Float32Array {
  let out = cache.get(s);
  if (out) return out;
  const frames = s.channels[0].length;
  out = new Float32Array(Math.ceil(frames / BUCKET) * 2);
  for (const ch of s.channels) {
    for (let b = 0; b * BUCKET < frames; b++) {
      let lo = out[b * 2];
      let hi = out[b * 2 + 1];
      const end = Math.min(frames, (b + 1) * BUCKET);
      for (let i = b * BUCKET; i < end; i++) {
        if (ch[i] < lo) lo = ch[i];
        if (ch[i] > hi) hi = ch[i];
      }
      out[b * 2] = lo;
      out[b * 2 + 1] = hi;
    }
  }
  cache.set(s, out);
  return out;
}

/**
 * Draws the part of a region between `from` and `from + width` pixels.
 * `scale` is pixels per second for audio and pixels per beat for MIDI.
 */
export function drawAudio(g: CanvasRenderingContext2D, r: AudioRegion, s: SampleData, scale: number, from: number, width: number, height: number) {
  const peaks = overview(s);
  const mid = height / 2;
  const framesPerPx = s.rate / scale;
  const detailed = framesPerPx < BUCKET;
  g.beginPath();
  for (let x = 0; x < width; x++) {
    const t = (from + x) / scale;
    if (t >= r.length) break;
    const frame = (r.clipStart + ((r.phase + t) % r.clipLength)) * s.rate;
    let lo = 0;
    let hi = 0;
    if (detailed) {
      for (let i = Math.floor(frame); i <= frame + framesPerPx; i++) {
        const v = s.channels[0][i] ?? 0;
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
      }
    } else {
      const end = Math.min(peaks.length / 2 - 1, (frame + framesPerPx) / BUCKET);
      for (let b = Math.floor(frame / BUCKET); b <= end; b++) {
        lo = Math.min(lo, peaks[b * 2]);
        hi = Math.max(hi, peaks[b * 2 + 1]);
      }
    }
    let gain = r.gain;
    if (t < r.fadeIn) gain *= t / r.fadeIn;
    if (r.length - t < r.fadeOut) gain *= (r.length - t) / r.fadeOut;
    const top = Math.min(1, hi * gain) * (mid - 1);
    const bottom = Math.min(1, -lo * gain) * (mid - 1);
    g.rect(x, mid - top - 0.5, 1, top + bottom + 1);
  }
  g.fill();
}

export function drawNotes(g: CanvasRenderingContext2D, r: MidiRegion, scale: number, from: number, width: number, height: number) {
  if (!r.notes.length) return;
  let low = 127;
  let high = 0;
  for (const n of r.notes) {
    low = Math.min(low, n.pitch);
    high = Math.max(high, n.pitch);
  }
  // At least an octave, so a single note isn't a giant block.
  const pad = Math.max(0, 12 - (high - low)) / 2;
  const step = height / (high - low + 1 + pad * 2);
  for (const n of playedNotes(r)) {
    const x = n.start * scale - from;
    const w = Math.max(2, n.duration * scale - 1);
    if (x + w < 0 || x > width) continue;
    g.fillRect(x, (high + pad - n.pitch) * step, w, Math.max(2, step - 1));
  }
}
