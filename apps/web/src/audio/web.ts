import type { SampleData } from '../model/types';
import { simplifyChannels, type AudioBackend, type InputDevice, type InputOptions, type Status, type Take } from './backend';
import type { RenderJob } from './render.worker';

interface Capture {
  stream: MediaStream;
  source: MediaStreamAudioSourceNode;
  node: AudioWorkletNode;
  monitor: GainNode;
  chunks: Float32Array[][];
  firstFrame: number;
  inputDelay: number;
}

/** Tells iPhones what the sound is for. Otherwise the mute switch silences the song. */
function soundType(type: 'playback' | 'play-and-record') {
  const session = (navigator as { audioSession?: { type: string } }).audioSession;
  if (session) session.type = type;
}

/** Runs the engine as WebAssembly in an AudioWorklet. */
export class WebBackend implements AudioBackend {
  onStatus: ((s: Status) => void) | null = null;
  onLost: (() => void) | null = null;
  onInput: ((peak: number, seconds: number) => void) | null = null;
  private seq = 0;
  private startFrame = 0;
  private capture: Capture | null = null;
  private monitorGain = 0;

  private constructor(
    private ctx: AudioContext,
    private engine: AudioWorkletNode,
    private wasm: ArrayBuffer,
  ) {
    engine.onprocessorerror = () => this.onLost?.();
    engine.port.onmessage = ({ data }) => {
      if (data.type === 'started') this.startFrame = data.frame;
      else if (data.type === 'rejected') console.error('The engine rejected the project.');
      else if (data.seq === this.seq) this.onStatus?.(data);
    };
  }

  static async create() {
    if (!window.AudioWorkletNode) {
      throw new Error('This browser is missing audio features OpenRiff needs, or the page is not on https or localhost.');
    }
    soundType('playback');
    const ctx = new AudioContext({ latencyHint: 'interactive' });
    const [response] = await Promise.all([fetch('./engine.wasm'), ctx.audioWorklet.addModule('./engine-worklet.js')]);
    if (!response.ok) throw new Error("Couldn't load the audio engine.");
    const wasm = await response.arrayBuffer();
    const engine = new AudioWorkletNode(ctx, 'openriff-engine', {
      // The input carries the microphone while monitoring. A mono one plays on both sides.
      channelCount: 2,
      channelCountMode: 'explicit',
      outputChannelCount: [2],
      processorOptions: { wasm },
    });
    engine.connect(ctx.destination);
    return new WebBackend(ctx, engine, wasm);
  }

  get rate() {
    return this.ctx.sampleRate;
  }

  private send(type: string, data: object = {}, transfer: Transferable[] = []) {
    this.engine.port.postMessage({ type, ...data }, transfer);
  }

  async resume() {
    if (this.ctx.state !== 'running') await this.ctx.resume();
  }

  async decode(file: ArrayBuffer): Promise<SampleData> {
    const audio = await this.ctx.decodeAudioData(file);
    const count = Math.min(2, audio.numberOfChannels);
    return { rate: audio.sampleRate, channels: Array.from({ length: count }, (_, i) => audio.getChannelData(i)) };
  }

  addSample(id: number, { rate, channels }: SampleData) {
    this.send('sample', { id, rate, channels });
  }
  dropSample(id: number) {
    this.send('dropSample', { id });
  }
  setArrangement(data: Float64Array<ArrayBuffer>) {
    this.send('arrangement', { data }, [data.buffer]);
  }
  play(beat: number, countIn: number) {
    this.send('play', { beat, countIn, seq: ++this.seq });
  }
  stop() {
    this.send('stop', { seq: ++this.seq });
  }
  seek(beat: number) {
    this.send('seek', { beat, seq: ++this.seq });
  }
  setCycle(range: { start: number; end: number } | null) {
    this.send('cycle', range ?? { start: 0, end: 0 });
  }
  setMetronome(on: boolean) {
    this.send('metronome', { on });
  }
  noteOn(track: number, pitch: number, velocity: number) {
    this.send('noteOn', { track, pitch, velocity });
  }
  noteOff(track: number, pitch: number) {
    this.send('noteOff', { track, pitch });
  }

  outputDelay() {
    return this.ctx.baseLatency + (this.ctx.outputLatency || 0);
  }

