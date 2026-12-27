import { effectInfo, engineParams, isEffectOn } from '../model/effects';
import { engineMaster, MASTER_ENGINE_ID } from '../model/master';
import { isAudible } from '../model/project';
import { DEFAULT_PAD, instrumentInfo, isDrums, PADS } from '../model/instruments';
import { SOUNDS, soundKey } from '../model/sounds';
import type { Project, Region, Track } from '../model/types';

/** Must match `VERSION` in `crates/engine/src/arrangement.rs`. */
const VERSION = 5;

const numbers = new Map<string, number>();

/** The engine uses small numbers instead of our string ids. */
export function numericId(id: string): number {
  let n = numbers.get(id);
  if (n === undefined) numbers.set(id, (n = numbers.size + 1));
  return n;
}

/** Flattens a project into the number list that `Arrangement::decode` reads. */
export function encodeProject(p: Project): Float64Array<ArrayBuffer> {
  const out: number[] = [VERSION, p.bpm, 4 / p.beatUnit, p.beatsPerBar, p.masterVolume];
  if (p.master) {
    const params = engineMaster(p.master);
    out.push(1, numericId(p.master.id), MASTER_ENGINE_ID, p.master.on ? 1 : 0, params.length, ...params);
  } else out.push(0);
  out.push(p.tracks.length);
  for (const t of p.tracks) {
    out.push(numericId(t.id), t.kind === 'audio' ? 0 : 1, t.volume, t.pan, isAudible(t, p) ? 1 : 0);
    if (t.kind === 'midi') encodeInstrument(t, out);
    encodeEffects(t, p.bpm, out);
    out.push(t.regions.length);
    for (const r of t.regions) encodeRegion(r, out);
  }
  return Float64Array.from(out);
}

function encodeInstrument(t: Track, out: number[]) {
  const i = t.instrument;
  out.push(instrumentInfo(i).engineId, i?.tone ?? 0, i?.attack ?? 0, i?.release ?? 0, i?.octave ?? 0);
  if (isDrums(t)) {
    out.push(PADS.length);
    PADS.forEach((_, n) => {
      const pad = i?.pads?.[n] ?? DEFAULT_PAD;
      out.push(pad.level, pad.tune, pad.decay);
    });
  } else out.push(0);
  const { id } = instrumentInfo(i);
  const sound = SOUNDS[id];
  if (sound) out.push(sound.zones.length, numericId(soundKey(id)), sound.release, ...sound.zones.flat());
  else out.push(0);
}

function encodeEffects(t: Track, bpm: number, out: number[]) {
  const effects = (t.effects ?? []).filter((e) => effectInfo(e.type));
  out.push(effects.length);
  for (const e of effects) {
    const params = engineParams(e, bpm);
    out.push(numericId(e.id), effectInfo(e.type)!.engineId, isEffectOn(t, e) ? 1 : 0, params.length, ...params);
  }
}

function encodeRegion(r: Region, out: number[]) {
  if (r.kind === 'audio') {
    out.push(numericId(r.sampleId), r.start, r.length, r.clipStart, r.clipLength, r.phase, r.gain, r.fadeIn, r.fadeOut);
    return;
  }
  out.push(r.start, r.length, r.clipStart, r.clipLength, r.phase, r.notes.length);
  for (const n of r.notes) out.push(n.pitch, n.start, n.duration, n.velocity);
}
