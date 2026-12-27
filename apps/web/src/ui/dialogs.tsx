import { useEffect, useState } from 'react';
import { deleteProject, listProjects, type SavedProject } from '../files/db';
import type { WavFormat } from '../files/wav';
import { studio, useStudio } from '../studio';
import { Dialog, Field, readNumber } from './common';
import { DeviceSelect } from './InputPanel';
import { pickFiles } from './NewTrack';
import { UpdateSettings } from './Update';

export type DialogName = 'projects' | 'download' | 'settings';

export function ProjectsDialog({ onClose }: { onClose: () => void }) {
  const [projects, setProjects] = useState<SavedProject[] | null>(null);
  const [confirming, setConfirming] = useState('');
  const current = useStudio((s) => s.project.id);
  const refresh = () => listProjects().then(setProjects);
  useEffect(() => void studio.save().then(refresh), []);
  const then = (p: Promise<void>) => void p.then(onClose);
  return (
    <Dialog title="Projects" onClose={onClose}>
      <div className="row">
        <button type="button" className="button primary" onClick={() => then(studio.newProject())}>New project</button>
        <button type="button" className="button" onClick={() => { onClose(); pickFiles(); }}>Open project file</button>
      </div>
      <ul className="projects">
        {projects?.map((entry) => {
          const { id, project, saved } = entry;
          return <li key={id}>
            <button type="button" className="project" disabled={id === current} onClick={() => then(studio.openSaved(entry))}>
              <strong>{project.name}</strong>
              <span>{id === current ? 'Open now' : new Date(saved).toLocaleString()} · {project.tracks.length} track{project.tracks.length === 1 ? '' : 's'}</span>
            </button>
            {id !== current && (
              <button type="button" className="button danger" onClick={() => {
                if (confirming !== id) setConfirming(id);
                else void deleteProject(id).then(refresh);
              }}>{confirming === id ? 'Delete for good?' : 'Delete'}</button>
            )}
          </li>;
        })}
      </ul>
      {projects?.length === 0 && <p className="hint">Projects are saved on this device as you work. This one appears here after your first change.</p>}
    </Dialog>
  );
}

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
