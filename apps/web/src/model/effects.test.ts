import { expect, it } from 'vitest';
import { encodeProject } from '../audio/encode';
import { effectInfo, EFFECTS, effectsTail, engineParams, fromPreset, matchesPreset, newEffect, PRESETS, reverbAmount, withReverb } from './effects';
import { newAmpTrack, newProject, newTrack } from './project';
import type { EffectType } from './types';

it('has presets with settings that exist and fit', () => {
  expect(new Set(PRESETS.map((p) => p.id)).size).toBe(PRESETS.length);
  for (const p of PRESETS) {
    for (const e of p.effects) {
      const { params } = effectInfo(e.type)!;
      for (const [name, v] of Object.entries(e.params ?? {})) {
        const info = params.find((x) => x.name === name);
        expect(info, `${p.name}: ${e.type} ${name}`).toBeDefined();
        expect(v).toBeGreaterThanOrEqual(info!.min);
        expect(v).toBeLessThanOrEqual(info!.max);
      }
    }
    expect(matchesPreset(fromPreset(p), p)).toBe(true);
  }
});

it('sends effects to the engine in its order, in time with the song', () => {
  const p = { ...newProject(), bpm: 60 };
  const t = newTrack('audio', p);
  t.effects = [newEffect('delay', { rhythm: 5, feedback: 0.5, tone: 1, pingPong: 1, mix: 0.2 }), { ...newEffect('gate'), type: 'future' as EffectType }];
  p.tracks = [t];
  const effects = () => [...encodeProject(p)].slice(11);
  expect(effects()).toEqual([1, expect.any(Number), 5, 1, 5, 0.5, 0.5, 1, 1, 0.2, 0]);
  t.effectsOff = true;
  expect(effects()[3]).toBe(0);
  // A tempo too slow for the engine's longest echo, and damaged settings.
  expect(engineParams(newEffect('delay', { rhythm: 1 }), 20)[0]).toBe(4);
  for (const { type } of EFFECTS) expect(engineParams({ ...newEffect(type), params: { mix: NaN } }, 120).every(Number.isFinite)).toBe(true);
});

it('turns reverb up from a single dial', () => {
  const p = newProject();
  const dry = newTrack('audio', p);
  expect(withReverb(dry, 0)).toBe(dry);
  const wet = withReverb(dry, 0.3);
  expect([reverbAmount(wet), wet.effects!.length]).toEqual([0.3, 1]);
  expect(effectsTail(wet, p)).toBeGreaterThan(1.9);
  // With all effects switched off, only the reverb comes back.
  const amp = withReverb({ ...newAmpTrack('guitar', p), effectsOff: true }, 0.5);
  expect(amp.effects!.map((e) => e.on)).toEqual([false, false, true]);
});
