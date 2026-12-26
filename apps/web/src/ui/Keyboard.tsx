import { useState } from 'react';
import { isBlack, pitchName } from '../model/notes';
import { studio, useStudio } from '../studio';
import { useComputerKeys } from './useNotes';

/** Computer keys by position, laid out like a piano: A is C, W is C sharp, and so on. */
const CODES = ['KeyA', 'KeyW', 'KeyS', 'KeyE', 'KeyD', 'KeyF', 'KeyT', 'KeyG', 'KeyY', 'KeyH', 'KeyU', 'KeyJ', 'KeyK', 'KeyO', 'KeyL', 'KeyP'];
const KEYS = Array.from({ length: 29 }, (_, i) => i);
const WHITES = KEYS.filter((i) => !isBlack(i));

export function Keyboard() {
  const [base, setBase] = useState(48);
  const held = useStudio((s) => s.held);
  const device = useStudio((s) => s.midiDevice);

  useComputerKeys((code) => {
    if (code === 'KeyZ') setBase((b) => Math.max(0, b - 12));
    if (code === 'KeyX') setBase((b) => Math.min(96, b + 12));
    const i = CODES.indexOf(code);
    return i < 0 ? undefined : base + i;
  });

  const keyProps = (i: number) => ({
    className: `key ${isBlack(i) ? 'black' : 'white'} ${held.has(base + i) ? 'down' : ''}`,
    title: pitchName(base + i),
    onPointerDown: (e: React.PointerEvent) => {
      e.currentTarget.releasePointerCapture(e.pointerId);
      studio.noteOn(base + i, 0.8);
    },
    onPointerEnter: (e: React.PointerEvent) => { if (e.buttons) studio.noteOn(base + i, 0.8); },
    onPointerUp: () => studio.noteOff(base + i),
    onPointerLeave: (e: React.PointerEvent) => { if (e.buttons) studio.noteOff(base + i); },
    onPointerCancel: () => studio.noteOff(base + i),
  });

  return (
    <div className="keyboard">
      <p className="hint">
        Play with the A–L keys, and Z or X to change octave.{device && ` Connected: ${device}.`}
      </p>
      <div className="piano">
        {WHITES.map((i, n) => (
          <div key={i} {...keyProps(i)} style={{ left: `${(n * 100) / WHITES.length}%`, width: `${100 / WHITES.length}%` }}>
            {i % 12 === 0 && <span>{pitchName(base + i)}</span>}
          </div>
        ))}
        {KEYS.filter(isBlack).map((i) => {
          const before = WHITES.filter((w) => w < i).length;
          return <div key={i} {...keyProps(i)}
            style={{ left: `${((before - 0.3) * 100) / WHITES.length}%`, width: `${60 / WHITES.length}%` }} />;
        })}
      </div>
    </div>
  );
}
