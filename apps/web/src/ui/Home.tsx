import { useEffect, useRef, useState } from 'react';
import { assistant, DRAFT_KEY, useAssistant } from '../ai/assistant';
import { deleteProject, listProjects, restoreProject, TRASH_DAYS, type SavedProject } from '../files/db';
import { TRACK_COLORS } from '../model/project';
import { studio, useStudio } from '../studio';
import { ModelPicker, Setup } from './Assistant';
import { Dialog, IconButton, Menu } from './common';
import { Icon } from './icons';

const day = (time: number) => new Date(time).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
const plural = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`;
/** The same color for a song every time. */
const colorOf = (id: string) => TRACK_COLORS[[...id].reduce((sum, c) => sum + c.charCodeAt(0), 0) % TRACK_COLORS.length];

/** An AI that's still working on the open song shouldn't go on in another one. */
const leaveSong = () => assistant.stop();

function openSong(entry: SavedProject) {
  if (entry.id !== studio.state.project.id) leaveSong();
  void studio.openSaved(entry);
}

function newProject() {
  leaveSong();
  void studio.newProject();
}

function pickProjectFile() {
  const input = document.createElement('input');
  input.type = 'file';
  input.onchange = () => {
    if (!input.files?.[0]) return;
    leaveSong();
    void studio.openFile(input.files[0]);
  };
  input.click();
}

const report = (e: unknown) => studio.toast(e instanceof Error ? e.message : String(e), true);

/** All saved songs, and ways to start a new one. */
export function Home({ onSettings }: { onSettings: () => void }) {
  const [songs, setSongs] = useState<SavedProject[] | null>(null);
  const [trash, setTrash] = useState<SavedProject[]>([]);
  const [view, setView] = useState<'songs' | 'trash'>('songs');
  const [search, setSearch] = useState('');
  const [order, setOrder] = useState<'saved' | 'name'>('saved');
  const [quickstart, setQuickstart] = useState(() => sessionStorage.getItem(DRAFT_KEY) !== null);
  const [renaming, setRenaming] = useState<SavedProject | null>(null);
  const [erasing, setErasing] = useState<SavedProject | null>(null);
  const savedAt = useStudio((s) => s.savedAt);
  const ready = useStudio((s) => s.ready);
  const current = useStudio((s) => s.project.id);
  const working = useAssistant((s) => s.working);

  const refresh = async () => {
    setSongs(await listProjects());
    setTrash(await listProjects(true));
  };
  useEffect(() => void refresh().catch(report), [savedAt]);
  /** Changes something about the saved songs, and shows how that turned out. */
  const change = (what: Promise<unknown>, done = '') => void what.then(refresh).then(() => done && studio.toast(done)).catch(report);

  const inTrash = view === 'trash';
  const words = search.trim().toLowerCase();
  const shown = (inTrash ? trash : songs ?? []).filter((s) => s.project.name.toLowerCase().includes(words));
  if (order === 'name') shown.sort((a, b) => a.project.name.localeCompare(b.project.name, undefined, { numeric: true }));

  const start = (
    <>
      <button type="button" className="start-choice" disabled={!ready} onClick={newProject}>
        <i><Icon name="note" /></i><span><b>New project</b><small>Start with an empty song</small></span>
      </button>
      <button type="button" className="start-choice" disabled={!ready} onClick={() => setQuickstart(true)}>
        <i className="ai"><Icon name="sparkle" /></i><span><b>Quickstart</b><small>Describe a song and let AI make it</small></span>
      </button>
    </>
  );

  return (
    <div className="home">
      <header className="home-top">
        <div className="brand"><img src="./logo.svg" alt="" width={26} height={26} /><span>OpenRiff</span></div>
        <IconButton icon="settings" label="Settings" className="round" onClick={onSettings} />
      </header>
      <div className="home-body">
        <nav aria-label="Songs">
          <button type="button" aria-current={!inTrash} onClick={() => setView('songs')}><Icon name="song" />All songs</button>
          <button type="button" aria-current={inTrash} onClick={() => setView('trash')}><Icon name="trash" />Deleted songs</button>
          <button type="button" disabled={!ready} onClick={pickProjectFile}><Icon name="folder" />Open project file</button>
        </nav>
        <main>
          <div className="home-head">
            <h1>{inTrash ? 'Deleted songs' : 'All songs'}</h1>
            <select aria-label="Order" value={order} onChange={(e) => setOrder(e.target.value as typeof order)}>
              <option value="saved">Newest first</option>
              <option value="name">By name</option>
            </select>
            <Menu icon="plus" label="New song" text="New" className="new-song">
              {(done) => <div onClick={done}>{start}</div>}
            </Menu>
          </div>
          <label className="search"><Icon name="search" />
            <input type="search" aria-label="Search songs" placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
          </label>
          {inTrash && trash.length > 0 && <p className="hint">Songs are deleted for good after {TRASH_DAYS} days here.</p>}
          <ul className="songs">
            {shown.map((entry) => {
              const { id, project: p, saved, deleted } = entry;
              const busy = working && id === current;
              const about = [day(deleted ?? saved), plural(p.tracks.length, 'track'), `${Math.round(p.bpm)} bpm`, p.key].filter(Boolean).join(' · ');
              return (
                <li key={id}>
                  <button type="button" className="song" disabled={!ready || inTrash} onClick={() => openSong(entry)}>
                    <i style={{ '--track': colorOf(id) } as React.CSSProperties}>{busy ? <span className="spinner" /> : [...p.name][0]?.toUpperCase()}</i>
                    <span><b>{p.name}</b><small>{busy ? 'The AI is working on it…' : `${deleted ? 'Deleted ' : ''}${about}`}</small></span>
                  </button>
                  <Menu icon="more" label={`Options for ${p.name}`}>
                    {(done) => {
                      const act = (fn: () => void) => () => { done(); fn(); };
                      return inTrash ? <>
                        <button onClick={act(() => change(restoreProject(entry), `${p.name} is back in your songs.`))}>Put back</button>
                        <button className="danger" onClick={act(() => setErasing(entry))}>Delete for good</button>
                      </> : <>
                        <button onClick={act(() => openSong(entry))}>Open</button>
                        <button onClick={act(() => setRenaming(entry))}>Rename</button>
                        <button onClick={act(() => change(studio.duplicateSaved(entry)))}>Make a copy</button>
                        <button onClick={act(() => void studio.downloadSaved(entry))}>Download project file</button>
                        <button className="danger" onClick={act(() => {
                          if (id === current) leaveSong();
                          change(studio.trashSaved(entry), `${p.name} is in Deleted songs.`);
                        })}>Delete</button>
                      </>;
                    }}
                  </Menu>
                </li>
              );
            })}
          </ul>
          {songs && !shown.length && (words
            ? <p className="hint empty">No songs with that name.</p>
            : inTrash ? <p className="hint empty">Songs you delete end up here, so you can put them back.</p>
              : <div className="home-empty"><p className="hint">Your songs are saved on this device, and show up here. Make your first one:</p>{start}</div>)}
        </main>
      </div>
      {quickstart && <Quickstart onClose={() => setQuickstart(false)} />}
      {renaming && <Rename entry={renaming} onClose={() => setRenaming(null)} onRename={(name) => change(studio.renameSaved(renaming, name))} />}
      {erasing && (
        <Dialog title="Delete for good?" onClose={() => setErasing(null)}>
          <p>You can't get <strong>{erasing.project.name}</strong> back after this.</p>
          <div className="row end">
            <button type="button" className="button" onClick={() => setErasing(null)}>Cancel</button>
            <button type="button" className="button danger" onClick={() => { change(deleteProject(erasing.id)); setErasing(null); }}>Delete for good</button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

function Rename({ entry, onClose, onRename }: { entry: SavedProject; onClose: () => void; onRename: (name: string) => void }) {
  const [name, setName] = useState(entry.project.name);
  return (
    <Dialog title="Rename song" onClose={onClose}>
      <form className="row" onSubmit={(e) => { e.preventDefault(); if (name.trim()) onRename(name.trim()); onClose(); }}>
        <input autoFocus aria-label="Name" value={name} onFocus={(e) => e.target.select()} onChange={(e) => setName(e.target.value)} />
        <button type="submit" className="button primary" disabled={!name.trim()}>Rename</button>
      </form>
    </Dialog>
  );
}

const EXAMPLES = [
  ['Lo-fi', 'A sleepy lo-fi beat for studying. 78 bpm, warm electric piano with jazzy chords, soft drums with a lot of swing, and a simple bass. Rainy and a bit nostalgic.'],
  ['Pop', 'An upbeat summer pop song at 118 bpm in a major key. Bright piano and plucks, a catchy lead melody in the chorus, a big build before each chorus, and lyrics about leaving town for the first time.'],
  ['Trap', 'A dark trap beat at 142 bpm in a minor key. A haunting bell melody, deep 808-style bass that slides around the kick, fast rolling hi-hats, and room for a rapper in the verses.'],
  ['Film', 'A slow, emotional film score that starts with a lonely piano, adds strings little by little, and ends in a huge finale with brass and drums. About three minutes.'],
] as const;

/** Describe a song, and an AI makes it. */
function Quickstart({ onClose }: { onClose: () => void }) {
  const connected = useAssistant((s) => !!s.connection);
  const [idea, setIdea] = useState(() => sessionStorage.getItem(DRAFT_KEY) ?? '');
  const [setup, setSetup] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  // Signing in can take the browser to another page and back.
  useEffect(() => sessionStorage.setItem(DRAFT_KEY, idea), [idea]);
  useEffect(() => void assistant.loadModels(), [connected]);
  const done = () => { sessionStorage.removeItem(DRAFT_KEY); onClose(); };
  const go = () => {
    if (!connected) return setSetup(true);
    if (!idea.trim()) return;
    done();
    assistant.quickstart(idea).catch(report);
  };
  if (setup) {
    return (
      <Dialog key="setup" title="Connect an AI" onClose={done}>
        <Setup onDone={() => setSetup(false)} back="Back to your song" />
      </Dialog>
    );
  }
  return (
    <Dialog key="idea" title="Quickstart" onClose={done}>
      <p className="hint">Describe exactly how your song should sound: the style, mood, tempo, instruments, what happens when, and what the lyrics are about. The more you say, the closer it gets.</p>
      <textarea autoFocus ref={box} className="idea" aria-label="Describe your song" rows={7} placeholder="A dreamy synth-pop song about driving at night…" value={idea}
        onChange={(e) => setIdea(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) go(); }} />
      <div className="examples"><span className="hint">Examples</span>
        {EXAMPLES.map(([name, text]) => <button key={name} type="button" className="button small" onClick={() => { setIdea(text); box.current?.focus(); }}>{name}</button>)}
      </div>
      <div className="row end">
        {connected && <><ModelPicker /><IconButton icon="settings" label="AI settings" onClick={() => setSetup(true)} /></>}
        <button type="button" className="button primary" disabled={connected && !idea.trim()} onClick={go}>
          <Icon name="sparkle" />{connected ? 'Make my song' : 'Connect an AI'}
        </button>
      </div>
      <p className="hint">You can watch it being made, and change anything afterwards. It writes lyrics, but it can't sing them.</p>
    </Dialog>
  );
}
