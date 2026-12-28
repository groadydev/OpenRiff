import { beforeEach, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  const storage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  for (const [name, value] of Object.entries({ window: globalThis, localStorage: storage })) Object.defineProperty(globalThis, name, { value, configurable: true });
});
vi.mock('./db', () => ({ saveSample: async () => {}, saveProject: async () => {} }));

const { studio } = await import('../studio');

/** Files whose content is their length in seconds. Anything else can't be read. */
const file = (name: string, content = '2') => new File([content], name);
const backend = new Proxy({
  decode: async (data: ArrayBuffer) => {
    const seconds = Number(new TextDecoder().decode(data));
    if (!seconds) throw new Error('No sound');
    return { rate: 100, channels: [new Float32Array(seconds * 100)] };
  },
} as any, { get: (target, name) => target[name] ?? (() => {}) });
const tracks = () => studio.state.project.tracks.map((t) => [t.name, t.kind, ...t.regions.map((r) => [r.name, r.start, r.length])]);

beforeEach(async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(studio, 'save').mockResolvedValue(undefined as never);
  (studio as any).backend = backend;
  studio.set({ recording: null });
  await studio.newProject();
});

it('puts dropped files where they land, on new tracks or the one they are dropped on', async () => {
  await studio.importFiles([file('Loop.one.wav'), file('Clip.mp4', '3')], undefined, 4);
  expect(tracks()).toEqual([['Loop.one', 'audio', ['Loop.one', 4, 2]], ['Clip', 'audio', ['Clip', 4, 3]]]);
  await studio.importFiles([file('More.mp3', '1'), file('Last.ogg')], studio.state.project.tracks[0].id, 12);
  expect(tracks()).toEqual([
    ['Loop.one', 'audio', ['Loop.one', 4, 2], ['More', 12, 1]], ['Clip', 'audio', ['Clip', 4, 3]], ['Last', 'audio', ['Last', 12, 2]],
  ]);
});

it('gives audio dropped on an instrument its own track', async () => {
  studio.addTrack('instrument');
  await studio.importFiles([file('Voice.wav')], studio.state.project.tracks[0].id, 0);
  expect(tracks().map((t) => t[1])).toEqual(['midi', 'audio']);
});

it('adds the files it can read and names the others', async () => {
  await studio.importFiles([file('photo.png', 'x'), file('Good.wav')], undefined, 0);
  expect(tracks()).toHaveLength(1);
  expect(studio.state.toast).toMatchObject({ error: true, text: expect.stringContaining('photo.png') });
  expect(studio.state.busy).toBeNull();
});

it('leaves the song alone while recording, and starts a new one from the home screen', async () => {
  studio.set({ recording: { trackId: 'x', start: 0 } as any });
  await studio.importFiles([file('A.wav')]);
  expect(tracks()).toEqual([]);
  studio.set({ recording: null, home: true });
  const before = studio.state.project.id;
  await studio.importFiles([file('A.wav')], undefined, 8);
  expect(studio.state.home).toBe(false);
  expect(studio.state.project.id).not.toBe(before);
  expect(tracks()).toEqual([['A', 'audio', ['A', 0, 2]]]);
});
