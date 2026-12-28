import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { isDrums } from '../model/instruments';
import { DropRow, NewTrackList, pickFiles, Welcome } from './NewTrack';
import { barBeats, projectEnd } from '../model/project';
import { studio, useStudio } from '../studio';
import { hasFiles, IconButton, Menu, useFrame } from './common';
import { Icon } from './icons';
import { RegionView } from './RegionView';
import { TrackHeader } from './TrackHeader';

const LANE = { open: 67, thin: 23 };
export const ZOOM = { min: 4, max: 400 };

/** Changes the zoom while keeping `anchor` (pixels from the timeline's left edge) in place. */
export function zoomBy(factor: number, anchor?: number) {
  const el = document.querySelector<HTMLElement>('.arrange');
  const old = studio.state.pxPerBeat;
  const pxPerBeat = Math.min(ZOOM.max, Math.max(ZOOM.min, old * factor));
  if (!el || pxPerBeat === old) return;
  const at = anchor ?? (el.clientWidth - headerWidth()) / 3;
  const beat = (el.scrollLeft + at) / old;
  studio.set({ pxPerBeat });
  requestAnimationFrame(() => { el.scrollLeft = beat * pxPerBeat - at; });
}

const headerWidth = () => document.querySelector<HTMLElement>('.corner')?.offsetWidth ?? 0;

