import { useRef } from 'react';
import type { MidiRegion, Track } from '../model/types';
import { studio, useStudio } from '../studio';

/** The region the drum machine and piano roll show for a track. It stays put while the song plays. */
export function useMidiRegion(track: Track): MidiRegion | null {
  const playing = useStudio((s) => s.playing);
  useStudio((s) => s.selection);
  const last = useRef<string | null>(null);
  const regions = track.regions as MidiRegion[];
  const region = regions.find((r) => studio.state.selection.has(r.id))
    ?? (playing ? regions.find((r) => r.id === last.current) : undefined)
    ?? studio.regionUnderPlayhead(track);
  last.current = region?.id ?? null;
  return region;
}
