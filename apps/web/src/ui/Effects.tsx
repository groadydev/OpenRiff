import { useState } from 'react';
import { effectInfo, EFFECTS, fromPreset, matchesPreset, newEffect, param, PRESETS, type ParamInfo } from '../model/effects';
import type { Effect, Track } from '../model/types';
import { studio, useStudio } from '../studio';
import { Dialog, IconButton, Knob, Menu } from './common';
import { Icon } from './icons';

const GROUPS = [...new Set(PRESETS.map((p) => p.group))];
const MINE = 'My presets';

/** The effects on a track, in the order the sound passes through them. */
export function EffectsPanel({ track }: { track: Track }) {
  const monitoring = useStudio((s) => s.monitoring);
  const effects = track.effects ?? [];
  const change = (fn: (effects: Effect[]) => Effect[], key?: string) => studio.updateEffects(track.id, fn, key);
  const add = (type: Effect['type']) => change((all) => [...all, newEffect(type)]);
  return (
    <>
      <div className="fx-side">
        <PresetPicker track={track} />
        <div className="fx-buttons">
          <button type="button" className="button small" aria-pressed={!track.effectsOff} disabled={!effects.length}
            title="Switch all effects on or off, to compare" onClick={() => studio.updateTrack(track.id, { effectsOff: !track.effectsOff })}>
            <Icon name="power" />Effects {track.effectsOff ? 'off' : 'on'}
          </button>
          {track.kind === 'audio' && (
            <button type="button" className="button small" aria-pressed={monitoring}
              title="Hear yourself live through these effects. Use headphones, or it will howl." onClick={() => studio.setMonitoring(!monitoring)}>
              <Icon name="headphones" />Monitoring
            </button>
          )}
        </div>
      </div>
      <div className={`fx-chain ${track.effectsOff ? 'off' : ''}`}>
        {effects.map((e, i) => <EffectCard key={e.id} effect={e} index={i} count={effects.length} change={change} />)}
        <div className="fx-add">
          {!effects.length && <p className="hint">Pick a preset, or build your own sound one effect at a time.</p>}
          {EFFECTS.map((e) => (
            <button key={e.type} type="button" title={e.about} onClick={() => add(e.type)}><Icon name="plus" />{e.name}</button>
          ))}
        </div>
      </div>
    </>
  );
}

function PresetPicker({ track }: { track: Track }) {
  useStudio((s) => s); // saved presets are part of the settings
  const [naming, setNaming] = useState(false);
  const own = studio.settings.presets;
  const all = [...own, ...PRESETS];
  const effects = track.effects ?? [];
  const current = all.find((p) => p.id === track.preset);
  const changed = current && !matchesPreset(effects, current);
  const mine = current && own.includes(current);
  const choose = (id: string) => {
    const p = all.find((x) => x.id === id);
    studio.updateTrack(track.id, { effects: p ? fromPreset(p) : [], preset: p?.id, effectsOff: false });
  };
  const step = (by: number) => {
    const at = current ? all.indexOf(current) : by > 0 ? -1 : 0;
    choose(all[(at + by + all.length) % all.length].id);
  };
  return (
    <>
      <div className="fx-title"><strong>Preset</strong>{changed && <span className="hint">Changed</span>}</div>
      <div className="fx-preset">
        <IconButton icon="back" label="Previous preset" onClick={() => step(-1)} />
        <select aria-label="Preset" value={current?.id ?? (effects.length ? 'custom' : '')} onChange={(e) => choose(e.target.value)}>
          <option value="">No effects</option>
          {!current && effects.length > 0 && <option value="custom" disabled>Custom</option>}
          {own.length > 0 && <optgroup label={MINE}>{own.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup>}
          {GROUPS.map((g) => (
            <optgroup key={g} label={g}>
              {PRESETS.filter((p) => p.group === g).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </optgroup>
          ))}
        </select>
        <IconButton icon="chevron" label="Next preset" onClick={() => step(1)} />
      </div>
      <div className="fx-buttons">
        <button type="button" className="button small" disabled={!effects.length} onClick={() => setNaming(true)}><Icon name="save" />Save preset</button>
        {mine && <button type="button" className="button small danger" onClick={() => studio.deletePreset(current.id)}>Delete</button>}
      </div>
      {naming && <SavePreset track={track} name={mine ? current.name : ''} onClose={() => setNaming(false)} />}
    </>
  );
}

function SavePreset({ track, name: first, onClose }: { track: Track; name: string; onClose: () => void }) {
  const [name, setName] = useState(first);
  const taken = studio.settings.presets.some((p) => p.name === name.trim());
  return (
    <Dialog title="Save preset" onClose={onClose}>
      <form className="stack" onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return;
        studio.savePreset(track.id, name.trim());
        onClose();
      }}>
        <label className="stack">Name
          <input autoFocus value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
        </label>
        <p className="hint">{taken ? 'This replaces your preset with the same name.' : 'Saved on this device, for use in any project.'}</p>
        <div className="row"><button type="submit" className="button primary" disabled={!name.trim()}>{taken ? 'Replace' : 'Save'}</button></div>
      </form>
    </Dialog>
  );
}

