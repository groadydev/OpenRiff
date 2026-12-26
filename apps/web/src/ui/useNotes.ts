import { useEffect, useRef } from 'react';
import { studio, useStudio } from '../studio';

export function isTyping(e: KeyboardEvent) {
  const el = e.target as HTMLElement;
  return el.closest?.('input:not([type=range]), textarea, select, dialog') != null;
}

/** Plays notes with the computer keyboard. `pitchFor` turns a physical key into a note, if it has one. */
export function useComputerKeys(pitchFor: (code: string) => number | undefined) {
  const latest = useRef(pitchFor);
  latest.current = pitchFor;
  useEffect(() => {
    const sounding = new Map<string, number>();
    const onDown = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || isTyping(e)) return;
      const pitch = latest.current(e.code);
      if (pitch === undefined) return;
      sounding.set(e.code, pitch);
      studio.noteOn(pitch, 0.8);
    };
    const onUp = (e: KeyboardEvent) => {
      const pitch = sounding.get(e.code);
      if (pitch === undefined) return;
      sounding.delete(e.code);
      studio.noteOff(pitch);
    };
    const letGo = () => {
      sounding.forEach((pitch) => studio.noteOff(pitch));
      sounding.clear();
    };
    addEventListener('keydown', onDown);
    addEventListener('keyup', onUp);
    addEventListener('blur', letGo);
    return () => {
      letGo();
      removeEventListener('keydown', onDown);
      removeEventListener('keyup', onUp);
      removeEventListener('blur', letGo);
    };
  }, []);
}

/** Listens to MIDI keyboards, once there is a track to play and where the browser supports them. */
export function useMidiInput() {
  const wanted = useStudio((s) => s.project.tracks.some((t) => t.kind === 'midi'));
  useEffect(() => {
    if (!wanted) return;
    let access: MIDIAccess | undefined;
    let closed = false;
    const listen = () => {
      const inputs = [...(access?.inputs.values() ?? [])];
      studio.set({ midiDevice: inputs.map((i) => i.name).join(', ') });
      for (const input of inputs) {
        input.onmidimessage = ({ data }) => {
          if (!data) return;
          const [status, pitch, velocity] = data;
          if ((status & 0xf0) === 0x90 && velocity > 0) studio.noteOn(pitch, velocity / 127);
          else if ((status & 0xe0) === 0x80) studio.noteOff(pitch);
        };
      }
    };
    navigator.requestMIDIAccess?.().then((a) => {
      if (closed) return;
      access = a;
      a.onstatechange = listen;
      listen();
    }).catch(() => {});
    return () => {
      closed = true;
      access?.inputs.forEach((i) => { i.onmidimessage = null; });
      if (access) access.onstatechange = null;
    };
  }, [wanted]);
}
