import { memo } from 'react';
import { instrumentInfo, isDrums } from '../model/instruments';
import type { Track } from '../model/types';
import { reverbAmount } from '../model/effects';
import { studio, useStudio } from '../studio';
import { Fader, Field, IconButton, Knob, Menu, Meter, PanKnob } from './common';
import { Icon } from './icons';

const kindIcon = (t: Track) => (t.kind === 'audio' ? (t.source ? 'guitar' : 'mic') : isDrums(t) ? 'drums' : 'keys');

export function TrackIcon({ track }: { track: Track }) {
  return (
    <span className="track-kind" style={{ color: track.color }} title={track.kind === 'audio' ? 'Audio track' : instrumentInfo(track.instrument).name}>
      <Icon name={kindIcon(track)} />
    </span>
  );
}

export function TrackMenu({ track }: { track: Track }) {
  const count = useStudio((s) => s.project.tracks.length);
  const index = useStudio((s) => s.project.tracks.indexOf(track));
  const { id } = track;
  return (
    <Menu icon="more" label={`${track.name} options`}>
      {(close) => {
        const act = (fn: () => void) => () => { close(); fn(); };
        return <>
          <button onClick={act(() => void studio.downloadTrack(id, 24))} disabled={!track.regions.length}>Download as WAV</button>
          <button onClick={act(() => studio.moveTrack(id, -1))} disabled={index === 0}>Move up</button>
          <button onClick={act(() => studio.moveTrack(id, 1))} disabled={index === count - 1}>Move down</button>
          <button className="danger" onClick={act(() => studio.deleteTrack(id))}>Delete track</button>
        </>;
      }}
    </Menu>
  );
}

/** Turns up the track's reverb without opening its effects. */
export function ReverbKnob({ track }: { track: Track }) {
  const amount = reverbAmount(track);
  return <Knob caption="Reverb" label="Reverb" text={amount ? `${Math.round(amount * 100)}%` : 'Off'} min={0} value={amount}
    onChange={(mix) => studio.setReverb(track.id, mix)} />;
}

export function MuteSolo({ track }: { track: Track }) {
  const { id } = track;
  return (
    <span className="mute-solo">
      <button type="button" className={track.muted ? 'mute' : ''} aria-pressed={track.muted} aria-label="Mute" title="Mute"
        onClick={() => studio.updateTrack(id, { muted: !track.muted })}>M</button>
      <button type="button" className={track.soloed ? 'solo' : ''} aria-pressed={track.soloed} aria-label="Solo" title="Solo"
        onClick={() => studio.updateTrack(id, { soloed: !track.soloed })}>S</button>
    </span>
  );
}

export const TrackHeader = memo(function TrackHeader({ track, index, thin }: { track: Track; index: number; thin: boolean }) {
  const recording = useStudio((s) => s.recording?.trackId === track.id);
  const { id } = track;
  const toggle = () => {
    const collapsed = new Set(studio.state.collapsed);
    if (!collapsed.delete(id)) collapsed.add(id);
    studio.set({ collapsed });
  };
  return (
    <div className={`track-header ${recording ? 'recording' : ''}`} onPointerDown={() => {
      // The editor follows the track, so let go of regions elsewhere.
      if (studio.selected().some((s) => s.track.id !== id)) studio.select([], id);
      else studio.set({ trackId: id });
    }}>
      <div className="track-top">
        <TrackIcon track={track} />
        <span className="track-number">{String(index + 1).padStart(2, '0')}</span>
        <Field className="track-name" label="Track name" value={track.name}
          onCommit={(name) => name.trim() && studio.updateTrack(id, { name: name.trim() })} />
        <TrackMenu track={track} />
        <MuteSolo track={track} />
        <IconButton icon={thin ? 'chevron' : 'caret'} label={thin ? 'Expand track' : 'Collapse track'} className="fold" onClick={toggle} />
      </div>
      {!thin && (
        <div className="track-mix">
          <div className="track-level">
            <Fader gain={track.volume} label={`${track.name} volume`} onChange={(volume) => studio.updateTrack(id, { volume }, 'volume')} />
            <Meter read={() => studio.peaks()[index + 2] ?? 0} />
          </div>
          <PanKnob pan={track.pan} label={`${track.name} pan`} onChange={(pan) => studio.updateTrack(id, { pan }, 'pan')} />
        </div>
      )}
    </div>
  );
});
