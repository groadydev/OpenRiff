import { useSyncExternalStore } from 'react';
import { inApp, isDesktop } from '../audio/backend';
import type { Project } from '../model/types';
import { studio } from '../studio';
import { describeSong, hasHeard, perform, type Outcome } from './actions';
import { rememberGenres } from './ears';
import { describeGenre, mentionedGenres } from './genres';
import { QUICKSTART, REVIEW, SYSTEM } from './guide';
import { loadConnection, saveConnection } from './keys';
import { login, returnFromLogin } from './login';
import { ABOUT, McpServer } from './mcp';
import { isApp, listModels, openSession, preferredModel, serviceInfo, type Connection, type Model, type ServiceId } from './services';
import type { Answered, Session } from './session';

export type Part = { kind: 'text' | 'note'; text: string } | { kind: 'action'; text: string; failed: boolean };

export interface Entry {
  id: number;
  /** Who it's from: the user, the assistant, or the name of an AI app. */
  from: 'user' | 'assistant' | { app: string };
  parts: Part[];
  problem?: string;
  /** The song as this left it, to tell whether undoing is still possible. */
  after?: Project;
}

export interface AssistantState {
  connection: Connection | null;
  models: Model[];
  entries: Entry[];
  /** Whether it's working on an answer. */
  working: boolean;
  /** What is being connected to. */
  connecting: ServiceId | null;
  problem: string;
  /** Whether AI apps on this computer may control OpenRiff. */
  open: boolean;
  /** The program that AI apps should start. */
  program: string;
  /** The AI apps on this computer that can be chatted with here. */
  apps: ServiceId[];
}

/** What was typed in Quickstart, kept while the browser is away signing in. */
export const DRAFT_KEY = 'openriff.quickstart';
const OPEN_KEY = 'openriff.mcp';
/** Enough for a whole song, but not for running in circles all night. */
const MOST_STEPS = 80;
/** Above this many characters, the AI asks for the parts of the song it needs. */
const MOST_SONG = 30_000;

class Assistant {
  state: AssistantState = { connection: null, models: [], entries: [], working: false, connecting: null, problem: '', open: false, program: '', apps: [] };
  private listeners = new Set<() => void>();
  private session: Session | null = null;
  private stopper: AbortController | null = null;
  /** The song as the AI last saw it. */
  private seen: Project | null = null;
  private count = 0;
  private loading: ServiceId | null = null;
  private signingIn: AbortController | null = null;
  /** The answer being worked on. */
  private answering: Promise<void> = Promise.resolve();

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  private set(patch: Partial<AssistantState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((fn) => fn());
  }

  private get signIn() {
    return serviceInfo('openrouter');
  }

  async init() {
    // Going back from the sign-in page can bring this page back as it was left.
    addEventListener('pageshow', (e) => e.persisted && this.set({ connecting: null }));
    if (isDesktop) {
      const { invoke } = await import('@tauri-apps/api/core');
      this.set({ program: await invoke<string>('mcp_program') });
      void import('./agents').then((a) => a.findApps()).then((apps) => this.set({ apps: apps as ServiceId[] })).catch((e) => console.error(e));
      if (localStorage.getItem(OPEN_KEY)) await this.setOpen(true);
    }
    try {
      const key = await returnFromLogin();
      if (key) {
        this.showSetup();
        await this.connect('openrouter', key, this.signIn.url);
        return;
      }
    } catch (e) {
      this.showSetup();
      this.set({ problem: message(e) });
    }
    const connection = await loadConnection();
    if (!connection) return;
    this.set({ connection });
    if (!isApp(connection.service)) await this.loadModels();
  }

  /** Goes back to where the user was connecting an AI: a song, or the start of a new one. */
  private showSetup() {
    if (!sessionStorage.getItem(DRAFT_KEY)) studio.set({ side: 'assistant', home: false });
  }

  /** Looks for AI apps again, after one was installed. */
  async findApps() {
    const apps = await (await import('./agents')).findApps() as ServiceId[];
    this.set({ apps });
    return apps;
  }

