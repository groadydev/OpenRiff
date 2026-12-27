/** Positions and MIDI lengths are in beats (quarter notes); audio lengths are in seconds. */

interface RegionBase {
  id: string;
  name: string;
  /** Position on the timeline, in beats. */
  start: number;
  /** How long the region plays. Seconds for audio, beats for MIDI, like the fields below. */
  length: number;
  /** The part of the source that plays. It repeats when `length` is longer. */
  clipStart: number;
  clipLength: number;
  /** How far into the clip playback begins. Only non-zero for looped regions. */
  phase: number;
}

export interface AudioRegion extends RegionBase {
  kind: 'audio';
  sampleId: string;
  /** Length of the whole recording or file, which limits trimming. */
  sourceLength: number;
  gain: number;
  fadeIn: number;
  fadeOut: number;
}

export interface Note {
  pitch: number;
  start: number;
  duration: number;
  /** 0 to 1. */
  velocity: number;
}

export interface MidiRegion extends RegionBase {
  kind: 'midi';
  notes: Note[];
}

export type Region = AudioRegion | MidiRegion;
export type TrackKind = Region['kind'];

export interface PadSettings {
  /** Linear gain. */
  level: number;
  /** Semitones. */
  tune: number;
  /** -1 (shorter) to 1 (longer). */
  decay: number;
}

/** What a MIDI track plays. The knobs go from -1 to 1, and 0 is the instrument's own sound. */
export interface Instrument {
  /** One of `INSTRUMENTS`. */
  id: string;
  tone: number;
  attack: number;
  release: number;
  octave: number;
  /** Changed drums in a kit, by their place in `PADS`. */
  pads?: Record<number, PadSettings>;
}

export type EffectType = 'eq' | 'compressor' | 'gate' | 'reverb' | 'delay' | 'chorus' | 'distortion' | 'amp' | 'de-esser';

export interface Effect {
  id: string;
  type: EffectType;
  on: boolean;
  /** Settings by name, as listed in `effects.ts`. */
  params: Record<string, number>;
  /** Added by automatic mixing, which also replaces it. */
  auto?: boolean;
}

/** What a track does in the song. */
export type Role = 'vocal' | 'drums' | 'bass' | 'guitar' | 'keys' | 'lead' | 'pad' | 'music';

/** The final touch on the whole mix. */
export interface Master {
  id: string;
  on: boolean;
  /** One of `MASTER_STYLES`. */
  style: string;
  /** Decibels, except glue and warmth (0 to 1) and width (0 to 2). */
  params: Record<'trim' | 'low' | 'body' | 'high' | 'glue' | 'warmth' | 'width' | 'loudness' | 'ceiling', number>;
  /** How it came out, until something is changed: loudness in LUFS and peak in dB. */
  result?: { lufs: number; peak: number };
}

export interface Track {
  id: string;
  name: string;
  kind: TrackKind;
  color: string;
  /** Linear gain; 1 is 0 dB. */
  volume: number;
  /** -1 (left) to 1 (right). */
  pan: number;
  muted: boolean;
  soloed: boolean;
  /** Only on MIDI tracks. */
  instrument?: Instrument;
  /** What an audio track is meant for, if not voice. */
  source?: 'guitar' | 'bass';
  /** Set by the user, or by listening to an audio track. */
  role?: Role;
  /** In the order the sound passes through them. */
  effects?: Effect[];
  /** Skips all effects, keeping their own switches. */
  effectsOff?: boolean;
  /** Id of the preset the effects came from. */
  preset?: string;
  /** All regions have the same kind as the track. */
  regions: Region[];
}

export interface Project {
  format: 1;
  id: string;
  name: string;
  bpm: number;
  /** Time signature, e.g. 6/8 is 6 and 8. */
  beatsPerBar: number;
  beatUnit: number;
  masterVolume: number;
  master?: Master;
  /** Musical key, e.g. "G min". */
  key?: string;
  /** Lyrics and notes. */
  notes?: string;
  tracks: Track[];
}

/** Decoded audio, one array per channel. */
export interface SampleData {
  rate: number;
  channels: Float32Array[];
}
