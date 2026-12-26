import { invoke, type InvokeArgs, type InvokeOptions } from '@tauri-apps/api/core';
import type { SampleData } from '../model/types';
import { simplifyChannels, type AudioBackend, type InputDevice, type InputOptions, type Status, type Take } from './backend';

interface NativeStatus extends Status {
  seq: number;
  input: number[];
  inputSeconds: number;
  lost: boolean;
}

/** Talks to the engine running natively in the desktop app (`apps/desktop/src`). */
export class NativeBackend implements AudioBackend {
  onStatus: ((s: Status) => void) | null = null;
  onLost: (() => void) | null = null;
  onInput: ((peak: number, seconds: number) => void) | null = null;
  private seq = 0;
  /** Commands go out one at a time, because separate calls can overtake each other. */
  private queue: Promise<unknown> = Promise.resolve();

  private constructor(readonly rate: number, private delay: number) {}

  static async create() {
    const info = await invoke<{ rate: number; delay: number }>('audio_open');
    const backend = new NativeBackend(info.rate, info.delay);
    backend.poll();
    return backend;
  }

  private async poll() {
    try {
      const s = await invoke<NativeStatus>('audio_status');
      if (s.seq === this.seq) this.onStatus?.(s);
      if (s.lost) this.onLost?.();
      for (const peak of s.input) this.onInput?.(peak, s.inputSeconds);
    } catch (e) {
      console.error(e);
    }
    setTimeout(() => this.poll(), 25);
  }

  private call(command: string, args: InvokeArgs, options?: InvokeOptions) {
    this.queue = this.queue.then(() => invoke(command, args, options)).catch((e) => console.error(command, e));
  }

  async resume() {}

  async decode(file: ArrayBuffer): Promise<SampleData> {
    const audio = await new OfflineAudioContext(1, 1, this.rate).decodeAudioData(file);
    const count = Math.min(2, audio.numberOfChannels);
    return { rate: audio.sampleRate, channels: Array.from({ length: count }, (_, i) => audio.getChannelData(i)) };
  }

  addSample(id: number, { rate, channels }: SampleData) {
    const body = new Float32Array(channels.length * channels[0].length);
    channels.forEach((ch, i) => body.set(ch, i * ch.length));
    this.call('audio_add_sample', new Uint8Array(body.buffer), {
      headers: { id: String(id), rate: String(rate), channels: String(channels.length) },
    });
  }
  dropSample(id: number) {
    this.call('audio_drop_sample', { id });
  }
  setArrangement(data: Float64Array<ArrayBuffer>) {
    this.call('audio_set_arrangement', new Uint8Array(data.buffer));
  }
  play(beat: number, countIn: number) {
    this.call('audio_play', { beat, countIn, seq: ++this.seq });
  }
  stop() {
    this.call('audio_stop', { seq: ++this.seq });
  }
  seek(beat: number) {
    this.call('audio_seek', { beat, seq: ++this.seq });
  }
  setCycle(range: { start: number; end: number } | null) {
    this.call('audio_set_cycle', range ?? { start: 0, end: 0 });
  }
  setMetronome(on: boolean) {
    this.call('audio_set_metronome', { on });
  }
  noteOn(track: number, pitch: number, velocity: number) {
    this.call('audio_note_on', { track, pitch, velocity });
  }
  noteOff(track: number, pitch: number) {
    this.call('audio_note_off', { track, pitch });
  }
  outputDelay() {
    return this.delay;
  }

  async inputs(): Promise<InputDevice[]> {
    return (await invoke<[string, number][]>('audio_inputs')).map(([name, channels]) => ({ id: name, name, channels }));
  }
  async openInput({ device, channel, keep }: InputOptions) {
    await invoke('audio_open_input', { device, channel, keep });
  }
  setMonitor(gain: number, track: number) {
    this.call('audio_set_monitor', { gain, track });
  }
  async closeInput(): Promise<Take | null> {
    const bytes = await invoke<ArrayBuffer>('audio_close_input');
    if (bytes.byteLength <= 24) return null;
    const [rate, count, offset] = new Float64Array(bytes, 0, 3);
    const all = new Float32Array(bytes, 24);
    const frames = all.length / count;
    const channels = Array.from({ length: count }, (_, i) => all.slice(i * frames, (i + 1) * frames));
    return { sample: { rate, channels: simplifyChannels(channels) }, offset };
  }

  async render(data: Float64Array<ArrayBuffer>, _samples: unknown, startBeat: number, frames: number) {
    // The desktop side already holds every sample, once the queue has gone out.
    await this.queue;
    const bytes = await invoke<ArrayBuffer>('audio_render', new Uint8Array(data.buffer), {
      headers: { start: String(startBeat), frames: String(frames) },
    });
    return {
      rate: this.rate,
      channels: [new Float32Array(bytes, 0, frames), new Float32Array(bytes, frames * 4, frames)],
    };
  }
}