  /** Signs in through Google's own app, which is the only way Google allows. */
  async signInWithGoogle() {
    this.set({ connecting: 'antigravity', problem: '' });
    const found = this.state.apps.includes('antigravity') || (await this.findApps().catch((): ServiceId[] => [])).includes('antigravity');
    if (found) return this.connect('antigravity', '', '');
    this.set({ connecting: null, problem: "Antigravity isn't installed yet. Follow the two steps below, then try again." });
  }

  /** Signs in to Puter in a window of its own, so the page stays where it is. */
  async signInWithPuter() {
    this.set({ connecting: 'puter', problem: '' });
    try {
      await (await import('./puter')).signInToPuter();
    } catch (e) {
      this.set({ connecting: null, problem: message(e) });
      return;
    }
    await this.connect('puter', '', serviceInfo('puter').url);
  }

  /** Fills in the models to choose from. AI apps have to be started for that, so it waits until the chat is opened. */
  async loadModels() {
    const { connection, models } = this.state;
    if (!connection || models.length || this.loading === connection.service) return;
    this.loading = connection.service;
    // Only to choose from, so it doesn't matter if this fails.
    const found = await listModels(serviceInfo(connection.service), connection.url, connection.key).catch(() => []);
    const now = this.state.connection;
    if (now?.service !== connection.service || this.state.models.length) return;
    // What is known about the chosen model may have changed since it was saved.
    const model = found.find((m) => m.id === now.model.id);
    this.set({ models: found, ...(model && { connection: { ...now, model } }) });
    if (model && this.session) this.session.model = model;
  }

  async signInWithBrowser() {
    this.set({ connecting: 'openrouter', problem: '' });
    try {
      const key = await login();
      if (key) await this.connect('openrouter', key, this.signIn.url);
    } catch (e) {
      this.set({ problem: message(e) });
    } finally {
      // In the browser, the page is on its way to the sign-in page.
      if (inApp || this.state.problem) this.set({ connecting: null });
    }
  }

  async cancelSignIn() {
    if (this.signingIn) {
      this.signingIn.abort();
      return;
    }
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke('login_cancel');
  }

  async connect(service: ServiceId, key: string, url: string) {
    this.set({ connecting: service, problem: '' });
    const signIn = new AbortController();
    if (isApp(service)) this.signingIn = signIn;
    try {
      const address = url.trim().replace(/\/+$/, '');
      if (!isApp(service) && !/^https?:\/\/[^/]/.test(address)) throw new Error('Enter the full address, starting with https:// or http://.');
      const info = serviceInfo(service);
      const models = await listModels(info, address, key.trim(), signIn.signal);
      const model = preferredModel(service, models);
      if (!model) throw new Error(info.local ? `${info.name} has no models yet. Download one there first.` : `${info.name} has no models for this key.`);
      const connection = { service, key: key.trim(), url: address, model };
      await saveConnection(connection);
      this.newChat();
      this.set({ connection, models });
    } catch (e) {
      this.set({ problem: signIn.signal.aborted ? 'The sign-in was cancelled.' : message(e) });
    } finally {
      this.signingIn = null;
      this.set({ connecting: null });
    }
  }

  async disconnect() {
    if (this.state.connection?.service === 'puter') await import('./puter').then((p) => p.signOutOfPuter()).catch(console.error);
    this.newChat();
    this.set({ connection: null, models: [], problem: '' });
    await saveConnection(null);
  }

  chooseModel(id: string) {
    const { connection, models } = this.state;
    const model = models.find((m) => m.id === id);
    if (!connection || !model) return;
    const next = { ...connection, model };
    if (this.session) this.session.model = model;
    this.set({ connection: next });
    void saveConnection(next).catch((e) => studio.toast(message(e), true));
  }

  newChat() {
    this.stop();
    this.session?.close?.();
    this.session = null;
    this.seen = null;
    this.set({ entries: [] });
  }

  stop() {
    this.stopper?.abort();
  }

