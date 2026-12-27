const PATHS = {
  play: 'M7 4.5v15l12-7.5z',
  stop: 'M6 6h12v12H6z',
  record: 'M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14z',
  start: 'M5 5h2.5v14H5zM19 5v14L9 12z',
};
const LINES = {
  undo: 'M9 7 4.5 11.5 9 16M5 11.5h9a5 5 0 0 1 0 10h-2',
  redo: 'm15 7 4.5 4.5L15 16M19 11.5h-9a5 5 0 0 0 0 10h2',
  cycle: 'M17 3l3.5 3.5L17 10M3.500 12V9.500a3 3 0 0 1 3-3h14M7 21l-3.500-3.500L7 14M20.500 12v2.500a3 3 0 0 1-3 3h-14',
  metronome: 'M8.500 3.500h7l4 17h-15zM12 15l6-9',
  menu: 'M4 6.500h16M4 12h16M4 17.500h16',
  caret: 'm7.500 10 4.500 4.500L16.500 10',
  chevron: 'm10 7.500 4.500 4.500-4.500 4.500',
  collapse: 'M4 12h16M12 3v5.500M9.500 6 12 8.500 14.500 6M12 21v-5.500M9.500 18l2.500-2.500 2.500 2.500',
  magnet: 'M6 4.500v7.500a6 6 0 0 0 12 0V4.500h-4V12a2 2 0 0 1-4 0V4.500zM6 8.500h4M14 8.500h4',
  speaker: 'M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11',
  chat: 'M4 5.500h16v11h-9l-4 3.500v-3.500h-3zM8 11h.01M12 11h.01M16 11h.01',
  send: 'M12 19V5.500M6.500 11 12 5.500l5.500 5.500',
  check: 'm5.500 12.500 4.500 4.500 8.500-10',
  save: 'M5 4.500h11.500L19.500 7.500v12h-14.500zM8.500 4.500v4.500h6v-4.500M8 19.500V14h8.500v5.500',
  edit: 'M4.500 19.500l1-4L16 5l3 3L8.500 18.500z',
  note: 'M6 4.500h12v15H6zM9 9h6M9 12.500h6M9 16h3',
  command: 'M9 9h6v6H9zM9 9H7a2.500 2.500 0 1 1 2.500-2.500zM15 9h2a2.500 2.500 0 1 0-2.500-2.500zM9 15H7a2.500 2.500 0 1 0 2.500 2.500zM15 15h2a2.500 2.500 0 1 1-2.500 2.500z',
  plus: 'M12 5v14M5 12h14',
  back: 'm14 7.500-4.500 4.500 4.500 4.500',
  drums: 'M4 10.500c0-2 3.600-3.500 8-3.500s8 1.500 8 3.500-3.600 3.500-8 3.500-8-1.500-8-3.500zM4 10.500v6c0 2 3.600 3.500 8 3.500s8-1.500 8-3.500v-6M10 10l9-7M9 14v6M15 14v6',
  sparkle: 'M11 4l1.800 5.200L18 11l-5.200 1.800L11 18l-1.800-5.200L4 11l5.200-1.800zM18.500 15.500v5M16 18h5',
  headphones: 'M4.500 18v-5.500a7.500 7.500 0 0 1 15 0V18M4.500 14h3v6h-3zM16.500 14h3v6h-3z',
  mic: 'M12 3.500a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0v-5a3 3 0 0 0-3-3zM5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3',
  power: 'M12 4v8M7.500 7a7 7 0 1 0 9 0',
  effects: 'M3 12h2.500l2-6 3.500 13 3-10 2 5 1.500-2H21',
  guitar: 'M20.500 3.500l-7 7M18.500 2.500l3 3M13.500 10.500c1.500 1.500 1 3-.5 3.500s-1.500 1.500-1.700 3c-.3 2-2 3.500-4.300 3.500a3.500 3.500 0 0 1-3.500-3.500c0-2.300 1.500-4 3.500-4.300 1.500-.2 2.500-.2 3-1.700s2-2 3.500-.5zM7.500 16.500h.01',
  keys: 'M4 5h16v14H4zM9.300 5v14M14.700 5v14M9.300 12h0',
  import: 'M12 4v11M7.500 10.500 12 15l4.500-4.500M5 20h14',
  download: 'M12 4v11M7.500 10.500 12 15l4.500-4.500M4 16v4h16v-4',
  folder: 'M3.500 6h6l2 2.500h9V19h-17z',
  slice: 'M12 3v18M4 8h4.500v8H4M20 8h-4.500v8H20',
  duplicate: 'M8.500 8.500h11v11h-11zM15.500 8.500v-4h-11v11h4',
  merge: 'M4 6h5l6 12h5M4 18h5l2-4M13 10l2-4h5',
  trash: 'M4.500 7h15M9.500 7V4h5v3M6.500 7l1 13h9l1-13',
  more: 'M6 12h.01M12 12h.01M18 12h.01',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500v5M9 14.500v5',
  close: 'M6 6l12 12M18 6 6 18',
  zoomIn: 'M11 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM15.500 15.500 20 20M11 8.500v5M8.500 11h5',
  zoomOut: 'M11 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM15.500 15.500 20 20M8.500 11h5',
};

export type IconName = keyof typeof PATHS | keyof typeof LINES;

export function Icon({ name }: { name: IconName }) {
  const solid = name in PATHS;
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"
      fill={solid ? 'currentColor' : 'none'} stroke={solid ? 'none' : 'currentColor'}
      strokeWidth={name === 'more' ? 3 : 1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d={solid ? PATHS[name as keyof typeof PATHS] : LINES[name as keyof typeof LINES]} />
    </svg>
  );
}
