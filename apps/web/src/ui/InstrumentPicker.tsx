import { useEffect, useRef, useState, type ReactNode } from 'react';
import { DRUM_GROUP, instrumentInfo, INSTRUMENTS, isDrums } from '../model/instruments';
import { newInstrument } from '../model/project';
import type { Instrument, Track } from '../model/types';
import { studio, useStudio } from '../studio';
import { Dialog, IconButton, Knob } from './common';
import { Icon } from './icons';
import { TrackIcon } from './TrackHeader';

const GROUPS = [...new Set(INSTRUMENTS.map((i) => i.group))];
const percent = (v: number) => (v === 0 ? 'Normal' : `${v > 0 ? '+' : '−'}${Math.round(Math.abs(v) * 100)}%`);

/** Finds an instrument by its name, group, or what it is good for. */
function InstrumentBrowser({ chosen, drums, onChoose, onClose }: { chosen: string; drums: boolean; onChoose: (id: string) => void; onClose: () => void }) {
  const [search, setSearch] = useState('');
  const current = useRef<HTMLButtonElement>(null);
  useEffect(() => current.current?.scrollIntoView({ block: 'center' }), []);
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const found = INSTRUMENTS.filter((i) => (i.group === DRUM_GROUP) === drums)
    .filter((i) => words.every((w) => `${i.name} ${i.group} ${i.about}`.toLowerCase().includes(w)));
  return (
    <Dialog title={drums ? 'Drum kits' : 'Instruments'} onClose={onClose}>
      <input type="search" aria-label="Search" placeholder={drums ? 'Search, such as "trap" or "jazz"' : 'Search, such as "guitar" or "lo-fi"'}
        value={search} onChange={(e) => setSearch(e.target.value)} />
      <div className="browser">
        {GROUPS.filter((g) => found.some((i) => i.group === g)).map((g) => (
          <section key={g} aria-label={g}>
            {!drums && <h3>{g}</h3>}
            {found.filter((i) => i.group === g).map((i) => (
              <button type="button" key={i.id} ref={i.id === chosen ? current : undefined} aria-pressed={i.id === chosen} onClick={() => { onChoose(i.id); onClose(); }}>
                <strong>{i.name}</strong>
                <span className="hint">{i.about}</span>
              </button>
            ))}
          </section>
        ))}
        {!found.length ? null : <p className="hint credits">Sounds from many generous people, credited in OpenRiff’s README. Rhodes based on jRhodes3d by Jeffrey Learman (github.com/sfzinstruments/jlearman.jRhodes3d) and saxophones on MTG Solo Saxophones, both CC BY 4.0. Wurlitzer, Pianet and electric grand by Greg Sullivan, CC BY 3.0. All were edited.</p>}
        {!found.length && <p className="hint">Nothing matches “{search}”.</p>}
      </div>
    </Dialog>
  );
}

/** Chooses what a track plays, with knobs for its sound. `children` go below, e.g. for a single drum. */
export function InstrumentPicker({ track, children }: { track: Track; children?: ReactNode }) {
  const [browsing, setBrowsing] = useState(false);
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
      <button type="button" className="picker-name" aria-label={`Instrument: ${info.name}`} title={info.about} onClick={() => setBrowsing(true)}>
        <span>{info.name}</span><Icon name="chevron" />
      </button>
      {browsing && <InstrumentBrowser chosen={info.id} drums={isDrums(track)} onChoose={choose} onClose={() => setBrowsing(false)} />}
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
