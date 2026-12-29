export interface Family {
  name: string;
  about: string;
  harmony: string;
  bass: string;
  melody: string;
  form: string;
  /** Starts with the mastering style. */
  mix: string;
  avoid: string;
  /** Instrument ids that fit all of it. */
  sounds: string[];
  genres: Genre[];
}

export interface Genre {
  name: string;
  /** Other names people use for it. */
  also: string[];
  bpm: [number, number];
  /** Id of a drum pattern, or none. */
  groove: string;
  sounds: string[];
  about: string;
}

/** `lines` has a genre on each line: Name = other names | tempo | drum pattern | instruments | description */
export function family(info: Omit<Family, 'sounds' | 'genres'> & { sounds: string }, lines: string): Family {
  return {
    ...info, sounds: info.sounds.split(' '),
    genres: lines.trim().split('\n').map((line) => {
      const [names, bpm, groove, sounds, about] = line.split(' | ').map((x) => x.trim());
      const [name, also = ''] = names.split('=').map((x) => x.trim());
      return { name, also: also ? also.split(',').map((x) => x.trim()) : [], bpm: bpm.split('-').map(Number) as [number, number], groove, sounds: sounds.split(' '), about };
    }),
  };
}