export function Arrange() {
  const project = useStudio((s) => s.project);
  const selection = useStudio((s) => s.selection);
  const trackId = useStudio((s) => s.trackId);
  const pxPerBeat = useStudio((s) => s.pxPerBeat);
  const recording = useStudio((s) => s.recording);
  const collapsed = useStudio((s) => s.collapsed);
  const ready = useStudio((s) => s.ready);
  const scroller = useRef<HTMLDivElement>(null);
  const playhead = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ left: 0, width: 1200 });
  /** Where dragged files would land. Without a track they get new ones. */
  const [landing, setLanding] = useState<{ beat: number; track?: string } | null>(null);

  const allThin = project.tracks.length > 0 && project.tracks.every((t) => collapsed.has(t.id));
  const bar = barBeats(project);
  const bars = Math.max(64, Math.ceil(projectEnd(project) / bar) + 16);
  const width = bars * bar * pxPerBeat;

  useLayoutEffect(() => {
    const el = scroller.current!;
    const update = () => {
      // Rounded to big steps, so scrolling rarely redraws waveforms.
      const left = Math.max(0, Math.floor(el.scrollLeft / 400) * 400 - 400);
      setView((v) => {
        const next = { left, width: Math.ceil(el.clientWidth / 400) * 400 + 1200 };
        return v.left === next.left && v.width === next.width ? v : next;
      });
    };
    update();
    el.addEventListener('scroll', update, { passive: true });
    const size = new ResizeObserver(update);
    size.observe(el);
    return () => {
      el.removeEventListener('scroll', update);
      size.disconnect();
    };
  }, []);

  useEffect(() => {
    const el = scroller.current!;
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      zoomBy(Math.exp(-e.deltaY * 0.002), e.clientX - el.getBoundingClientRect().left - headerWidth());
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, []);

  useFrame(() => {
    const el = scroller.current!;
    const x = studio.shownBeat() * studio.state.pxPerBeat;
    if (playhead.current) {
      playhead.current.style.transform = `translateX(${x}px)`;
      playhead.current.style.visibility = x < 0 ? 'hidden' : 'visible';
    }
    const room = el.clientWidth - headerWidth();
    if (studio.state.playing && (x > el.scrollLeft + room - 40 || x < el.scrollLeft - room)) el.scrollLeft = x - 60;
  });

  const beatAt = (clientX: number) => {
    const el = scroller.current!;
    return Math.max(0, (clientX - el.getBoundingClientRect().left - headerWidth() + el.scrollLeft) / studio.state.pxPerBeat);
  };

  /** Click the ruler to move the playhead, drag across it to choose the section to repeat. */
  const rulerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const x0 = e.clientX;
    const from = studio.snapped(beatAt(x0));
    let moved = false;
    const move = (ev: PointerEvent) => {
      if (!moved && Math.abs(ev.clientX - x0) < 5) return;
      moved = true;
      const to = studio.snapped(beatAt(ev.clientX));
      if (to !== from) studio.setCycle({ on: true, start: Math.min(from, to), end: Math.max(from, to) });
    };
    const up = () => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      if (!moved) studio.seek(e.altKey ? beatAt(x0) : studio.snapped(beatAt(x0)));
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
  };

  const landingAt = (e: React.DragEvent) => {
    const lane = (e.target as Element).closest<HTMLElement>('[data-track]');
    const track = lane ? project.tracks[+lane.dataset.track!] : undefined;
    // MIDI always gets tracks of its own. What the files are is known while they're dragged, but not their names.
    const midi = [...e.dataTransfer.items].every((i) => /midi?$/.test(i.type));
    return { beat: studio.snapped(beatAt(e.clientX)), track: track?.kind === 'audio' && !midi ? track.id : undefined };
  };

  const dragOver = (e: React.DragEvent) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = recording ? 'none' : 'copy';
    if (recording) return;
    const next = landingAt(e);
    setLanding((old) => (old?.beat === next.beat && old.track === next.track ? old : next));
  };

  const drop = (e: React.DragEvent) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    setLanding(null);
    const { beat, track } = landingAt(e);
    void studio.importFiles([...e.dataTransfer.files], track, beat);
  };

  const beatPx = (pxPerBeat * 4) / project.beatUnit;
  const grid: React.CSSProperties = {
    width,
    backgroundImage: [
      'linear-gradient(to right, var(--grid-bar) 1px, transparent 1px)',
      ...(beatPx >= 14 ? ['linear-gradient(to right, var(--grid-beat) 1px, transparent 1px)'] : []),
    ].join(','),
    backgroundSize: `${bar * pxPerBeat}px 100%, ${beatPx}px 100%`,
  };

  return (
    <div className="arrange-wrap">
    <div className="arrange" ref={scroller}
      onDragOver={dragOver}
      onDragLeave={(e) => e.currentTarget.contains(e.relatedTarget as Node) || setLanding(null)}
      onDrop={drop}>
      <div className="arrange-content">
        <div className="ruler-row">
          <div className="corner">
            <Menu icon="plus" label="Add a track" text="Add Track" className="new-track">
              {(close) => <>
                <strong>New Track</strong><NewTrackList onDone={close} />
                <button type="button" className="track-choice" disabled={!!recording} onClick={() => { close(); pickFiles(); }}>
                  <i><Icon name="import" /></i>
                  <span><b>Import</b><small>Add an audio, MIDI or video file</small></span>
                </button>
              </>}
            </Menu>
            <IconButton icon="collapse" label={allThin ? 'Expand all tracks' : 'Collapse all tracks'} on={allThin}
              disabled={!project.tracks.length}
              onClick={() => studio.set({ collapsed: new Set(allThin ? [] : project.tracks.map((t) => t.id)) })} />
          </div>
          <Ruler bars={bars} barPx={bar * pxPerBeat} width={width} view={view} onPointerDown={rulerDown} />
        </div>
        {project.tracks.map((t, i) => {
          const thin = collapsed.has(t.id);
          const height = thin ? LANE.thin : LANE.open;
          return (
          <div key={t.id} className={`lane-row ${t.id === trackId ? 'selected' : ''} ${landing?.track === t.id ? 'landing' : ''}`} data-track={i}
            style={{ height, '--track': t.color } as React.CSSProperties}>
            <TrackHeader track={t} index={i} thin={thin} />
            <div className="lane" style={grid} onPointerDown={(e) => {
              if (e.button !== 0) return;
              studio.select([], t.id);
              studio.seek(e.altKey ? beatAt(e.clientX) : studio.snapped(beatAt(e.clientX)));
            }} onDoubleClick={(e) => {
              // An empty spot on a MIDI track gets a new region.
              if (t.kind !== 'midi' || e.target !== e.currentTarget || recording) return;
              studio.addMidiRegion(t, 1, beatAt(e.clientX));
              if (studio.state.panel !== 'instrument' || !isDrums(t)) studio.set({ panel: 'editor' });
            }}>
              {t.regions.map((r) => (
                <RegionView key={r.id} region={r} track={t} bpm={project.bpm} pxPerBeat={pxPerBeat}
                  selected={selection.has(r.id)} viewLeft={view.left} viewWidth={view.width} height={height - 3} />
              ))}
              {recording?.trackId === t.id && <LiveTake start={recording.start} pxPerBeat={pxPerBeat} height={height - 3} />}
            </div>
          </div>
          );
        })}
        {ready && <DropRow on={!!landing && !landing.track} />}
        {landing && <div className="landing-line" style={{ transform: `translateX(${landing.beat * pxPerBeat}px)` }} />}
        <div className="playhead" ref={playhead} />
      </div>
      {ready && !project.tracks.length && <Welcome />}
    </div>
    <RulerTools />
    </div>
  );
}

