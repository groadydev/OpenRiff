import { useRef, useState } from 'react';
import { barBeats } from '../model/project';
import { studio, useStudio } from '../studio';
import { Fader, Field, IconButton, Menu, Meter, formatDb, readNumber, useFrame } from './common';
import { Icon } from './icons';

/** Shows time, or bars and beats after a click. Counts down during a count-in. */
function Clock() {
  const [bars, setBars] = useState(false);
  const text = useRef<HTMLButtonElement>(null);
  useFrame(() => {
    if (!text.current) return;
    const { project, recording } = studio.state;
    const beat = studio.shownBeat();
    const unit = 4 / project.beatUnit;
    if (recording && beat < recording.start) {
      text.current.textContent = `−${Math.ceil((recording.start - beat) / unit)}`;
    } else if (bars) {
      const clicks = Math.floor(beat / unit + 1e-6);
      const bar = Math.floor(clicks / project.beatsPerBar);
      text.current.textContent = `${bar + 1}.${clicks - bar * project.beatsPerBar + 1}`;
    } else {
      const tenths = Math.floor((beat * 600) / project.bpm + 1e-6);
      const minutes = Math.floor(tenths / 600);
      text.current.textContent = `${String(minutes).padStart(2, '0')}:${((tenths % 600) / 10).toFixed(1).padStart(4, '0')}`;
    }
  });
  return (
    <button type="button" ref={text} className="clock" title={bars ? 'Bar and beat. Click for time.' : 'Time. Click for bar and beat.'}
      onClick={() => setBars(!bars)} />
  );
}

export function RecordButton() {
  const recording = useStudio((s) => !!s.recording);
  const ready = useStudio((s) => s.ready);
  return <IconButton icon="record" label={recording ? 'Stop recording' : 'Record'} shortcut="R" className="record"
    on={recording} disabled={!ready} onClick={() => void studio.record()} />;
}

export function PlayButton() {
  const playing = useStudio((s) => s.playing);
  const ready = useStudio((s) => s.ready);
  return <IconButton icon={playing ? 'stop' : 'play'} label={playing ? 'Stop' : 'Play'} shortcut="Space" className="play"
    disabled={!ready} onClick={() => studio.toggle()} />;
}

export function StartButton() {
  const recording = useStudio((s) => !!s.recording);
  return <IconButton icon="start" label="Back to start" shortcut="Home" disabled={recording} onClick={() => studio.seek(0)} />;
}

export function MetronomeButton() {
  const on = useStudio((s) => s.metronome);
  return <IconButton icon="metronome" label="Metronome" shortcut="M" on={on} onClick={() => studio.setMetronome(!on)} />;
}

export function UndoButton() {
  const enabled = useStudio((s) => s.canUndo && !s.recording);
  return <IconButton icon="undo" label="Undo" shortcut="Ctrl+Z" disabled={!enabled} onClick={() => studio.undo()} />;
}

export function RedoButton() {
  const enabled = useStudio((s) => s.canRedo && !s.recording);
  return <IconButton icon="redo" label="Redo" shortcut="Ctrl+Y" disabled={!enabled} onClick={() => studio.redo()} />;
}

const SIGNATURES = ['2/4', '3/4', '4/4', '5/4', '6/8', '7/8', '9/8', '12/8'];
const NOTES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];

export function Transport() {
  const recording = useStudio((s) => !!s.recording);
  const countIn = useStudio((s) => s.countIn);
  const cycle = useStudio((s) => s.cycle);
  const project = useStudio((s) => s.project);
  const signature = `${project.beatsPerBar}/${project.beatUnit}`;
  return (
    <div className="transport" role="group" aria-label="Transport">
      <div className="pill history"><UndoButton /><RedoButton /></div>
      <div className="transport-middle">
        <div className="pill">
          <span className="metronome">
            <MetronomeButton />
            <Menu icon="caret" label="Metronome options">
              {(close) => (
                <button aria-pressed={countIn} onClick={() => { close(); studio.set({ countIn: !countIn }); }}>
                  Count in before recording: {countIn ? 'on' : 'off'}
                </button>
              )}
            </Menu>
          </span>
          <label className="tempo">
            <Field label="Tempo" numeric width="3.4em" value={String(project.bpm)} onCommit={(v) => {
              const bpm = readNumber(v, 30, 300);
              if (bpm && !recording) studio.edit((p) => ({ ...p, bpm }));
            }} />
            <span>bpm</span>
          </label>
          <select aria-label="Time signature" title="Time signature" value={signature} disabled={recording}
            onChange={(e) => {
              const [beatsPerBar, beatUnit] = e.target.value.split('/').map(Number);
              studio.edit((p) => ({ ...p, beatsPerBar, beatUnit }));
            }}>
            {!SIGNATURES.includes(signature) && <option value={signature}>{signature.replace('/', ' / ')}</option>}
            {SIGNATURES.map((s) => <option key={s} value={s}>{s.replace('/', ' / ')}</option>)}
          </select>
        </div>
        <div className="pill">
          <select className="key-select" aria-label="Project key" title="Project key" value={project.key ?? ''}
            onChange={(e) => studio.edit((p) => ({ ...p, key: e.target.value || undefined }))}>
            <option value="">Key</option>
            {['maj', 'min'].flatMap((mode) => NOTES.map((n) => <option key={n + mode}>{`${n} ${mode}`}</option>))}
          </select>
        </div>
        <div className="pill transport-buttons">
          <span className="buttons"><PlayButton /><StartButton /><RecordButton /></span>
          <IconButton icon="cycle" label="Repeat a section" shortcut="C" on={cycle.on} onClick={() => {
            studio.setCycle({ on: !cycle.on, ...(cycle.end <= cycle.start && { start: 0, end: barBeats(project) * 2 }) });
          }} />
          <Clock />
        </div>
      </div>
      <Master />
    </div>
  );
}

function Master() {
  const gain = useStudio((s) => s.project.masterVolume);
  return (
    <div className="master">
      <Icon name="speaker" />
      <div className="master-stack">
        <Fader gain={gain} label="Master volume"
          onChange={(g) => studio.edit((p) => ({ ...p, masterVolume: g }), 'master')} />
        <Meter read={() => Math.max(studio.peaks()[0] ?? 0, studio.peaks()[1] ?? 0)} />
      </div>
      <output>{formatDb(gain)}</output>
    </div>
  );
}
