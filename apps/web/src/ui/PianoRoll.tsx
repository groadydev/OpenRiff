import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { isDrums, padFor, PADS } from '../model/instruments';
import {
  clipPosition, growTo, inClip, isBlack, MIN_NOTE, moveNotes, notesEnd, pitchName, quantize, resizeNotes, scale,
} from '../model/notes';
import { barBeats } from '../model/project';
import { isLooped } from '../model/regions';
import type { MidiRegion, Note, Track } from '../model/types';
import { studio, useStudio } from '../studio';
import { IconButton, useFrame } from './common';
import { RegionTools } from './RegionTools';
import { useMidiRegion } from './useMidiRegion';

const RULER = 20;
const VELOCITY = 46;
const ROW = 15;
const GRIDS = [[1, '1/4'], [0.5, '1/8'], [1 / 3, '1/8 triplet'], [0.25, '1/16'], [1 / 6, '1/16 triplet'], [0.125, '1/32'], [0, 'Off']] as const;
const NONE: ReadonlySet<number> = new Set();
let clipboard: Note[] = [];

export function MidiEditor({ track }: { track: Track }) {
  const region = useMidiRegion(track);
  if (region) return <PianoRoll key={region.id} region={region} track={track} />;
  return (
    <div className="editor-card empty">
      <p className="hint">Select a region to edit its notes, or start a new one at the playhead.</p>
      <button type="button" className="button primary" onClick={() => studio.addMidiRegion(track, 4)}>New region</button>
    </div>
  );
}