  /** What the AI gets: the user's words, after the song if it has changed since last time. */
  private withSong(text: string) {
    const { project, selection } = studio.state;
    const picked = [...selection].map((id) => id.slice(0, 8));
    const selected = picked.length ? `\nSelected regions: ${picked.join(', ')}` : '';
    if (project === this.seen) return `${selected.trim()}${selected && '\n\n'}${text}`;
    this.seen = project;
    const song = JSON.stringify(describeSong(project));
    return `<song>\n${song.length > MOST_SONG ? 'The song has changed. It is long, so use get_song if you need it.' : song}${selected}\n</song>\n\n${text}`;
  }

  /** Starts a new song and has the AI make it. */
  async quickstart(idea: string) {
    this.newChat();
    await this.answering;
    await studio.newProject();
    studio.set({ side: 'assistant' });
    // The guide's own words go along, so that it can't be skipped.
    const genres = mentionedGenres(idea);
    rememberGenres(genres.map((e) => e.genre.name));
    const known = genres.length ? `From the genre guide, for the styles that the description seems to name:\n\n${genres.map(describeGenre).join('\n\n')}\n\n` : '';
    await this.send(idea, `${known}${QUICKSTART}`);
  }

  /** Sends a message. The AI also gets the `brief`, which isn't shown. */
  send(text: string, brief = ''): Promise<void> {
    if (!this.state.connection || this.state.working || !text.trim()) return Promise.resolve();
    return (this.answering = this.converse(this.state.connection, text, brief));
  }

  private async converse(connection: Connection, text: string, brief: string) {
    this.add({ from: 'user', parts: [{ kind: 'text', text: text.trim() }] });
    const entry = this.add({ from: 'assistant', parts: [] });
    const stopper = new AbortController();
    this.stopper = stopper;
    this.set({ working: true });
    const before = studio.state.project;
    const join = studio.joinEdits();
    let problem = '';
    try {
      // An AI app that closed has forgotten everything.
      if (this.session?.ended) this.session = this.seen = null;
      const session = (this.session ??= await openSession(connection, SYSTEM));
      session.say(this.withSong(brief + text.trim()));
      problem = await this.work(session, entry, stopper.signal);
      if (!problem && this.needsReview(before, !!brief)) problem = await this.review(session, entry, stopper.signal);
    } catch (e) {
      if (!stopper.signal.aborted) {
        console.error(e);
        problem = message(e);
      }
    } finally {
      join();
      const after = studio.state.project;
      const same = after.id === before.id;
      this.change(entry, (e) => ({
        ...e, parts: e.parts.filter((p) => p.kind !== 'note'), ...(problem && { problem }), ...(same && after !== before && { after }),
        ...(stopper.signal.aborted && { problem: 'Stopped.' }),
      }));
      if (this.stopper === stopper) this.set({ working: false });
    }
  }

  /** Whether the AI made so much that it should hear the result before it's done, and hasn't. */
  private needsReview(before: Project, whole: boolean) {
    const { project } = studio.state;
    const known = new Set(before.tracks.map((t) => t.id));
    const added = project.tracks.filter((t) => !known.has(t.id) && t.regions.length).length;
    return project.id === before.id && added >= (whole ? 1 : 3) && !hasHeard(project);
  }

  /** Has the AI listen to what it made, and fix what's wrong. */
  private async review(session: Session, entry: number, signal: AbortSignal): Promise<string> {
    const outcome = await perform('listen', {});
    signal.throwIfAborted();
    // It's a bonus, so the song is fine without it.
    if (outcome.failed || this.session !== session) return '';
    this.addAction(entry, outcome);
    const sound = session.hears ? await outcome.hear?.().catch(() => undefined) : undefined;
    session.say(`${REVIEW}\n\n${outcome.text}${sound ? `\n\n${sound.about}` : ''}`, sound);
    return this.work(session, entry, signal);
  }

