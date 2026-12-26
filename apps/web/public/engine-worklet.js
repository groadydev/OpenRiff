// Runs the Rust engine on the browser's audio thread. Messages mirror the
// methods of `WebBackend` in src/audio/web.ts.

class EngineProcessor extends AudioWorkletProcessor {
  constructor({ processorOptions }) {
    super();
    const module = new WebAssembly.Module(processorOptions.wasm);
    this.wasm = new WebAssembly.Instance(module, {}).exports;
    this.host = this.wasm.or_new(sampleRate, 2048);
    this.seq = 0;
    this.blocks = 0;
    this.port.onmessage = ({ data }) => this[data.type](data);
  }

  sample({ id, rate, channels }) {
    const { wasm, host } = this;
    wasm.or_sample_begin(host, channels.length, channels[0].length, rate);
    channels.forEach((ch, i) => {
      const at = wasm.or_sample_channel(host, i);
      new Float32Array(wasm.memory.buffer, at, ch.length).set(ch);
    });
    wasm.or_sample_commit(host, id);
  }

  dropSample({ id }) {
    this.wasm.or_sample_remove(this.host, id);
  }

  arrangement({ data }) {
    const at = this.wasm.or_arrangement_begin(this.host, data.length);
    new Float64Array(this.wasm.memory.buffer, at, data.length).set(data);
    if (!this.wasm.or_arrangement_commit(this.host)) this.port.postMessage({ type: 'rejected' });
  }

  play({ beat, countIn, seq }) {
    this.seq = seq;
    this.wasm.or_play(this.host, beat, countIn);
    this.port.postMessage({ type: 'started', frame: currentFrame });
  }

  stop({ seq }) {
    this.seq = seq;
    this.wasm.or_stop(this.host);
  }

  seek({ beat, seq }) {
    this.seq = seq;
    this.wasm.or_seek(this.host, beat);
  }

  cycle({ start, end }) {
    this.wasm.or_set_cycle(this.host, start, end);
  }

  metronome({ on }) {
    this.wasm.or_set_metronome(this.host, on ? 1 : 0);
  }

  noteOn({ track, pitch, velocity }) {
    this.wasm.or_note_on(this.host, track, pitch, velocity);
  }

  noteOff({ track, pitch }) {
    this.wasm.or_note_off(this.host, track, pitch);
  }

  inputTrack({ track }) {
    this.wasm.or_set_input_track(this.host, track);
  }

  process([live], [[left, right]]) {
    const { wasm, host } = this;
    live.forEach((ch, i) => new Float32Array(wasm.memory.buffer, wasm.or_input(host, i), ch.length).set(ch));
    wasm.or_process(host, left.length, live.length ? 1 : 0);
    left.set(new Float32Array(wasm.memory.buffer, wasm.or_output(host, 0), left.length));
    right.set(new Float32Array(wasm.memory.buffer, wasm.or_output(host, 1), left.length));
    if (++this.blocks % 8 === 0) {
      const count = wasm.or_peaks_take(host);
      const peaks = new Float32Array(wasm.memory.buffer, wasm.or_peaks(host), count).slice();
      this.port.postMessage({ type: 'status', beat: wasm.or_position(host), seq: this.seq, peaks });
    }
    return true;
  }
}

/** Sends everything that comes in to the main thread, stamped with its time. */
class RecorderProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.open = true;
    this.port.onmessage = () => {
      this.open = false;
      this.port.postMessage({ done: true });
    };
  }

  process([input]) {
    if (this.open && input.length) {
      this.port.postMessage({ frame: currentFrame, channels: input.map((ch) => ch.slice()) });
    }
    return this.open;
  }
}

registerProcessor('openriff-engine', EngineProcessor);
registerProcessor('openriff-recorder', RecorderProcessor);
