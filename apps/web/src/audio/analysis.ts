/** Measures how a sound is heard: how loud it is and where its energy lies. */
export interface Analysis {
  /** Loudness in LUFS (ITU-R BS.1770), skipping silence. `-Infinity` if there's nothing to hear. */
  lufs: number;
  /** Highest point of the wave in dB, also between samples. */
  peak: number;
  /** Level in dB of the octaves around `OCTAVES`, while something is playing. */
  bands: number[];
}

export const OCTAVES = [31.25, 62.5, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];

type Filter = [b0: number, b1: number, b2: number, a1: number, a2: number];

/** The standard's two filters, which imitate the ear, for any sample rate. */
function earFilters(rate: number): Filter[] {
  const shelf = (): Filter => {
    const k = Math.tan((Math.PI * 1681.974450955533) / rate);
    const q = 0.7071752369554196;
    const high = 10 ** (3.999843853973347 / 20);
    const band = high ** 0.4996667741545416;
    const a0 = 1 + k / q + k * k;
    return [(high + (band * k) / q + k * k) / a0, (2 * (k * k - high)) / a0, (high - (band * k) / q + k * k) / a0, (2 * (k * k - 1)) / a0, (1 - k / q + k * k) / a0];
  };
  const pass = (): Filter => {
    const k = Math.tan((Math.PI * 38.13547087602444) / rate);
    const q = 0.5003270373238773;
    const a0 = 1 + k / q + k * k;
    return [1, -2, 1, (2 * (k * k - 1)) / a0, (1 - k / q + k * k) / a0];
  };
  return [shelf(), pass()];
}

const toLufs = (power: number) => -0.691 + 10 * Math.log10(power);
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

export function loudness(channels: Float32Array[], rate: number): number {
  const [s, h] = earFilters(rate);
  const hop = Math.round(rate / 10);
  const steps = Math.floor(channels[0].length / hop);
  const power = new Float64Array(steps);
  for (const ch of channels) {
    let a1 = 0, a2 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < steps; i++) {
      let sum = 0;
      for (let at = i * hop, end = at + hop; at < end; at++) {
        const x = ch[at];
        const y = s[0] * x + a1;
        a1 = s[1] * x - s[3] * y + a2;
        a2 = s[2] * x - s[4] * y;
        const z = y + b1;
        b1 = h[1] * y - h[3] * z + b2;
        b2 = h[2] * y - h[4] * z;
        sum += z * z;
      }
      power[i] += sum / hop;
    }
  }
  // Blocks of 0.4 s, starting every 0.1 s.
  const blocks: number[] = [];
  for (let i = 0; i + 4 <= steps; i++) blocks.push((power[i] + power[i + 1] + power[i + 2] + power[i + 3]) / 4);
  const loud = blocks.filter((p) => toLufs(p) > -70);
  if (!loud.length) return -Infinity;
  const gate = toLufs(mean(loud)) - 10;
  return toLufs(mean(loud.filter((p) => toLufs(p) > gate)));
}

const REACH = 12;
const BETWEEN = [0.25, 0.5, 0.75].map((offset) =>
  Array.from({ length: REACH * 2 }, (_, i) => {
    const x = i - (REACH - 1) - offset;
    return (Math.sin(Math.PI * x) / (Math.PI * x)) * (0.5 + 0.5 * Math.cos((Math.PI * x) / (REACH + 0.5)));
  }));

export function truePeak(channels: Float32Array[]): number {
  let most = 0;
  for (const ch of channels) for (const v of ch) most = Math.max(most, Math.abs(v));
  // Only the loudest spots can be higher in between.
  const near = most * 0.7;
  for (const ch of channels) {
    for (let i = REACH; i < ch.length - REACH; i++) {
      if (Math.abs(ch[i]) < near && Math.abs(ch[i + 1]) < near) continue;
      for (const taps of BETWEEN) {
        let v = 0;
        for (let k = 0; k < taps.length; k++) v += taps[k] * ch[i - REACH + 1 + k];
        most = Math.max(most, Math.abs(v));
      }
    }
  }
  return 20 * Math.log10(most);
}

const SIZE = 4096;

function fft(re: Float64Array, im: Float64Array) {
  for (let i = 1, j = 0; i < SIZE; i++) {
    let bit = SIZE >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let size = 2; size <= SIZE; size *= 2) {
    const half = size / 2;
    for (let k = 0; k < half; k++) {
      const c = Math.cos((-2 * Math.PI * k) / size), s = Math.sin((-2 * Math.PI * k) / size);
      for (let i = k; i < SIZE; i += size) {
        const j = i + half;
        const x = re[j] * c - im[j] * s, y = re[j] * s + im[j] * c;
        re[j] = re[i] - x;
        im[j] = im[i] - y;
        re[i] += x;
        im[i] += y;
      }
    }
  }
}

export function octaveLevels(channels: Float32Array[], rate: number): number[] {
  const frames = channels[0].length;
  // Up to 400 looks, spread over the whole sound.
  const hop = Math.max(SIZE / 2, Math.floor((frames - SIZE) / 400));
  const looks: { total: number; bands: number[] }[] = [];
  const re = new Float64Array(SIZE), im = new Float64Array(SIZE);
  const right = channels[1] ?? channels[0];
  for (let at = 0; at + SIZE <= frames; at += hop) {
    for (let i = 0; i < SIZE; i++) {
      const window = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE);
      // Left and right as one complex signal, so nothing cancels out.
      re[i] = channels[0][at + i] * window;
      im[i] = right[at + i] * window;
    }
    fft(re, im);
    const bands = OCTAVES.map(() => 0);
    for (let i = 1; i < SIZE / 2; i++) {
      const band = Math.round(Math.log2((i * rate) / SIZE / OCTAVES[0]));
      if (band >= 0 && band < bands.length) bands[band] += re[i] ** 2 + im[i] ** 2 + re[SIZE - i] ** 2 + im[SIZE - i] ** 2;
    }
    looks.push({ total: bands.reduce((a, b) => a + b, 0), bands });
  }
  // Quiet moments say little about the sound.
  const floor = Math.max(...looks.map((l) => l.total)) * 1e-4;
  const heard = looks.filter((l) => l.total > floor);
  return OCTAVES.map((_, b) => 10 * Math.log10(heard.reduce((sum, l) => sum + l.bands[b], 0) / Math.max(1, heard.length) / (SIZE * SIZE * 0.375) + 1e-12));
}

export const analyze = (channels: Float32Array[], rate: number): Analysis => ({
  lufs: loudness(channels, rate), peak: truePeak(channels), bands: octaveLevels(channels, rate),
});
