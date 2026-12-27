import { expect, it } from 'vitest';
import { analyze, loudness, OCTAVES, octaveLevels } from '../audio/analysis';
import { adjustLoudness, fitMaster, MASTER_STYLES, toneFix } from './master';
import { heardRole, knownRole, mixEffects, mixPans, mixVolumes } from './mixing';
import { engineParams, newEffect } from './effects';
import { newAmpTrack, newProject, newTrack } from './project';
import type { Role } from './types';

const RATE = 48000;
const sine = (hz: number, db: number, seconds = 5) =>
  Float32Array.from({ length: RATE * seconds }, (_, i) => 10 ** (db / 20) * Math.sin((2 * Math.PI * hz * i) / RATE));

it('measures loudness as the standard says', () => {
  // The reference in EBU Tech 3341: a stereo 1 kHz tone at -23 dBFS is -23 LUFS.
  const tone = sine(1000, -23);
  expect(loudness([tone, tone], RATE)).toBeCloseTo(-23, 1);
  expect(loudness([tone], RATE)).toBeCloseTo(-26, 1);
  // Silence around it doesn't count, except in the two or three blocks at the edge.
  const padded = new Float32Array(RATE * 25);
  padded.set(tone, RATE * 10);
  expect(Math.abs(loudness([padded, padded], RATE) + 23)).toBeLessThan(0.3);
  expect(loudness([new Float32Array(RATE)], RATE)).toBe(-Infinity);
});

it('finds peaks between samples and energy in the right octave', () => {
  const wave = Float32Array.from({ length: RATE }, (_, i) => Math.sin((Math.PI / 2) * i + Math.PI / 4));
  const { peak } = analyze([wave], RATE);
  expect(Math.max(...wave)).toBeLessThan(0.71);
  expect(Math.abs(peak)).toBeLessThan(0.15);
  const levels = octaveLevels([sine(1000, -10)], RATE);
  expect(OCTAVES[levels.indexOf(Math.max(...levels))]).toBe(1000);
});

const typical = [-9, 0, 0, -2, -4, -6, -8.5, -11, -15, -23];
const mix = { lufs: -24, peak: -8, bands: typical.map((v) => v - 30) };

it('fits a master without overdoing it', () => {
  for (const v of Object.values(toneFix(mix))) expect(Math.abs(v)).toBeLessThan(1);
  const muffled = { ...mix, bands: mix.bands.map((v, i) => (i > 6 ? v - 5 : v)) };
  expect(toneFix(muffled).high).toBeGreaterThan(1);
  const noBass = { ...mix, bands: mix.bands.map((v, i) => (i < 3 ? v - 30 : v)) };
  expect(toneFix(noBass).low).toBe(0);
  for (const style of MASTER_STYLES) {
    const params = fitMaster(style, mix);
    expect(params.trim).toBe(6);
    // Even if it never gets loud enough, the limiter isn't pushed further than the style allows.
    let next = params;
    for (let i = 0; i < 10; i++) next = adjustLoudness(style, mix, next, -40);
    expect(mix.peak + next.trim + next.loudness).toBeLessThanOrEqual(-1 + style.push + 1e-9);
  }
});

it('knows what tracks are', () => {
  const p = newProject();
  expect(knownRole(newTrack('midi', p, undefined, 'club-kit'))).toBe('drums');
  expect(knownRole(newTrack('midi', p, undefined, 'sub-bass'))).toBe('bass');
  expect(knownRole(newAmpTrack('guitar', p))).toBe('guitar');
  expect(knownRole(newTrack('audio', p, 'Lead vox'))).toBe('vocal');
  expect(knownRole(newTrack('audio', p, 'Audio 1'))).toBe(null);
  const like = (shape: number[]) => heardRole({ lufs: -20, peak: -2, bands: shape });
  expect(like([-60, -45, -20, -10, -8, -10, -14, -18, -22, -30])).toBe('vocal');
  expect(like([-12, -5, -10, -15, -15, -15, -15, -15, -15, -20])).toBe('drums');
  expect(like([-15, -5, -5, -20, -30, -40, -50, -60, -70, -80])).toBe('bass');
});

it('mixes around what the user made', () => {
  const p = newProject();
  const amp = newAmpTrack('guitar', p);
  const roles: Role[] = ['guitar', 'vocal', 'drums'];
  const once = mixEffects(amp, 'guitar', mix, roles);
  expect(once.filter((e) => !e.auto).map((e) => e.id)).toEqual(amp.effects!.map((e) => e.id));
  expect(once.filter((e) => e.type === 'compressor')).toHaveLength(1);
  // Again replaces what the first time added.
  expect(mixEffects({ ...amp, effects: once }, 'guitar', mix, roles).map((e) => e.type)).toEqual(once.map((e) => e.type));
  for (const role of ['vocal', 'drums', 'bass', 'guitar', 'keys', 'lead', 'pad', 'music'] as Role[]) {
    for (const e of mixEffects(newTrack('audio', p), role, mix, roles)) {
      expect(Object.keys(e.params).sort()).toEqual(Object.keys(newEffect(e.type).params).sort());
      expect(engineParams(e, 120).every(Number.isFinite)).toBe(true);
    }
  }
  const volumes = mixVolumes([{ role: 'vocal', lufs: -50 }, { role: 'drums', lufs: -20 }]);
  expect(Math.max(...volumes)).toBeLessThanOrEqual(2);
  expect(20 * Math.log10(volumes[0] / volumes[1])).toBeCloseTo(30, 5);
  expect(mixPans(['vocal', 'guitar', 'guitar', 'bass'])).toEqual([0, 0.45, -0.45, 0]);
  expect(mixPans(['keys', 'drums'])).toEqual([0, 0]);
});
