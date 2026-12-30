import { zipSync } from 'fflate';
import { useSyncExternalStore } from 'react';
import { createBackend, isDesktop, type AudioBackend, type InputDevice, type Status } from './audio/backend';
import { encodeProject, numericId } from './audio/encode';
import type { Analysis } from './audio/analysis';
import * as db from './files/db';
import { parseMidi } from './files/midi';
import { fromProgram, instrumentInfo } from './model/instruments';
import { fromClick, soundKey, soundsUsed, soundUrl } from './model/sounds';
import { packProject, unpackProject } from './files/projectFile';
import { saveFile } from './files/save';
import { encodeWav, type WavFormat } from './files/wav';
import { effectsTail, withReverb, type Preset } from './model/effects';
import { adjustLoudness, fitMaster, MASTER_DELAY, masterStyle, type MasterParams } from './model/master';
import { heardRole, knownRole, mixEffects, mixPans, mixVolumes, ownEffects } from './model/mixing';
import {
  audioRegion, barBeats, flatMapRegions, isAudible, mapTrack, midiRegion, newAmpTrack, newProject, newTrack,
  projectEnd, sampleIds, sampleSeconds,
} from './model/project';
import { carve, endBeat, mergeMidi, newId, slice } from './model/regions';
import type { Effect, Instrument, Master, MidiRegion, Note, Project, Region, SampleData, Track, TrackKind } from './model/types';

export interface Recording {
  trackId: string;
  kind: TrackKind;
  start: number;
}

export interface State {
  /** Whether the list of songs is showing instead of the open song. */
  home: boolean;
  project: Project;
  selection: ReadonlySet<string>;
  trackId: string | null;
  playing: boolean;
  recording: Recording | null;
  metronome: boolean;
  countIn: boolean;
  cycle: { on: boolean; start: number; end: number };
  pxPerBeat: number;
  /** Grid size in beats; 0 is off, 'bar' follows the time signature. */
  snap: number | 'bar';
  /** The panel below the timeline. */
  panel: 'instrument' | 'editor' | 'effects' | null;
  /** The panel to the right of it. */
  side: 'assistant' | 'finish' | 'notes' | 'shortcuts' | null;
  /** Tracks shown as a thin row. */
  collapsed: ReadonlySet<string>;
  canUndo: boolean;
  canRedo: boolean;
  unsaved: boolean;
  savedAt: number | null;
  /** What a long-running job is doing. */
  busy: string | null;
  toast: { text: string; error: boolean } | null;
  ready: boolean;
  /** Notes being held down right now. */
  held: ReadonlySet<number>;
  /** Names of the connected MIDI keyboards. */
  midiDevice: string;
  /** Recording inputs. Browsers list them once microphone access is allowed. */
  inputs: InputDevice[];
  /** Whether the input is being tried out. */
  testing: boolean;
  /** Whether the last test is playing back. */
  hearing: boolean;
  /** Whether the input is heard live. */
  monitoring: boolean;
  /** Whether the sound from before the last automatic mix or master is playing, to compare. */
  comparing: boolean;
  canCompare: boolean;
  /** Instruments whose recordings are still loading. */
  loading: ReadonlySet<string>;
}

export interface Settings {
  inputId: string;
  /** Counted from 1; 0 is the first two in stereo. */
  inputChannel: number;
  /** Input volume in decibels, applied to recordings. */
  inputDb: number;
  /** Extra shift for recordings, in milliseconds. */
  latencyMs: number;
  /** The user's own effect presets. */
  presets: Preset[];
}

export type NewTrackType = 'audio' | 'guitar' | 'bass' | 'instrument' | 'drums';

const HISTORY = 100;
const SETTINGS_KEY = 'openriff.settings';
const LAST_KEY = 'openriff.last';

