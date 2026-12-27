import { OCTAVES, type Analysis } from '../audio/analysis';
import { newEffect } from './effects';
import { instrumentInfo, isDrums } from './instruments';
import type { Effect, EffectType, Role, Track } from './types';

export const ROLES: { id: Role; name: string }[] = [
  { id: 'vocal', name: 'Vocals' }, { id: 'drums', name: 'Drums' }, { id: 'bass', name: 'Bass' }, { id: 'guitar', name: 'Guitar' },
  { id: 'keys', name: 'Keys' }, { id: 'lead', name: 'Lead' }, { id: 'pad', name: 'Pads and strings' }, { id: 'music', name: 'Loop or backing' },
];

const BY_INSTRUMENT: Record<string, Role> = {
  guitar: 'guitar', harp: 'keys', strings: 'pad', pad: 'pad', bass: 'bass', 'synth-bass': 'bass', 'sub-bass': 'bass',
  classic: 'keys', 'saw-lead': 'lead', 'square-lead': 'lead', brass: 'lead', pluck: 'lead',
};
const BY_NAME: [RegExp, Role][] = [
  [/\b(vox|vocals?|voice|sing(ing|er)?|rap|choir|harmon(y|ies)|adlibs?)\b/i, 'vocal'],
  [/\b(drums?|beat|kick|snare|hats?|hi-?hats?|perc(ussion)?|clap|break)\b/i, 'drums'],
  [/\b(bass|808|sub)\b/i, 'bass'], [/\b(guitar|gtr)\b/i, 'guitar'], [/\b(piano|keys|organ|rhodes)\b/i, 'keys'],
  [/\b(lead|solo|melody)\b/i, 'lead'], [/\b(pad|strings)\b/i, 'pad'], [/\b(loop|backing|instrumental|sample)\b/i, 'music'],
];

/** What a track does in the song, or `null` if only listening can tell. */
export function knownRole(t: Track): Role | null {
  if (t.role) return t.role;
  if (t.source) return t.source;
  if (t.kind === 'midi') return isDrums(t) ? 'drums' : BY_INSTRUMENT[instrumentInfo(t.instrument).id] ?? 'keys';
  return BY_NAME.find(([word]) => word.test(t.name))?.[1] ?? null;
}

/** Guesses from the sound of a recording or file. */
export function heardRole({ bands, lufs, peak }: Analysis): Role {
  const power = (from: number, to: number) => OCTAVES.reduce((sum, hz, i) => (hz >= from && hz <= to ? sum + 10 ** (bands[i] / 10) : sum), 0);
  const all = power(0, 20000);
  if (power(8000, 20000) > all * 0.5) return 'drums';
  if (power(0, 300) > all * 0.9 && power(2000, 20000) < all * 0.004) return 'bass';
  // Voices have next to nothing this low.
  if (power(0, 70) > power(500, 1000) * 0.4) return peak - lufs > 14 ? 'drums' : 'music';
  return 'vocal';
}

interface Recipe {
  /** Loudness in the mix, in LUFS. */
  level: number;
  eq: { lowCut: number; low?: number; mid?: number; midHz?: number; high?: number };
  /** Threshold is relative to the track's own loudness. */
  comp: { over: number; ratio: number; attack: number; release: number };
  more?: [EffectType, Record<string, number>][];
}

// All in the same room, so the tracks belong together.
const ROOM = { decay: 1.7, size: 0.55, tone: 0.5 };

