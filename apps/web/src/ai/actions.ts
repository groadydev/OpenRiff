import { OCTAVES } from '../audio/analysis';
import { listProjects } from '../files/db';
import { effectInfo, EFFECTS, fromPreset, newEffect, param, PRESETS, withReverb } from '../model/effects';
import { adviseInstrument, clip, findProblems, rememberGenres, type Clip } from './ears';
import { lookUpGenres } from './genres';
import { DEFAULT_PAD, instrumentInfo, INSTRUMENTS, isDrums, PADS } from '../model/instruments';
import { MASTER_DIALS, MASTER_STYLES, TYPICAL } from '../model/master';
import { ROLES } from '../model/mixing';
import { growTo, inClip, MIN_NOTE, pitchName, quantize } from '../model/notes';
import { barBeats, flatMapRegions, mapTrack, midiRegion, newAmpTrack, newInstrument, newTrack, projectEnd } from '../model/project';
import { carve, endBeat, isLooped, lengthInBeats, loopTo, moveEnd, moveStart, newId, slice } from '../model/regions';
import { naturalRange } from '../model/sounds';
import type { Effect, MidiRegion, Note, Project, Region, Role, Track } from '../model/types';
import { studio } from '../studio';
import { check, type Schema } from './schema';

/** Something an AI can do in OpenRiff. */
export interface Action {
  name: string;
  /** Tells the AI what it does and when to use it. */
  description: string;
  input: Schema;
  /** Whether it only looks, without changing anything. */
  reads?: boolean;
  run: (input: any) => Result | Promise<Result>;
}

export interface Result {
  /** For the AI. */
  text: string;
  /** For the person: what was done, in a few words. */
  label: string;
  /** The sound itself, for AIs that can hear. */
  hear?: () => Promise<Clip | undefined>;
}

// --- Describing the song ----------------------------------------------------

const round = (v: number, digits = 2) => Number(v.toFixed(digits));
const toDb = (gain: number) => (gain > 0.001 ? round(20 * Math.log10(gain), 1) : -60);
const toGain = (db: number) => (db <= -60 ? 0 : 10 ** (db / 20));
const short = (id: string) => id.slice(0, 8);
const toBar = (beat: number, p: Project) => round(beat / barBeats(p) + 1, 3);
const fromBar = (bar: number, p: Project) => (bar - 1) * barBeats(p);

const describeEffect = (e: Effect) => ({
  type: e.type, ...(!e.on && { on: false }),
  settings: effectInfo(e.type) && Object.fromEntries(effectInfo(e.type)!.params.map((p) => [p.name, p.options ? p.options[Math.round(param(e, p.name))] : round(param(e, p.name), 3)])),
});

const describeRegion = (r: Region, p: Project) => ({
  id: short(r.id), name: r.name, start_bar: toBar(r.start, p), bars: round(lengthInBeats(r, p.bpm) / barBeats(p), 3),
  ...(r.kind === 'midi'
    ? { notes: r.notes.filter((n) => inClip(r, n)).length, ...(isLooped(r) && { repeats_every_bars: round(r.clipLength / barBeats(p), 3) }) }
    : { gain_db: toDb(r.gain), fade_in: round(r.fadeIn), fade_out: round(r.fadeOut), ...(isLooped(r) && { repeats_every_seconds: round(r.clipLength) }) }),
});

/** The song as an AI sees it. Recordings themselves are never included. */
export function describeSong(p: Project) {
  return {
    name: p.name, bpm: p.bpm, time_signature: `${p.beatsPerBar}/${p.beatUnit}`, beats_in_a_bar: barBeats(p), key: p.key ?? 'not set',
    ends_at_bar: toBar(projectEnd(p), p), playhead_bar: toBar(studio.beat(), p), volume_db: toDb(p.masterVolume),
    master: p.master ? { on: p.master.on, style: p.master.style, ...Object.fromEntries(MASTER_DIALS.map((d) => [d.name, round(p.master!.params[d.name])])) } : 'none',
    ...(p.notes && { lyrics_and_notes: p.notes }),
    tracks: p.tracks.map((t) => ({
      id: short(t.id), name: t.name, plays: t.kind === 'midi' ? instrumentInfo(t.instrument).id : t.source ? `${t.source} recordings` : 'recordings',
      volume_db: toDb(t.volume), pan: round(t.pan), ...(t.muted && { muted: true }), ...(t.soloed && { soloed: true }), ...(t.role && { role: t.role }),
      ...(t.instrument && Object.fromEntries((['tone', 'attack', 'release', 'octave'] as const).filter((k) => t.instrument![k]).map((k) => [k, round(t.instrument![k])]))),
      ...(t.effects?.length && { effects: t.effects.map(describeEffect), ...(t.effectsOff && { effects_off: true }) }),
      regions: [...t.regions].sort((a, b) => a.start - b.start).map((r) => describeRegion(r, p)),
    })),
  };
}

/** Such as " Range E2-E6.", where recorded instruments sound natural. */
function range(instrument: string): string {
  const pitches = naturalRange(instrument);
  return pitches ? ` Range ${pitches.map((p) => pitchName(p).replace('♯', '#')).join('-')}.` : '';
}

/** Everything there is to choose from. */
export function describeChoices(): string {
  const setting = (p: (typeof EFFECTS)[number]['params'][number]) => `${p.name} ${p.options ? p.options.join('|') : `${p.min}..${p.max}`} (${p.options ? p.options[p.value] : p.value})`;
  const presets = [...studio.settings.presets.map((p) => ({ ...p, group: "The user's own" })), ...PRESETS];
  return [
    ...[...new Set(INSTRUMENTS.map((i) => i.group))].map((g) => `${g}:\n${INSTRUMENTS.filter((i) => i.group === g).map((i) => `- ${i.id}: ${i.about}${range(i.id)}`).join('\n')}`),
    `Drums in every kit: ${PADS.map((p) => p.name).join(', ')}`,
    `Effects, with each setting's range and default:\n${EFFECTS.map((e) => `- ${e.type}: ${e.about}. ${e.params.map(setting).join(', ')}`).join('\n')}`,
    `Effect presets: ${presets.map((p) => `${p.name} [${p.group}]`).join(', ')}`,
    `Mastering styles: ${MASTER_STYLES.map((s) => `${s.id} (${s.about} ${s.target} LUFS)`).join(', ')}`,
  ].join('\n');
}

