import { isPhone } from '../audio/backend';
import { studio } from '../studio';
import { Icon } from './icons';

const KINDS = [
  { kind: 'audio', icon: 'mic', color: '#f7382f', name: 'Voice/Audio', about: 'Record your voice or any sound' },
  { kind: 'guitar', icon: 'guitar', color: '#f0651f', name: 'Guitar', about: 'Plug in and play through an amp' },
  { kind: 'bass', icon: 'guitar', color: '#9a4dff', name: 'Bass', about: 'Plug in through a bass amp' },
  { kind: 'instrument', icon: 'keys', color: '#0fc27a', name: 'Instruments', about: 'Play keys, bass, synths and more' },
  { kind: 'drums', icon: 'drums', color: '#ffae1a', name: 'Drum Machine', about: 'Create beats in seconds' },
] as const;

/** The kinds of track you can add. */
export function NewTrackList({ onDone }: { onDone?: () => void }) {
  return KINDS.map(({ kind, icon, color, name, about }) => (
    <button key={kind} type="button" className="track-choice" onClick={() => { onDone?.(); studio.addTrack(kind); }}>
      <i style={{ background: color }}><Icon name={icon} /></i>
      <span><b>{name}{(kind === 'instrument' || kind === 'drums') && <em>MIDI</em>}</b><small>{about}</small></span>
    </button>
  ));
}

/** Shown while a project is empty. */
export function Welcome() {
  return (
    <div className="welcome">
      <div>
        <h1>New Track</h1>
        <NewTrackList />
        <button type="button" className="button" onClick={pickFiles}><Icon name="import" />Import Audio/MIDI</button>
        {!isPhone && <p>You can also drop files anywhere here.</p>}
      </div>
    </div>
  );
}

export function pickFiles() {
  const input = document.createElement('input');
  input.type = 'file';
  input.multiple = true;
  input.accept = 'audio/*,.wav,.mp3,.ogg,.flac,.m4a,.aac,.opus,.mid,.midi,.openriff';
  input.onchange = () => input.files?.length && void studio.importFiles([...input.files]);
  input.click();
}
