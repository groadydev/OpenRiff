import { memo, useLayoutEffect, useRef } from 'react';
import { flatMapRegions } from '../model/project';
import { endBeat, isLooped, lengthInBeats, loopTo, moveEnd, moveStart, unitsPerBeat } from '../model/regions';
import type { Region, Track } from '../model/types';
import { studio } from '../studio';
import { drawAudio, drawNotes } from './waveform';

type Grip = 'move' | 'start' | 'end' | 'loop';

/** Follows the pointer until release. `onMove` gets the distance in beats and the new pointer event. */
function drag(e: React.PointerEvent, onMove: (beats: number, ev: PointerEvent) => void, onEnd: (moved: boolean) => void) {
  const x0 = e.clientX;
  const y0 = e.clientY;
  const scroller = (e.target as Element).closest('.arrange')!;
  const scroll0 = scroller.scrollLeft;
  let moved = false;
  const move = (ev: PointerEvent) => {
    if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 4) return;
    moved = true;
    onMove((ev.clientX - x0 + scroller.scrollLeft - scroll0) / studio.state.pxPerBeat, ev);
  };
  const up = () => {
    removeEventListener('pointermove', move);
    removeEventListener('pointerup', up);
    removeEventListener('pointercancel', up);
    onEnd(moved);
  };
  addEventListener('pointermove', move);
  addEventListener('pointerup', up);
  addEventListener('pointercancel', up);
}

/** Hold Alt to ignore the grid. */
const snap = (beat: number, e: PointerEvent) => (e.altKey ? beat : studio.snapped(beat));

function startDrag(e: React.PointerEvent, region: Region, track: Track, grip: Grip) {
  if (e.button !== 0) return;
  e.stopPropagation();
  // Clicks shouldn't leave a focus ring, which looks like a selection.
  e.preventDefault();
  (document.activeElement as HTMLElement | null)?.blur();
  const { selection } = studio.state;
  const extend = e.shiftKey || e.ctrlKey || e.metaKey;
  const was = selection.has(region.id);
  if (extend) {
    const next = new Set(selection);
    if (was) next.delete(region.id);
    else next.add(region.id);
    studio.select(next, track.id);
    if (was) return;
  } else if (!was) {
    studio.select([region.id], track.id);
  } else {
    studio.set({ trackId: track.id });
  }
  if (studio.state.recording) return;

  studio.beginGesture();
  const { project } = studio.state;
  const { bpm } = project;
  const ids = studio.state.selection;

  if (grip === 'move') {
    const first = Math.min(...studio.selected().map((s) => s.region.start));
    drag(e, (beats, ev) => {
      // Snap the grabbed region, and move the others by the same amount.
      const by = Math.max(-first, snap(region.start + beats, ev) - region.start);
      const lane = document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>('[data-track]');
      const rows = lane ? Number(lane.dataset.track) - project.tracks.indexOf(track) : 0;
      studio.preview((p) => {
        const fits = p.tracks.every((t, i) =>
          !t.regions.some((r) => ids.has(r.id)) || p.tracks[i + rows]?.kind === t.kind);
        const shift = fits ? rows : 0;
        return {
          ...p,
          tracks: p.tracks.map((t, i) => ({
            ...t,
            regions: [
              ...t.regions.filter((r) => !ids.has(r.id)),
              ...(p.tracks[i - shift]?.regions ?? []).filter((r) => ids.has(r.id)).map((r) => ({ ...r, start: r.start + by })),
            ],
          })),
        };
      });
    }, (moved) => {
      studio.endGesture();
      const now = studio.selected().find((s) => s.region.id === region.id);
      if (now) studio.set({ trackId: now.track.id });
      if (!moved && was && !extend) studio.select([region.id]);
    });
    return;
  }

  const origin = grip === 'start' ? region.start : endBeat(region, bpm);
  const change = { start: moveStart, end: moveEnd, loop: loopTo }[grip];
  drag(e, (beats, ev) => {
    const by = snap(origin + beats, ev) - origin;
    studio.preview((p) => flatMapRegions(p, ids, (r) => [change(r, (grip === 'start' ? r.start : endBeat(r, bpm)) + by, bpm)]));
  }, () => studio.endGesture());
}

