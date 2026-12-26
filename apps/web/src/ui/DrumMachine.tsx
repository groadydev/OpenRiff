import { memo, useRef, useState } from 'react';
import { DEFAULT_PAD, PADS } from '../model/instruments';
import { clipPosition, setPatternLength, setStep, stepNotes } from '../model/notes';
import { barBeats, midiRegion, newInstrument } from '../model/project';
import type { MidiRegion, PadSettings, Track } from '../model/types';
import { studio, useStudio } from '../studio';
import { formatDb, Knob, useFrame } from './common';
import { InstrumentPicker } from './InstrumentPicker';
import { useComputerKeys } from './useNotes';
import { useMidiRegion } from './useMidiRegion';

const PAD_KEYS = 'ASDFGHJKQWERTYUI';
const STEPS = [[0.5, '1/8'], [1 / 3, '1/8 triplet'], [0.25, '1/16'], [1 / 6, '1/16 triplet'], [0.125, '1/32']] as const;
const NORMAL = 0.75;
const ACCENT = 1;

export function DrumMachine({ track }: { track: Track }) {
  const project = useStudio((s) => s.project);
  const [size, setSize] = useState<number>(0.25);
  const [pad, setPad] = useState(0);
  const region = useMidiRegion(track);
  const bar = barBeats(project);
  const shown = region ?? midiRegion([], bar, track.name, 0);
  const steps = Math.max(1, Math.ceil(shown.clipLength / size - 1e-6));
  const bars = shown.clipLength / bar;
  const playhead = useRef<HTMLDivElement>(null);

  useComputerKeys((code) => {
    const i = code.startsWith('Key') ? PAD_KEYS.indexOf(code[3]) : -1;
    if (i >= 0) setPad(i);
    return PADS[i]?.pitch;
  });

  useFrame(() => {
    if (!playhead.current) return;
    const at = studio.state.playing && region ? clipPosition(region, studio.beat()) : null;
    playhead.current.style.visibility = at === null ? 'hidden' : 'visible';
    if (at !== null) playhead.current.style.gridColumn = `${Math.floor(at / size + 1e-6) + 2}`;
  });

  const levelAt = (r: MidiRegion, p: number, step: number) =>
    Math.max(0, ...stepNotes(r, p, step, size).map((n) => n.velocity));

  /** Click to set or clear a hit, drag to paint, hold Shift for an accent. */
  const down = (e: React.PointerEvent) => {
    const cell = (e.target as HTMLElement).closest<HTMLElement>('[data-step]');
    if (!cell || e.button !== 0) return;
    const at = (el: HTMLElement) => ({ pad: +el.dataset.pad!, step: +el.dataset.step! });
    const first = at(cell);
    const now = levelAt(shown, first.pad, first.step);
    const wanted = e.shiftKey ? ACCENT : NORMAL;
    const velocity = now && (!e.shiftKey || now >= ACCENT) ? 0 : wanted;
    (e.target as HTMLElement).releasePointerCapture(e.pointerId);
    setPad(first.pad);
    if (velocity) studio.audition(PADS[first.pad].pitch, velocity);

    const id = (region ?? studio.addMidiRegion(track, 1)).id;
    const painted = new Set([first.step]);
    let last = first.step;
    const apply = () => studio.previewMidi(id, (r) =>
      [...painted].reduce((acc, step) => setStep(acc, first.pad, step, size, velocity), r));
    studio.beginGesture();
    apply();
    const move = (ev: PointerEvent) => {
      const over = document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>('[data-step]');
      // Painting stays on the drum it started on.
      if (!over || at(over).step === last || at(over).pad !== first.pad) return;
      const { step } = at(over);
      // A quick stroke skips steps, so fill in the ones between.
      for (let s = Math.min(last, step); s <= Math.max(last, step); s++) painted.add(s);
      last = step;
      apply();
    };
    const up = () => {
      studio.endGesture();
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', up);
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
  };

  const press = (p: number, step: number) => {
    const id = (region ?? studio.addMidiRegion(track, 1)).id;
    studio.updateMidi(id, (r) => setStep(r, p, step, size, levelAt(r, p, step) ? 0 : NORMAL));
  };

  const settings = track.instrument?.pads?.[pad] ?? DEFAULT_PAD;
  const changePad = (patch: Partial<PadSettings>, key: string) => {
    const instrument = track.instrument ?? newInstrument('studio-kit');
    const pads = { ...instrument.pads, [pad]: { ...settings, ...patch } };
    studio.updateTrack(track.id, { instrument: { ...instrument, pads } }, `${key}${pad}`);
  };

  return (
    <>
      <InstrumentPicker track={track}>
        <strong className="pad-title">{PADS[pad].name}</strong>
        <div className="knobs">
          <Knob caption="Level" label={`${PADS[pad].name} level`} value={settings.level} min={0} max={2} reset={1}
            text={formatDb(settings.level)} onChange={(level) => changePad({ level }, 'level')} />
          <Knob caption="Tune" label={`${PADS[pad].name} tuning`} value={settings.tune} min={-12} max={12} step={1}
            text={`${settings.tune > 0 ? '+' : ''}${settings.tune} semitones`.replace('-', '−')} onChange={(tune) => changePad({ tune }, 'tune')} />
          <Knob caption="Length" label={`${PADS[pad].name} length`} value={settings.decay}
            text={`${Math.round(settings.decay * 100)}%`.replace('-', '−')} onChange={(decay) => changePad({ decay }, 'decay')} />
        </div>
      </InstrumentPicker>
      <div className="drums">
        <div className="roll-tools">
          <div className="pill segments" role="group" aria-label="Pattern length">
            {[1, 2, 4].map((n) => (
              <button key={n} type="button" aria-pressed={Math.abs(bars - n) < 1e-6} disabled={!region && n > 1}
                onClick={() => region && studio.updateMidi(region.id, (r) => setPatternLength(r, n * bar))}>
                {n} {n === 1 ? 'bar' : 'bars'}
              </button>
            ))}
          </div>
          <label className="tool-select">Steps
            <select value={size} onChange={(e) => setSize(+e.target.value)}>
              {STEPS.map(([v, name]) => <option key={name} value={v}>{name}</option>)}
            </select>
          </label>
          <button type="button" className="button small" disabled={!shown.notes.length}
            onClick={() => region && studio.updateMidi(region.id, (r) => ({ ...r, notes: [] }))}>Clear</button>
          <span className="hint">Drag to paint. Hold Shift for a louder hit.</span>
        </div>
        <div className="steps" onPointerDown={down}
          style={{ gridTemplateColumns: `112px repeat(${steps}, minmax(24px, 1fr))` }}>
          <div className="step-playhead" ref={playhead} />
          {PADS.map((p, i) => (
            <PadRow key={p.pitch} pad={i} steps={steps} perBeat={Math.round(1 / size)} selected={i === pad}
              levels={Array.from({ length: steps }, (_, s) => levelAt(shown, i, s)).join()} onPad={setPad} onStep={press} />
          ))}
        </div>
      </div>
    </>
  );
}

const PadRow = memo(function PadRow({ pad, steps, perBeat, levels, selected, onPad, onStep }: {
  pad: number; steps: number; perBeat: number; selected: boolean;
  /** Velocity of each step, joined with commas so unchanged rows aren't redrawn. */
  levels: string;
  onPad: (pad: number) => void; onStep: (pad: number, step: number) => void;
}) {
  const down = useStudio((s) => s.held.has(PADS[pad].pitch));
  const { name, pitch } = PADS[pad];
  const row = pad + 1;
  return (
    <>
      <button type="button" className={`pad ${selected ? 'selected' : ''} ${down ? 'down' : ''}`} style={{ gridRow: row, gridColumn: 1 }}
        title={`Play ${name.toLowerCase()} (${PAD_KEYS[pad]})`}
        onPointerDown={() => { onPad(pad); studio.noteOn(pitch, 0.8); }}
        onPointerUp={() => studio.noteOff(pitch)} onPointerLeave={(e) => { if (e.buttons) studio.noteOff(pitch); }}
        onPointerCancel={() => studio.noteOff(pitch)}
        onClick={(e) => { if (e.detail === 0) { onPad(pad); studio.audition(pitch); } }}>
        <span>{name}</span><kbd>{PAD_KEYS[pad]}</kbd>
      </button>
      {levels.split(',').slice(0, steps).map((v, s) => (
        <button key={s} type="button" data-pad={pad} data-step={s} aria-pressed={+v > 0}
          aria-label={`${name}, step ${s + 1}`}
          className={`step ${Math.floor(s / perBeat) % 2 ? 'odd' : ''} ${+v >= 0.95 ? 'accent' : ''}`}
          style={{ gridRow: row, gridColumn: s + 2, '--hit': 0.4 + 0.6 * +v } as React.CSSProperties}
          onClick={(e) => { if (e.detail === 0) onStep(pad, s); }} />
      ))}
    </>
  );
});
