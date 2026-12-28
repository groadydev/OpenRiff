import { useEffect, useState } from 'react';
import { assistant } from '../ai/assistant';
import { activePanel, studio, useStudio } from '../studio';
import { Arrange, zoomBy } from './Arrange';
import { Field, hasFiles, IconButton, Menu } from './common';
import { UpdateNotice } from './Update';
import { DownloadDialog, SettingsDialog, type DialogName } from './dialogs';
import { Home } from './Home';
import { Icon } from './icons';
import { BottomPanel, SidePanel, TabBar } from './Panels';
import { pickFiles } from './NewTrack';
import { isTyping, useMidiInput } from './useNotes';
import { MetronomeButton, PlayButton, RecordButton, RedoButton, StartButton, Transport, UndoButton } from './Transport';

function shortcuts(e: KeyboardEvent) {
  if (studio.state.home || isTyping(e) || document.querySelector('dialog[open]')) return;
  const mod = e.ctrlKey || e.metaKey;
  const key = e.key.toLowerCase();
  const run = (fn: () => unknown) => {
    e.preventDefault();
    fn();
  };
  if (mod) {
    if (key === 'z') run(() => (e.shiftKey ? studio.redo() : studio.undo()));
    else if (key === 'y') run(() => studio.redo());
    else if (key === 'c') run(() => studio.copy());
    else if (key === 'x') run(() => studio.cut());
    else if (key === 'v') run(() => studio.paste());
    else if (key === 'd') run(() => studio.duplicateSelected());
    else if (key === 'j') run(() => studio.mergeSelected());
    else if (key === 's') run(() => studio.save(true));
    else if (key === 'a') run(() => studio.select(studio.state.project.tracks.flatMap((t) => t.regions.map((r) => r.id))));
    return;
  }
  if (e.code === 'Space') {
    run(() => e.repeat || studio.toggle());
    return;
  }
  if (key === 'delete' || key === 'backspace') run(() => studio.deleteSelected());
  else if (key === 'home') run(() => studio.seek(0));
  else if (key === '+' || key === '=') run(() => zoomBy(1.3));
  else if (key === '-') run(() => zoomBy(1 / 1.3));
  else if (key === 'arrowleft' || key === 'arrowright') {
    if ((e.target as HTMLElement).matches('input')) return;
    const step = studio.gridBeats() || 1;
    run(() => studio.seek(studio.beat() + (key === 'arrowleft' ? -step : step)));
  } else if (!e.repeat && activePanel(studio.state) !== 'instrument') {
    // Letters play notes while the instrument is open.
    if (key === 'r') run(() => studio.record());
    else if (key === 's') run(() => studio.sliceAtPlayhead());
    else if (key === 'c') run(() => studio.setCycle({ on: !studio.state.cycle.on }));
    else if (key === 'm') run(() => studio.setMetronome(!studio.state.metronome));
    else if (key === 'e') run(() => studio.set({ panel: 'effects' }));
    else if (key === 'k') run(() => studio.set({ panel: 'instrument' }));
  }
}

