import { useState } from 'react';
import { MASTER_DIALS, MASTER_STYLES } from '../model/master';
import { knownRole, ROLES } from '../model/mixing';
import type { Role } from '../model/types';
import { studio, useStudio } from '../studio';
import { Knob } from './common';
import { Icon } from './icons';

const signed = (v: number, digits = 1) => v.toFixed(digits).replace('-', '−');

/** Mixes and masters the song at the press of a button, with dials for the details. */
export function FinishPanel() {
  const project = useStudio((s) => s.project);
  const blocked = useStudio((s) => !!s.busy || !!s.recording);
  const comparing = useStudio((s) => s.comparing);
  const canCompare = useStudio((s) => s.canCompare);
  const { master } = project;
  const [picked, setPicked] = useState(master?.style ?? 'punchy');
  const style = master?.style ?? picked;
  const tracks = project.tracks.filter((t) => t.regions.length);
  const pick = (id: string) => {
    setPicked(id);
    if (master) void studio.finish({ mix: false, style: id });
  };
  return (
    <div className="finish">
      <button type="button" className="button primary finish-go" disabled={blocked} onClick={() => void studio.finish({ mix: true, style })}>
        <Icon name="sparkle" />Mix and master
      </button>
      <p className="hint">Balances your tracks, gives each one fitting effects, then masters the song. You can undo it.</p>

      {canCompare && (
        <div className="pill segments" role="group" aria-label="Compare">
          <button type="button" aria-pressed={comparing} onClick={() => studio.compare(true)}>Before</button>
          <button type="button" aria-pressed={!comparing} onClick={() => studio.compare(false)}>After</button>
        </div>
      )}

      <h3>Sound</h3>
      <div className="finish-styles">
        {MASTER_STYLES.map((s) => (
          <button key={s.id} type="button" aria-pressed={style === s.id} disabled={blocked} onClick={() => pick(s.id)}>
            <strong>{s.name}</strong><span>{s.about}</span>
          </button>
        ))}
      </div>

      <div className="finish-title">
        <h3>Master</h3>
        {master
          ? <button type="button" className="button small" aria-pressed={master.on} title="Switch the master on or off"
              onClick={() => studio.edit((p) => ({ ...p, master: { ...master, on: !master.on } }))}><Icon name="power" />{master.on ? 'On' : 'Off'}</button>
          : <button type="button" className="button small" disabled={blocked} title="Keep your own mix and only add the master"
              onClick={() => void studio.finish({ mix: false, style })}>Master only</button>}
      </div>
      {master && (
        <>
          <div className={`finish-dials ${master.on ? '' : 'off'}`}>
            {MASTER_DIALS.map((d) => (
              <Knob key={d.name} label={d.label} caption={d.label} showText min={d.min} max={d.max} reset={d.reset}
                value={master.params[d.name]} text={d.text(master.params[d.name])}
                onChange={(v) => studio.updateMaster({ [d.name]: v }, `master-${d.name}`)} />
            ))}
          </div>
          <p className="hint">
            {master.result
              ? `Loudness ${signed(master.result.lufs)} LUFS, highest peak ${signed(master.result.peak)} dB.`
              : 'Changed by hand. The limiter still keeps it from distorting.'}
          </p>
          <button type="button" className="button small" disabled={blocked} title="Fit the master again after changing the song"
            onClick={() => void studio.finish({ mix: false, style })}>Master again</button>
        </>
      )}

      {!!tracks.length && (
        <>
          <div className="finish-title">
            <h3>Tracks</h3>
            <button type="button" className="button small" disabled={blocked} title="Only balance the tracks and give them effects"
              onClick={() => void studio.finish({ mix: true, style: master?.on ? style : undefined })}>{master?.on ? 'Mix again' : 'Mix only'}</button>
          </div>
          <p className="hint">Correct any that are wrong, then mix again.</p>
          {tracks.map((t) => (
            <label key={t.id} className="finish-track">
              <i style={{ background: t.color }} /><span>{t.name}</span>
              <select aria-label={`What ${t.name} is`} value={knownRole(t) ?? ''}
                onChange={(e) => studio.updateTrack(t.id, { role: (e.target.value || undefined) as Role | undefined })}>
                {!knownRole(t) && <option value="">Detect</option>}
                {ROLES.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
            </label>
          ))}
        </>
      )}
    </div>
  );
}
