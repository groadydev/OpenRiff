import { expect, test } from 'vitest';
import { INSTRUMENTS } from '../../model/instruments';
import { FAMILIES, findGenres, lookUpGenres } from '.';
import { GROOVES } from './grooves';
import { MASTER_STYLES } from '../../model/master';

const ids = new Set(INSTRUMENTS.map((i) => i.id));
const genres = FAMILIES.flatMap((f) => f.genres);

test('genres only mention sounds and drum patterns that exist', () => {
  const wrong = [
    ...FAMILIES.flatMap((f) => f.sounds.filter((s) => !ids.has(s)).map((s) => `${f.name}: ${s}`)),
    ...FAMILIES.filter((f) => !MASTER_STYLES.some((s) => f.mix.startsWith(s.id))).map((f) => `${f.name}: ${f.mix}`),
    ...genres.flatMap((g) => g.sounds.filter((s) => !ids.has(s)).map((s) => `${g.name}: ${s}`)),
    ...genres.filter((g) => g.groove !== 'none' && !GROOVES.has(g.groove)).map((g) => `${g.name}: ${g.groove}`),
    ...genres.filter((g) => !(g.bpm[0] > 30 && g.bpm[1] >= g.bpm[0] && g.bpm[1] <= 300) || !g.about).map((g) => `${g.name}: ${g.bpm}`),
  ];
  expect(wrong).toEqual([]);
});

test('drum patterns fit their bars', () => {
  for (const g of GROOVES.values()) {
    const [beats, unit] = g.meter.split('/').map(Number);
    const steps = ((beats * 4) / unit) * g.stepsPerBeat * g.bars;
    for (const r of g.rows) {
      expect(r.drum, g.id).toBeTruthy();
      expect(r.steps, g.id).toMatch(/^[xXo.]+$/);
      expect(steps % r.steps.length, `${g.id} ${r.drum}`).toBe(0);
    }
  }
});

test('every name leads to its own genre', () => {
  const all = genres.flatMap((g) => [g.name, ...g.also]);
  const twice = all.filter((n, i) => all.findIndex((x) => x.toLowerCase() === n.toLowerCase()) !== i);
  expect(twice).toEqual([]);
  for (const g of genres) expect(findGenres(g.name)[0].genre.name).toBe(g.name);
});

test('people can write genres their own way', () => {
  const first = (q: string) => findGenres(q)[0]?.genre.name;
  expect(first('DnB')).toBe('Drum and bass');
  expect(first('lofi hip hop beat')).toBe('Lo-fi hip-hop');
  expect(first('synth wave')).toBe('Synthwave');
  expect(first('a dark uk drill song')).toBe('Drill');
  expect(first('Reggaetón')).toBe('Reggaeton');
  expect(first('90s boom bap')).toBe('Boom bap');
  expect(first('R&B')).toBe('R&B');
  expect(lookUpGenres(['zzzz'])).toContain('Nothing is called "zzzz"');
});