  /** Lets the AI answer and act until it's done. Returns what the user should know, if anything. */
  private async work(session: Session, entry: number, signal: AbortSignal): Promise<string> {
    for (let step = 0; step < MOST_STEPS; step++) {
      const start = this.state.entries.find((e) => e.id === entry)?.parts.length ?? 0;
      const { calls, problem, more } = await session.reply({
        text: (added) => this.change(entry, (e) => {
          const last = e.parts.at(-1);
          return { ...e, parts: last?.kind === 'text' && e.parts.length > start ? [...e.parts.slice(0, -1), { kind: 'text', text: last.text + added }] : [...e.parts, { kind: 'text', text: added }] };
        }),
        note: (text) => this.change(entry, (e) => ({ ...e, parts: [...e.parts.filter((p) => p.kind !== 'note'), { kind: 'note', text }] })),
        restart: () => this.change(entry, (e) => ({ ...e, parts: e.parts.slice(0, start) })),
        act: (outcome) => this.addAction(entry, outcome),
      }, signal);
      if (problem) return problem;
      if (!calls.length) {
        if (more) continue;
        // An AI app has made its changes already, and knows about them.
        if (this.session === session) this.seen = studio.state.project;
        return '';
      }
      const results: Answered[] = [];
      for (const call of calls) {
        // Every request needs an answer, or the conversation can't go on later.
        if (signal.aborted) {
          results.push({ id: call.id, text: 'The user stopped this before it was done.', failed: true });
          continue;
        }
        const outcome = call.broken ? { text: call.broken, label: 'Had to start over', failed: true } : await perform(call.name, call.input);
        if (!signal.aborted || !outcome.failed) this.addAction(entry, outcome);
        const sound = session.hears && 'hear' in outcome ? await outcome.hear?.().catch(() => undefined) : undefined;
        results.push({ id: call.id, text: outcome.text, failed: outcome.failed, ...(sound && { sound }) });
      }
      session.answer(results);
      if (this.session !== session) return '';
      // Its own changes are no news to it.
      this.seen = studio.state.project;
      signal.throwIfAborted();
    }
    return "That took many steps, so I've paused. Ask it to go on if it isn't done.";
  }

  private add(entry: Omit<Entry, 'id'>) {
    const id = ++this.count;
    this.set({ entries: [...this.state.entries, { ...entry, id }] });
    return id;
  }

  private change(id: number, fn: (e: Entry) => Entry) {
    this.set({ entries: this.state.entries.map((e) => (e.id === id ? fn(e) : e)) });
  }

  private addAction(id: number, { label, failed }: Outcome) {
    this.change(id, (e) => ({ ...e, parts: [...e.parts.filter((p) => p.kind !== 'note'), { kind: 'action', text: label, failed }] }));
  }

  // --- AI apps on this computer -----------------------------------------------

  async setOpen(open: boolean) {
    if (!isDesktop) return;
    try {
      const { invoke, Channel } = await import('@tauri-apps/api/core');
      if (open) {
        const servers = new Map<number, McpServer>();
        const channel = new Channel<{ app: number; id: number; line: string }>(async ({ app, id, line }) => {
          const server = servers.get(app) ?? new McpServer(async (name, action, input) => {
            const before = studio.state.project;
            const outcome = await perform(action, input);
            this.fromApp(name, outcome);
            if (studio.state.project !== before) studio.set({ home: false });
            return outcome;
          });
          servers.set(app, server);
          await invoke('mcp_answer', { id, line: await server.handle(line) });
        });
        await invoke('mcp_open', { channel, about: ABOUT });
        localStorage.setItem(OPEN_KEY, '1');
      } else {
        await invoke('mcp_close');
        localStorage.removeItem(OPEN_KEY);
      }
      this.set({ open });
    } catch (e) {
      this.set({ problem: message(e) });
    }
  }

  /** Shows what an AI app did, so that changes never come out of nowhere. */
  private fromApp(app: string, outcome: Outcome) {
    const last = this.state.entries.at(-1);
    const same = last && typeof last.from === 'object' && last.from.app === app;
    this.addAction(same ? last.id : this.add({ from: { app }, parts: [] }), outcome);
  }
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

export const assistant = new Assistant();

export function useAssistant<T>(pick: (s: AssistantState) => T): T {
  return useSyncExternalStore(assistant.subscribe, () => pick(assistant.state));
}