interface Props {
  region: Region;
  track: Track;
  bpm: number;
  pxPerBeat: number;
  selected: boolean;
  /** The visible part of the timeline, in pixels. */
  viewLeft: number;
  viewWidth: number;
  height: number;
}

const TITLE = 17;
/** Rows this low only show the region's name. */
const THIN = 30;

export const RegionView = memo(function RegionView({ region, track, bpm, pxPerBeat, selected, viewLeft, viewWidth, height }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const left = region.start * pxPerBeat;
  const width = lengthInBeats(region, bpm) * pxPerBeat;
  const scale = pxPerBeat / unitsPerBeat(region, bpm);
  // Long regions only draw what's on screen, plus some margin.
  const from = Math.max(0, Math.floor(viewLeft - left));
  const shown = Math.max(0, Math.ceil(Math.min(width, viewLeft + viewWidth - left) - from));
  const h = height > THIN ? height - TITLE - 3 : 0;
  // Everything after the first pass through a repeated region is drawn dimmer.
  const firstPass = isLooped(region) ? (region.clipLength - region.phase) * scale : width;

  useLayoutEffect(() => {
    const c = canvas.current;
    if (!c || !shown || !h) return;
    const dpr = devicePixelRatio;
    c.width = Math.round(shown * dpr);
    c.height = Math.round(h * dpr);
    const g = c.getContext('2d')!;
    g.scale(dpr, dpr);
    g.fillStyle = track.color;
    const draw = () => {
      if (region.kind === 'midi') drawNotes(g, region, scale, from, shown, h);
      else {
        const s = studio.samples.get(region.sampleId);
        if (s) drawAudio(g, region, s, scale, from, shown, h);
      }
    };
    draw();
    if (firstPass - from < shown) {
      const x = Math.max(0, firstPass - from);
      g.clearRect(x, 0, shown - x, h);
      g.beginPath();
      g.rect(x, 0, shown - x, h);
      g.clip();
      g.globalAlpha = 0.6;
      draw();
    }
  }, [region, track.color, scale, from, shown, h, firstPass]);

  if (!shown) return null;
  const seams = [];
  if (isLooped(region)) {
    for (let t = region.clipLength - region.phase; t < region.length - 1e-6; t += region.clipLength) {
      const x = t * scale;
      if (x > from - 10 && x < from + shown + 10) seams.push(x);
      if (seams.length > 500) break;
    }
  }
  const grips: [Grip, string][] = [['start', 'Drag to trim the start'], ['loop', 'Drag to repeat'], ['end', 'Drag to trim the end']];
  return (
    <div className={`region ${selected ? 'selected' : ''}`} style={{ left, width, height, '--track': track.color } as React.CSSProperties}
      role="button" tabIndex={0} aria-pressed={selected} aria-label={`${region.name}, bar ${Math.floor(region.start / 4) + 1}`}
      onPointerDown={(e) => startDrag(e, region, track, 'move')}
      onDoubleClick={() => studio.set({ panel: 'editor' })}
      onKeyDown={(e) => {
        if (e.key === 'Enter') studio.select([region.id], track.id);
      }}>
      <div className="region-title" style={{ paddingLeft: Math.max(6, Math.min(from + 6, width - 40)) }}>{region.name}</div>
      <div className="first-pass" style={{ width: Math.min(width, firstPass) }} />
      {h > 0 && <canvas ref={canvas} style={{ left: from, top: TITLE, width: shown, height: h }} />}
      {seams.map((x) => <i key={x} className="seam" style={{ left: x }} />)}
      {width > 24 && grips.filter(([grip]) => grip !== 'loop' || width > 44).map(([grip, title]) => (
        <span key={grip} className={`grip ${grip}`} title={title} onPointerDown={(e) => startDrag(e, region, track, grip)} />
      ))}
    </div>
  );
});