const GRIDS = [['bar', 'Bar'], [1, '1/4'], [0.5, '1/8'], [0.25, '1/16'], [0, 'Off']] as const;

function RulerTools() {
  const snap = useStudio((s) => s.snap);
  return (
    <div className="ruler-tools">
      <Menu icon="magnet" label="Snap to grid" className={snap ? 'active' : ''}>
        {(close) => GRIDS.map(([value, name]) => (
          <button key={name} aria-pressed={snap === value} onClick={() => { close(); studio.set({ snap: value }); }}>
            {value === 0 ? 'Snap off' : `Snap to ${name}`}
          </button>
        ))}
      </Menu>
      <IconButton icon="zoomOut" label="Zoom out" shortcut="−" onClick={() => zoomBy(1 / 1.4)} />
      <IconButton icon="zoomIn" label="Zoom in" shortcut="+" onClick={() => zoomBy(1.4)} />
    </div>
  );
}

function Ruler({ bars, barPx, width, view, onPointerDown }: {
  bars: number; barPx: number; width: number; view: { left: number; width: number };
  onPointerDown: (e: React.PointerEvent) => void;
}) {
  const cycle = useStudio((s) => s.cycle);
  const pxPerBeat = useStudio((s) => s.pxPerBeat);
  // Skip bar numbers when they'd collide.
  let every = 1;
  while (every * barPx < 30) every *= 2;
  const marks = [];
  for (let b = Math.floor(view.left / barPx / every) * every; b < bars && b * barPx < view.left + view.width; b += every) marks.push(b);
  return (
    <div className="ruler" style={{ width, '--tick': `${barPx / 4 >= 7 ? barPx / 4 : barPx * every}px` } as React.CSSProperties} onPointerDown={onPointerDown} title="Click to move the playhead. Drag to repeat a section.">
      {cycle.on && (
        <div className="cycle" style={{ left: cycle.start * pxPerBeat, width: (cycle.end - cycle.start) * pxPerBeat }} />
      )}
      {marks.map((b) => <span key={b} style={{ left: b * barPx }}>{b + 1}</span>)}
    </div>
  );
}

/** The take being recorded, drawn as it grows. */
function LiveTake({ start, pxPerBeat, height }: { start: number; pxPerBeat: number; height: number }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  useFrame(() => {
    const beats = Math.max(0, studio.beat() - start);
    const width = beats * pxPerBeat;
    if (!box.current || !canvas.current) return;
    box.current.style.width = `${width}px`;
    const { peaks, seconds } = studio.live;
    if (!peaks.length) return;
    // Only the last part fits in one canvas on very long takes.
    const w = Math.min(4000, Math.ceil(width));
    const c = canvas.current;
    c.width = w;
    c.height = height;
    const g = c.getContext('2d')!;
    g.fillStyle = '#ff6a62';
    const pxPerSecond = (pxPerBeat * studio.state.project.bpm) / 60;
    for (let x = 0; x < w; x++) {
      const from = Math.floor((width - w + x) / pxPerSecond / seconds);
      const to = Math.max(from + 1, Math.floor((width - w + x + 1) / pxPerSecond / seconds));
      let peak = 0;
      for (let i = from; i < to; i++) peak = Math.max(peak, peaks[i] ?? 0);
      const h = Math.max(1, Math.min(1, peak) * height);
      g.fillRect(x, (height - h) / 2, 1, h);
    }
  });
  return <div className="region live" ref={box} style={{ left: start * pxPerBeat, height }}><canvas ref={canvas} style={{ right: 0 }} /></div>;
}
