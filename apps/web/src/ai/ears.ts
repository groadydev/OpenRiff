import { instrumentInfo, isDrums, type InstrumentInfo, INSTRUMENTS } from '../model/instruments';
import { inClip, pitchName } from '../model/notes';
import { barBeats, projectEnd } from '../model/project';
import { lengthInBeats } from '../model/regions';
import { naturalRange, SOUNDS } from '../model/sounds';
import { encodeWav } from '../files/wav';
import type { MidiRegion, Project, SampleData, Track } from '../model/types';
import { studio } from '../studio';
import { bestGenre, type Entry } from './genres';

// What an AI gets to know about how the song sounds: the sound itself for those that can hear,
// and for everyone a list of what a listener would object to.

// --- The genre being written in ---------------------------------------------------

let current: { song: string; genres: Entry[] } | null = null;

/** Remembers what the song should sound like. */
export function rememberGenres(queries: string[]) {
  const genres = queries.flatMap((q) => bestGenre(q) ?? []);
  if (genres.length) current = { song: studio.state.project.id, genres };
}

const genresOf = (p: Project) => (current?.song === p.id ? current.genres : []);

// --- Synths where a real instrument belongs ------------------------------------------

const info = (id: string) => INSTRUMENTS.find((i) => i.id === id)!;
/** Organs are synthesized too, but sound like what they are. */
const isSynth = (i: InstrumentInfo) => !SOUNDS[i.id] && i.role !== 'drums' && i.group !== 'Effects and textures' && !/organ/.test(i.id);
const pitched = (ids: string[]) => ids.map(info).filter((i) => i.role !== 'drums' && i.group !== 'Effects and textures');

function palette(genres: Entry[]) {
  const own = pitched(genres.flatMap((e) => e.genre.sounds));
  const all = [...new Set([...own, ...pitched(genres.flatMap((e) => e.family.sounds))])];
  // Genres made of synths may use any of them.
  return { own, all, electronic: own.filter(isSynth).length > own.length / 2 };
}

const nameOf = (genres: Entry[]) => genres.map((e) => e.genre.name).join(' and ');

/** What to say about choosing an instrument, or nothing if it fits. */
export function adviseInstrument(p: Project, id: string): string {
  const chosen = info(id);
  if (!isSynth(chosen)) return '';
  const genres = genresOf(p);
  if (!genres.length) return ` ${chosen.name} is a synthesizer. Look up the genre with genre_guide to check that it belongs, and use a recorded instrument if it doesn't.`;
  const { own, all, electronic } = palette(genres);
  if (electronic || all.includes(chosen)) return '';
  const real = all.filter((i) => !isSynth(i));
  const same = real.filter((i) => i.role === chosen.role);
  // A lead synth can also be playing chords, so the others are worth naming too.
  const better = [...new Set([...same, ...own.filter((i) => !isSynth(i))])].map((i) => i.id);
  return ` ${chosen.name} is a synthesizer, which ${nameOf(genres)} doesn't normally use.${better.length ? ` Change it with update_track to whichever of these fits the part: ${better.join(', ')}.` : ''} Keep it only if the user asked for a synth.`;
}

// --- What a listener would object to ---------------------------------------------------

const LETTERS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
/** With the raised sixth and seventh, which minor songs borrow all the time. */
const MINOR = [0, 2, 3, 5, 7, 8, 9, 10, 11];

function notesInKey(key?: string): Set<number> | null {
  const [, letter, accidental, mode] = /^([A-G])([♯♭]?) (maj|min)$/.exec(key ?? '') ?? [];
  if (!letter) return null;
  const root = LETTERS[letter] + (accidental === '♯' ? 1 : accidental ? -1 : 0);
  return new Set((mode === 'maj' ? MAJOR : MINOR).map((n) => (root + n + 12) % 12));
}

const written = (t: Track) => t.regions.flatMap((r) => (r.kind === 'midi' ? r.notes.filter((n) => inClip(r as MidiRegion, n)) : []));