function EffectCard({ effect, index, count, change }: {
  effect: Effect; index: number; count: number;
  change: (fn: (effects: Effect[]) => Effect[], key?: string) => void;
}) {
  const info = effectInfo(effect.type);
  const { id } = effect;
  const patch = (fn: (e: Effect) => Effect, key?: string) => change((all) => all.map((e) => (e.id === id ? fn(e) : e)), key);
  const move = (by: number) => change((all) => {
    const next = all.filter((e) => e.id !== id);
    next.splice(index + by, 0, effect);
    return next;
  });
  const name = info?.name ?? 'Unknown effect';
  return (
    <section className={`fx-card ${effect.on ? '' : 'off'}`} aria-label={name}>
      <header>
        <IconButton icon="power" label={`${name} on`} on={effect.on} onClick={() => patch((e) => ({ ...e, on: !e.on }))} />
        <strong title={info?.about}>{name}</strong>
        <Menu icon="more" label={`${name} options`}>
          {(close) => {
            const act = (fn: () => void) => () => { close(); fn(); };
            return <>
              <button disabled={index === 0} onClick={act(() => move(-1))}>Move left</button>
              <button disabled={index === count - 1} onClick={act(() => move(1))}>Move right</button>
              <button className="danger" onClick={act(() => change((all) => all.filter((e) => e.id !== id)))}>Remove</button>
            </>;
          }}
        </Menu>
      </header>
      {info ? (
        <div className="fx-params">
          {info.params.map((p) => (
            <Param key={p.name} info={p} value={param(effect, p.name)} disabled={effect.type === 'delay' && p.name === 'time' && param(effect, 'rhythm') !== 0}
              onChange={(v) => patch((e) => ({ ...e, params: { ...e.params, [p.name]: v } }), `${id}:${p.name}`)} />
          ))}
        </div>
      ) : <p className="hint">Made with a newer version of OpenRiff. It isn't heard here.</p>}
    </section>
  );
}

function Param({ info, value, disabled, onChange }: { info: ParamInfo; value: number; disabled: boolean; onChange: (v: number) => void }) {
  const { min, max, log, options, label } = info;
  if (options) {
    return (
      <label className="fx-choice"><small>{label}</small>
        <select aria-label={label} value={Math.round(value)} onChange={(e) => onChange(+e.target.value)}>
          {options.map((o, i) => <option key={o} value={i}>{o}</option>)}
        </select>
      </label>
    );
  }
  // Dials turn from 0 to 1, whatever the setting's own range is.
  const place = (v: number) => (log ? Math.log(v / min) / Math.log(max / min) : (v - min) / (max - min));
  const from = (x: number) => (log ? min * (max / min) ** x : min + x * (max - min));
  const text = info.text!(value);
  if (disabled) return null;
  return (
    <Knob caption={label} label={label} text={text} showText min={0} max={1} value={place(value)} reset={place(info.value)}
      onChange={(x) => onChange(x === place(info.value) ? info.value : from(x))} />
  );
}