// --- Finding things -----------------------------------------------------------

const song = () => studio.state.project;

function findTrack(id: string): Track {
  const { tracks } = song();
  const wanted = id.trim().toLowerCase();
  const found = tracks.filter((t) => wanted.length >= 6 && t.id.startsWith(wanted));
  const named = found.length ? found : tracks.filter((t) => t.name.toLowerCase() === wanted);
  if (named.length === 1) return named[0];
  const list = tracks.map((t) => `${short(t.id)} (${t.name})`).join(', ') || 'none yet';
  throw new Error(`${named.length ? 'Several tracks are' : 'No track is'} called "${id}". Use an id. Tracks: ${list}.`);
}

function findRegion(id: string): { track: Track; region: Region } {
  const wanted = id.trim().toLowerCase();
  const all = song().tracks.flatMap((track) => track.regions.map((region) => ({ track, region })));
  const found = all.filter(({ region }) => wanted.length >= 6 && region.id.startsWith(wanted));
  if (found.length === 1) return found[0];
  throw new Error(`There is no region "${id}". Region ids change when regions are rewritten or sliced. get_song lists them.`);
}

function findMidi(id: string) {
  const { track, region } = findRegion(id);
  if (region.kind !== 'midi') throw new Error('That region is a recording, which has no notes to edit.');
  return { track, region };
}

function findPreset(name: string) {
  const all = [...studio.settings.presets, ...PRESETS];
  const found = all.find((p) => p.name.toLowerCase() === name.toLowerCase()) ?? all.find((p) => p.id === name);
  if (!found) throw new Error(`There is no preset "${name}". Presets: ${all.map((p) => p.name).join(', ')}.`);
  return found;
}

