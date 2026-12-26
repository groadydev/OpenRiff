import { fromPreset, PRESETS } from './effects';
import { isDrums } from './instruments';
import { endBeat, newId } from './regions';
import type { AudioRegion, Instrument, MidiRegion, Note, Project, Region, SampleData, Track, TrackKind } from './types';

export const TRACK_COLORS = ['#12bccb', '#ffb01f', '#f0651f', '#10c971', '#f5352f', '#9a4dff', '#1f93ff', '#ff4fa0'];

export const newProject = (): Project => ({
  format: 1, id: newId(), name: 'Untitled riff',
  bpm: 120, beatsPerBar: 4, beatUnit: 4, masterVolume: 1, tracks: [],
});

export const newInstrument = (id: string): Instrument => ({ id, tone: 0, attack: 0, release: 0, octave: 0 });

export function newTrack(kind: TrackKind, project: Project, name?: string, instrument = 'piano'): Track {
  const track = { kind, instrument: kind === 'midi' ? newInstrument(instrument) : undefined } as Track;
  const label = (t: Track) => (t.kind === 'audio' ? 'Audio' : isDrums(t) ? 'Drums' : 'Instrument');
  const same = project.tracks.filter((t) => label(t) === label(track)).length + 1;
  return {
    ...track, id: newId(), regions: [],
    name: name || `${label(track)} ${same}`,
    color: TRACK_COLORS[project.tracks.length % TRACK_COLORS.length],
    volume: 1, pan: 0, muted: false, soloed: false,
  };
}

/** An audio track that starts out sounding like an amp. */
export function newAmpTrack(source: 'guitar' | 'bass', project: Project): Track {
  const preset = PRESETS.find((p) => p.id === `clean-${source}`)!;
  const same = project.tracks.filter((t) => t.source === source).length + 1;
  const name = `${source === 'guitar' ? 'Guitar' : 'Bass'} ${same}`;
  return { ...newTrack('audio', project, name), source, effects: fromPreset(preset), preset: preset.id };
}

export const sampleSeconds = (s: SampleData) => s.channels[0].length / s.rate;

export function audioRegion(sampleId: string, seconds: number, name: string, start: number): AudioRegion {
  return {
    kind: 'audio', id: newId(), name, start, length: seconds,
    clipStart: 0, clipLength: seconds, phase: 0,
    sampleId, sourceLength: seconds, gain: 1, fadeIn: 0, fadeOut: 0,
  };
}

export function midiRegion(notes: Note[], length: number, name: string, start: number): MidiRegion {
  return {
    kind: 'midi', id: newId(), name, start, length,
    clipStart: 0, clipLength: length, phase: 0, notes,
  };
}

/** Length of a bar in beats (quarter notes). */
export const barBeats = (p: Project) => (p.beatsPerBar * 4) / p.beatUnit;

export const projectEnd = (p: Project) =>
  Math.max(0, ...p.tracks.flatMap((t) => t.regions.map((r) => endBeat(r, p.bpm))));

export const isAudible = (t: Track, p: Project) =>
  !t.muted && (t.soloed || !p.tracks.some((o) => o.soloed));

export const mapTrack = (p: Project, id: string, fn: (t: Track) => Track): Project => ({
  ...p, tracks: p.tracks.map((t) => (t.id === id ? fn(t) : t)),
});

/** Replaces each listed region with whatever `fn` returns for it. */
export const flatMapRegions = (
  p: Project, ids: ReadonlySet<string>, fn: (r: Region, t: Track) => Region[],
): Project => ({
  ...p,
  tracks: p.tracks.map((t) =>
    t.regions.some((r) => ids.has(r.id))
      ? { ...t, regions: t.regions.flatMap((r) => (ids.has(r.id) ? fn(r, t) : [r])) }
      : t,
  ),
});

export const sampleIds = (p: Project) =>
  new Set(p.tracks.flatMap((t) => t.regions.flatMap((r) => (r.kind === 'audio' ? [r.sampleId] : []))));
