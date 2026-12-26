import type { ReactNode } from 'react';
import { DRUM_GROUP, instrumentInfo, INSTRUMENTS, isDrums } from '../model/instruments';
import { newInstrument } from '../model/project';
import type { Instrument, Track } from '../model/types';
import { studio, useStudio } from '../studio';
import { IconButton, Knob } from './common';
import { TrackIcon } from './TrackHeader';

const GROUPS = [...new Set(INSTRUMENTS.map((i) => i.group))];
const percent = (v: number) => (v === 0 ? 'Normal' : `${v > 0 ? '+' : '−'}${Math.round(Math.abs(v) * 100)}%`);

/** Chooses what a track plays, with knobs for its sound. `children` go below, e.g. for a single drum. */
export function InstrumentPicker({ track, children }: { track: Track; children?: ReactNode }) {
  const info = instrumentInfo(track.instrument);
  const loading = useStudio((s) => s.loading.has(info.id));
  const settings = track.instrument ?? newInstrument(info.id);
  const change = (patch: Partial<Instrument>, key?: string) =>
    studio.updateTrack(track.id, { instrument: { ...settings, ...patch } }, key);
  // A new instrument starts with its own sound, but a new kit keeps how each drum was set.
  const choose = (id: string) => studio.updateTrack(track.id, { instrument: { ...newInstrument(id), pads: settings.pads } });
  const step = (by: number) => {
    const same = INSTRUMENTS.filter((i) => (i.group === DRUM_GROUP) === isDrums(track));
    choose(same[(same.indexOf(info) + by + same.length) % same.length].id);
  };
  const knob = (name: 'tone' | 'attack' | 'release', caption: string) => (
    <Knob caption={caption} label={caption} value={settings[name]} text={percent(settings[name])}
      onChange={(v) => change({ [name]: v }, name)} />
  );
  return (
    <div className="picker">
      <div className="picker-card">
        <IconButton icon="back" label="Previous instrument" onClick={() => step(-1)} />
        <span className="picker-art"><TrackIcon track={track} /></span>
        <IconButton icon="chevron" label="Next instrument" onClick={() => step(1)} />
      </div>
      <select aria-label="Instrument" value={info.id} onChange={(e) => choose(e.target.value)}>
        {GROUPS.map((g) => (
          <optgroup key={g} label={g}>
            {INSTRUMENTS.filter((i) => i.group === g).map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
          </optgroup>
        ))}
      </select>
      {loading && <span className="hint" role="status">Loading sounds…</span>}
      {children ?? (
        <div className="knobs">
          {knob('tone', 'Tone')}
          {knob('attack', 'Attack')}
          {knob('release', 'Release')}
          <Knob caption="Octave" label="Octave" value={settings.octave} min={-2} max={2} step={1}
            text={settings.octave > 0 ? `+${settings.octave}` : String(settings.octave).replace('-', '−')}
            onChange={(octave) => change({ octave }, 'octave')} />
        </div>
      )}
    </div>
  );
}
