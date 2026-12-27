import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { isDrums } from '../model/instruments';
import { unitsPerBeat } from '../model/regions';
import type { Region, Track } from '../model/types';
import { activePanel, studio, useStudio } from '../studio';
import { Fader, Field, IconButton, PanKnob, formatDb, readNumber } from './common';
import { Icon } from './icons';
import { AssistantPanel } from './Assistant';
import { InputPanel } from './InputPanel';
import { Keyboard } from './Keyboard';
import { DrumMachine } from './DrumMachine';
import { EffectsPanel } from './Effects';
import { FinishPanel } from './Finish';
import { InstrumentPicker } from './InstrumentPicker';
import { MidiEditor } from './PianoRoll';
import { RegionTools } from './RegionTools';
import { MuteSolo, ReverbKnob, TrackIcon, TrackMenu } from './TrackHeader';
import { drawAudio, drawNotes } from './waveform';

/** Keeps live monitoring going while an audio track's panel is open, whichever tab it's on. */
function InputUser() {
  useEffect(() => () => studio.leaveInput(), []);
  return null;
}

/** The panel below the timeline, for the selected track. */
export function BottomPanel() {
  const panel = useStudio(activePanel);
  const track = useStudio((s) => s.project.tracks.find((t) => t.id === s.trackId));
  const [height, setHeight] = useState<number>();
  if (!panel || !track) return null;
  const drums = isDrums(track);
  const resize = (e: React.PointerEvent) => {
    const el = e.currentTarget;
    const body = el.parentElement!.querySelector<HTMLElement>('.panel-body')!;
    const from = body.offsetHeight + e.clientY;
    const most = body.offsetHeight + document.querySelector<HTMLElement>('.arrange')!.clientHeight - 100;
    el.setPointerCapture(e.pointerId);
    (el as HTMLElement).onpointermove = (ev) => setHeight(Math.max(180, Math.min(most, from - ev.clientY)));
    (el as HTMLElement).onpointerup = (el as HTMLElement).onpointercancel = () => { (el as HTMLElement).onpointermove = null; };
  };
  return (
    <section className={`panel ${track.kind} ${panel}`} style={{ '--track': track.color } as React.CSSProperties}
      aria-label={panel === 'editor' ? 'Editor' : panel === 'effects' ? 'Effects' : drums ? 'Drum machine' : 'Instrument'}>
      <div className="panel-resize" title="Drag to resize. Double-click to reset." onPointerDown={resize} onDoubleClick={() => setHeight(undefined)} />
      <header>
        <IconButton icon="close" label="Close panel" onClick={() => studio.set({ panel: null })} />
        <TrackIcon track={track} />
        <strong>{track.name}</strong>
        <TrackMenu track={track} />
      </header>
      {track.kind === 'audio' && <InputUser />}
      <div className="panel-body" style={{ height }}>
        {panel === 'effects' ? <EffectsPanel key={track.id} track={track} /> : panel === 'editor'
          ? track.kind === 'midi' ? <MidiEditor key={track.id} track={track} /> : <><InputPanel /><AudioEditor /></>
          : drums ? <DrumMachine key={track.id} track={track} />
          : <><InstrumentPicker track={track} /><Keyboard /></>}
        <TrackStrip track={track} />
      </div>
    </section>
  );
}

function TrackStrip({ track }: { track: Track }) {
  return (
    <div className="strip">
      <Fader gain={track.volume} label="Volume" onChange={(volume) => studio.updateTrack(track.id, { volume }, 'volume')} />
      <span>Volume <output>{formatDb(track.volume)}</output></span>
      <div>
        <PanKnob pan={track.pan} label="Pan" caption="Pan" onChange={(pan) => studio.updateTrack(track.id, { pan }, 'pan')} />
        <ReverbKnob track={track} />
        <MuteSolo track={track} />
      </div>
    </div>
  );
}

function AudioEditor() {
  useStudio((s) => s.selection);
  useStudio((s) => s.project);
  const items = studio.selected();
  const none = !items.length;
  const first = items[0];
  const setAudio = (patch: (r: Extract<Region, { kind: 'audio' }>) => Partial<Region>) =>
    studio.updateSelected((r) => (r.kind === 'audio' ? ({ ...r, ...patch(r) } as Region) : r));
  const number = (label: string, unit: string, value: string, min: number, max: number, apply: (n: number) => void) => (
    <label key={label}>
      <span>{label}</span>
      <Field numeric label={`${label} in ${unit}`} value={value} onCommit={(v) => {
        const n = readNumber(v, min, max);
        if (n !== null) apply(n);
      }} />
      {unit}
    </label>
  );
  return (
    <div className="editor">
      <div className="editor-tools">
        {items.length === 1
          ? <Field className="region-name" label="Region name" value={first.region.name}
              onCommit={(name) => name.trim() && studio.updateSelected((r) => ({ ...r, name: name.trim() }))} />
          : <span className="region-name hint">{none ? 'No region selected' : `${items.length} regions`}</span>}
        <RegionTools />
      </div>
      <div className="editor-card">
        {none
          ? <p className="hint">Select a region to edit it. In the timeline, drag its edges to trim it, or its top right corner to repeat it.</p>
          : <Preview region={first.region} track={first.track} />}
        {!none && items.every((i) => i.region.kind === 'audio') && first.region.kind === 'audio' && (
          <div className="editor-values">
            {number('Gain', 'dB', (20 * Math.log10(Math.max(first.region.gain, 1e-4))).toFixed(1).replace('-0.0', '0.0'), -60, 24,
              (db) => setAudio(() => ({ gain: 10 ** (db / 20) })))}
            {number('Fade in', 's', first.region.fadeIn.toFixed(2), 0, 600,
              (s) => setAudio((r) => ({ fadeIn: Math.min(s, r.length - r.fadeOut) })))}
            {number('Fade out', 's', first.region.fadeOut.toFixed(2), 0, 600,
              (s) => setAudio((r) => ({ fadeOut: Math.min(s, r.length - r.fadeIn) })))}
          </div>
        )}
      </div>
    </div>
  );
}