function when(time: number) {
  const d = new Date(time);
  const today = d.toDateString() === new Date().toDateString();
  return today
    ? `Today, ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
    : d.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
}

export function App() {
  const [dialog, setDialog] = useState<DialogName | null>(null);
  const home = useStudio((s) => s.home);
  const name = useStudio((s) => s.project.name);
  const unsaved = useStudio((s) => s.unsaved);
  const savedAt = useStudio((s) => s.savedAt);
  const busy = useStudio((s) => s.busy);
  const toast = useStudio((s) => s.toast);
  const recording = useStudio((s) => !!s.recording);

  useEffect(() => {
    const leaving = (e: BeforeUnloadEvent) => {
      if (studio.state.recording || studio.state.unsaved) e.preventDefault();
      void studio.save();
    };
    // Space would otherwise also press whichever button was clicked last.
    const releaseSpace = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !studio.state.home && !isTyping(e) && !document.querySelector('dialog[open]')) e.preventDefault();
    };
    // Files dropped beside the timeline go to the playhead. The browser would otherwise leave the page to open them.
    const over = (e: DragEvent) => { if (hasFiles(e)) e.preventDefault(); };
    const drop = (e: DragEvent) => {
      if (e.defaultPrevented || !hasFiles(e)) return;
      e.preventDefault();
      if (!document.querySelector('dialog[open]')) void studio.importFiles([...e.dataTransfer!.files]);
    };
    addEventListener('dragover', over);
    addEventListener('drop', drop);
    addEventListener('keydown', shortcuts);
    addEventListener('keyup', releaseSpace);
    addEventListener('beforeunload', leaving);
    return () => {
      removeEventListener('dragover', over);
      removeEventListener('drop', drop);
      removeEventListener('keydown', shortcuts);
      removeEventListener('keyup', releaseSpace);
      removeEventListener('beforeunload', leaving);
    };
  }, []);
  useMidiInput();
  useEffect(() => { document.title = home ? 'OpenRiff' : `${name} – OpenRiff`; }, [name, home]);

  const close = () => setDialog(null);
  const overlays = (
    <>
      {dialog === 'download' && <DownloadDialog onClose={close} />}
      {dialog === 'settings' && <SettingsDialog onClose={close} />}
      <UpdateNotice />
      {busy && <div className="toast" role="status"><i className="spinner" />{busy}…</div>}
      {toast && !busy && <div className={`toast ${toast.error ? 'error' : ''}`} role={toast.error ? 'alert' : 'status'}>{toast.text}</div>}
    </>
  );
  if (home) return <><Home onSettings={() => setDialog('settings')} />{overlays}</>;
  return (
    <div className={`app ${recording ? 'is-recording' : ''}`}>
      <header className="top">
        <div className="title-row">
          <div className="brand">
            <Menu icon="menu" label="Menu">
              {(done) => {
                const act = (fn: () => void) => () => { done(); fn(); };
                return <>
                  <button disabled={recording} onClick={act(() => void studio.goHome())}>All songs</button>
                  <button disabled={recording} onClick={act(() => { assistant.stop(); void studio.newProject(); })}>New project</button>
                  <button disabled={recording} onClick={act(pickFiles)}>Import audio, MIDI or video</button>
                  <button disabled={recording} onClick={act(() => setDialog('download'))}>Download</button>
                  <button onClick={act(() => setDialog('settings'))}>Settings</button>
                </>;
              }}
            </Menu>
            <button type="button" className="to-home" title="All songs" aria-label="All songs" disabled={recording} onClick={() => void studio.goHome()}>
              <Icon name="home" /><img src="./logo.svg" alt="" width={22} height={22} /><span>OpenRiff</span>
            </button>
          </div>
          <Field className="project-name" label="Project name" value={name}
            onCommit={(v) => v.trim() && studio.edit((p) => ({ ...p, name: v.trim() }))} />
          <div className="title-right">
            <div className="saved" role="status">
              {unsaved ? <span>Saving…</span> : savedAt && <><span>Last Saved</span><strong>{when(savedAt)}</strong></>}
            </div>
            <IconButton icon="download" label="Download" className="round" disabled={recording} onClick={() => setDialog('download')} />
            <button type="button" className="button save" onClick={() => void studio.save(true)}><Icon name="save" /><span>Save</span></button>
          </div>
        </div>
        <Transport />
      </header>
      <main className="workspace">
        <div className="stage">
          <Arrange />
          <BottomPanel />
        </div>
        <SidePanel />
      </main>
      <TabBar />
      <div className="phone-bar">
        <UndoButton /><StartButton /><RecordButton /><PlayButton /><MetronomeButton /><RedoButton />
      </div>
      {overlays}
    </div>
  );
}