/** Finds problems in what is written, in order of importance. */
export function findProblems(p: Project): string[] {
  const problems: string[] = [];
  const playing = p.tracks.filter((t) => !t.muted && t.regions.length);
  const midi = playing.filter((t) => t.kind === 'midi');
  const parts = midi.filter((t) => !isDrums(t) && instrumentInfo(t.instrument).group !== 'Effects and textures');
  const genres = genresOf(p);
  const synths = parts.filter((t) => isSynth(instrumentInfo(t.instrument)));
  const called = (tracks: Track[]) => tracks.map((t) => `${t.name} (${instrumentInfo(t.instrument).id})`).join(', ');

  if (genres.length) {
    const { all, electronic } = palette(genres);
    const wrong = electronic ? [] : synths.filter((t) => !all.includes(instrumentInfo(t.instrument)));
    const real = all.filter((i) => !isSynth(i)).map((i) => i.id);
    if (wrong.length) problems.push(`Synthesizers where ${nameOf(genres)} would have real instruments: ${called(wrong)}. Change them with update_track. This style uses: ${real.join(', ')}.`);
    else if (parts.length > 2 && synths.length === parts.length) {
      problems.push(`Every part is a synthesizer: ${called(synths)}. That sounds flat and dated. ${real.length ? `Give at least one part to a recorded instrument that suits the style, such as ${real.join(', ')}` : 'Give one part to a recorded instrument, such as a piano, guitar, bass, strings or voice'}, unless the user wants only synths.`);
    }
    if (!midi.some(isDrums) && !playing.some((t) => t.kind === 'audio') && genres.every((e) => e.genre.groove !== 'none')) problems.push(`There are no drums, but ${nameOf(genres)} normally has them.`);
  } else if (synths.length > 1 && synths.length > parts.length / 2) {
    problems.push(`Most parts are synthesizers: ${called(synths)}. Look up the genre with genre_guide, and use recorded instruments wherever a real band would play.`);
  }

  const stiff = midi.filter((t) => {
    const notes = written(t);
    return notes.length >= 8 && new Set(notes.map((n) => Math.round(n.velocity * 127))).size === 1;
  });
  if (stiff.length) problems.push(`Every note is equally loud, which sounds like a machine: ${called(stiff)}. Vary the velocity, for example with edit_notes.`);

  const scale = notesInKey(p.key);
  for (const t of parts) {
    const notes = written(t);
    const shift = (t.instrument?.octave ?? 0) * 12;
    const range = naturalRange(instrumentInfo(t.instrument).id);
    const outside = range ? notes.filter((n) => n.pitch + shift < range[0] || n.pitch + shift > range[1]) : [];
    if (range && outside.length) problems.push(`${t.name} has ${outside.length} notes where ${instrumentInfo(t.instrument).id} sounds unnatural. Its range is ${range.map((n) => pitchName(n).replace('♯', '#')).join('-')}.`);
    const foreign = scale ? notes.filter((n) => !scale.has(n.pitch % 12)) : [];
    if (notes.length >= 8 && foreign.length > notes.length * 0.2) {
      problems.push(`${Math.round((100 * foreign.length) / notes.length)}% of the notes in ${t.name} are outside ${p.key}. If that isn't on purpose, they sound wrong.`);
    }
  }

  const block = barBeats(p) * 4;
  const blocks = Math.floor(projectEnd(p) / block);
  if (blocks >= 6 && playing.length > 1) {
    const sets = new Set(Array.from({ length: blocks }, (_, i) =>
      playing.filter((t) => t.regions.some((r) => r.start < (i + 1) * block - 0.01 && r.start + lengthInBeats(r, p.bpm) > i * block + 0.01)).map((t) => t.id).join()));
    if (sets.size === 1) problems.push('The same tracks play from beginning to end. Leave some out in the intro and verses, so that other sections feel bigger.');
  }
  return problems;
}

// --- The sound itself ---------------------------------------------------------------------

/** How much an AI gets to hear at once. */
const MOST_SECONDS = 60;
const RATE = 24000;

/** The minute where the most is going on, starting on a bar. */
function busiest(p: Project, beats: number): number {
  const bar = barBeats(p);
  const regions = p.tracks.filter((t) => !t.muted).flatMap((t) => t.regions).filter((r) => r.kind === 'midi');
  const last = Math.max(0, Math.ceil((projectEnd(p) - beats) / bar));
  let best = { at: 0, much: -1 };
  for (let i = 0; i <= last; i++) {
    const from = i * bar;
    const much = regions.reduce((sum, r) => sum + Math.max(0, Math.min(r.start + r.length, from + beats) - Math.max(r.start, from)), 0);
    if (much > best.much + 0.01) best = { at: from, much };
  }
  return best.at;
}

export interface Clip {
  /** A mono WAV file in base64. */
  data: string;
  about: string;
}

/**
 * Plays a part of the song for an AI. The user's own recordings, such as their voice, are left
 * out, since they haven't agreed to send those anywhere.
 */
export async function clip(p: Project, from?: number, to?: number): Promise<Clip | undefined> {
  const tracks = p.tracks.filter((t) => t.kind === 'midi');
  if (!tracks.some((t) => t.regions.length)) return undefined;
  const most = (MOST_SECONDS * p.bpm) / 60;
  const start = from ?? busiest(p, most);
  const end = Math.min(to ?? projectEnd(p), projectEnd(p), start + most);
  if (end <= start) return undefined;
  const wav = toWav(await smaller(await studio.bounce({ ...p, tracks }, start, end)));
  let binary = '';
  for (let i = 0; i < wav.length; i += 32768) binary += String.fromCharCode(...wav.subarray(i, i + 32768));
  const bar = (beat: number) => Number((beat / barBeats(p) + 1).toFixed(2));
  const left = tracks.length < p.tracks.length ? " The user's own recordings are left out." : '';
  return { data: btoa(binary), about: `This is the sound of bars ${bar(start)} to ${bar(end)}.${left} Listen the way a producer would: do the instruments sound right for the style, does the groove work, does anything clash or stick out?` };
}

/** One channel at a lower rate, which is what AIs listen to anyway. */
async function smaller({ rate, channels }: SampleData): Promise<Float32Array> {
  const frames = channels[0].length;
  const context = new OfflineAudioContext(1, Math.max(1, Math.ceil((frames * RATE) / rate)), RATE);
  const buffer = context.createBuffer(channels.length, frames, rate);
  channels.forEach((ch, i) => buffer.copyToChannel(ch as Float32Array<ArrayBuffer>, i));
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(context.destination);
  source.start();
  return (await context.startRendering()).getChannelData(0);
}

const toWav = (sound: Float32Array) => encodeWav({ rate: RATE, channels: [sound as Float32Array<ArrayBuffer>] }, 16);