function PianoRoll({ region, track }: { region: MidiRegion; track: Track }) {
  const project = useStudio((s) => s.project);
  const held = useStudio((s) => s.held);
  const [tool, setTool] = useState<'draw' | 'select'>('draw');
  const [grid, setGrid] = useState<number>(0.25);
  const [selection, setSelection] = useState(NONE);
  const [zoom, setZoom] = useState(0);
  const [box, setBox] = useState<[number, number, number, number] | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const playhead = useRef<HTMLDivElement>(null);
  const own = useRef(region.notes);
  const lastLength = useRef(0.5);
  const created = useRef(0);

  const drums = isDrums(track);
  const bar = barBeats(project);
  const looped = isLooped(region);
  /** Timeline beat of the clip's start, so the grid lines up with the song's bars. */
  const origin = region.start - region.phase;
  const beats = region.clipLength + (looped ? 0 : bar);
  const keysWidth = drums ? 84 : 44;

  // Drum tracks show one row per drum, plus rows for notes that have no drum.
  const strays = drums ? [...new Set(region.notes.map((n) => n.pitch))].filter((p) => padFor(p) < 0).sort() : [];
  const rows = drums ? [...PADS.map((p) => p.pitch), ...strays] : null;
  const rowCount = rows ? rows.length : 128;
  const rowOf = (pitch: number) => {
    if (!rows) return 127 - pitch;
    const pad = padFor(pitch);
    return pad >= 0 ? pad : rows.indexOf(pitch);
  };
  const pitchAt = (row: number) => {
    const r = Math.max(0, Math.min(rowCount - 1, row));
    return rows ? rows[r] : 127 - r;
  };
  const snap = (x: number, e: { altKey: boolean }, round = Math.round) =>
    (grid && !e.altKey ? round((x + origin) / grid + (round === Math.floor ? 1e-6 : 0)) * grid - origin : x);

  // --- View ----------------------------------------------------------------

  useLayoutEffect(() => {
    const el = scroller.current!;
    const fit = (el.clientWidth - keysWidth) / Math.min(beats, bar * 5);
    setZoom(Math.max(12, Math.min(160, fit)));
    const pitches = region.notes.map((n) => n.pitch);
    const middle = pitches.length ? (Math.min(...pitches) + Math.max(...pitches)) / 2 : 62;
    requestAnimationFrame(() => {
      if (!rows) el.scrollTop = (127 - middle) * ROW - (el.clientHeight - RULER - VELOCITY) / 2;
    });
  }, []);

  // Undo and other outside changes renumber the notes, so the selection no longer fits.
  useEffect(() => {
    if (own.current === region.notes) return;
    own.current = region.notes;
    setSelection(NONE);
  }, [region.notes]);

  const draw = () => {
    const c = canvas.current;
    const el = scroller.current;
    if (!c || !el || !zoom) return;
    const w = el.clientWidth;
    const h = el.clientHeight;
    const dpr = devicePixelRatio;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
      c.style.width = `${w}px`;
      c.style.height = `${h}px`;
    }
    const g = c.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const { scrollLeft: sx, scrollTop: sy } = el;
    const bottom = h - VELOCITY;
    const X = (beat: number) => keysWidth + beat * zoom - sx;
    const Y = (row: number) => RULER + row * ROW - sy;
    const first = Math.max(0, Math.floor(sy / ROW));
    const last = Math.min(rowCount - 1, Math.ceil((sy + bottom - RULER) / ROW));
    const key = drums ? null : scale(project.key);

    // Rows.
    for (let r = first; r <= last; r++) {
      const p = pitchAt(r);
      const dark = drums ? r % 2 === 1 : isBlack(p);
      g.fillStyle = dark ? '#0b0e10' : '#13171a';
      g.fillRect(keysWidth, Y(r), w, ROW);
      if (key && !key.has(p % 12)) {
        g.fillStyle = 'rgba(0, 0, 0, 0.45)';
        g.fillRect(keysWidth, Y(r), w, ROW);
      }
      g.fillStyle = !drums && p % 12 === 0 ? '#343b41' : '#1c2125';
      g.fillRect(keysWidth, Y(r) + ROW - 1, w, 1);
    }

    // Beats and bars.
    const line = (beat: number, color: string) => {
      const x = Math.round(X(beat));
      if (x < keysWidth) return;
      g.fillStyle = color;
      g.fillRect(x, RULER, 1, h - RULER);
    };
    const lines = (step: number, color: string) => {
      if (step * zoom < 6) return;
      for (let k = Math.ceil((sx / zoom + origin) / step - 1e-6); k * step - origin < (sx + w) / zoom; k++) line(k * step - origin, color);
    };
    if (grid) lines(grid, '#1f2529');
    lines(4 / project.beatUnit, '#2b3237');
    lines(bar, '#4b555c');

    // Beyond the end of the region.
    const end = X(region.clipLength);
    g.fillStyle = 'rgba(0, 0, 0, 0.5)';
    g.fillRect(Math.max(keysWidth, end), RULER, w, h);

    // Velocity lane background.
    g.fillStyle = '#0c0f11';
    g.fillRect(keysWidth, bottom, w, VELOCITY);
    g.fillStyle = '#343b41';
    g.fillRect(0, bottom, w, 1);

    // Notes and their velocities.
    const drawNote = (n: Note, i: number) => {
      if (!inClip(region, n)) return;
      const x = X(n.start - region.clipStart);
      const nw = Math.max(4, Math.min(n.duration, region.clipLength - n.start + region.clipStart) * zoom - 1);
      if (x + nw < keysWidth || x > w) return;
      const on = selection.has(i);
      const y = Y(rowOf(n.pitch));
      g.globalAlpha = 0.45 + 0.55 * n.velocity;
      g.fillStyle = track.color;
      if (y + ROW > RULER && y < bottom) {
        const top = Math.max(RULER, y + 1);
        const height = Math.min(bottom, y + ROW - 1) - top;
        g.beginPath();
        g.roundRect(x + 0.5, top, nw, height, 2);
        g.fill();
        if (on) {
          g.globalAlpha = 1;
          g.strokeStyle = '#fff';
          g.lineWidth = 1.5;
          g.stroke();
        }
      }
      g.globalAlpha = on || !selection.size ? 1 : 0.45;
      g.fillStyle = on ? '#fff' : track.color;
      const v = n.velocity * (VELOCITY - 10);
      g.fillRect(x, h - v - 2, 2, v);
      g.beginPath();
      g.arc(x + 1, h - v - 2, 3, 0, 7);
      g.fill();
      g.globalAlpha = 1;
    };
    g.save();
    g.beginPath();
    g.rect(keysWidth, 0, w, h);
    g.clip();
    region.notes.forEach((n, i) => selection.has(i) || drawNote(n, i));
    region.notes.forEach((n, i) => selection.has(i) && drawNote(n, i));
    if (box) {
      const [x0, y0, x1, y1] = [X(box[0]), RULER + box[1] - sy, X(box[2]), RULER + box[3] - sy];
      g.fillStyle = 'rgba(61, 139, 255, 0.2)';
      g.strokeStyle = '#3d8bff';
      g.lineWidth = 1;
      g.fillRect(x0, y0, x1 - x0, y1 - y0);
      g.strokeRect(x0, y0, x1 - x0, y1 - y0);
    }

    // Ruler, with the song's bar numbers.
    g.fillStyle = '#0c0f11';
    g.fillRect(keysWidth, 0, w, RULER);
    g.font = "11px 'Figtree Variable', sans-serif";
    g.textBaseline = 'middle';
    let every = 1;
    while (every * bar * zoom < 34) every *= 2;
    for (let k = Math.floor((sx / zoom + origin) / bar); k * bar - origin < (sx + w) / zoom; k++) {
      const x = X(k * bar - origin);
      g.fillStyle = '#4b555c';
      g.fillRect(Math.round(x), 0, 1, RULER);
      g.fillStyle = k * bar - origin >= region.clipLength ? '#6d757c' : '#fff';
      if (k % every === 0 && k >= 0) g.fillText(String(k + 1), x + 4, RULER / 2);
    }
    g.restore();

    // Keys, or drum names.
    g.save();
    g.beginPath();
    g.rect(0, RULER, keysWidth, bottom - RULER);
    g.clip();
    g.font = "10px 'Figtree Variable', sans-serif";
    for (let r = first; r <= last; r++) {
      const p = pitchAt(r);
      const down = held.has(p);
      if (rows) {
        g.fillStyle = down ? '#3d8bff' : r % 2 ? '#14181b' : '#191e22';
        g.fillRect(0, Y(r), keysWidth - 1, ROW);
        g.fillStyle = '#e4e7e9';
        g.fillText(PADS[padFor(p)]?.name ?? pitchName(p), 6, Y(r) + ROW / 2 + 0.5);
      } else {
        g.fillStyle = '#e9ecee';
        g.fillRect(0, Y(r), keysWidth - 1, ROW);
        if (down) {
          g.fillStyle = '#3d8bff';
          g.fillRect(0, Y(r), keysWidth - 1, ROW);
        } else if (isBlack(p)) {
          g.fillStyle = '#15181b';
          g.fillRect(0, Y(r), keysWidth * 0.62, ROW);
        }
        // White keys meet between B and C, and between E and F.
        if (p % 12 === 0 || p % 12 === 5) {
          g.fillStyle = '#9aa1a7';
          g.fillRect(0, Y(r) + ROW - 1, keysWidth - 1, 1);
        }
        if (p % 12 === 0) {
          g.fillStyle = '#5b6369';
          g.fillText(pitchName(p), keysWidth - 20, Y(r) + ROW / 2 + 0.5);
        }
      }
    }
    g.restore();
    g.fillStyle = '#0c0f11';
    g.fillRect(0, 0, keysWidth, RULER);
    g.fillRect(0, bottom + 1, keysWidth, VELOCITY);
    g.fillStyle = '#929aa2';
    g.font = "10px 'Figtree Variable', sans-serif";
    g.fillText('Velocity', 4, bottom + VELOCITY / 2);
  };

  useLayoutEffect(draw);
  const latestDraw = useRef(draw);
  latestDraw.current = draw;
  useEffect(() => {
    const el = scroller.current!;
    const redraw = () => latestDraw.current();
    const size = new ResizeObserver(redraw);
    size.observe(el);
    el.addEventListener('scroll', redraw, { passive: true });
    document.fonts.ready.then(redraw);
    return () => {
      size.disconnect();
      el.removeEventListener('scroll', redraw);
    };
  }, []);

  useFrame(() => {
    const el = scroller.current;
    if (!el || !playhead.current) return;
    const at = clipPosition(region, studio.shownBeat());
    const x = at === null ? -1 : keysWidth + at * zoom - el.scrollLeft;
    playhead.current.style.visibility = x < keysWidth || x > el.clientWidth ? 'hidden' : 'visible';
    playhead.current.style.transform = `translateX(${x}px)`;
    // Turn the page when the playhead leaves the view.
    if (at !== null && studio.state.playing && (x > el.clientWidth - 10 || x < keysWidth)) el.scrollLeft = at * zoom - 20;
  });

  const zoomTo = (next: number, anchor = (scroller.current!.clientWidth - keysWidth) / 2) => {
    const el = scroller.current!;
    const z = Math.max(8, Math.min(400, next));
    const beat = (el.scrollLeft + anchor) / zoom;
    setZoom(z);
    requestAnimationFrame(() => { el.scrollLeft = beat * z - anchor; });
  };
  const latestZoom = useRef(zoomTo);
  latestZoom.current = zoomTo;
  const zoomNow = useRef(zoom);
  zoomNow.current = zoom;
  useEffect(() => {
    const el = scroller.current!;
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      latestZoom.current(zoomNow.current * Math.exp(-e.deltaY * 0.002), e.clientX - el.getBoundingClientRect().left - keysWidth);
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, []);

  // --- Editing -------------------------------------------------------------

  const current = () => studio.midiRegion(region.id) ?? region;
  /** Marks the notes as changed by this editor, which keeps the selection. */
  const claim = () => { own.current = current().notes; };
  const change = (fn: (r: MidiRegion) => MidiRegion, key?: string) => {
    studio.updateMidi(region.id, fn, key);
    claim();
  };
  const preview = (fn: (r: MidiRegion) => MidiRegion) => {
    studio.previewMidi(region.id, fn);
    claim();
  };
  /** Longer notes and notes past the end make the region longer. */
  const grown = (r: MidiRegion, ids: Iterable<number>, tails: boolean) => {
    const end = Math.max(0, ...[...ids].map((i) => r.notes[i]).map((n) => n.start - r.clipStart + (tails ? n.duration : MIN_NOTE)));
    return growTo(r, end, bar);
  };
  const shift = (r: MidiRegion, ids: ReadonlySet<number>, beatsBy: number, rowsBy: number) => {
    const next = moveNotes(r, ids, beatsBy, rows ? 0 : -rowsBy);
    if (!rows || !rowsBy) return next;
    return { ...next, notes: next.notes.map((n, i) => (ids.has(i) ? { ...n, pitch: pitchAt(rowOf(n.pitch) + rowsBy) } : n)) };
  };
  const remove = (ids: ReadonlySet<number>) => {
    if (!ids.size) return;
    change((r) => ({ ...r, notes: r.notes.filter((_, i) => !ids.has(i)) }));
    setSelection(NONE);
  };
  const add = (notes: Note[]) => {
    const from = current().notes.length;
    const ids = notes.map((_, i) => from + i);
    change((r) => grown({ ...r, notes: [...r.notes, ...notes] }, ids, false));
    setSelection(new Set(ids));
  };

  /** Where a pointer is, in beats and rows. */
  const locate = (e: { clientX: number; clientY: number }) => {
    const el = scroller.current!;
    const rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const top = y - RULER + el.scrollTop;
    return { x, y, beat: (x - keysWidth + el.scrollLeft) / zoom, top, row: Math.floor(top / ROW), height: el.clientHeight, width: el.clientWidth };
  };
  const hit = (beat: number, row: number) => {
    // The last one drawn is on top, and selected notes are drawn last.
    const under = region.notes.flatMap((n, i) => {
      const at = n.start - region.clipStart;
      return inClip(region, n) && rowOf(n.pitch) === row && beat >= at && beat < at + Math.max(n.duration, 5 / zoom) ? [i] : [];
    });
    return under.filter((i) => selection.has(i)).at(-1) ?? under.at(-1) ?? -1;
  };
  const onEdge = (i: number, beat: number) => {
    const n = region.notes[i];
    const right = (n.start - region.clipStart + n.duration - beat) * zoom;
    return right < Math.min(8, (n.duration * zoom) / 3);
  };

  /** Follows the pointer until it is let go. */
  const follow = (e: React.PointerEvent, move: (ev: PointerEvent) => void, up?: (moved: boolean) => void) => {
    let moved = false;
    const onMove = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 4) return;
      moved = true;
      move(ev);
    };
    const onUp = () => {
      removeEventListener('pointermove', onMove);
      removeEventListener('pointerup', onUp);
      removeEventListener('pointercancel', onUp);
      up?.(moved);
    };
    addEventListener('pointermove', onMove);
    addEventListener('pointerup', onUp);
    addEventListener('pointercancel', onUp);
  };

  const down = (e: React.PointerEvent) => {
    const at = locate(e);
    // Leave the scrollbars alone.
    if (e.button !== 0 || at.x > at.width || at.y > at.height) return;
    scroller.current!.focus({ preventScroll: true });
    if (at.x < keysWidth) {
      if (at.y > RULER && at.y < at.height - VELOCITY) {
        const pitch = pitchAt(at.row);
        studio.noteOn(pitch, 0.8);
        addEventListener('pointerup', () => studio.noteOff(pitch), { once: true });
      }
      return;
    }
    if (at.y < RULER) {
      const seek = (ev: { clientX: number; clientY: number; altKey: boolean }) =>
        studio.seek(region.start - region.phase + Math.max(region.phase, Math.min(region.clipLength, snap(locate(ev).beat, ev))));
      seek(e);
      follow(e, seek);
      return;
    }
    if (at.y > at.height - VELOCITY) {
      velocityDrag(e);
      return;
    }

    const i = hit(at.beat, at.row);
    if (i >= 0) {
      noteDrag(e, i, at.beat, at.row);
      return;
    }
    if (e.pointerType === 'touch') {
      // Fingers scroll by dragging and edit by tapping.
      const el = scroller.current!;
      const from = { x: el.scrollLeft, y: el.scrollTop };
      follow(e, (ev) => el.scrollTo(from.x + e.clientX - ev.clientX, from.y + e.clientY - ev.clientY), (moved) => {
        if (moved) return;
        if (tool === 'draw') drawNoteAt(e, at.beat, at.row, false);
        else setSelection(NONE);
      });
      return;
    }
    if (tool === 'select' || e.shiftKey) {
      const before = e.shiftKey ? selection : NONE;
      setSelection(before);
      follow(e, (ev) => {
        const to = locate(ev);
        const [x0, x1] = [Math.min(at.beat, to.beat), Math.max(at.beat, to.beat)];
        const [y0, y1] = [Math.min(at.top, to.top), Math.max(at.top, to.top)];
        setBox([x0, y0, x1, y1]);
        const inside = region.notes.flatMap((n, k) => {
          const s = n.start - region.clipStart;
          const r = rowOf(n.pitch);
          return inClip(region, n) && s < x1 && s + n.duration > x0 && (r + 1) * ROW > y0 && r * ROW < y1 ? [k] : [];
        });
        setSelection(new Set([...before, ...inside]));
      }, () => setBox(null));
      return;
    }
    drawNoteAt(e, at.beat, at.row, true);
  };

  /** Adds a note; dragging on sets its length. */
  const drawNoteAt = (e: React.PointerEvent, beat: number, row: number, drag: boolean) => {
    const start = Math.max(0, snap(beat, e, Math.floor));
    if (looped && start >= region.clipLength - 1e-6) return;
    if (row < 0 || row >= rowCount) return;
    const pitch = pitchAt(row);
    const length = drums ? 0.25 : Math.max(lastLength.current, grid || MIN_NOTE);
    const note: Note = { pitch, start: region.clipStart + start, duration: length, velocity: 0.8 };
    const index = region.notes.length;
    const put = (duration: number) => preview((r) =>
      grown({ ...r, notes: [...r.notes, { ...note, duration }] }, [index], false));
    studio.beginGesture();
    put(length);
    setSelection(new Set([index]));
    created.current = performance.now();
    studio.audition(pitch);
    if (!drag) {
      studio.endGesture();
      return;
    }
    follow(e, (ev) => {
      lastLength.current = Math.max(MIN_NOTE, grid && !ev.altKey ? grid : 0, snap(locate(ev).beat, ev) - start);
      put(lastLength.current);
    }, () => studio.endGesture());
  };

  const noteDrag = (e: React.PointerEvent, i: number, beat: number, row: number) => {
    const was = selection.has(i);
    let ids: ReadonlySet<number> = was ? selection : new Set([i]);
    if (e.shiftKey) {
      const next = new Set(selection);
      if (was) next.delete(i);
      else next.add(i);
      ids = next;
    }
    setSelection(ids);
    if (!ids.has(i)) return;
    const n = region.notes[i];
    const at = n.start - region.clipStart;
    const resizing = onEdge(i, beat);
    lastLength.current = drums ? lastLength.current : n.duration;
    if (!resizing) studio.audition(n.pitch, n.velocity);
    let heard = row;
    studio.beginGesture();
    follow(e, (ev) => {
      const to = locate(ev);
      if (resizing) {
        const end = at + n.duration;
        const by = snap(end + to.beat - beat, ev) - end;
        lastLength.current = Math.max(MIN_NOTE, n.duration + by);
        preview((r) => grown(resizeNotes(r, ids, by), ids, true));
        return;
      }
      const by = snap(at + to.beat - beat, ev) - at;
      preview((r) => grown(shift(r, ids, by, to.row - row), ids, false));
      if (to.row !== heard && to.row >= 0 && to.row < rowCount) {
        heard = to.row;
        studio.audition(pitchAt(to.row), n.velocity);
      }
    }, (moved) => {
      studio.endGesture();
      if (!moved && was && !e.shiftKey) setSelection(new Set([i]));
    });
  };

  /** Drag across the velocity lane to draw how hard notes are played. */
  const velocityDrag = (e: React.PointerEvent) => {
    const set = new Map<number, number>();
    const apply = (ev: { clientX: number; clientY: number }) => {
      const to = locate(ev);
      const v = Math.max(0.02, Math.min(1, (to.height - 2 - to.y) / (VELOCITY - 10)));
      const near = region.notes.flatMap((n, i) =>
        inClip(region, n) && Math.abs((n.start - region.clipStart - to.beat) * zoom + 1) < 6 ? [i] : []);
      // With notes selected, only those change. That tells the notes of a chord apart.
      const chosen = near.some((i) => selection.has(i)) ? near.filter((i) => selection.has(i)) : selection.size ? [] : near;
      if (!chosen.length) return;
      for (const i of chosen) set.set(i, v);
      preview((r) => ({ ...r, notes: r.notes.map((n, i) => (set.has(i) ? { ...n, velocity: set.get(i)! } : n)) }));
    };
    studio.beginGesture();
    apply(e);
    follow(e, apply, () => studio.endGesture());
  };

  const cursor = (e: React.PointerEvent) => {
    if (e.buttons) return;
    const at = locate(e);
    let name = 'default';
    if (at.x > keysWidth && at.y > RULER && at.y < at.height - VELOCITY) {
      const i = hit(at.beat, at.row);
      name = i >= 0 ? (onEdge(i, at.beat) ? 'e-resize' : 'grab') : tool === 'draw' ? 'copy' : 'crosshair';
    } else if (at.x > keysWidth && at.y >= at.height - VELOCITY) name = 'ns-resize';
    scroller.current!.style.cursor = name;
  };

  const eraseAt = (e: React.MouseEvent) => {
    const at = locate(e);
    if (at.x < keysWidth || at.y < RULER || at.y > at.height - VELOCITY) return;
    const i = hit(at.beat, at.row);
    if (i >= 0) remove(new Set([i]));
  };

  const doQuantize = () => {
    const ids = selection.size ? selection : new Set(region.notes.flatMap((n, i) => (inClip(region, n) ? [i] : [])));
    change((r) => grown(quantize(r, ids, grid, origin), ids, false));
  };

  const paste = (notes: Note[], at: number) => {
    const first = Math.min(...notes.map((n) => n.start));
    const placed = notes.map((n) => ({ ...n, start: region.clipStart + at + n.start - first }))
      .filter((n) => !looped || n.start < region.clipStart + region.clipLength - 1e-6);
    if (placed.length) add(placed);
  };
  const chosen = () => region.notes.filter((_, i) => selection.has(i));

  const onKeyDown = (e: React.KeyboardEvent) => {
    const key = e.key.toLowerCase();
    const handled = () => {
      e.preventDefault();
      e.stopPropagation();
    };
    if (e.ctrlKey || e.metaKey) {
      if (key === 'a') {
        handled();
        setSelection(new Set(region.notes.flatMap((n, i) => (inClip(region, n) ? [i] : []))));
      } else if ((key === 'c' || key === 'x') && selection.size) {
        handled();
        clipboard = chosen();
        if (key === 'x') remove(selection);
      } else if (key === 'v' && clipboard.length) {
        handled();
        paste(clipboard, clipPosition(region, studio.beat()) ?? 0);
      } else if (key === 'd' && selection.size) {
        handled();
        const notes = chosen();
        const start = Math.min(...notes.map((n) => n.start)) - region.clipStart;
        const end = Math.max(...notes.map((n) => n.start + n.duration)) - region.clipStart;
        // Right after, on the next grid line.
        paste(notes, grid ? start + Math.ceil((end - start) / grid - 1e-6) * grid : end);
      }
      return;
    }
    if (key === 'delete' || key === 'backspace') {
      // Never deletes the whole region from here.
      handled();
      remove(selection);
    } else if (key === 'escape') setSelection(NONE);
    else if (key.startsWith('arrow') && selection.size) {
      handled();
      const vertical = { arrowup: -1, arrowdown: 1 }[key] ?? 0;
      const horizontal = { arrowleft: -1, arrowright: 1 }[key] ?? 0;
      const rowsBy = vertical * (e.shiftKey && !drums ? 12 : 1);
      change((r) => grown(shift(r, selection, horizontal * (grid || 0.125), rowsBy), selection, false), 'nudge');
      if (vertical) {
        const pitch = current().notes[Math.min(...selection)]?.pitch;
        if (pitch !== undefined) studio.audition(pitch);
      }
    }
  };

  return (
    <div className="roll">
      <div className="roll-tools">
        <div className="pill segments" role="group" aria-label="Tool">
          <button type="button" aria-pressed={tool === 'draw'} title="Click to add notes, drag to move them" onClick={() => setTool('draw')}>Draw</button>
          <button type="button" aria-pressed={tool === 'select'} title="Drag around notes to select them" onClick={() => setTool('select')}>Select</button>
        </div>
        <label className="tool-select">Grid
          <select value={grid} onChange={(e) => setGrid(+e.target.value)}>
            {GRIDS.map(([v, name]) => <option key={name} value={v}>{name}</option>)}
          </select>
        </label>
        <button type="button" className="button small" disabled={!grid || !notesEnd(region)}
          title={selection.size ? 'Move the selected notes to the grid' : 'Move all notes to the grid'} onClick={doQuantize}>Quantize</button>
        <span className="hint" role="status">
          {selection.size ? `${selection.size} ${selection.size === 1 ? 'note' : 'notes'} selected` : 'Double-click a note to delete it.'}
        </span>
        <RegionTools />
        <div className="pill">
          <IconButton icon="zoomOut" label="Zoom out notes" onClick={() => zoomTo(zoom / 1.4)} />
          <IconButton icon="zoomIn" label="Zoom in notes" onClick={() => zoomTo(zoom * 1.4)} />
        </div>
      </div>
      <div className="roll-view">
        <div className="roll-scroll" ref={scroller} tabIndex={0} role="application" aria-label={`Notes in ${region.name}`}
          onPointerDown={down} onPointerMove={cursor} onKeyDown={onKeyDown}
          onDoubleClick={(e) => { if (performance.now() - created.current > 600) eraseAt(e); }}
          onContextMenu={(e) => { e.preventDefault(); eraseAt(e); }}>
          <div style={{ width: keysWidth + beats * zoom, height: RULER + rowCount * ROW + VELOCITY }} />
        </div>
        <canvas ref={canvas} />
        <div className="roll-playhead" ref={playhead} />
      </div>
    </div>
  );
}
