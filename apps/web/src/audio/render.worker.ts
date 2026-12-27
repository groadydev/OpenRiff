import type { SampleData } from '../model/types';

/** Renders with its own copy of the engine, so the interface stays responsive. */
export interface RenderJob {
  wasm: ArrayBuffer;
  rate: number;
  data: Float64Array<ArrayBuffer>;
  samples: Map<number, SampleData>;
  startBeat: number;
  frames: number;
}

const BLOCK = 4096;

self.onmessage = async ({ data: job }: MessageEvent<RenderJob>) => {
  const { instance } = await WebAssembly.instantiate(job.wasm, {});
  const wasm = instance.exports as Record<string, (...args: number[]) => number>;
  const memory = instance.exports.memory as WebAssembly.Memory;
  const host = wasm.or_new(job.rate, BLOCK);
  for (const [id, s] of job.samples) {
    wasm.or_sample_begin(host, s.channels.length, s.channels[0].length, s.rate);
    s.channels.forEach((ch, i) => {
      const at = wasm.or_sample_channel(host, i);
      new Float32Array(memory.buffer, at, ch.length).set(ch);
    });
    wasm.or_sample_commit(host, id);
  }
  const at = wasm.or_arrangement_begin(host, job.data.length);
  new Float64Array(memory.buffer, at, job.data.length).set(job.data);
  if (!wasm.or_arrangement_commit(host)) throw new Error('The engine rejected the project.');
  wasm.or_play(host, job.startBeat, 0);

  // What the master holds back at the start belongs to no part of the song.
  for (let left = wasm.or_delay(host); left > 0; left -= BLOCK) wasm.or_process(host, Math.min(BLOCK, left), 0);

  const channels = [new Float32Array(job.frames), new Float32Array(job.frames)];
  for (let done = 0; done < job.frames; done += BLOCK) {
    const n = Math.min(BLOCK, job.frames - done);
    wasm.or_process(host, n, 0);
    channels.forEach((ch, i) =>
      ch.set(new Float32Array(memory.buffer, wasm.or_output(host, i), n), done));
  }
  const result: SampleData = { rate: job.rate, channels };
  self.postMessage(result, { transfer: channels.map((c) => c.buffer) });
};