class Studio {
  state: State = {
    home: true,
    project: newProject(), selection: new Set(), trackId: null,
    playing: false, recording: null, metronome: false, countIn: true,
    cycle: { on: false, start: 0, end: 8 }, pxPerBeat: 32, snap: 1, panel: 'editor', side: null, collapsed: new Set(),
    canUndo: false, canRedo: false, unsaved: false, savedAt: null, busy: null, toast: null, ready: false, held: new Set(), midiDevice: '',
    inputs: [], testing: false, hearing: false, monitoring: false, loading: new Set(), comparing: false, canCompare: false,
  };
  settings: Settings = { inputId: '', inputChannel: 1, inputDb: 0, latencyMs: 0, presets: [], ...JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') };
  backend: AudioBackend | null = null;
  readonly samples = new Map<string, SampleData>();
  /** Peaks of the take being recorded, for drawing it live. */
  live: { peaks: number[]; seconds: number } = { peaks: [], seconds: 0 };
  liveNotes: Note[] = [];

  private listeners = new Set<() => void>();
  private undoStack: Project[] = [];
  private redoStack: Project[] = [];
  private lastKey = '';
  private lastEdit = 0;
  /** Whether several changes are being joined into one. */
  private joining = false;
  private gesture: Project | null = null;
  private clipboard: { track: number; region: Region }[] = [];
  private status: Status & { at: number } = { beat: 0, peaks: [], at: 0 };
  private held = new Map<number, { beat: number; velocity: number }>();
  private startedBeforeEnd = false;
  /** Where playback began. */
  private playedFrom = 0;
  /** Recordings the engine has, or that are on their way to it. */
  private sounds = new Map<string, Promise<void>>();
  /** The project before the last automatic mix or master. */
  private unfinished: Project | null = null;
  /** The latest mix that was mastered. */
  private lastMix: { tracks: Track[]; bpm: number; audio: SampleData; mix: Analysis } | null = null;
  private saveTimer = 0;
  private toastTimer = 0;
  private syncQueued = false;

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  set(patch: Partial<State>) {
    const before = this.state;
    this.state = { ...before, ...patch };
    if (this.state.monitoring && (before.trackId !== this.state.trackId || before.recording !== this.state.recording)) this.syncMonitor();
    this.listeners.forEach((fn) => fn());
  }

  async init() {
    const { backend, problem } = await createBackend();
    this.backend = backend;
    backend.onStatus = (s) => this.onStatus(s);
    backend.onInput = (peak, seconds) => this.onInput(peak, seconds);
    navigator.mediaDevices?.addEventListener('devicechange', () => void this.listInputs());
    void this.listInputs();
    backend.onLost = () => this.toast('The sound device stopped working. Check it, then restart OpenRiff. Your project is saved.', true);
    const last = localStorage.getItem(LAST_KEY);
    const saved = (await db.listProjects()).find((p) => p.id === last);
    if (saved) await this.load(saved.project, await db.loadSamples(saved.project), saved.saved);
    this.sync();
    this.set({ ready: true });
    if (problem) this.toast(problem, true);
    db.cleanUp().catch(console.error);
  }

  toast(text: string, error = false) {
    clearTimeout(this.toastTimer);
    this.set({ toast: { text, error } });
    this.toastTimer = window.setTimeout(() => this.set({ toast: null }), error ? 8000 : 4000);
  }

  /** Runs a job, showing what it does and reporting any failure. */
  private async job<T>(busy: string, fn: () => Promise<T>): Promise<T | undefined> {
    this.set({ busy });
    try {
      return await fn();
    } catch (e) {
      console.error(e);
      this.toast(e instanceof Error ? e.message : String(e), true);
    } finally {
      this.set({ busy: null });
    }
  }

  saveSettings(patch: Partial<Settings>) {
    this.settings = { ...this.settings, ...patch };
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings));
    this.set({});
    void this.syncInput();
  }

  // --- Editing -------------------------------------------------------------

  /** Applies an undoable change. Quick changes with the same `key` undo together. */
  edit(fn: (p: Project) => Project, key = '') {
    const before = this.state.project;
    const after = fn(before);
    if (after === before) return;
    const now = performance.now();
    if (!key || key !== this.lastKey || now - this.lastEdit > 1000) this.remember(before);
    this.lastKey = key;
    this.lastEdit = now;
    this.setProject(after);
  }

  private remember(p: Project) {
    this.undoStack.push(p);
    if (this.undoStack.length > HISTORY && !this.joining) this.undoStack.shift();
    this.redoStack = [];
  }

  /** Until the returned function is called, changes add up to a single one to undo. */
  joinEdits(): () => void {
    const before = this.state.project;
    this.joining = true;
    this.lastKey = '';
    return () => {
      this.joining = false;
      this.lastKey = '';
      const at = this.undoStack.lastIndexOf(before);
      if (at >= 0) this.undoStack.length = at + 1;
      this.undoStack.splice(0, this.undoStack.length - HISTORY);
      this.set({ canUndo: this.undoStack.length > 0 });
    };
  }

  private setProject(project: Project) {
    const ids = new Set(project.tracks.flatMap((t) => t.regions.map((r) => r.id)));
    const { selection, trackId } = this.state;
    this.set({
      project,
      selection: [...selection].every((id) => ids.has(id)) ? selection : new Set([...selection].filter((id) => ids.has(id))),
      trackId: project.tracks.some((t) => t.id === trackId) ? trackId : null,
      canUndo: this.undoStack.length > 0,
      canRedo: this.redoStack.length > 0,
      unsaved: true,
      comparing: false,
    });
    this.sync();
    clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => this.save(), 600);
  }

  /** A drag previews many changes but undoes as one. `preview` gets the project from before the drag. */
  beginGesture() {
    this.gesture = this.state.project;
  }
  preview(fn: (p: Project) => Project) {
    if (this.gesture) this.setProject(fn(this.gesture));
  }
  endGesture() {
    const before = this.gesture;
    this.gesture = null;
    if (before && before !== this.state.project) {
      this.remember(before);
      this.lastKey = '';
      this.set({ canUndo: true, canRedo: false });
    }
  }

  undo() {
    if (this.state.recording) return;
    const p = this.undoStack.pop();
    if (!p) return;
    this.redoStack.push(this.state.project);
    this.lastKey = '';
    this.setProject(p);
  }
  redo() {
    if (this.state.recording) return;
    const p = this.redoStack.pop();
    if (!p) return;
    this.undoStack.push(this.state.project);
    this.lastKey = '';
    this.setProject(p);
  }

  /** Sends the project to the engine, at most once per frame. */
  private sync() {
    if (this.syncQueued) return;
    this.syncQueued = true;
    queueMicrotask(() => {
      this.syncQueued = false;
      const { recording, comparing } = this.state;
      const project = comparing ? this.before() : this.state.project;
      // Whatever is being recorded over stays silent.
      const p = recording
        ? mapTrack(project, recording.trackId, (t) => ({ ...t, regions: carve(t.regions, recording.start, Infinity, project.bpm) }))
        : project;
      this.loadSounds(p);
      this.backend?.setArrangement(encodeProject(p));
    });
  }

  /** Gives the engine the recordings its instruments need, and takes back the ones that are no longer used. */
  private loadSounds(p: Project) {
    const { backend } = this;
    if (!backend) return;
    const used = soundsUsed(p);
    for (const id of this.sounds.keys()) {
      if (used.has(id)) continue;
      this.sounds.delete(id);
      backend.dropSample(numericId(soundKey(id)));
    }
    for (const id of used) {
      if (this.sounds.has(id)) continue;
      const load = this.readSound(id).then((sample) => {
        // It may have been swapped for another instrument in the meantime.
        if (this.sounds.get(id) !== load) return;
        backend.addSample(numericId(soundKey(id)), sample);
        this.sync();
      });
      this.sounds.set(id, load);
      this.set({ loading: new Set([...this.state.loading, id]) });
      load.catch((e) => {
        console.error(e);
        if (this.sounds.get(id) === load) this.sounds.delete(id);
        this.toast(`Couldn't load the ${instrumentInfo({ id } as Instrument).name.toLowerCase()} sounds. Check your connection and choose the instrument again.`, true);
      }).finally(() => this.set({ loading: new Set([...this.state.loading].filter((x) => x !== id || (this.sounds.get(id) ?? load) !== load)) }));
    }
  }

  /** Sounds kept while mixing, which needs the same ones many times. */
  private kept: Map<string, Promise<SampleData>> | null = null;

  private keptSound(id: string) {
    const sound = this.kept?.get(id) ?? this.readSound(id);
    this.kept?.set(id, sound);
    return sound;
  }

  private async readSound(id: string): Promise<SampleData> {
    const response = await fetch(soundUrl(id));
    if (!response.ok) throw new Error(`${response.status} for ${id}`);
    return fromClick(await this.backend!.decode(await response.arrayBuffer()));
  }

  addTrack(type: NewTrackType) {
    const kind = type === 'instrument' || type === 'drums' ? 'midi' : 'audio';
    const track = type === 'guitar' || type === 'bass'
      ? newAmpTrack(type, this.state.project)
      : newTrack(kind, this.state.project, undefined, type === 'drums' ? 'studio-kit' : 'piano');
    this.edit((p) => ({ ...p, tracks: [...p.tracks, track] }));
    this.set({ trackId: track.id, ...(kind === 'midi' ? { panel: 'instrument' } : track.effects && { panel: 'effects' }) });
    return track;
  }

  /** Adds an empty MIDI region at the bar under the playhead, or in the next free bar. */
  addMidiRegion(track: Track, bars: number, at = this.beat(), clipBars = bars): MidiRegion {
    const { project } = this.state;
    const bar = barBeats(project);
    let start = Math.floor(at / bar + 1e-6) * bar;
    const taken = () => track.regions.find((r) => r.start < start + bar - 1e-6 && endBeat(r, project.bpm) > start + 1e-6);
    for (let r = taken(); r; r = taken()) start = Math.max(start + bar, Math.ceil(endBeat(r, project.bpm) / bar - 1e-6) * bar);
    // Stop before the next region.
    const next = Math.min(...track.regions.filter((r) => r.start > start).map((r) => r.start));
    const length = Math.min(bars * bar, next - start);
    const region = { ...midiRegion([], Math.min(clipBars * bar, length), track.name, start), length };
    this.edit((p) => mapTrack(p, track.id, (t) => ({ ...t, regions: [...t.regions, region] })));
    this.select([region.id], track.id);
    return region;
  }

  /** Adds a one-bar drum pattern that repeats for four bars, or until the next region. */
  addPattern(track: Track): MidiRegion {
    return this.addMidiRegion(track, 4, this.beat(), 1);
  }

  regionUnderPlayhead(track: Track): MidiRegion | null {
    const beat = this.beat();
    return (track.regions as MidiRegion[]).find((r) => r.kind === 'midi' && beat >= r.start && beat < r.start + r.length) ?? null;
  }

  midiRegion(id: string) {
    return this.state.project.tracks.flatMap((t) => t.regions).find((r): r is MidiRegion => r.id === id && r.kind === 'midi');
  }

  previewMidi(id: string, fn: (r: MidiRegion) => MidiRegion) {
    this.preview((p) => flatMapRegions(p, new Set([id]), (r) => [fn(r as MidiRegion)]));
  }

  updateMidi(id: string, fn: (r: MidiRegion) => MidiRegion, key?: string) {
    this.edit((p) => flatMapRegions(p, new Set([id]), (r) => [fn(r as MidiRegion)]), key && `${key}:${id}`);
  }

  updateTrack(id: string, patch: Partial<Track>, key?: string) {
    this.edit((p) => mapTrack(p, id, (t) => ({ ...t, ...patch })), key && `${key}:${id}`);
  }

  updateEffects(trackId: string, fn: (effects: Effect[]) => Effect[], key?: string) {
    this.edit((p) => mapTrack(p, trackId, (t) => ({ ...t, effects: fn(t.effects ?? []) })), key);
  }

  setReverb(trackId: string, mix: number) {
    this.edit((p) => mapTrack(p, trackId, (t) => withReverb(t, mix)), `reverb:${trackId}`);
  }

  /** Saves a track's effects as the user's own preset, replacing one with the same name. */
  savePreset(trackId: string, name: string) {
    const track = this.state.project.tracks.find((t) => t.id === trackId);
    if (!track?.effects?.length) return;
    this.updateTrack(trackId, { preset: this.addPreset(name, track.effects) });
    this.toast('Preset saved.');
  }

  addPreset(name: string, from: Effect[]) {
    const { presets } = this.settings;
    const id = presets.find((p) => p.name === name)?.id ?? newId();
    const effects = from.map(({ type, on, params }) => ({ type, on, params }));
    this.saveSettings({ presets: [...presets.filter((p) => p.id !== id), { id, name, group: '', effects }].sort((a, b) => a.name.localeCompare(b.name)) });
    return id;
  }

  /** Tracks that use it keep their effects. */
  deletePreset(id: string) {
    this.saveSettings({ presets: this.settings.presets.filter((p) => p.id !== id) });
  }

  deleteTrack(id: string) {
    if (this.state.recording?.trackId === id) return;
    this.edit((p) => ({ ...p, tracks: p.tracks.filter((t) => t.id !== id) }));
  }

  moveTrack(id: string, by: number) {
    this.edit((p) => {
      const from = p.tracks.findIndex((t) => t.id === id);
      const to = Math.max(0, Math.min(p.tracks.length - 1, from + by));
      if (from === to) return p;
      const tracks = [...p.tracks];
      tracks.splice(to, 0, ...tracks.splice(from, 1));
      return { ...p, tracks };
    });
  }

  select(ids: Iterable<string>, trackId?: string) {
    this.set({ selection: new Set(ids), ...(trackId && { trackId }) });
  }

  selected(): { track: Track; region: Region }[] {
    const { project, selection } = this.state;
    return project.tracks.flatMap((track) =>
      track.regions.filter((r) => selection.has(r.id)).map((region) => ({ track, region })));
  }

  updateSelected(fn: (r: Region) => Region, key?: string) {
    this.edit((p) => flatMapRegions(p, this.state.selection, (r) => [fn(r)]), key);
  }

  deleteSelected() {
    if (this.state.selection.size) this.edit((p) => flatMapRegions(p, this.state.selection, () => []));
  }

  /** Slices the selected regions at the playhead, or every region under it on the selected track. */
  sliceAtPlayhead() {
    const beat = this.beat();
    const { project, selection, trackId } = this.state;
    const ids = selection.size
      ? selection
      : new Set(project.tracks.find((t) => t.id === trackId)?.regions.map((r) => r.id));
    const inside = (r: Region) => ids.has(r.id) && r.start < beat && endBeat(r, project.bpm) > beat;
    if (!project.tracks.some((t) => t.regions.some(inside))) {
      this.toast('Move the playhead over a selected region to slice it.');
      return;
    }
    const right: string[] = [];
    this.edit((p) => flatMapRegions(p, ids, (r) => {
      const parts = slice(r, beat, p.bpm);
      if (parts[1]) right.push(parts[1].id);
      return parts;
    }));
    this.select(right);
  }

  /** Places a copy right after the selection. */
  duplicateSelected() {
    const items = this.selected();
    if (!items.length) return;
    const { bpm } = this.state.project;
    const from = Math.min(...items.map((i) => i.region.start));
    const to = Math.max(...items.map((i) => endBeat(i.region, bpm)));
    this.place(items.map(({ track, region }) => ({ trackId: track.id, region: { ...region, start: region.start + to - from } })));
  }

  private place(items: { trackId: string; region: Region }[]) {
    const fresh = items.map((i) => ({ ...i, region: { ...i.region, id: newId() } }));
    this.edit((p) => ({
      ...p,
      tracks: p.tracks.map((t) => {
        const add = fresh.filter((i) => i.trackId === t.id).map((i) => i.region);
        return add.length ? { ...t, regions: [...t.regions, ...add] } : t;
      }),
    }));
    this.select(fresh.map((i) => i.region.id));
  }

  copy() {
    const { tracks } = this.state.project;
    const items = this.selected();
    if (items.length) this.clipboard = items.map(({ track, region }) => ({ track: tracks.indexOf(track), region }));
  }

  cut() {
    this.copy();
    this.deleteSelected();
  }

  /** Pastes at the playhead, starting from the selected track. */
  paste() {
    if (!this.clipboard.length) return;
    const { tracks } = this.state.project;
    const top = Math.min(...this.clipboard.map((c) => c.track));
    const first = Math.min(...this.clipboard.map((c) => c.region.start));
    const target = tracks.findIndex((t) => t.id === this.state.trackId);
    const at = Math.max(0, this.snapped(this.beat()));
    const place = (offset: number) => this.clipboard.flatMap(({ track, region }) => {
      const t = tracks[track + offset];
      return t?.kind === region.kind ? [{ trackId: t.id, region: { ...region, start: at + region.start - first } }] : [];
    });
    let items = target >= 0 ? place(target - top) : [];
    if (items.length < this.clipboard.length) items = place(0);
    if (items.length) this.place(items);
    else this.toast('Select a track of the same kind to paste into.');
  }

  /** Joins the selected regions of one track into a single region. */
  async mergeSelected() {
    const items = this.selected();
    if (items.length < 2) return;
    const { track } = items[0];
    if (items.some((i) => i.track !== track)) {
      this.toast('Select regions on one track to merge them.');
      return;
    }
    const regions = items.map((i) => i.region).sort((a, b) => a.start - b.start);
    const ids = new Set(regions.map((r) => r.id));
    const replace = (merged: Region) => {
      this.edit((p) => mapTrack(p, track.id, (t) => ({ ...t, regions: [...t.regions.filter((r) => !ids.has(r.id)), merged] })));
      this.select([merged.id]);
    };
    if (track.kind === 'midi') {
      replace(mergeMidi(regions as MidiRegion[]));
      return;
    }
    await this.job('Merging regions', async () => {
      const { project } = this.state;
      const start = regions[0].start;
      const end = Math.max(...regions.map((r) => endBeat(r, project.bpm)));
      const neutral: Track = { ...track, volume: 1, pan: 0, muted: false, soloed: false, effects: undefined, regions };
      const audio = await this.render({ ...project, masterVolume: 1, master: undefined, tracks: [neutral] }, start, end);
      const mono = regions.every((r) => r.kind === 'audio' && this.samples.get(r.sampleId)?.channels.length === 1);
      const id = await this.addSample(mono ? { ...audio, channels: [audio.channels[0]] } : audio);
      replace(audioRegion(id, sampleSeconds(audio), regions[0].name, start));
    });
  }

  gridBeats() {
    const { snap, project } = this.state;
    return snap === 'bar' ? barBeats(project) : snap;
  }
  snapped(beat: number) {
    const g = this.gridBeats();
    return g ? Math.round(beat / g) * g : beat;
  }

  // --- Transport -----------------------------------------------------------

  private onStatus(s: Status) {
    const { playing, recording, cycle, project } = this.state;
    // While stopped the engine's position is rounded to a frame, so ours is more exact.
    this.status = { peaks: s.peaks, beat: playing ? s.beat : this.status.beat, at: performance.now() };
    if (playing && !recording && !cycle.on && this.startedBeforeEnd && s.beat > projectEnd(project) + barBeats(project)) {
      // Back to the start, or playing again would only give silence.
      const { playedFrom } = this;
      this.stop();
      this.seek(playedFrom);
    }
  }

  /** Where the playhead is, estimated between engine reports. */
  beat() {
    const { playing, project } = this.state;
    if (!playing || !this.status.at) return this.status.beat;
    const since = Math.min(0.25, (performance.now() - this.status.at) / 1000);
    return this.status.beat + (since * project.bpm) / 60;
  }

  /** The beat being heard right now, which lags behind the engine. */
  private heardBeat() {
    return this.beat() - (((this.backend?.outputDelay() ?? 0) + this.masterDelay()) * this.state.project.bpm) / 60;
  }

  private masterDelay() {
    const { project, comparing } = this.state;
    return project.master?.on && !comparing ? MASTER_DELAY : 0;
  }

  /** Where to draw the playhead, so that it moves with the sound. */
  shownBeat() {
    const { playing, recording, cycle } = this.state;
    if (!playing || recording) return this.beat();
    return Math.max(cycle.on ? Math.min(cycle.start, this.playedFrom) : this.playedFrom, this.heardBeat());
  }

  peaks() {
    return performance.now() - this.status.at < 200 ? this.status.peaks : [];
  }

  async play() {
    const { backend } = this;
    if (!backend || this.state.playing) return;
    await backend.resume();
    const beat = Math.max(0, this.beat());
    const { cycle, project } = this.state;
    const from = cycle.on && (beat < cycle.start || beat >= cycle.end) ? cycle.start : beat;
    this.startedBeforeEnd = from < projectEnd(project);
    this.playedFrom = from;
    this.status = { beat: from, peaks: [], at: 0 };
    backend.play(from, 0);
    this.set({ playing: true });
  }

  stop() {
    if (this.state.recording) {
      void this.finishRecording();
      return;
    }
    if (!this.state.playing) return;
    const beat = this.shownBeat();
    this.set({ playing: false });
    this.backend?.stop();
    this.seek(beat);
  }

  toggle() {
    if (this.state.playing) this.stop();
    else void this.play();
  }

  seek(beat: number) {
    if (this.state.recording) return;
    const to = Math.max(0, beat);
    this.status = { beat: to, peaks: [], at: 0 };
    this.playedFrom = to;
    if (this.state.playing) this.backend?.play(to, 0);
    else this.backend?.seek(to);
  }

  setMetronome(on: boolean) {
    this.backend?.setMetronome(on);
    this.set({ metronome: on });
  }

  setCycle(patch: Partial<State['cycle']>) {
    const cycle = { ...this.state.cycle, ...patch };
    this.set({ cycle });
    if (!this.state.recording) this.backend?.setCycle(cycle.on ? cycle : null);
  }

  // --- Input ---------------------------------------------------------------

  /** A finished test, before the input volume is applied. */
  testTake: SampleData | null = null;
  private heard: { ctx: AudioContext; gain: GainNode } | null = null;
  private inputPeak = 0;
  /** What the input is open for; empty when it's closed. */
  private openFor = '';
  private testTimer = 0;
  /** While recording, the input belongs to the take. */
  private inputTaken = false;
  /** Opening and closing happen one at a time. */
  private inputWork: Promise<void> = Promise.resolve();

  get inputGain() {
    return 10 ** (this.settings.inputDb / 20);
  }

  /** The loudest input since the last call, before the input volume. */
  takeInputPeak() {
    const peak = this.inputPeak;
    this.inputPeak = 0;
    return peak;
  }

  private onInput(peak: number, seconds: number) {
    this.inputPeak = Math.max(this.inputPeak, peak);
    const rec = this.state.recording;
    if (rec?.kind !== 'audio' || this.beat() < rec.start) return;
    this.live.peaks.push(peak * this.inputGain);
    this.live.seconds = seconds;
  }

  async listInputs() {
    try {
      this.set({ inputs: (await this.backend?.inputs()) ?? [] });
    } catch (e) {
      console.error(e);
    }
  }

  setTesting(testing: boolean) {
    if (testing) this.stopHearing();
    this.set({ testing });
    void this.syncInput();
  }

  setMonitoring(monitoring: boolean) {
    this.set({ monitoring });
    void this.syncInput();
  }

  /** Sends the live input through the track in use, with its effects. */
  private syncMonitor() {
    const { monitoring, recording, trackId } = this.state;
    this.backend?.setMonitor(monitoring ? this.inputGain : 0, numericId(recording?.trackId ?? trackId ?? ''));
  }

  /** Opens, reopens or closes the input to match the settings and what's switched on. */
  private syncInput() {
    this.syncMonitor();
    if (this.heard) this.heard.gain.gain.value = this.inputGain;
    this.inputWork = this.inputWork.then(async () => {
      const { testing, monitoring } = this.state;
      const { inputId, inputChannel } = this.settings;
      const wanted = testing || monitoring ? JSON.stringify([testing, inputId, inputChannel]) : '';
      if (this.inputTaken || !this.backend || wanted === this.openFor) return;
      await this.releaseInput();
      if (!wanted) return;
      try {
        await this.backend.resume();
        await this.backend.openInput({ device: inputId, channel: inputChannel, keep: testing });
        this.openFor = wanted;
        if (testing) this.testTimer = window.setTimeout(() => this.setTesting(false), 60_000);
        await this.listInputs();
      } catch (e) {
        console.error(e);
        this.set({ testing: false, monitoring: false });
        this.toast(inputProblem(e), true);
      }
    });
    return this.inputWork;
  }

  private async releaseInput() {
    if (!this.openFor) return;
    const tested = JSON.parse(this.openFor)[0];
    this.openFor = '';
    clearTimeout(this.testTimer);
    const take = await this.backend!.closeInput().catch(() => null);
    if (tested) this.testTake = take && sampleSeconds(take.sample) > 0.3 ? take.sample : null;
    this.inputPeak = 0;
    this.set({});
  }

  /** Plays the last test back, or stops it. */
  hearTest() {
    if (this.heard) {
      this.stopHearing();
      return;
    }
    const take = this.testTake;
    if (!take) return;
    const ctx = new AudioContext();
    const buffer = ctx.createBuffer(take.channels.length, take.channels[0].length, take.rate);
    take.channels.forEach((ch, i) => buffer.getChannelData(i).set(ch));
    const source = new AudioBufferSourceNode(ctx, { buffer });
    const gain = new GainNode(ctx, { gain: this.inputGain });
    source.connect(gain).connect(ctx.destination);
    source.onended = () => this.heard?.ctx === ctx && this.stopHearing();
    source.start();
    this.heard = { ctx, gain };
    this.set({ hearing: true });
  }

  private stopHearing() {
    void this.heard?.ctx.close();
    this.heard = null;
    if (this.state.hearing) this.set({ hearing: false });
  }

  /** Ends an input test, when its controls go away. */
  leaveTest() {
    this.stopHearing();
    if (this.state.testing) this.setTesting(false);
  }

  /** Lets go of the input when no audio track is open. */
  leaveInput() {
    this.stopHearing();
    if (!this.state.testing && !this.state.monitoring) return;
    this.set({ testing: false, monitoring: false });
    void this.syncInput();
  }

  // --- Recording -----------------------------------------------------------

  async record() {
    const { backend } = this;
    if (!backend || this.state.busy) return;
    if (this.state.recording) {
      await this.finishRecording();
      return;
    }
    if (this.state.playing) this.stop();
    await backend.resume();
    const { project, trackId, countIn } = this.state;
    const track = project.tracks.find((t) => t.id === trackId) ?? this.addTrack('audio');
    const start = this.beat();
    this.live = { peaks: [], seconds: 0 };
    this.liveNotes = [];
    if (track.kind === 'audio') {
      const opened = await this.job('Opening the input', async () => {
        this.stopHearing();
        this.set({ testing: false });
        this.inputTaken = true;
        await this.inputWork;
        await this.releaseInput();
        try {
          const { inputId, inputChannel } = this.settings;
          await backend.openInput({ device: inputId, channel: inputChannel, keep: true });
          return true;
        } catch (e) {
          this.inputTaken = false;
          this.set({ monitoring: false });
          throw new Error(inputProblem(e));
        }
      });
      if (!opened) return;
    }
    const lead = countIn ? barBeats(project) : 0;
    this.set({ recording: { trackId: track.id, kind: track.kind, start }, playing: true });
    this.sync();
    await Promise.resolve(); // lets the arrangement go out before playback starts
    backend.setCycle(null);
    this.status = { beat: start - lead, peaks: [], at: 0 };
    backend.play(start, lead);
  }

  private finishing = false;

  private async finishRecording() {
    const { backend } = this;
    const { recording: rec, project, countIn, cycle } = this.state;
    if (!backend || !rec || this.finishing) return;
    this.finishing = true;
    const end = this.beat();
    for (const pitch of [...this.held.keys()]) this.noteOff(pitch);
    // Keep capturing until the last thing played has made it through the sound card.
    if (rec.kind === 'audio') await new Promise((r) => setTimeout(r, 120));
    backend.stop();
    const take = rec.kind === 'audio' ? await backend.closeInput().catch(() => null) : null;
    this.set({ playing: false, recording: null });
    this.finishing = false;
    if (rec.kind === 'audio') {
      this.inputTaken = false;
      void this.syncInput();
      void this.listInputs();
    }
    backend.setCycle(cycle.on ? cycle : null);

    let region: Region | null = null;
    const beatSeconds = 60 / project.bpm;
    if (take && end > rec.start) {
      const lead = countIn ? barBeats(project) * beatSeconds : 0;
      const skip = lead - (take.offset - this.masterDelay()) + this.settings.latencyMs / 1000;
      const total = sampleSeconds(take.sample);
      const clipStart = Math.max(0, skip);
      const start = rec.start + Math.max(0, -skip) / beatSeconds;
      const length = Math.min((end - start) * beatSeconds, total - clipStart);
      if (length > 0.02) {
        const gain = this.inputGain;
        if (gain !== 1) for (const ch of take.sample.channels) for (let i = 0; i < ch.length; i++) ch[i] *= gain;
        const id = await this.addSample(take.sample);
        const track = project.tracks.find((t) => t.id === rec.trackId)!;
        // The count-in stays in the recording, so an early start can be uncovered.
        region = { ...audioRegion(id, total, `${track.name} take`, start), length, clipStart, clipLength: length };
      }
    } else if (rec.kind === 'midi' && this.liveNotes.length) {
      const bar = barBeats(project);
      const notesEnd = Math.max(end, ...this.liveNotes.map((n) => rec.start + n.start + n.duration));
      const length = Math.ceil(notesEnd / bar - 1e-6) * bar - rec.start;
      region = midiRegion(this.liveNotes, length, `${project.tracks.find((t) => t.id === rec.trackId)!.name} take`, rec.start);
    }
    if (region) {
      const added = region;
      this.edit((p) => mapTrack(p, rec.trackId, (t) => ({
        ...t, regions: [...carve(t.regions, added.start, endBeat(added, p.bpm), p.bpm), added],
      })));
      this.select([added.id], rec.trackId);
    } else {
      this.sync();
      if (end > rec.start) {
        this.toast(rec.kind === 'audio' ? 'No sound came in. Check the input below the timeline.' : 'No notes were played.', rec.kind === 'audio');
      }
    }
    this.seek(rec.start);
  }

  // --- Playing notes live --------------------------------------------------

  private midiTrack() {
    const t = this.state.project.tracks.find((t) => t.id === this.state.trackId);
    return t?.kind === 'midi' ? t : null;
  }

  noteOn(pitch: number, velocity: number) {
    const track = this.midiTrack();
    if (!track || !this.backend || this.held.has(pitch)) return;
    void this.backend.resume();
    this.backend.noteOn(numericId(track.id), pitch, velocity);
    this.held.set(pitch, { beat: this.heardBeat(), velocity });
    this.set({ held: new Set(this.held.keys()) });
  }

  /** Lets a note be heard briefly while editing it. */
  audition(pitch: number, velocity = 0.8) {
    const track = this.midiTrack();
    if (!track || !this.backend || this.state.playing) return;
    const id = numericId(track.id);
    void this.backend.resume();
    this.backend.noteOn(id, pitch, velocity);
    setTimeout(() => this.held.has(pitch) || this.backend?.noteOff(id, pitch), 220);
  }

  noteOff(pitch: number) {
    const note = this.held.get(pitch);
    if (!note) return;
    this.held.delete(pitch);
    this.set({ held: new Set(this.held.keys()) });
    // The track may have changed while the key was down.
    for (const t of this.state.project.tracks) {
      if (t.kind === 'midi') this.backend?.noteOff(numericId(t.id), pitch);
    }
    const rec = this.state.recording;
    if (rec?.kind !== 'midi') return;
    const until = this.heardBeat();
    // Allow for slightly early playing on the first beat.
    if (until <= rec.start || note.beat < rec.start - 0.25) return;
    const start = Math.max(0, note.beat - rec.start);
    this.liveNotes.push({ pitch, velocity: note.velocity, start, duration: Math.max(until - rec.start - start, 1 / 32) });
  }

  // --- Files ---------------------------------------------------------------

  private async addSample(sample: SampleData) {
    const id = newId();
    this.samples.set(id, sample);
    this.backend?.addSample(numericId(id), sample);
    await db.saveSample(id, sample).catch((e) => {
      console.error(e);
      this.toast("This audio couldn't be saved on your device. Download the project file to keep it.", true);
    });
    return id;
  }

  /** Adds audio, MIDI, and the sound of videos, on `trackId` if it fits and on new tracks otherwise. */
  async importFiles(files: File[], trackId?: string, beat = this.snapped(this.beat())) {
    const projectFile = files.find((f) => /\.openriff$/i.test(f.name));
    if (projectFile) {
      await this.openFile(projectFile);
      return;
    }
    if (!files.length || !this.backend) return;
    if (this.state.recording) {
      this.toast('Stop recording before you add files.');
      return;
    }
    if (this.state.home) {
      await this.newProject();
      beat = 0;
    }
    await this.job(files.length > 1 ? `Importing ${files.length} files` : `Importing ${files[0]?.name}`, async () => {
      const failed: string[] = [];
      let target = trackId;
      for (const file of files) {
        const name = file.name.replace(/\.[^.]+$/, '');
        try {
          const data = await file.arrayBuffer();
          if (/\.midi?$/i.test(file.name)) {
            this.importMidi(data, name, beat);
            continue;
          }
          const sample = await this.backend!.decode(data);
          const region = audioRegion(await this.addSample(sample), sampleSeconds(sample), name, beat);
          this.edit((p) => {
            const onto = p.tracks.find((t) => t.id === target && t.kind === 'audio');
            if (onto) return mapTrack(p, onto.id, (t) => ({ ...t, regions: [...t.regions, region] }));
            return { ...p, tracks: [...p.tracks, { ...newTrack('audio', p, name), regions: [region] }] };
          });
          this.select([region.id]);
          target = undefined;
        } catch (e) {
          console.error(file.name, e);
          failed.push(file.name);
        }
      }
      if (failed.length) throw new Error(`Couldn't read ${failed.join(', ')}. Try WAV, MP3, OGG, FLAC, M4A, MP4 or MIDI.`);
    });
  }

  private importMidi(data: ArrayBuffer, name: string, beat: number) {
    const file = parseMidi(data);
    if (!file.tracks.length) {
      this.toast(`${name} has no notes in it.`);
      return;
    }
    this.edit((p) => {
      const empty = !p.tracks.some((t) => t.regions.length);
      const next: Project = {
        ...p,
        ...(empty && file.bpm && { bpm: Math.min(300, Math.max(30, Math.round(file.bpm * 100) / 100)) }),
        ...(empty && file.beatsPerBar && { beatsPerBar: file.beatsPerBar, beatUnit: file.beatUnit! }),
      };
      const bar = barBeats(next);
      for (const t of file.tracks) {
        const end = Math.max(...t.notes.map((n) => n.start + n.duration));
        const length = Math.max(1, Math.ceil(end / bar - 1e-6)) * bar;
        const instrument = t.drums ? 'studio-kit' : fromProgram(t.program ?? 0);
        const track = newTrack('midi', next, t.name || name, instrument);
        next.tracks = [...next.tracks, { ...track, regions: [midiRegion(t.notes, length, track.name, beat)] }];
      }
      return next;
    });
  }

  private async render(project: Project, startBeat: number, endBeat: number, tail = 0) {
    const samples = new Map<number, SampleData>();
    for (const id of sampleIds(project)) {
      const s = this.samples.get(id);
      if (s) samples.set(numericId(id), s);
    }
    this.loadSounds(this.state.project);
    // The desktop engine renders with the recordings it already has.
    await Promise.all([...soundsUsed(project)].map(async (id) => {
      if (isDesktop) await this.sounds.get(id);
      else samples.set(numericId(soundKey(id)), await this.keptSound(id));
    }));
    const { rate } = this.backend!;
    const frames = Math.max(1, Math.round((((endBeat - startBeat) * 60) / project.bpm + tail) * rate));
    return this.backend!.render(encodeProject(project), samples, startBeat, frames);
  }

  /** Extra time for the last notes, echoes and reverb to ring out. */
  private tail = (p: Project) =>
    Math.max(0, ...p.tracks.filter((t) => t.regions.length).map((t) => (t.kind === 'midi' ? 4 : 0) + effectsTail(t, p)));

  // --- Mixing and mastering --------------------------------------------------

  /** Measures how a project sounds. */
  listen(project: Project, startBeat = 0, endBeat = projectEnd(project)): Promise<Analysis> {
    return this.render(project, startBeat, endBeat, 1).then(analyzeAside);
  }

  /** Gives the sound of a part of a project. */
  bounce(project: Project, startBeat: number, endBeat: number): Promise<SampleData> {
    return this.render(project, startBeat, endBeat, 1);
  }

  /** Measures how loud each track is by itself, in the mix. */
  listenToEach(project: Project, tracks: Track[]): Promise<Analysis[]> {
    return inTurns(tracks, (t) => this.listen({ ...project, master: undefined, tracks: [{ ...t, soloed: false }] }));
  }

  /** Sets every track's volume, position and effects from what it is and how it sounds. */
  private async mixed(project: Project): Promise<Project> {
    const alone = (t: Track, effects: Effect[]): Project =>
      ({ ...project, master: undefined, masterVolume: 1, tracks: [{ ...t, volume: 1, pan: 0, muted: false, soloed: false, effectsOff: false, effects }] });
    const tracks = project.tracks.filter((t) => t.regions.length && !t.muted);
    const dry = await inTurns(tracks, (t) => this.listen(alone(t, ownEffects(t))));
    const heard = tracks.flatMap((track, i) => (dry[i].lufs > -65 ? [{ track, sound: dry[i], role: knownRole(track) ?? heardRole(dry[i]) }] : []));
    const roles = heard.map((h) => h.role);
    const effects = heard.map((h) => mixEffects(h.track, h.role, h.sound, roles));
    const wet = await inTurns(heard, (h, i) => this.listen(alone(h.track, effects[i])));
    const volumes = mixVolumes(heard.map((h, i) => ({ role: h.role, lufs: wet[i].lufs })));
    const pans = mixPans(roles);
    return heard.reduce((p, { track, role }, i) => mapTrack(p, track.id, (t) => ({
      ...t, volume: volumes[i], pan: pans[i], effects: effects[i], effectsOff: false,
      ...(t.kind === 'audio' && { role }),
    })), project);
  }

  /** Fits a master to the mix as it sounds now. */
  private async mastered(project: Project, styleId: string): Promise<Project> {
    const whole = { ...project, masterVolume: 1, master: undefined, tracks: project.tracks.map((t) => ({ ...t, soloed: false })) };
    const style = masterStyle(styleId);
    // Trying another style on the same mix needn't play every track again.
    const { tracks, bpm } = project;
    if (this.lastMix?.tracks !== tracks || this.lastMix.bpm !== bpm) {
      const audio = await this.render(whole, 0, projectEnd(project), 1);
      this.lastMix = { tracks, bpm, audio, mix: await analyzeAside(audio) };
    }
    const { audio, mix } = this.lastMix;
    if (mix.lufs < -65) throw new Error('The song is silent, so there is nothing to master.');
    // Fitted on the loudest part, to save time.
    const part = loudestPart(audio, 40);
    const partMix = part === audio ? mix : await analyzeAside(part);
    const id = project.master?.id ?? newId();
    const make = (params: MasterParams): Master => ({ id, on: true, style: style.id, params });
    let params = fitMaster(style, mix);
    const correct = (heard: number) => {
      const next = adjustLoudness(style, mix, params, heard);
      const done = Math.abs(next.loudness - params.loudness) < 0.15;
      params = next;
      return done;
    };
    await this.withMix(part, async (hear) => {
      for (let i = 0; i < 5; i++) {
        const { lufs } = await hear(make(params));
        if (correct(lufs - (partMix.lufs - mix.lufs))) break;
      }
    });
    const result = await this.withMix(audio, async (hear) => {
      const first = await hear(make(params));
      return correct(first.lufs) ? first : hear(make(params));
    });
    return { ...project, master: { ...make(params), result: { lufs: result.lufs, peak: result.peak } } };
  }

  /** Lends the engine a finished mix, to hear it through different masters without playing every track again. */
  private async withMix<T>(audio: SampleData, fn: (hear: (master: Master) => Promise<Analysis>) => Promise<T>): Promise<T> {
    const id = newId();
    const seconds = sampleSeconds(audio);
    const base = newProject();
    const track = { ...newTrack('audio', base), regions: [audioRegion(id, seconds, '', 0)] };
    const beats = (seconds * base.bpm) / 60;
    this.samples.set(id, audio);
    if (isDesktop) this.backend!.addSample(numericId(id), audio);
    try {
      return await fn((master) => this.render({ ...base, master, tracks: [track] }, 0, beats).then(analyzeAside));
    } finally {
      this.samples.delete(id);
      if (isDesktop) this.backend!.dropSample(numericId(id));
    }
  }

  /** Mixes the tracks, masters the song, or both, as one step to undo. */
  async finish({ mix, style }: { mix: boolean; style?: string }) {
    if (this.state.busy || this.state.recording) return;
    const { project } = this.state;
    if (!project.tracks.some((t) => t.regions.length && !t.muted)) {
      this.toast('Add some music first. There is nothing to mix yet.');
      return;
    }
    const done = await this.job(mix ? 'Mixing your tracks' : 'Mastering your song', async () => {
      this.kept = new Map();
      const balanced = mix ? await this.mixed(project) : project;
      if (!style) return balanced;
      this.set({ busy: 'Mastering your song' });
      return this.mastered(balanced, style);
    });
    this.kept = null;
    if (!done) return;
    if (this.state.project !== project) {
      this.toast('The song changed in the meantime, so nothing was applied. Try again.', true);
      return;
    }
    // Trying other styles or mixing again keeps comparing with the original.
    const raw = !project.master && !project.tracks.some((t) => t.effects?.some((e) => e.auto));
    if (raw || !this.unfinished) this.unfinished = { ...project, master: undefined };
    this.edit(() => done);
    this.set({ canCompare: true });
  }

  /** The song as it is now, but with the sound from before it was finished. */
  private before(): Project {
    const { project } = this.state;
    const old = this.unfinished;
    if (!old) return project;
    return {
      ...project, master: old.master,
      tracks: project.tracks.map((t) => {
        const was = old.tracks.find((o) => o.id === t.id);
        return was ? { ...t, volume: was.volume, pan: was.pan, effects: was.effects, effectsOff: was.effectsOff } : t;
      }),
    };
  }

  compare(comparing: boolean) {
    this.set({ comparing });
    this.sync();
  }

  updateMaster(patch: Partial<MasterParams>, key?: string) {
    this.edit((p) => (p.master ? { ...p, master: { ...p.master, params: { ...p.master.params, ...patch }, result: undefined } } : p), key);
  }

  async downloadMix(format: WavFormat) {
    await this.job('Mixing down', async () => {
      const { project } = this.state;
      const tail = this.tail(project);
      const audio = trimSilence(await this.render(project, 0, projectEnd(project), tail), tail);
      if (!(await saveFile(`${project.name}.wav`, encodeWav(audio, format)))) return;
      const peak = audio.channels.reduce((m, ch) => ch.reduce((a, v) => Math.max(a, Math.abs(v)), m), 0);
      if (peak > 1) this.toast(`The mix is ${(20 * Math.log10(peak)).toFixed(1)} dB too loud and will distort. Turn down the master volume and download again.`, true);
      else this.toast('Mixdown saved.');
    });
  }

  private stem(track: Track, format: WavFormat) {
    const { project } = this.state;
    const only = { ...project, masterVolume: 1, master: undefined, tracks: [{ ...track, muted: false, soloed: false }] };
    return this.render(only, 0, projectEnd(project), this.tail(project)).then((a) => encodeWav(a, format));
  }

  async downloadTrack(id: string, format: WavFormat) {
    await this.job('Rendering the track', async () => {
      const { project } = this.state;
      const track = project.tracks.find((t) => t.id === id)!;
      if (await saveFile(`${project.name} - ${track.name}.wav`, await this.stem(track, format))) this.toast('Track saved.');
    });
  }

  /** Every audible track as its own file, all starting at bar 1 so they line up. */
  async downloadStems(format: WavFormat) {
    await this.job('Rendering tracks', async () => {
      const { project } = this.state;
      const files: Record<string, [Uint8Array, { level: 0 }]> = {};
      const tracks = project.tracks.filter((t) => t.regions.length && isAudible(t, project));
      for (const [i, t] of tracks.entries()) {
        const name = t.name.replace(/[\\/:*?"<>|]/g, '_');
        files[`${String(i + 1).padStart(2, '0')} ${name}.wav`] = [await this.stem(t, format), { level: 0 }];
      }
      if (!tracks.length) throw new Error('Every track is empty or muted.');
      if (await saveFile(`${project.name} tracks.zip`, zipSync(files))) this.toast('Tracks saved.');
    });
  }

  async downloadProject() {
    await this.job('Packing the project', async () => {
      const { project } = this.state;
      if (await saveFile(`${project.name}.openriff`, packProject(project, this.samples))) this.toast('Project file saved.');
    });
  }

  // --- Projects ------------------------------------------------------------

  /** Saves pending changes. `always` saves even an untouched project, for the Save button. */
  async save(always = false) {
    clearTimeout(this.saveTimer);
    const { project, unsaved } = this.state;
    if (!unsaved && !always) return;
    try {
      await db.saveProject(project);
      localStorage.setItem(LAST_KEY, project.id);
      if (this.state.project === project) this.set({ unsaved: false, savedAt: Date.now() });
      if (always) this.toast('Project saved on this device.');
    } catch (e) {
      console.error(e);
      this.toast("The project couldn't be saved on your device. Download the project file to keep your work.", true);
    }
  }

  private async load(project: Project, samples: Map<string, SampleData>, savedAt: number | null = null) {
    this.stop();
    for (const id of this.samples.keys()) this.backend?.dropSample(numericId(id));
    this.samples.clear();
    for (const [id, s] of samples) {
      this.samples.set(id, s);
      this.backend?.addSample(numericId(id), s);
    }
    this.undoStack = [];
    this.redoStack = [];
    this.unfinished = null;
    this.lastMix = null;
    this.set({ project, selection: new Set(), trackId: project.tracks[0]?.id ?? null, canUndo: false, canRedo: false, comparing: false, canCompare: false, unsaved: false, savedAt, collapsed: new Set() });
    localStorage.setItem(LAST_KEY, project.id);
    this.setCycle({ on: false });
    this.sync();
    this.seek(0);
    const missing = [...sampleIds(project)].filter((id) => !samples.has(id)).length;
    if (missing) this.toast(`${missing} recording${missing > 1 ? 's are' : ' is'} missing from this project.`, true);
  }

  async goHome() {
    if (this.state.recording) return;
    this.stop();
    await this.save();
    this.set({ home: true });
  }

  async newProject() {
    if (this.state.recording) return;
    await this.save();
    await this.load(newProject(), new Map());
    this.set({ home: false });
  }

  async renameSaved(entry: db.SavedProject, name: string) {
    if (entry.id !== this.state.project.id) return db.renameProject(entry, name);
    this.edit((p) => ({ ...p, name }));
    await this.save();
  }

  async duplicateSaved({ project }: db.SavedProject) {
    await db.saveProject({ ...project, id: newId(), name: `${project.name} (copy)` });
  }

  /** Puts a song in the trash. */
  async trashSaved(entry: db.SavedProject) {
    // Otherwise, saving the open song would bring it back.
    if (entry.id === this.state.project.id) await this.load(newProject(), new Map());
    await db.trashProject(entry);
  }

  async downloadSaved({ project }: db.SavedProject) {
    await this.job('Packing the project', async () => {
      if (await saveFile(`${project.name}.openriff`, packProject(project, await db.loadSamples(project)))) this.toast('Project file saved.');
    });
  }

  async openSaved({ project, saved }: db.SavedProject) {
    if (this.state.recording) return;
    await this.save();
    await this.job('Opening the project', async () => {
      // Another window can have saved a newer version of the open song.
      if (project.id !== this.state.project.id || saved > (this.state.savedAt ?? 0)) await this.load(project, await db.loadSamples(project), saved);
      this.set({ home: false });
    });
  }

  async openFile(file: File) {
    if (this.state.recording) return;
    await this.save();
    await this.job('Opening the project', async () => {
      const { project, samples } = unpackProject(await file.arrayBuffer());
      for (const [id, s] of samples) await db.saveSample(id, s);
      await db.saveProject(project);
      await this.load(project, samples, Date.now());
      this.set({ home: false });
    });
  }
}

/** Measures a sound without holding up the interface. */
function analyzeAside(audio: SampleData): Promise<Analysis> {
  const worker = new Worker(new URL('./audio/analysis.worker.ts', import.meta.url), { type: 'module' });
  return new Promise<Analysis>((resolve, reject) => {
    worker.onmessage = ({ data }) => resolve(data);
    worker.onerror = (e) => reject(new Error(e.message || "Couldn't analyze the sound."));
    worker.postMessage(audio);
  }).finally(() => worker.terminate());
}

/** The `seconds` with the most energy, or everything if it's hardly longer. */
function loudestPart(audio: SampleData, seconds: number): SampleData {
  const { rate, channels } = audio;
  const total = Math.floor(channels[0].length / rate);
  if (total < seconds * 1.3) return audio;
  const energy = Array.from({ length: total }, (_, s) => {
    let sum = 0;
    for (const ch of channels) for (let i = s * rate; i < (s + 1) * rate; i += 7) sum += ch[i] * ch[i];
    return sum;
  });
  let sum = energy.slice(0, seconds).reduce((a, b) => a + b, 0);
  let best = { sum, at: 0 };
  for (let s = 1; s + seconds <= total; s++) {
    sum += energy[s + seconds - 1] - energy[s - 1];
    if (sum > best.sum) best = { sum, at: s };
  }
  return { rate, channels: channels.map((ch) => ch.slice(best.at * rate, (best.at + seconds) * rate)) };
}

/** Runs a job for every item, a few at a time. */
async function inTurns<T, R>(items: T[], job: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  let next = 0;
  const work = async () => {
    for (let i = next++; i < items.length; i = next++) results[i] = await job(items[i], i);
  };
  await Promise.all(Array.from({ length: Math.min(3, items.length) }, work));
  return results;
}

/** Drops silence from the last `seconds` of a recording. */
function trimSilence({ rate, channels }: SampleData, seconds: number): SampleData {
  let end = channels[0].length;
  const least = end - Math.round(seconds * rate);
  while (end > least && channels.every((c) => Math.abs(c[end - 1]) < 1e-4)) end--;
  return { rate, channels: channels.map((c) => c.subarray(0, end)) };
}

function inputProblem(e: unknown) {
  const name = e instanceof DOMException ? e.name : '';
  if (name === 'NotAllowedError') return 'OpenRiff needs permission to use your microphone. Allow it in the browser and try again.';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return "Couldn't find that input. Plug it in or pick another one.";
  return `Couldn't open the input: ${e instanceof Error ? e.message : e}`;
}

export const studio = new Studio();

/** The bottom panel to show. Only MIDI tracks have an instrument. */
export function activePanel({ panel, project, trackId }: State): State['panel'] {
  if (panel !== 'instrument') return panel;
  return project.tracks.find((t) => t.id === trackId)?.kind === 'midi' ? 'instrument' : 'editor';
}

export function useStudio<T>(pick: (s: State) => T): T {
  return useSyncExternalStore(studio.subscribe, () => pick(studio.state));
}