const SHARPS: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
export function readPitch(text: string): number {
  const [, letter, accidental, octave] = /^([a-g])([#♯b♭]?)(-?\d)$/i.exec(text.trim()) ?? [];
  const pitch = letter
    ? SHARPS[letter.toLowerCase()] + (/[#♯]/.test(accidental) ? 1 : accidental ? -1 : 0) + (Number(octave) + 1) * 12
    : /^\d+$/.test(text.trim()) ? Number(text) : NaN;
  if (!(pitch >= 0 && pitch <= 127)) throw new Error(`"${text}" isn't a pitch. Write it like C4, F#3 or Bb2, where C4 is middle C.`);
  return pitch;
}

// --- Changing things ------------------------------------------------------------

/** Makes a change through the studio's own undo, if nothing is being recorded. */
function change(fn: (p: Project) => Project) {
  if (studio.state.recording) throw new Error('The user is recording. Wait until they have finished.');
  studio.edit(fn);
}

const changeTrack = (id: string, fn: (t: Track) => Track) => change((p) => mapTrack(p, id, fn));
const changeRegion = (id: string, fn: (r: Region) => Region[]) => change((p) => flatMapRegions(p, new Set([id]), fn));

/** Puts a region on a track, replacing what was there. */
function put(track: Track, region: MidiRegion, replaces?: string) {
  change((p) => mapTrack(p, track.id, (t) => ({
    ...t, regions: [...carve(t.regions.filter((r) => r.id !== replaces), region.start, region.start + region.length, p.bpm), region],
  })));
  studio.select([region.id], track.id);
}

const notesOf = (list: { start: number; length: number; pitches: string[]; velocity?: number }[], octave = 0): Note[] =>
  list.flatMap(({ start, length, pitches, velocity = 90 }) =>
    pitches.map((p) => ({ pitch: readPitch(p) + octave, start, duration: Math.max(MIN_NOTE, length), velocity: velocity / 127 })));

const sorted = (notes: Note[]) => notes.sort((a, b) => a.start - b.start || a.pitch - b.pitch);

function readEffects(list: { type: Effect['type']; on?: boolean; settings?: Record<string, unknown> }[]): Effect[] {
  return list.map(({ type, on = true, settings = {} }) => {
    const { params } = effectInfo(type)!;
    const values: Record<string, number> = {};
    for (const [name, value] of Object.entries(settings)) {
      const info = params.find((p) => p.name.toLowerCase() === name.toLowerCase());
      if (!info) throw new Error(`${type} has no setting "${name}". Use: ${params.map((p) => p.name).join(', ')}.`);
      const choice = info.options?.findIndex((o) => o.toLowerCase() === String(value).toLowerCase()) ?? -1;
      const v = choice >= 0 ? choice : typeof value === 'string' && !value.trim() ? NaN : Number(value);
      if (!(v >= info.min && v <= info.max)) {
        throw new Error(`${type} ${info.name} must be ${info.options ? `one of: ${info.options.join(', ')}` : `from ${info.min} to ${info.max}`}, not ${JSON.stringify(value)}.`);
      }
      values[info.name] = v;
    }
    return { ...newEffect(type, values), on };
  });
}

function trackSettings(t: Track, i: any): Track {
  const out = { ...t };
  if (i.name?.trim()) out.name = i.name.trim();
  if (i.volume_db !== undefined) out.volume = toGain(i.volume_db);
  if (i.pan !== undefined) out.pan = i.pan;
  if (i.muted !== undefined) out.muted = i.muted;
  if (i.soloed !== undefined) out.soloed = i.soloed;
  if (i.role) out.role = i.role as Role;
  if (i.effects_on !== undefined) out.effectsOff = !i.effects_on;
  if (i.instrument) {
    if (t.kind !== 'midi') throw new Error('Tracks with recordings have no instrument. Add an instrument track instead.');
    if (isDrums(t) !== isDrums({ ...t, instrument: newInstrument(i.instrument) }) && t.regions.length) {
      throw new Error("A track can't switch between drums and other instruments, because its notes would be wrong. Add a new track.");
    }
    out.instrument = { ...newInstrument(i.instrument), pads: t.instrument?.pads };
  }
  for (const knob of ['tone', 'attack', 'release', 'octave'] as const) {
    if (i[knob] === undefined) continue;
    if (!out.instrument) throw new Error(`Only instrument tracks have ${knob}.`);
    out.instrument = { ...out.instrument, [knob]: i[knob] };
  }
  if (i.preset) {
    const preset = findPreset(i.preset);
    Object.assign(out, { effects: fromPreset(preset), preset: preset.id, effectsOff: false });
  }
  return i.reverb === undefined ? out : withReverb(out, i.reverb);
}

// --- Listening ---------------------------------------------------------------------

let heard: Project | null = null;
/** Whether an AI has listened to the whole song as it is now. */
export const hasHeard = (p: Project) => heard === p;

/** How the tracks and sections of the whole song compare, and what is wrong with it. */
async function listenClosely(p: Project) {
  const problems = findProblems(p);
  const soloed = p.tracks.some((t) => t.soloed);
  const tracks = p.tracks.filter((t) => t.regions.length && !t.muted && (!soloed || t.soloed));
  const levels = await studio.listenToEach(p, tracks);
  const top = Math.max(...levels.map((l) => l.lufs));
  const below = tracks.map((t, i) => ({ name: t.name, by: levels[i].lufs < -65 ? null : round(top - levels[i].lufs, 1) }));
  const buried = below.filter((b) => b.by === null || b.by > 20);
  if (buried.length) problems.push(`Hardly audible next to the rest: ${buried.map((b) => b.name).join(', ')}. Raise the volume, or run mix_and_master when the music is done.`);
  // The loudness of up to eight equal parts of the song shows whether it goes anywhere.
  const bar = barBeats(p);
  const bars = Math.ceil(projectEnd(p) / bar);
  const step = Math.max(4, Math.ceil(bars / 8 / 4) * 4);
  const parts = [];
  for (let at = 0; bars >= 12 && at < bars; at += step) {
    const end = Math.min(projectEnd(p), (at + step) * bar);
    if (end > at * bar) parts.push({ bar: at + 1, lufs: (await studio.listen(p, at * bar, end)).lufs });
  }
  return {
    db_below_loudest_track: Object.fromEntries(below.map((b) => [b.name, b.by ?? 'silent'])),
    ...(parts.length && { loudness_from_bar: Object.fromEntries(parts.map((s) => [s.bar, s.lufs < -65 ? 'silent' : round(s.lufs, 1)])) }),
    problems: problems.length ? problems : 'None found. Notes that clash or a dull melody are for you to judge.',
  };
}

// --- The actions ------------------------------------------------------------------

const text = (description: string, options?: string[]): Schema => ({ type: 'string', description, ...(options && { enum: options }) });
const num = (description: string, minimum: number, maximum: number, type: 'number' | 'integer' = 'number'): Schema => ({ type, description, minimum, maximum });
const flag = (description: string): Schema => ({ type: 'boolean', description });
const list = (items: Schema, description: string, maxItems = 500): Schema => ({ type: 'array', items, description, maxItems });
const object = (properties: Record<string, Schema>, required: string[] = []): Schema => ({ type: 'object', properties, required, additionalProperties: false });

const TRACK = text('Track id');
const REGION = text('Region id');
const BAR = num('Bar number. The song starts at bar 1. 2.5 is halfway through bar 2.', 1, 2000);

const NOTES = list(object({
  start: num('Beats from the start of the region. 0 is the first beat.', 0, 8000),
  length: num('Beats', MIN_NOTE, 1000),
  pitches: list(text('Like C4, F#3 or Bb2. C4 is middle C.'), 'One pitch, or several for a chord', 12),
  velocity: num('How hard it is played. 90 if left out.', 1, 127),
}, ['start', 'length', 'pitches']), 'The notes. A beat is a quarter note.', 4000);

const EFFECT_LIST = list(object({
  type: text('Effect', EFFECTS.map((e) => e.type)),
  on: flag('On if left out'),
  settings: { type: 'object', additionalProperties: true, description: 'Settings by name, such as {"mix": 0.2}. The rest keep their defaults.' },
}, ['type']), 'In the order the sound passes through them', 16);

const MIX = {
  volume_db: num('Volume. 0 is normal, -60 is silent.', -60, 6), pan: num('-1 is left, 1 is right', -1, 1),
  muted: flag('Silence it'), soloed: flag('Play only this and other soloed tracks'),
  reverb: num('Amount of reverb, without changing other effects', 0, 1), preset: text('Name of an effect preset. Replaces the effects.'),
  tone: num('Darker to brighter. Instrument tracks only, like the three below.', -1, 1), attack: num('Faster to slower', -1, 1),
  release: num('Shorter to longer', -1, 1), octave: num('Octaves up or down', -2, 2, 'integer'),
};

export const ACTIONS: Action[] = [
  {
    name: 'get_song', reads: true, input: object({}),
    description: 'Shows the whole song: tempo, key, tracks, effects and regions, with their ids. Call it to see the current state.',
    run: () => ({ text: JSON.stringify(describeSong(song())), label: 'Looked at the song' }),
  },
  {
    name: 'get_choices', reads: true, input: object({}),
    description: 'Describes every instrument and drum kit by how it sounds and what it suits, and lists drums, effects with their settings, effect presets and mastering styles.',
    run: () => ({ text: describeChoices(), label: 'Looked through the sounds' }),
  },
  {
    name: 'genre_guide', reads: true,
    description: 'Explains genres and subgenres: tempo, a ready drum pattern, instruments, harmony, bass, melody, form, mix and what to avoid. Look up the genre before you write anything in it, instead of relying on memory. Knows hundreds, from boom bap to gamelan. Without names, lists them all.',
    input: object({ genres: list(text('Name, as exact as you know it, such as "UK drill" or "bossa nova"'), 'One, or several to blend', 4) }),
    run: ({ genres = [] }) => {
      rememberGenres(genres);
      return { text: lookUpGenres(genres), label: genres.length ? `Read about ${genres.join(', ')}` : 'Looked through the genres' };
    },
  },
  {
    name: 'get_notes', reads: true, input: object({ region: REGION }, ['region']),
    description: 'Shows the notes in a region of an instrument or drum track, as [start beat, length, pitch or drum, velocity].',
    run: ({ region: id }) => {
      const { track, region } = findMidi(id);
      const drums = isDrums(track);
      const notes = sorted(region.notes.filter((n) => inClip(region, n)).map((n) => ({ ...n, start: n.start - region.clipStart })));
      const named = (p: number) => (drums && PADS.find((d) => d.pitch === p || d.also.includes(p))?.name) || pitchName(p).replace('♯', '#');
      return {
        text: JSON.stringify({ track: track.name, pattern_beats: round(region.clipLength, 3), notes: notes.map((n) => [round(n.start, 3), round(n.duration, 3), named(n.pitch), Math.round(n.velocity * 127)]) }),
        label: `Read the notes in ${region.name}`,
      };
    },
  },
  {
    name: 'listen', reads: true,
    input: object({ track: text('Track id. Leave out to hear the whole song.'), from_bar: { ...BAR, description: 'Listen from here. Leave out for everything.' }, to_bar: { ...BAR, description: 'Listen until here' } }),
    description: 'Plays the song or one track to you, up to a minute at a time if you can hear, and reports what a listener would object to: synthesizers that do not belong, stiff playing, wrong notes, buried tracks, sections that never change, loudness and tone. Use it after writing the main parts and again when you think you are done, and fix what it finds. Takes a few seconds.',
    run: async ({ track: id, from_bar, to_bar }) => {
      const p = song();
      const track = id ? findTrack(id) : undefined;
      if (!(track ? track.regions : p.tracks.flatMap((t) => t.regions)).length) throw new Error('There is nothing to hear yet.');
      const from = from_bar === undefined ? undefined : fromBar(from_bar, p);
      const to = to_bar === undefined ? undefined : fromBar(to_bar, p);
      if ((from ?? 0) >= Math.min(to ?? Infinity, projectEnd(p))) throw new Error(`There is nothing there. The song ends at bar ${toBar(projectEnd(p), p)}, and to_bar must come after from_bar.`);
      const what = track ? { ...p, master: undefined, tracks: [{ ...track, muted: false, soloed: false }] } : p;
      const { lufs, peak, bands } = await studio.listen(what, from, to === undefined ? undefined : Math.min(to, projectEnd(p)));
      if (lufs < -65) return { text: 'It is silent. Check muted tracks, volumes and that regions have notes.', label: `Listened to ${track?.name ?? 'the song'}` };
      const whole = !track && from === undefined && to === undefined;
      const more = whole ? await listenClosely(p) : {};
      if (whole) heard = p;
      const middle = (bands[4] + bands[5] + bands[6] - TYPICAL[4] - TYPICAL[5] - TYPICAL[6]) / 3;
      return {
        text: JSON.stringify({
          loudness_lufs: round(lufs, 1), peak_db: round(peak, 1), ...(peak > 0 && { warning: 'It clips above 0 dB.' }),
          [track ? 'octave_levels_db' : 'octaves_compared_to_finished_songs_db']: Object.fromEntries(OCTAVES.map((hz, i) => [`${Math.round(hz)} Hz`, round(track ? bands[i] : bands[i] - TYPICAL[i] - middle, 1)])),
          ...more,
        }),
        label: `Listened to ${track?.name ?? 'the song'}`,
        hear: () => clip(what, from, to),
      };
    },
  },
  {
    name: 'set_song', description: "Changes the song's name, tempo, time signature, key, volume, or lyrics and notes.",
    input: object({
      name: text('Name'), bpm: num('Tempo. Recordings keep their speed.', 30, 300), beats_per_bar: num('Upper number of the time signature', 1, 16, 'integer'),
      beat_unit: text('Lower number of the time signature', ['2', '4', '8', '16']),
      key: text('Like "A min" or "E♭ maj"', ['maj', 'min'].flatMap((m) => ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'].map((n) => `${n} ${m}`))),
      volume_db: num('Volume of the whole song', -60, 6), lyrics_and_notes: text('Replaces all lyrics and notes. Keep what the user wrote unless they want it gone.'),
    }),
    run: (i) => {
      change((p) => ({
        ...p, name: i.name?.trim() || p.name, bpm: i.bpm ?? p.bpm, beatsPerBar: i.beats_per_bar ?? p.beatsPerBar, beatUnit: i.beat_unit ? Number(i.beat_unit) : p.beatUnit,
        key: i.key ?? p.key, masterVolume: i.volume_db === undefined ? p.masterVolume : toGain(i.volume_db), notes: i.lyrics_and_notes ?? p.notes,
      }));
      const what = [i.name && `name to ${i.name}`, i.bpm && `tempo to ${i.bpm}`, (i.beats_per_bar || i.beat_unit) && 'time signature', i.key && `key to ${i.key}`, i.volume_db !== undefined && 'volume', i.lyrics_and_notes !== undefined && 'lyrics'].filter(Boolean);
      return { text: 'Done.', label: `Set the ${what.join(', ') || 'song'}` };
    },
  },
  {
    name: 'add_track', description: 'Adds an empty track and returns its id. Use write_notes or write_beat to fill it. Recordings and imported files can only be added by the user.',
    input: object({
      type: text('audio, guitar and bass are for recordings. Guitar and bass start with an amp.', ['instrument', 'drums', 'audio', 'guitar', 'bass']),
      name: text('Name'), instrument: text('Needed for instrument and drums tracks', INSTRUMENTS.map((x) => x.id)), ...MIX,
    }, ['type', 'name']),
    run: (i) => {
      const midi = i.type === 'instrument' || i.type === 'drums';
      if (midi && !i.instrument) throw new Error('Say which instrument or drum kit it plays. get_choices describes them all.');
      const p = song();
      const track = i.type === 'guitar' || i.type === 'bass' ? newAmpTrack(i.type, p) : newTrack(midi ? 'midi' : 'audio', p, undefined, i.instrument ?? (i.type === 'drums' ? 'studio-kit' : 'piano'));
      if (midi && isDrums(track) !== (i.type === 'drums')) throw new Error(`${i.instrument} doesn't fit a track of type ${i.type}.`);
      const added = trackSettings(track, { ...i, instrument: midi ? undefined : i.instrument });
      change((q) => ({ ...q, tracks: [...q.tracks, added] }));
      studio.select([], added.id);
      return { text: `Added track ${short(added.id)}.${midi ? adviseInstrument(p, i.instrument ?? 'studio-kit') : ''}`, label: `Added ${added.name}` };
    },
  },
  {
    name: 'update_track', description: 'Changes a track: name, instrument, volume, pan, sound and so on. Only what you send changes.',
    input: object({
      track: TRACK, name: text('Name'), instrument: text('Instrument or drum kit', INSTRUMENTS.map((x) => x.id)), ...MIX,
      effects_on: flag('Switch all its effects on or off'), role: text('What it does in the song, which automatic mixing goes by', ROLES.map((r) => r.id)),
      position: num('Its place in the list, where 1 is the top', 1, 500, 'integer'),
    }, ['track']),
    run: (i) => {
      const track = findTrack(i.track);
      const updated = trackSettings(track, i);
      change((p) => {
        const tracks = p.tracks.map((t) => (t.id === track.id ? updated : t));
        if (i.position) tracks.splice(i.position - 1, 0, ...tracks.splice(tracks.findIndex((t) => t.id === track.id), 1));
        return { ...p, tracks };
      });
      return { text: `Done.${i.instrument ? adviseInstrument(song(), i.instrument) : ''}`, label: `Changed ${updated.name}` };
    },
  },
  {
    name: 'delete_track', description: 'Deletes a track with everything on it. Undo brings it back.', input: object({ track: TRACK }, ['track']),
    run: ({ track: id }) => {
      const track = findTrack(id);
      change((p) => ({ ...p, tracks: p.tracks.filter((t) => t.id !== track.id) }));
      return { text: 'Done.', label: `Deleted ${track.name}` };
    },
  },
  {
    name: 'write_notes',
    description: 'Writes a melody, chords, bass line or any other part on an instrument track, as a region that can repeat. It replaces whatever the track had in those bars. For drums, write_beat is easier.',
    input: object({
      track: TRACK, name: text('Name of the region, such as Verse chords'), start_bar: BAR, bars: num('Length of the written part', 0.25, 500),
      repeat: num('How many times it plays in a row. 1 if left out.', 1, 500, 'integer'), notes: NOTES,
    }, ['track', 'start_bar', 'bars', 'notes']),
    run: (i) => {
      const track = findTrack(i.track);
      if (track.kind !== 'midi') throw new Error('Notes need an instrument or drums track. This one is for recordings.');
      const p = song();
      const length = i.bars * barBeats(p);
      const notes = sorted(notesOf(i.notes));
      const late = notes.find((n) => n.start >= length - 1e-6);
      if (late) throw new Error(`A note starts at beat ${late.start}, but ${i.bars} bars end at beat ${length}. Beats count from 0 at the start of the region.`);
      const region = { ...midiRegion(notes, length, i.name?.trim() || track.name, fromBar(i.start_bar, p)), length: length * (i.repeat ?? 1) };
      put(track, region);
      const { id } = instrumentInfo(track.instrument);
      const [low, high] = naturalRange(id) ?? [0, 127];
      const shift = (track.instrument?.octave ?? 0) * 12;
      const outside = notes.filter((n) => n.pitch + shift < low || n.pitch + shift > high).length;
      const hint = outside ? ` Notes outside where ${id} sounds natural: ${outside}.${range(id)}` : '';
      return { text: `Wrote region ${short(region.id)} with ${notes.length} notes, ending at bar ${toBar(region.start + region.length, p)}.${hint}`, label: `Wrote ${notes.length} notes for ${track.name}` };
    },
  },
  {
    name: 'write_beat',
    description: 'Writes a drum pattern on a drums track, as a region that can repeat. It replaces whatever the track had in those bars. Each drum is a row of steps: x is a hit, X a loud hit, o a soft hit, and . a rest. Spaces and | are ignored. Shorter rows repeat to fill the pattern.',
    input: object({
      track: TRACK, name: text('Name of the region'), start_bar: BAR, bars: num('Length of the pattern', 1, 64, 'integer'),
      repeat: num('How many times it plays in a row. 1 if left out.', 1, 500, 'integer'),
      steps_per_beat: num('4 for sixteenths (default), 2 for eighths, 3 or 6 for triplets, 8 for fast hi-hat rolls', 1, 12, 'integer'),
      swing: num('0 is straight. 0.33 is a triplet feel.', 0, 0.5),
      rows: list(object({ drum: text('Drum', PADS.map((p) => p.name)), steps: text('Like x...x...x...x...') }, ['drum', 'steps']), 'One row per drum', 32),
    }, ['track', 'start_bar', 'bars', 'rows']),
    run: (i) => {
      const track = findTrack(i.track);
      if (!isDrums(track)) throw new Error('This needs a drums track.');
      const p = song();
      const size = 1 / (i.steps_per_beat ?? 4);
      const count = Math.round((i.bars * barBeats(p)) / size);
      const hit: Record<string, number> = { x: 95, X: 120, o: 55 };
      const notes: Note[] = i.rows.flatMap(({ drum, steps }: { drum: string; steps: string }) => {
        const row = steps.replace(/[\s|]/g, '');
        if (!/^[xXo.\-_]+$/.test(row)) throw new Error(`The row for ${drum} may only have x, X, o and . in it.`);
        if (row.length > count || count % row.length) throw new Error(`The row for ${drum} has ${row.length} steps, but ${i.bars} bars have ${count}. Use ${count}, or a number that divides it evenly.`);
        const { pitch } = PADS.find((d) => d.name === drum)!;
        return Array.from({ length: count }, (_, s) => s).filter((s) => hit[row[s % row.length]])
          .map((s) => ({ pitch, start: (s + (s % 2 ? i.swing ?? 0 : 0)) * size, duration: Math.min(size, 0.25), velocity: hit[row[s % row.length]] / 127 }));
      });
      const length = i.bars * barBeats(p);
      const region = { ...midiRegion(sorted(notes), length, i.name?.trim() || track.name, fromBar(i.start_bar, p)), length: length * (i.repeat ?? 1) };
      put(track, region);
      return { text: `Wrote region ${short(region.id)} with ${notes.length} hits, ending at bar ${toBar(region.start + region.length, p)}.`, label: `Wrote a beat for ${track.name}` };
    },
  },
  {
    name: 'edit_notes', description: 'Changes the notes already in a region: transpose, tighten to the grid, make louder or softer, add human feel, add or remove notes.',
    input: object({
      region: REGION, transpose: num('Semitones', -48, 48, 'integer'), velocity: num('Multiplies how hard the notes are played', 0.1, 4),
      quantize: num('Moves starts to a grid of this many beats, such as 0.25', 0.0625, 4), humanize: num('Small random changes in timing and velocity', 0, 1),
      remove: list(object({ from: num('Beat in the region', 0, 8000), to: num('Beat in the region', 0, 8000), pitch: text('Only this pitch') }, ['from', 'to']), 'Removes notes that start in these stretches', 200),
      add: NOTES,
    }, ['region']),
    run: (i) => {
      const { track, region } = findMidi(i.region);
      const at = region.clipStart;
      let r = region;
      for (const cut of i.remove ?? []) {
        const pitch = cut.pitch && readPitch(cut.pitch);
        r = { ...r, notes: r.notes.filter((n) => !(n.start >= at + cut.from - 1e-6 && n.start < at + cut.to - 1e-6 && (pitch === undefined || n.pitch === pitch))) };
      }
      if (i.transpose && isDrums(track)) throw new Error("Drums can't be transposed.");
      if (i.quantize) r = quantize(r, new Set(), i.quantize, (r.start - r.phase) % i.quantize);
      const wobble = () => (Math.random() * 2 - 1) * (i.humanize ?? 0);
      r = {
        ...r, notes: r.notes.map((n) => ({
          ...n, pitch: Math.min(127, Math.max(0, n.pitch + (i.transpose ?? 0))),
          velocity: Math.min(1, Math.max(0.01, n.velocity * (i.velocity ?? 1) * (1 + wobble() * 0.2))),
          start: inClip(r, n) && i.humanize ? Math.min(at + r.clipLength - MIN_NOTE, Math.max(at, n.start + wobble() * 0.04)) : n.start,
        })),
      };
      if (i.add?.length) {
        const added = notesOf(i.add);
        r = growTo(r, Math.max(...added.map((n) => n.start + MIN_NOTE)), barBeats(song()));
        if (added.some((n) => n.start >= r.clipLength)) throw new Error(`Some notes start after the pattern ends at beat ${r.clipLength}.`);
        r = { ...r, notes: sorted([...r.notes, ...added.map((n) => ({ ...n, start: n.start + at }))]) };
      }
      changeRegion(region.id, () => [r]);
      return { text: `Done. The region now has ${r.notes.filter((n) => inClip(r, n)).length} notes.`, label: `Edited the notes in ${region.name}` };
    },
  },
  {
    name: 'update_region', description: 'Moves, trims, repeats, renames or fades a region. Only what you send changes. Works on recordings too.',
    input: object({
      region: REGION, name: text('Name'), start_bar: BAR, track: text('Move it to this track, of the same kind'),
      trim_start_bar: { ...BAR, description: 'Cuts off or uncovers the beginning up to this bar, without moving the rest' }, trim_end_bar: { ...BAR, description: 'Cuts off or uncovers the end at this bar' },
      repeat_until_bar: { ...BAR, description: 'Repeats its content until this bar' },
      gain_db: num('Recordings only', -60, 24), fade_in: num('Seconds. Recordings only.', 0, 600), fade_out: num('Seconds. Recordings only.', 0, 600),
    }, ['region']),
    run: (i) => {
      const { track, region } = findRegion(i.region);
      const target = i.track ? findTrack(i.track) : track;
      if (target.kind !== region.kind) throw new Error(`${target.name} is another kind of track.`);
      const p = song();
      let r: Region = { ...region, name: i.name?.trim() || region.name };
      if (i.start_bar !== undefined) r = { ...r, start: fromBar(i.start_bar, p) };
      if (i.trim_start_bar !== undefined) r = moveStart(r, fromBar(i.trim_start_bar, p), p.bpm);
      if (i.trim_end_bar !== undefined) r = moveEnd(r, fromBar(i.trim_end_bar, p), p.bpm);
      if (i.repeat_until_bar !== undefined) r = loopTo(r, fromBar(i.repeat_until_bar, p), p.bpm);
      if (i.gain_db !== undefined || i.fade_in !== undefined || i.fade_out !== undefined) {
        if (r.kind !== 'audio') throw new Error('Only recordings have gain and fades. Use edit_notes to change how hard notes are played.');
        const fadeIn = Math.min(i.fade_in ?? r.fadeIn, r.length);
        r = { ...r, gain: i.gain_db === undefined ? r.gain : toGain(i.gain_db), fadeIn, fadeOut: Math.min(i.fade_out ?? r.fadeOut, r.length - fadeIn) };
      }
      change((q) => ({
        ...q, tracks: q.tracks.map((t) => {
          const rest = t.regions.filter((x) => x.id !== region.id);
          return t.id === target.id ? { ...t, regions: [...rest, r] } : rest.length < t.regions.length ? { ...t, regions: rest } : t;
        }),
      }));
      return { text: `It now plays from bar ${toBar(r.start, p)} to ${toBar(endBeat(r, p.bpm), p)}.`, label: `Changed ${r.name}` };
    },
  },
  {
    name: 'slice_region', description: 'Cuts a region in two at a bar.', input: object({ region: REGION, bar: BAR }, ['region', 'bar']),
    run: ({ region: id, bar }) => {
      const { region } = findRegion(id);
      const p = song();
      const parts = slice(region, fromBar(bar, p), p.bpm);
      if (parts.length < 2) throw new Error(`Bar ${bar} isn't inside that region.`);
      changeRegion(region.id, () => parts);
      return { text: `The parts are ${parts.map((r) => short(r.id)).join(' and ')}.`, label: `Sliced ${region.name}` };
    },
  },
  {
    name: 'copy_regions', description: 'Copies regions to another place, keeping their distance from each other. Good for building song sections. Replaces nothing, so pick free bars.',
    input: object({ regions: list(REGION, 'Region ids', 200), to_bar: { ...BAR, description: 'Where the earliest one lands' }, times: num('Number of copies in a row. 1 if left out.', 1, 100, 'integer') }, ['regions', 'to_bar']),
    run: ({ regions, to_bar, times = 1 }) => {
      const items = (regions as string[]).map(findRegion);
      if (!items.length) throw new Error('Say which regions to copy.');
      const p = song();
      const from = Math.min(...items.map((x) => x.region.start));
      // Whole bars, so that copies stay in time.
      const span = Math.max(1, Math.ceil((Math.max(...items.map((x) => endBeat(x.region, p.bpm))) - from) / barBeats(p) - 1e-6)) * barBeats(p);
      const copies = Array.from({ length: times }, (_, n) => items.map(({ track, region }) =>
        ({ track: track.id, region: { ...region, id: newId(), start: fromBar(to_bar, p) + n * span + region.start - from } }))).flat();
      change((q) => ({ ...q, tracks: q.tracks.map((t) => ({ ...t, regions: [...t.regions, ...copies.filter((c) => c.track === t.id).map((c) => c.region)] })) }));
      return { text: `Copies: ${copies.map((c) => short(c.region.id)).join(', ')}.`, label: `Copied ${items.length === 1 ? items[0].region.name : `${items.length} regions`}` };
    },
  },
  {
    name: 'delete_regions', description: 'Deletes regions. Undo brings them back.', input: object({ regions: list(REGION, 'Region ids', 500) }, ['regions']),
    run: ({ regions }) => {
      const ids = new Set((regions as string[]).map((id) => findRegion(id).region.id));
      change((p) => flatMapRegions(p, ids, () => []));
      return { text: 'Done.', label: `Deleted ${ids.size} region${ids.size === 1 ? '' : 's'}` };
    },
  },
  {
    name: 'merge_regions', description: 'Joins regions on one track into a single region.', input: object({ regions: list(REGION, 'Region ids', 200) }, ['regions']),
    run: async ({ regions }) => {
      const items = (regions as string[]).map(findRegion);
      if (items.length < 2 || items.some((x) => x.track.id !== items[0].track.id)) throw new Error('Choose at least two regions on the same track.');
      if (studio.state.recording) throw new Error('The user is recording. Wait until they have finished.');
      const before = song();
      studio.select(items.map((x) => x.region.id), items[0].track.id);
      await studio.mergeSelected();
      if (song() === before) throw new Error(studio.state.toast?.text ?? "The regions couldn't be merged.");
      return { text: `The new region is ${short([...studio.state.selection][0] ?? '')}.`, label: `Merged ${items.length} regions` };
    },
  },
  {
    name: 'set_effects', description: "Replaces a track's effects with these. An empty list removes them all. To change one, send the others as they are.",
    input: object({ track: TRACK, effects: EFFECT_LIST }, ['track', 'effects']),
    run: (i) => {
      const track = findTrack(i.track);
      const effects = readEffects(i.effects);
      changeTrack(track.id, (t) => ({ ...t, effects, preset: undefined, effectsOff: false }));
      return { text: 'Done.', label: effects.length ? `Set ${effects.length} effect${effects.length === 1 ? '' : 's'} on ${track.name}` : `Removed the effects from ${track.name}` };
    },
  },
  {
    name: 'save_preset', description: "Saves effects as one of the user's own presets, for use in any song. The user will see it in the Effects tab. A preset of theirs with the same name is replaced.",
    input: object({ name: text('Name'), effects: { ...EFFECT_LIST, description: 'The effects' }, track: text("Save this track's effects instead") }, ['name']),
    run: (i) => {
      const effects = i.effects ? readEffects(i.effects) : i.track ? findTrack(i.track).effects ?? [] : [];
      if (!effects.length || !i.name.trim()) throw new Error('A preset needs a name and at least one effect.');
      const name = i.name.trim().slice(0, 40);
      studio.addPreset(name, effects);
      return { text: 'Saved.', label: `Saved the preset ${name}` };
    },
  },
  {
    name: 'delete_preset', description: "Deletes one of the user's own presets. This can't be undone, so only do it when the user asked for exactly that.", input: object({ name: text('Name') }, ['name']),
    run: ({ name }) => {
      const preset = studio.settings.presets.find((p) => p.name.toLowerCase() === name.trim().toLowerCase());
      if (!preset) throw new Error(`The user has no preset called "${name}".`);
      studio.deletePreset(preset.id);
      return { text: 'Deleted.', label: `Deleted the preset ${preset.name}` };
    },
  },
  {
    name: 'set_drum_sound', description: 'Changes how one drum in a kit sounds.',
    input: object({ track: TRACK, drum: text('Drum', PADS.map((p) => p.name)), level: num('1 is normal', 0, 2), tune: num('Semitones', -12, 12), length: num('Shorter to longer', -1, 1) }, ['track', 'drum']),
    run: (i) => {
      const track = findTrack(i.track);
      if (!isDrums(track)) throw new Error('This needs a drums track.');
      const pad = PADS.findIndex((p) => p.name === i.drum);
      changeTrack(track.id, (t) => {
        const old = t.instrument!.pads?.[pad] ?? DEFAULT_PAD;
        return { ...t, instrument: { ...t.instrument!, pads: { ...t.instrument!.pads, [pad]: { level: i.level ?? old.level, tune: i.tune ?? old.tune, decay: i.length ?? old.decay } } } };
      });
      return { text: 'Done.', label: `Changed the ${i.drum.toLowerCase()} on ${track.name}` };
    },
  },
  {
    name: 'mix_and_master', description: 'Mixes and masters the song automatically, the way the Mix and master button does. Mixing sets every volume, pan and effect; mastering makes the whole song balanced and loud. Do it once the music is done. Takes up to a minute.',
    input: object({ mix: flag('Also balance the tracks. If false, only master.'), style: text('Mastering style', MASTER_STYLES.map((s) => s.id)) }, ['mix', 'style']),
    run: async ({ mix, style }) => {
      if (studio.state.recording || studio.state.busy) throw new Error('OpenRiff is busy with something else. Try again in a moment.');
      const before = song();
      await studio.finish({ mix, style });
      const { master } = song();
      if (song() === before || !master) throw new Error(studio.state.toast?.text ?? "The song couldn't be mastered.");
      const { result } = master;
      return { text: `Done.${result ? ` Loudness ${round(result.lufs, 1)} LUFS, peak ${round(result.peak, 1)} dB.` : ''}`, label: mix ? 'Mixed and mastered the song' : 'Mastered the song' };
    },
  },
  {
    name: 'set_master', description: 'Adjusts the dials of the master, or switches it on or off. The song must have been mastered first.',
    input: object({ on: flag('On or off'), ...Object.fromEntries(MASTER_DIALS.map((d) => [d.name, num(`${d.label}. ${d.reset} is neutral.`, d.min, d.max)])) }),
    run: ({ on, ...dials }) => {
      const { master } = song();
      if (!master) throw new Error('The song has no master yet. Use mix_and_master first.');
      change((p) => ({ ...p, master: { ...master, on: on ?? master.on, params: { ...master.params, ...dials }, result: undefined } }));
      return { text: 'Done.', label: on === false ? 'Switched the master off' : 'Adjusted the master' };
    },
  },
  {
    name: 'playback', description: 'Plays or stops the song for the user, or sets the repeated section and metronome.',
    input: object({ action: text('What to do', ['play', 'stop']), from_bar: { ...BAR, description: 'Move the playhead here first' }, repeat: flag('Repeat a section on or off'), repeat_from_bar: BAR, repeat_to_bar: BAR, metronome: flag('On or off') }),
    run: async (i) => {
      if (studio.state.recording) throw new Error('The user is recording. Wait until they have finished.');
      const p = song();
      if (i.repeat !== undefined || i.repeat_from_bar !== undefined || i.repeat_to_bar !== undefined) {
        const { cycle } = studio.state;
        const start = i.repeat_from_bar === undefined ? cycle.start : fromBar(i.repeat_from_bar, p);
        const end = i.repeat_to_bar === undefined ? cycle.end : fromBar(i.repeat_to_bar, p);
        if (end <= start) throw new Error('The repeated section must end after it starts.');
        studio.setCycle({ on: i.repeat ?? true, start, end });
      }
      if (i.metronome !== undefined) studio.setMetronome(i.metronome);
      if (i.action === 'stop') studio.stop();
      if (i.from_bar !== undefined) studio.seek(fromBar(i.from_bar, p));
      if (i.action === 'play') await studio.play();
      return { text: 'Done.', label: i.action === 'play' ? 'Started playing' : i.action === 'stop' ? 'Stopped playing' : 'Changed playback' };
    },
  },
  {
    name: 'undo', description: 'Undoes or redoes the latest changes, also those the user made.',
    input: object({ steps: num('1 if left out', 1, 100, 'integer'), redo: flag('Redo instead') }),
    run: ({ steps = 1, redo = false }) => {
      if (studio.state.recording) throw new Error('The user is recording. Wait until they have finished.');
      let done = 0;
      while (done < steps && (redo ? studio.state.canRedo : studio.state.canUndo)) {
        if (redo) studio.redo();
        else studio.undo();
        done++;
      }
      if (!done) throw new Error(`There is nothing to ${redo ? 'redo' : 'undo'}.`);
      return { text: `${redo ? 'Redid' : 'Undid'} ${done}.`, label: `${redo ? 'Redid' : 'Undid'} ${done} change${done === 1 ? '' : 's'}` };
    },
  },
  {
    name: 'download', description: 'Saves the song to a file on the user\'s device. Only when they ask for it.',
    input: object({ what: text('mix is one WAV file, tracks is a zip with one per track, project can be opened in OpenRiff again', ['mix', 'tracks', 'project']) }, ['what']),
    run: async ({ what }) => {
      if (studio.state.busy) throw new Error('OpenRiff is busy with something else. Try again in a moment.');
      if (what !== 'project' && !song().tracks.some((t) => t.regions.length)) throw new Error('There is nothing to download yet.');
      await (what === 'mix' ? studio.downloadMix(24) : what === 'tracks' ? studio.downloadStems(24) : studio.downloadProject());
      return { text: studio.state.toast?.text ?? 'The user closed the save window without saving.', label: 'Prepared a download' };
    },
  },
  {
    name: 'projects', description: "Lists the user's saved songs, opens one, or starts a new empty one. The current song is saved first. Only switch songs when the user asks.",
    input: object({ action: text('What to do', ['list', 'open', 'new']), id: text('Id of the song to open') }, ['action']),
    run: async ({ action, id }) => {
      if (studio.state.recording) throw new Error('The user is recording. Wait until they have finished.');
      if (action === 'new') {
        await studio.newProject();
        return { text: 'Opened a new, empty song.', label: 'Started a new song' };
      }
      await studio.save();
      const all = await listProjects();
      if (action === 'list') return { text: JSON.stringify(all.map((p) => ({ id: short(p.id), name: p.project.name, saved: new Date(p.saved).toISOString(), tracks: p.project.tracks.length }))), label: 'Looked at your songs' };
      const found = all.filter((p) => id && id.length >= 6 && p.id.startsWith(id));
      if (found.length !== 1) throw new Error('There is no such song. Use action "list" to see their ids.');
      await studio.openSaved(found[0]);
      return { text: `Opened ${found[0].project.name}.`, label: `Opened ${found[0].project.name}` };
    },
  },
];

const BY_NAME = new Map(ACTIONS.map((a) => [a.name, a]));

export interface Outcome extends Result {
  failed: boolean;
}

let queue: Promise<unknown> = Promise.resolve();

/** Runs an action for an AI, one at a time. Mistakes come back as text it can correct itself from. */
export function perform(name: string, input: unknown): Promise<Outcome> {
  const outcome = queue.then(() => run(name, input));
  queue = outcome;
  return outcome;
}

async function run(name: string, input: unknown): Promise<Outcome> {
  const action = BY_NAME.get(name);
  try {
    if (!action) throw new Error(`There is no action "${name}".`);
    if (!studio.state.ready) throw new Error('OpenRiff is still starting. Try again in a moment.');
    return { ...(await action.run(check(action.input, input ?? {}))), failed: false };
  } catch (e) {
    return { text: `That didn't work: ${e instanceof Error ? e.message : e}`, label: `Tried ${name.replaceAll('_', ' ')}, but it didn't work`, failed: true };
  }
}
