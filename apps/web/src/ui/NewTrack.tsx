import { isPhone } from '../audio/backend';
import { studio, useStudio } from '../studio';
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

/** The row below the tracks, where files can be dropped or chosen. */
export function DropRow({ on }: { on: boolean }) {
  const recording = useStudio((s) => !!s.recording);
  return (
    <button type="button" className={`drop-row ${on ? 'on' : ''}`} disabled={recording} onClick={pickFiles}>
      <Icon name="addSong" />
      <span>{isPhone || matchMedia('(hover: none)').matches ? 'Add an audio, MIDI or video file' : 'Drop an audio, MIDI or video file, or click to choose one'}</span>
    </button>
  );
}

/** Shown while a project is empty. */
export function Welcome() {
  return (
    <div className="welcome">
      <div>
        <h1>New Track</h1>
        <NewTrackList />
      </div>
    </div>
  );
}

/** Lets the user choose files, and puts them at the playhead. */
export function pickFiles() {
  const input = document.createElement('input');
  input.type = 'file';
  input.multiple = true;
  input.accept = 'audio/*,video/*,.wav,.mp3,.ogg,.flac,.m4a,.aac,.opus,.mp4,.mov,.webm,.mid,.midi,.openriff';
  input.onchange = () => input.files?.length && void studio.importFiles([...input.files]);
  input.click();
}
