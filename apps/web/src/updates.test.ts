import { beforeEach, expect, it, vi } from 'vitest';

const app = vi.hoisted(() => {
  const memory = new Map<string, string>();
  const storage = { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v), removeItem: (k: string) => void memory.delete(k) };
  const values = { window: globalThis, localStorage: storage, sessionStorage: storage, __TAURI_INTERNALS__: {}, __OPENRIFF_PLATFORM__: 'windows' };
  for (const [name, value] of Object.entries(values)) Object.defineProperty(globalThis, name, { value, configurable: true });
  return { memory, calls: [] as string[], offer: null as object | null, fails: '' };
});
vi.mock('@tauri-apps/api/core', () => ({
  Channel: class { constructor(public hear: (part: number) => void) {} },
  invoke: async (command: string, args: any) => {
    app.calls.push(command);
    if (app.fails === command) throw 'no connection';
    if (command === 'app_version') return '1.0.0';
    if (command === 'update_check') return app.offer;
    if (command === 'update_install') args.progress.hear(0.5);
  },
}));

const { studio } = await import('./studio');
const { updates } = await import('./updates');
const save = vi.spyOn(studio, 'save').mockResolvedValue();

beforeEach(() => {
  app.calls.length = 0;
  app.offer = { version: '1.1.0', notes: 'Better', page: null };
  app.fails = '';
  studio.set({ unsaved: false });
  save.mockClear();
});

it('finds an update, saves the song, and installs it', async () => {
  await updates.init();
  await vi.waitFor(() => expect(updates.state.offer?.version).toBe('1.1.0'));
  expect(updates.state).toMatchObject({ version: '1.0.0', notify: true, step: 'idle' });
  await updates.install();
  expect(save).toHaveBeenCalledOnce();
  expect(updates.state).toMatchObject({ step: 'installed', progress: 0.5, problem: '' });
  await updates.restart();
  expect(app.calls.at(-1)).toBe('update_restart');
});

it("doesn't bring up a version again after Later, unless asked", async () => {
  await updates.check(false);
  updates.later();
  await updates.check(false);
  expect(updates.state).toMatchObject({ offer: { version: '1.1.0' }, notify: false });
  await updates.check();
  expect(updates.state.notify).toBe(true);
});

it('says when something goes wrong, and only when asked', async () => {
  app.fails = 'update_check';
  await updates.check(false);
  expect(updates.state.problem).toBe('');
  await updates.check();
  expect(updates.state.problem).toContain("Couldn't look for updates");
  app.fails = '';
  await updates.check();
  app.fails = 'update_install';
  await updates.install();
  expect(updates.state).toMatchObject({ step: 'idle', problem: "The update didn't work: no connection" });
});

it("doesn't update when the song can't be saved", async () => {
  await updates.check();
  studio.set({ unsaved: true });
  await updates.install();
  expect(app.calls).not.toContain('update_install');
  expect(updates.state.problem).toContain("couldn't be saved");
});
