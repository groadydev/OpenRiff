import { useEffect, useRef, useState } from 'react';
import { studio, useStudio } from '../studio';
import { Meter, formatDb } from './common';
import { Icon } from './icons';

const MOST = 24;

export function DeviceSelect({ disabled }: { disabled?: boolean }) {
  const inputs = useStudio((s) => s.inputs);
  const { inputId } = studio.settings;
  return (
    <select aria-label="Recording input" value={inputId} disabled={disabled}
      onFocus={() => void studio.listInputs()}
      onChange={(e) => studio.saveSettings({ inputId: e.target.value, inputChannel: Math.min(1, studio.settings.inputChannel) })}>
      <option value="">System default</option>
      {inputs.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
      {inputId && !inputs.some((d) => d.id === inputId) && (
        <option value={inputId}>{inputs.length ? 'Disconnected input' : 'Last used input'}</option>
      )}
    </select>
  );
}

/** Advice for a level: the input itself, and what's left after the input volume. */
function advice(raw: number, gain: number) {
  if (raw < 0.001) return 'No sound yet. Sing or play something.';
  if (raw >= 0.99) return 'Distorting. Turn it down on your device.';
  const level = raw * gain;
  if (level >= 0.9) return 'Too loud. Lower the input volume.';
  if (level < 0.06) return 'Quiet. Raise the input volume.';
  return 'Good level.';
}

/** Chooses, tests and adjusts what audio tracks record from. */
export function InputPanel() {
  useStudio((s) => s);
  const { inputs, testing, hearing, monitoring, recording } = studio.state;
  const { inputId, inputChannel, inputDb } = studio.settings;
  const [text, setText] = useState('');
  const recent = useRef({ peak: 0, at: 0 });
  useEffect(() => () => studio.leaveInput(), []);

  const open = testing || monitoring || recording?.kind === 'audio';
  const channels = inputs.find((d) => d.id === inputId)?.channels ?? 2;
  const read = () => {
    const raw = studio.takeInputPeak();
    const now = performance.now();
    const r = recent.current;
    // Judge the loudest moment of the last two seconds.
    if (raw >= r.peak || now - r.at > 2000) recent.current = { peak: raw, at: now };
    const next = open ? advice(recent.current.peak, studio.inputGain) : '';
    if (next !== text) setText(next);
    return open ? raw * studio.inputGain : 0;
  };

  return (
    <div className="input-panel">
      <strong>Input</strong>
      <DeviceSelect disabled={!!recording} />
      <select aria-label="Input channel" value={Math.min(inputChannel, channels)} disabled={!!recording}
        onChange={(e) => studio.saveSettings({ inputChannel: +e.target.value })}>
        {Array.from({ length: channels }, (_, i) => <option key={i} value={i + 1}>Channel {i + 1}</option>)}
        {channels > 1 && <option value={0}>Channels 1 + 2 (stereo)</option>}
      </select>
      <label className="input-volume">
        <span>Input volume</span><output>{formatDb(10 ** (inputDb / 20))}</output>
        <input type="range" className="fader" min={-MOST} max={MOST} step={0.5} value={inputDb}
          style={{ '--fill': `${((inputDb + MOST) / (2 * MOST)) * 100}%` } as React.CSSProperties}
          aria-valuetext={formatDb(10 ** (inputDb / 20))} title="How loud recordings come in. Double-click for 0 dB."
          onChange={(e) => studio.saveSettings({ inputDb: +e.target.value })}
          onDoubleClick={() => studio.saveSettings({ inputDb: 0 })} />
      </label>
      <div className="input-level">
        <Meter read={read} />
        <span role="status">{text || (studio.testTake ? 'Play your test to hear how it sounds.' : 'Test your input before you record.')}</span>
      </div>
      <div className="input-buttons">
        <button type="button" className="button small" aria-pressed={testing} disabled={!!recording}
          title="Shows your level and records a short test you can play back" onClick={() => studio.setTesting(!testing)}>
          <Icon name={testing ? 'stop' : 'mic'} />{testing ? 'Stop' : 'Test'}
        </button>
        {studio.testTake && !testing && (
          <button type="button" className="button small" disabled={!!recording} aria-label={hearing ? 'Stop the test' : 'Play the test'}
            title={hearing ? 'Stop' : 'Play the test'} onClick={() => studio.hearTest()}><Icon name={hearing ? 'stop' : 'play'} /></button>
        )}
        <button type="button" className="button small" aria-pressed={monitoring}
          title="Hear yourself live. Use headphones, or it will howl." onClick={() => studio.setMonitoring(!monitoring)}>
          <Icon name="headphones" />Monitoring
        </button>
      </div>
    </div>
  );
}
