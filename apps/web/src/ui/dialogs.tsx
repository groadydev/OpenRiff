import { useState } from 'react';
import type { WavFormat } from '../files/wav';
import { studio, useStudio } from '../studio';
import { Dialog, Field, readNumber } from './common';
import { DeviceSelect } from './InputPanel';
import { UpdateSettings } from './Update';

export type DialogName = 'download' | 'settings';

export function DownloadDialog({ onClose }: { onClose: () => void }) {
  const [format, setFormat] = useState<WavFormat>(24);
  const empty = useStudio((s) => !s.project.tracks.some((t) => t.regions.length));
  const run = (fn: () => Promise<void>) => () => { onClose(); void fn(); };
  return (
    <Dialog title="Download" onClose={onClose}>
      <label className="row">Quality
        <select value={String(format)} onChange={(e) => setFormat(e.target.value === 'float' ? 'float' : (+e.target.value as WavFormat))}>
          <option value="16">WAV 16-bit (smallest)</option>
          <option value="24">WAV 24-bit</option>
          <option value="float">WAV 32-bit float (for more editing)</option>
        </select>
      </label>
      <div className="choices">
        <button type="button" disabled={empty} onClick={run(() => studio.downloadMix(format))}>
          <strong>Mixdown</strong><span>The whole song as one file</span>
        </button>
        <button type="button" disabled={empty} onClick={run(() => studio.downloadStems(format))}>
          <strong>All tracks</strong><span>One file per track, in a zip</span>
        </button>
        <button type="button" onClick={run(() => studio.downloadProject())}>
          <strong>Project file</strong><span>To back up, or open in OpenRiff somewhere else</span>
        </button>
      </div>
      {empty && <p className="hint">Record or import something to download a mix.</p>}
    </Dialog>
  );
}

export function SettingsDialog({ onClose }: { onClose: () => void }) {
  useStudio((s) => s);
  const { latencyMs } = studio.settings;
  return (
    <Dialog title="Settings" onClose={onClose}>
      <label className="stack">Recording input
        <DeviceSelect />
      </label>
      {!studio.state.inputs.length && <p className="hint">Inputs are listed once you've allowed microphone access by recording something.</p>}
      <label className="row">
        <input type="checkbox" checked={studio.state.countIn} onChange={(e) => studio.set({ countIn: e.target.checked })} />
        Count in one bar before recording
      </label>
      <label className="stack">Recording offset (ms)
        <Field numeric label="Recording offset in milliseconds" value={String(latencyMs)}
          onCommit={(v) => { const ms = readNumber(v, -500, 500); if (ms !== null) studio.saveSettings({ latencyMs: ms }); }} />
      </label>
      <p className="hint">OpenRiff already corrects for your sound card's delay. If takes still sound late, raise this. If they sound early, lower it.</p>
      <UpdateSettings />
    </Dialog>
  );
}