const RECIPES: Record<Role, Recipe> = {
  vocal: {
    level: -20, eq: { lowCut: 95, mid: -2, midHz: 320, high: 3 }, comp: { over: 2, ratio: 3.5, attack: 5, release: 90 },
    more: [['de-esser', { frequency: 6000, sensitivity: 0.5, range: 7 }], ['delay', { rhythm: 3, feedback: 0.22, tone: 0.35, mix: 0.05, pingPong: 1 }], ['reverb', { ...ROOM, preDelay: 38, mix: 0.11 }]],
  },
  drums: { level: -20, eq: { lowCut: 28, low: 1.5, mid: -2.5, midHz: 380, high: 2 }, comp: { over: 7, ratio: 3, attack: 28, release: 90 }, more: [['reverb', { ...ROOM, decay: 0.7, size: 0.3, preDelay: 4, mix: 0.05 }]] },
  bass: { level: -23, eq: { lowCut: 32, mid: 1.5, midHz: 800 }, comp: { over: 2, ratio: 4, attack: 18, release: 140 }, more: [['distortion', { character: 0, drive: 9, tone: 0.45, mix: 0.2 }]] },
  guitar: { level: -25, eq: { lowCut: 95, mid: -1.5, midHz: 350, high: 1.5 }, comp: { over: 5, ratio: 2.2, attack: 15, release: 130 }, more: [['reverb', { ...ROOM, preDelay: 15, mix: 0.09 }]] },
  keys: { level: -25, eq: { lowCut: 90, mid: -2, midHz: 300, high: 1.5 }, comp: { over: 6, ratio: 2, attack: 20, release: 160 }, more: [['reverb', { ...ROOM, preDelay: 15, mix: 0.1 }]] },
  lead: { level: -23, eq: { lowCut: 130, mid: 1, midHz: 2500, high: 1 }, comp: { over: 5, ratio: 2.5, attack: 12, release: 120 }, more: [['delay', { rhythm: 4, feedback: 0.3, tone: 0.45, mix: 0.08, pingPong: 1 }], ['reverb', { ...ROOM, preDelay: 20, mix: 0.1 }]] },
  pad: { level: -28, eq: { lowCut: 150, mid: -2, midHz: 350 }, comp: { over: 6, ratio: 1.8, attack: 30, release: 250 }, more: [['reverb', { ...ROOM, decay: 2.8, preDelay: 25, mix: 0.18 }]] },
  music: { level: -21, eq: { lowCut: 25 }, comp: { over: 6, ratio: 1.6, attack: 30, release: 180 } },
};

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** The user's own effects on a track, without the ones that mixing added. */
export const ownEffects = (t: Track) => (t.effects ?? []).filter((e) => !e.auto).map((e) => (t.effectsOff ? { ...e, on: false } : e));

/**
 * The effects that fit a track, set from how it sounds with only the user's own.
 * `roles` are those of all tracks in the song.
 */
export function mixEffects(t: Track, role: Role, a: Analysis, roles: Role[]): Effect[] {
  const { eq, comp, more = [] } = RECIPES[role];
  const own = ownEffects(t);
  const level = (hz: number) => a.bands[OCTAVES.indexOf(hz)];
  // Clear out more if it's muddy, and add less brightness if it's already bright.
  const mud = (level(250) + level(500)) / 2 - (level(1000) + level(2000)) / 2;
  const bright = level(8000) - level(1000);
  const alone = !roles.includes('bass') && !roles.includes('drums') && !roles.includes('music');
  const settings = {
    ...eq,
    // Only make room at the bottom if something else needs it.
    lowCut: alone && role !== 'vocal' && role !== 'lead' ? Math.min(eq.lowCut, 35) : eq.lowCut,
    mid: (eq.mid ?? 0) < 0 ? clamp((eq.mid ?? 0) - (mud - 5) * 0.2, -5, 0) : eq.mid ?? 0,
    high: clamp((eq.high ?? 0) - Math.max(0, bright + 8) * 0.3, 0, 4),
  };
  const threshold = clamp(a.lufs + comp.over, -60, 0);
  const wanted: [EffectType, Record<string, number>][] = [
    ['eq', settings],
    ['compressor', { threshold, ratio: comp.ratio, attack: comp.attack, release: comp.release, gain: clamp(-20 - a.lufs, 0, 24) }],
    ...more,
  ];
  const has = (type: EffectType) => own.some((e) => e.type === type && e.on);
  const auto = wanted.filter(([type]) => type === 'eq' || !has(type)).map(([type, params]) => ({ ...newEffect(type, params), auto: true }));
  // What shapes the tone comes before echoes, also the user's own.
  const space = (e: Effect) => e.type === 'reverb' || e.type === 'delay';
  const all = [...own, ...auto];
  return [...all.filter((e) => !space(e)), ...all.filter(space)];
}

/** Volume for each track, from how loud it is with its new effects. */
export function mixVolumes(tracks: { role: Role; lufs: number }[]): number[] {
  const lead = tracks.some((t) => t.role === 'vocal');
  const gains = tracks.map(({ role, lufs }) => {
    const same = tracks.filter((t) => t.role === role).length;
    // Several of a kind share the space of one, and the lead takes over if nobody sings.
    const level = RECIPES[role].level - 7 * Math.log10(same) + (!lead && role === 'lead' ? 2 : 0);
    return level - lufs;
  });
  // The faders end at +6 dB. The balance matters more than the level.
  const over = Math.max(0, Math.max(...gains) - 6);
  return gains.map((g) => 10 ** ((g - over) / 20));
}

/** Spreads the instruments out, and keeps what carries the song in the middle. */
export function mixPans(roles: Role[]): number[] {
  const wide: Partial<Record<Role, number>> = { guitar: 0.45, keys: 0.25, lead: 0.15, pad: 0.3 };
  let side = -1;
  const count = roles.filter((r) => wide[r]).length;
  return roles.map((role) => {
    const pan = wide[role];
    if (!pan || count < 2) return 0;
    side = -side;
    return side * pan;
  });
}

