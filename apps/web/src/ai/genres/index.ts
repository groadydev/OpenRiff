import electronic from './electronic';
import type { Family, Genre } from './family';
import { GROOVES } from './grooves';
import popular from './popular';
import roots from './roots';

export const FAMILIES: Family[] = [...popular, ...electronic, ...roots];

const ENTRIES = FAMILIES.flatMap((family) => family.genres.map((genre) => ({ family, genre })));
export type Entry = (typeof ENTRIES)[number];

const simple = (text: string) => ` ${text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim()} `;
const joined = (text: string) => simple(text).replace(/ /g, '');
const names = (g: Genre) => [g.name, ...g.also];

/** The genres that best fit what someone calls them, best first. */
export function findGenres(query: string, most = 3): Entry[] {
  const wanted = simple(query);
  const words = wanted.trim().split(' ').filter((w) => !['music', 'song', 'beat', 'type', 'style', 'and', 'a', 'the'].includes(w));
  if (!wanted.trim()) return [];
  const score = ({ family, genre }: Entry) => {
    let best = 0;
    names(genre).forEach((name, i) => {
      const n = simple(name);
      // The main name wins over other names for the same thing.
      const main = i ? 0 : 5;
      // In "lofi hip hop", the narrower genre is the one that is meant.
      const broad = family.genres[0] === genre ? 200 : 0;
      if (joined(name) === joined(query)) best = Math.max(best, 1000 + main);
      else if (wanted.includes(n)) best = Math.max(best, 500 + n.length + main - broad);
      else if (n.includes(wanted)) best = Math.max(best, 300 - n.length + main);
      else {
        const shared = words.filter((w) => n.includes(` ${w} `)).length;
        if (shared) best = Math.max(best, (100 * shared) / Math.max(words.length, n.trim().split(' ').length) + main);
      }
    });
    if (best < 300 && words.length) {
      const about = simple(`${family.name} ${genre.about}`);
      best += (40 * words.filter((w) => about.includes(` ${w} `)).length) / words.length;
    }
    return best;
  };
  const found = ENTRIES.map((e) => ({ e, s: score(e) })).filter((x) => x.s >= 20).sort((a, b) => b.s - a.s);
  // An exact name needs no alternatives.
  return found.slice(0, found[0]?.s >= 1000 ? 1 : most).map((x) => x.e);
}

/** The genre that a name most likely means. */
export const bestGenre = (query: string): Entry | undefined => findGenres(query)[0];

/** The genres that a description mentions by name, at most three. */
export function mentionedGenres(description: string): Entry[] {
  const said = simple(description);
  const found = ENTRIES.flatMap((e) => {
    const length = Math.max(0, ...names(e.genre).map(simple).filter((n) => said.includes(n)).map((n) => n.length));
    return length ? [{ e, length }] : [];
  }).sort((a, b) => b.length - a.length);
  // "Deep house" isn't also "house".
  const kept: { e: Entry; name: string }[] = [];
  for (const { e } of found) {
    const name = names(e.genre).map(simple).filter((n) => said.includes(n)).sort((a, b) => b.length - a.length)[0];
    if (!kept.some((k) => k.name.includes(name))) kept.push({ e, name });
  }
  return kept.slice(0, 3).map((k) => k.e);
}

function describeGroove(id: string): string {
  const g = GROOVES.get(id)!;
  const swing = g.swing ? `, swing ${g.swing}` : '';
  return `Drum pattern "${id}" for write_beat: time signature ${g.meter}, bars ${g.bars}, steps_per_beat ${g.stepsPerBeat}${swing}\n${g.rows.map((r) => `  ${r.drum}: ${r.steps}`).join('\n')}`;
}

/** All that an AI needs to know to write in a genre. */
export function describeGenre({ family, genre }: Entry): string {
  return [
    `# ${genre.name}${genre.also.length ? ` (also: ${genre.also.join(', ')})` : ''}, a kind of ${family.name}`,
    genre.about,
    `Tempo: ${genre.bpm[0]}-${genre.bpm[1]} BPM`,
    `Instruments, by id: ${genre.sounds.join(', ')}`,
    genre.groove === 'none' ? 'Drums: usually no drum kit.' : describeGroove(genre.groove),
    `In ${family.name} generally (what is said above comes first):`,
    `- Character: ${family.about}`,
    `- Harmony: ${family.harmony}`,
    `- Bass: ${family.bass}`,
    `- Melody: ${family.melody}`,
    `- Form: ${family.form}`,
    `- Mastering style and mix: ${family.mix}`,
    `- Avoid: ${family.avoid}`,
  ].join('\n');
}

export const listGenres = () => FAMILIES.map((f) => `${f.name}: ${f.genres.map((g) => g.name).join(', ')}`).join('\n');

/** Answers a question about one or more genres, such as "liquid drum and bass". */
export function lookUpGenres(queries: string[]): string {
  if (!queries.length) return `Look up any of these by name:\n${listGenres()}`;
  return queries.map((q) => {
    const found = findGenres(q);
    if (!found.length) return `Nothing is called "${q}". Look up the closest of these instead, and combine it with what you know for certain:\n${listGenres()}`;
    const [best, ...others] = found;
    return describeGenre(best) + (others.length ? `\nIf that isn't what "${q}" means, look up: ${others.map((o) => o.genre.name).join(', ')}.` : '');
  }).join('\n\n');
}