  async inputs(): Promise<InputDevice[]> {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices
      .filter((d) => d.kind === 'audioinput' && d.deviceId && d.deviceId !== 'default')
      .map((d, i) => {
        const most = (d as Partial<InputDeviceInfo>).getCapabilities?.().channelCount?.max ?? 2;
        // Browsers pass on two channels at most.
        return { id: d.deviceId, name: d.label || `Input ${i + 1}`, channels: Math.min(2, most) };
      });
  }

  async openInput({ device, channel, keep }: InputOptions) {
    soundType('play-and-record');
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        deviceId: device ? { exact: device } : undefined,
        // These are meant for calls and ruin music.
        echoCancellation: false, noiseSuppression: false, autoGainControl: false,
        channelCount: { ideal: 2 },
      },
    });
    const settings = stream.getAudioTracks()[0].getSettings() as MediaTrackSettings & { latency?: number };
    const source = this.ctx.createMediaStreamSource(stream);
    const node = new AudioWorkletNode(this.ctx, 'openriff-recorder', { numberOfOutputs: 0 });
    const monitor = new GainNode(this.ctx, { gain: this.monitorGain });
    monitor.connect(this.engine);
    if (channel) {
      const splitter = new ChannelSplitterNode(this.ctx, { numberOfOutputs: 2 });
      source.connect(splitter).connect(monitor, Math.min(channel, settings.channelCount ?? 2) - 1);
    } else source.connect(monitor);
    const capture: Capture = {
      stream, source, node, monitor, chunks: [], firstFrame: 0, inputDelay: settings.latency ?? 0.01,
    };
    const ready = new Promise<void>((resolve) => {
      node.port.onmessage = ({ data }) => {
        if (data.done) return;
        const all: Float32Array[] = data.channels;
        const channels = channel ? [all[Math.min(channel, all.length) - 1]] : all;
        if (!capture.chunks.length) {
          capture.firstFrame = data.frame;
          resolve();
        }
        if (keep) capture.chunks.push(channels);
        else capture.chunks = [channels];
        let peak = 0;
        for (const ch of channels) for (const v of ch) peak = Math.max(peak, Math.abs(v));
        this.onInput?.(peak, channels[0].length / this.rate);
      };
    });
    source.connect(node);
    this.capture = capture;
    // Waiting for real audio keeps the start of the take from being lost.
    await Promise.race([ready, new Promise((r) => setTimeout(r, 1500))]);
  }

  setMonitor(gain: number, track: number) {
    this.send('inputTrack', { track });
    this.monitorGain = gain;
    // Gliding there avoids a click.
    this.capture?.monitor.gain.setTargetAtTime(gain, this.ctx.currentTime, 0.01);
  }

  async closeInput(): Promise<Take | null> {
    const c = this.capture;
    if (!c) return null;
    this.capture = null;
    await new Promise<void>((resolve) => {
      c.node.port.addEventListener('message', ({ data }) => data.done && resolve());
      c.node.port.postMessage('stop');
      setTimeout(resolve, 500);
    });
    c.source.disconnect();
    c.monitor.disconnect();
    c.stream.getTracks().forEach((t) => t.stop());
    soundType('playback');
    if (!c.chunks.length) return null;

    const count = Math.min(2, Math.max(...c.chunks.map((k) => k.length)));
    const frames = c.chunks.reduce((n, k) => n + k[0].length, 0);
    const channels = Array.from({ length: count }, () => new Float32Array(frames));
    let at = 0;
    for (const chunk of c.chunks) {
      channels.forEach((ch, i) => ch.set(chunk[i] ?? chunk[0], at));
      at += chunk[0].length;
    }
    const offset = (c.firstFrame - this.startFrame) / this.rate - this.outputDelay() - c.inputDelay;
    return { sample: { rate: this.rate, channels: simplifyChannels(channels) }, offset };
  }

  render(data: Float64Array<ArrayBuffer>, samples: Map<number, SampleData>, startBeat: number, frames: number) {
    const worker = new Worker(new URL('./render.worker.ts', import.meta.url), { type: 'module' });
    const job: RenderJob = { wasm: this.wasm, rate: this.rate, data, samples, startBeat, frames };
    return new Promise<SampleData>((resolve, reject) => {
      worker.onmessage = ({ data }) => resolve(data);
      worker.onerror = (e) => reject(new Error(e.message || 'Rendering failed.'));
      worker.postMessage(job);
    }).finally(() => worker.terminate());
  }
}