/** The whole region, scaled to fit. Click it to move the playhead there. */
function Preview({ region, track }: { region: Region; track: Track }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const bpm = useStudio((s) => s.project.bpm);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([e]) => setSize({ width: Math.floor(e.contentRect.width), height: Math.floor(e.contentRect.height) }));
    observer.observe(canvas.current!.parentElement!);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    const c = canvas.current!;
    const { width, height } = size;
    if (!width || !height) return;
    c.width = width * devicePixelRatio;
    c.height = height * devicePixelRatio;
    const g = c.getContext('2d')!;
    g.scale(devicePixelRatio, devicePixelRatio);
    g.fillStyle = track.color;
    const scale = width / region.length;
    if (region.kind === 'midi') drawNotes(g, region, scale, 0, width, height);
    else {
      const s = studio.samples.get(region.sampleId);
      if (s) drawAudio(g, region, s, scale, 0, width, height);
    }
  }, [region, track.color, size]);
  return (
    <div className="preview" title="Click to move the playhead" onPointerDown={(e) => {
      const box = e.currentTarget.getBoundingClientRect();
      studio.seek(region.start + (((e.clientX - box.left) / box.width) * region.length) / unitsPerBeat(region, bpm));
    }}>
      <canvas ref={canvas} />
    </div>
  );
}

const SHORTCUTS: [string, string][] = [
  ['Space', 'Play or stop'], ['R', 'Record'], ['Home', 'Back to start'], ['← →', 'Move the playhead'],
  ['S', 'Slice at the playhead'], ['Ctrl D', 'Duplicate'], ['Ctrl J', 'Merge regions'], ['Del', 'Delete regions'],
  ['Ctrl C / X / V', 'Copy, cut, paste'], ['Ctrl A', 'Select all'], ['Ctrl Z / Y', 'Undo, redo'], ['Ctrl S', 'Save'],
  ['C', 'Repeat a section'], ['M', 'Metronome'], ['K', 'Open the instrument'], ['E', 'Open the effects'], ['+ −', 'Zoom'], ['Ctrl scroll', 'Zoom'],
  ['Alt drag', 'Ignore the grid'], ['Double-click', 'Add a region, delete a note'], ['↑ ↓ ← →', 'Move selected notes'], ['Shift click', 'Select several regions'],
];

const SIDES = { assistant: 'AI assistant', finish: 'Mix and master', notes: 'Lyrics/Notes', shortcuts: 'Shortcuts' };

export function SidePanel() {
  const side = useStudio((s) => s.side);
  const notes = useStudio((s) => s.project.notes ?? '');
  if (!side) return null;
  return (
    <aside className={`side ${side}`} aria-label={SIDES[side]}>
      <header>
        <h2>{SIDES[side]}</h2>
        <IconButton icon="close" label="Close" onClick={() => studio.set({ side: null })} />
      </header>
      {side === 'assistant' ? <AssistantPanel /> : side === 'finish' ? <FinishPanel /> : side === 'notes'
        ? <textarea aria-label="Lyrics and notes" placeholder="Write lyrics, chords or ideas here. They're saved with the project." value={notes}
            onChange={(e) => studio.edit((p) => ({ ...p, notes: e.target.value }), 'notes')} />
        : <dl>
            {SHORTCUTS.map(([keys, what]) => <div key={keys}><dt>{what}</dt><dd>{keys}</dd></div>)}
            <p className="hint">While the instrument is open, letter keys play notes instead.</p>
          </dl>}
    </aside>
  );
}

export function TabBar() {
  const panel = useStudio(activePanel);
  const side = useStudio((s) => s.side);
  const track = useStudio((s) => s.project.tracks.find((t) => t.id === s.trackId));
  const shown = track ? panel : null;
  return (
    <nav className="tabs" aria-label="Panels">
      <div className="pill">
        {track?.kind === 'midi' && (
          <button type="button" aria-pressed={shown === 'instrument'}
            onClick={() => studio.set({ panel: shown === 'instrument' ? null : 'instrument' })}><Icon name={isDrums(track) ? 'drums' : 'keys'} />{isDrums(track) ? 'Drum Machine' : 'Instrument'}</button>
        )}
        <button type="button" aria-pressed={shown === 'editor'} disabled={!track}
          onClick={() => studio.set({ panel: shown === 'editor' ? null : 'editor' })}><Icon name="edit" />Editor</button>
        <button type="button" aria-pressed={shown === 'effects'} disabled={!track}
          onClick={() => studio.set({ panel: shown === 'effects' ? null : 'effects' })}><Icon name="effects" />Effects</button>
      </div>
      <div className="pill">
        <button type="button" aria-pressed={side === 'assistant'}
          onClick={() => studio.set({ side: side === 'assistant' ? null : 'assistant' })}><Icon name="chat" />AI</button>
        <button type="button" aria-pressed={side === 'finish'}
          onClick={() => studio.set({ side: side === 'finish' ? null : 'finish' })}><Icon name="sparkle" />Mix and master</button>
        <button type="button" aria-pressed={side === 'notes'}
          onClick={() => studio.set({ side: side === 'notes' ? null : 'notes' })}><Icon name="note" />Lyrics/Notes</button>
        <button type="button" className="shortcuts-tab" aria-pressed={side === 'shortcuts'}
          onClick={() => studio.set({ side: side === 'shortcuts' ? null : 'shortcuts' })}><Icon name="command" />Shortcuts</button>
      </div>
    </nav>
  );
}
