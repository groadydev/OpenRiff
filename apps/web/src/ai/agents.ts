import { perform, ACTIONS } from './actions';
import { ABOUT, McpServer } from './mcp';
import { ServiceError, type Model, type Service } from './services';
import { DECLINED, type Listener, type Reply, type Session } from './session';

// Chats with AI apps that are installed on this computer, such as Claude Code and Codex. The
// app runs the conversation and signs in by itself. It gets OpenRiff's actions as tools (see
// mcp.ts), and calls them while it answers.

/** A running AI app. */
export interface Running {
  /** An empty folder for it to work in. */
  folder: string;
  /** The program that gives it OpenRiff's tools. */
  command: string;
  args: string[];
  say(line: string): Promise<void>;
  close(): void;
}

export interface Hears {
  line(line: string): void;
  /** Answers a message about tools. */
  tools(line: string): Promise<string | null>;
  /** It closed, with the last it said about why. */
  end(why: string): void;
}

export type Opener = (app: string, system: string, on: Hears) => Promise<Running>;

let opened = 0;

const openApp: Opener = async (app, system, on) => {
  const { invoke, Channel } = await import('@tauri-apps/api/core');
  const id = ++opened;
  const channel = new Channel<{ line: string } | { ask: { id: number; line: string } } | { end: string }>(async (event) => {
    if ('line' in event) on.line(event.line);
    else if ('end' in event) on.end(event.end);
    else await invoke('agent_answer', { id, question: event.ask.id, line: await on.tools(event.ask.line) });
  });
  const place = await invoke<Pick<Running, 'folder' | 'command' | 'args'>>('agent_open', { id, app, system, about: ABOUT, channel });
  return { ...place, say: (line) => invoke('agent_say', { id, line }), close: () => void invoke('agent_close', { id }) };
};

/** Which AI apps are installed. */
export async function findApps(): Promise<string[]> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<string[]>('agent_list');
}

/** Starting can take a while the first time, but not forever. */
const PATIENCE = 45_000;
/** How long an app gets to stop by itself. */
const GRACE = 4_000;
/** How long the user gets to sign in. */
const SIGN_IN = 600_000;

const signedOut = (service: Service) => new ServiceError(`${service.name} isn't signed in. ${service.signIn} Then try again.`);

export abstract class AppSession implements Session {
  /** The models to choose from, with the app's own choice first. Known once started. */
  models: Model[] = [];
  /** Set when the app has closed. It remembers nothing after that. */
  ended = false;
  protected app: Running | null = null;
  private words: string[] = [];
  private on: Listener | null = null;
  private signal: AbortSignal | null = null;
  private piece: string | null = null;
  private failed!: (e: Error) => void;
  /** Fails when the app closes. */
  private broken = new Promise<never>((_, reject) => { this.failed = reject; });
  private started: Promise<void> | null = null;
  private late: ReturnType<typeof setTimeout> | undefined;
  /** Whether the app may open its sign-in page if it has to. */
  maySignIn = false;

  constructor(protected service: Service, public model: Model, protected system: string, private opener: Opener = openApp) {
    this.broken.catch(() => {});
  }

  /** Gets the app ready for the first message, and fills in `models`. */
  protected abstract prepare(): Promise<void>;
  /** Sends a message, and waits for the whole answer. */
  protected abstract turn(text: string): Promise<Reply>;
  /** Asks the app to stop answering. */
  protected abstract interrupt(): void;
  protected abstract hear(message: any): void;

  start(): Promise<void> {
    this.started ??= this.begin().catch((e) => {
      // The reason goes first, since closing gives a less useful one.
      this.fail(e);
      this.close();
      throw e;
    });
    return this.or(this.started);
  }

  private async begin() {
    const server = new McpServer(async (_, name, input) => {
      // Stopping has to be final, even if the app is slow to notice.
      if (!this.on || this.signal?.aborted) return { text: 'The user stopped this before it was done.', label: '', failed: true };
      const { on, signal } = this;
      const outcome = await perform(name, input);
      this.piece = null;
      if (!signal?.aborted || !outcome.failed) on.act(outcome);
      return outcome;
    });
    const app = await this.opener(this.service.id, this.system, {
      line: (line) => {
        let message;
        try {
          message = JSON.parse(line);
        } catch {
          return; // Some print a greeting first.
        }
        this.hear(message);
      },
      tools: (line) => server.handle(line),
      end: (why) => {
        const said = why.replace(/\u001b\[[\d;]*m/g, '').trim().split('\n').at(-1)?.slice(0, 300);
        this.fail(new ServiceError(`${this.service.name} closed unexpectedly.${said ? ` It said: ${said}` : ''}`));
      },
    }).catch((e) => { throw new ServiceError(`Couldn't start ${this.service.name}. ${e instanceof Error ? e.message : e}`); });
    this.app = app;
    if (this.ended) return app.close();
    this.within(PATIENCE, `${this.service.name} took too long to start. Check that it works by itself, then try again.`);
    await this.or(this.prepare()).finally(() => clearTimeout(this.late));
  }

  /** Gives up on starting after a while. */
  protected within(time: number, problem: string) {
    clearTimeout(this.late);
    this.late = setTimeout(() => this.fail(new ServiceError(problem)), time);
  }

  private fail(e: Error) {
    this.ended = true;
    this.failed(e);
  }

  /** Waits for something the app should do, unless it closes first. */
  protected or<T>(what: Promise<T>): Promise<T> {
    return Promise.race([what, this.broken]);
  }

  close() {
    this.fail(new ServiceError(`${this.service.name} was closed.`));
    this.app?.close();
    this.app = null;
  }

  say(text: string) {
    this.words.push(text);
  }

  answer() {}

  async reply(on: Listener, signal: AbortSignal): Promise<Reply> {
    this.on = on;
    this.signal = signal;
    this.piece = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stopped = new Promise<never>((_, reject) => {
      signal.addEventListener('abort', () => {
        this.interrupt();
        // It normally ends its answer now, and remembers it. If not, it has to go.
        timer = setTimeout(() => { reject(signal.reason); this.close(); }, GRACE);
      }, { once: true });
    });
    stopped.catch(() => {});
    try {
      if (!this.started) on.note(`Starting ${this.service.name}…`);
      await Promise.race([this.start(), stopped]);
      signal.throwIfAborted();
      const text = this.words.splice(0).join('\n\n');
      const reply = await Promise.race([this.or(this.turn(text)), stopped]);
      signal.throwIfAborted();
      return reply;
    } finally {
      clearTimeout(timer);
      this.on = null;
    }
  }

  protected send(message: object) {
    this.app?.say(JSON.stringify(message)).catch((e) => this.fail(new ServiceError(`${this.service.name} closed unexpectedly. ${e}`)));
  }

  /** Shows a bit of the answer. What belongs to different pieces goes in different paragraphs. */
  protected text(piece: string, added: string) {
    if (!added) return;
    this.on?.text(this.piece !== null && this.piece !== piece ? `\n\n${added}` : added);
    this.piece = piece;
  }

  protected note(text: string) {
    this.on?.note(text);
  }
}

// --- Claude Code ------------------------------------------------------------------

class ClaudeApp extends AppSession {
  private using = 'default';
  private block = 0;
  private finish: ((r: Reply) => void) | null = null;
  private count = 0;
  private waiting = new Map<string, (answer: any) => void>();

  private ask(request: object): Promise<any> {
    const request_id = `openriff-${++this.count}`;
    this.send({ type: 'control_request', request_id, request });
    return new Promise((resolve) => this.waiting.set(request_id, resolve));
  }

  protected async prepare() {
    const { response } = await this.ask({ subtype: 'initialize' });
    this.models = (response?.models ?? []).map((m: any) => ({ id: m.value, name: m.value === 'default' ? 'Default model' : m.displayName ?? m.value }));
    const { email, tokenSource, apiKeySource = 'none', apiProvider } = response?.account ?? {};
    // Other ways of signing in don't always show up here, so only the plain case counts.
    if (tokenSource === 'none' && apiKeySource === 'none' && !email && apiProvider === 'firstParty') throw signedOut(this.service);
  }

  protected async turn(text: string): Promise<Reply> {
    const wanted = this.model.id || 'default';
    if (wanted !== this.using) {
      const { subtype, error } = await this.or(this.ask({ subtype: 'set_model', model: wanted }));
      if (subtype === 'error') return { calls: [], problem: `Claude Code can't use that model. It said: ${error}` };
      this.using = wanted;
    }
    this.send({ type: 'user', message: { role: 'user', content: [{ type: 'text', text }] } });
    return new Promise((resolve) => { this.finish = resolve; });
  }

  protected interrupt() {
    void this.ask({ subtype: 'interrupt' });
  }

  protected hear(m: any) {
    if (m.type === 'control_response') {
      this.waiting.get(m.response?.request_id)?.(m.response);
      this.waiting.delete(m.response?.request_id);
    } else if (m.type === 'control_request') {
      this.send({ type: 'control_response', response: { subtype: 'error', request_id: m.request_id, error: 'Not available in OpenRiff' } });
    } else if (m.type === 'stream_event' && !m.parent_tool_use_id) {
      if (m.event.type === 'content_block_start') this.block++;
      if (m.event.type === 'content_block_delta' && m.event.delta.type === 'text_delta') this.text(String(this.block), m.event.delta.text);
    } else if (m.type === 'system' && m.subtype === 'api_retry') {
      this.note('Having trouble reaching Claude. Trying again…');
    } else if (m.type === 'result') {
      const said = String(m.result || m.errors?.join(' ') || '').slice(0, 400);
      this.finish?.({
        calls: [],
        ...(m.stop_reason === 'refusal' ? { problem: DECLINED }
          : m.is_error && { problem: /\/login|not logged in/i.test(said) ? signedOut(this.service).message : said || 'Claude Code ran into a problem. Try again.' }),
      });
      this.finish = null;
    }
  }
}

// --- Codex and ACP ----------------------------------------------------------------

/** Apps where both sides send each other requests, in the JSON-RPC format. */
abstract class RpcSession extends AppSession {
  private count = 0;
  private waiting = new Map<number, { resolve: (v: any) => void; reject: (e: Error & { code?: number }) => void }>();

  protected ask(method: string, params: object): Promise<any> {
    const id = ++this.count;
    this.send({ jsonrpc: '2.0', id, method, params });
    return new Promise((resolve, reject) => this.waiting.set(id, { resolve, reject }));
  }

  protected tell(method: string, params?: object) {
    this.send({ jsonrpc: '2.0', method, ...(params && { params }) });
  }

  protected hear(m: any) {
    if (m.method && m.id !== undefined) {
      const result = this.asked(m.method, m.params ?? {});
      this.send({ jsonrpc: '2.0', id: m.id, ...(result ? { result } : { error: { code: -32601, message: 'Not available in OpenRiff' } }) });
    } else if (m.method) {
      this.told(m.method, m.params ?? {});
    } else {
      const waiting = this.waiting.get(m.id);
      this.waiting.delete(m.id);
      if (m.error) waiting?.reject(Object.assign(new ServiceError(`${this.service.name} couldn't do that. It said: ${m.error.data?.message ?? m.error.message}`), { code: m.error.code }));
      else waiting?.resolve(m.result);
    }
  }

  /** Answers a request from the app, or returns nothing if it isn't supported. */
  protected abstract asked(method: string, params: any): object | undefined;
  protected abstract told(method: string, params: any): void;
}

const CLIENT = { name: 'openriff', title: 'OpenRiff', version: ABOUT.initialize.serverInfo.version };

/** Codex can do much more than OpenRiff needs, and none of that belongs in a song. */
const CODEX_WITHOUT = ['shell_tool', 'unified_exec', 'apps', 'plugins', 'browser_use', 'browser_use_external', 'computer_use', 'image_generation', 'multi_agent', 'hooks', 'view_image', 'tool_suggest', 'goals'];

class Codex extends RpcSession {
  private thread = '';
  private current = '';
  private finish: ((r: Reply) => void) | null = null;

  protected async prepare() {
    await this.ask('initialize', { clientInfo: CLIENT });
    this.tell('initialized');
    const { account, requiresOpenaiAuth } = await this.ask('account/read', { refreshToken: false });
    if (!account && requiresOpenaiAuth) throw signedOut(this.service);
    const { data } = await this.ask('model/list', {});
    this.models = data.filter((m: any) => !m.hidden).sort((a: any, b: any) => Number(!!b.isDefault) - Number(!!a.isDefault)).map((m: any) => ({ id: m.id, name: m.displayName ?? m.id }));
  }

  private async openThread() {
    const { config } = await this.ask('config/read', { includeLayers: false });
    // The tools the user has set up for other work stay out of this.
    const others = Object.keys(config?.mcp_servers ?? {}).filter((name) => name !== 'openriff');
    const { command, args, folder } = this.app!;
    const { thread } = await this.ask('thread/start', {
      cwd: folder, approvalPolicy: 'never', sandbox: 'read-only', ephemeral: true, baseInstructions: this.system,
      ...(this.model.id && { model: this.model.id }),
      config: {
        web_search: 'disabled',
        features: Object.fromEntries(CODEX_WITHOUT.map((f) => [f, false])),
        mcp_servers: {
          ...Object.fromEntries(others.map((name) => [name, { enabled: false }])),
          openriff: { command, args, required: true, default_tools_approval_mode: 'approve' },
        },
      },
    });
    this.thread = thread.id;
  }

  protected async turn(text: string): Promise<Reply> {
    if (!this.thread) await this.openThread();
    const done = new Promise<Reply>((resolve) => { this.finish = resolve; });
    const { turn } = await this.ask('turn/start', { threadId: this.thread, input: [{ type: 'text', text }], ...(this.model.id && { model: this.model.id }) });
    this.current = turn.id;
    return done;
  }

  protected interrupt() {
    if (this.current) this.ask('turn/interrupt', { threadId: this.thread, turnId: this.current }).catch(() => {});
  }

  protected asked(method: string) {
    if (/requestApproval$/.test(method)) return { decision: 'decline' };
    if (method === 'mcpServer/elicitation/request') return { action: 'decline', content: null };
  }

  protected told(method: string, p: any) {
    if (p.threadId && p.threadId !== this.thread) return;
    if (method === 'turn/started') this.current = p.turn.id;
    else if (method === 'item/agentMessage/delta') this.text(p.itemId, p.delta);
    else if (method === 'error' && p.willRetry) this.note('Having trouble reaching Codex. Trying again…');
    else if (method === 'turn/completed') {
      const { status, error } = p.turn;
      this.finish?.({ calls: [], ...(status === 'failed' && { problem: error?.message ? `Codex couldn't answer. It said: ${String(error.message).slice(0, 400)}` : 'Codex ran into a problem. Try again.' }) });
      this.finish = null;
      this.current = '';
    }
  }
}

const NAMES = new RegExp(`(^|[^a-z])(${ACTIONS.map((a) => a.name).join('|')})([^a-z]|$)`);
const RISKY = new Set(['edit', 'delete', 'move', 'execute', 'fetch', 'search', 'switch_mode']);

/** Whether an app asks to use one of OpenRiff's tools, and not one of its own. */
export function isOurs(tool: any): boolean {
  return !RISKY.has(tool.kind) && !tool.locations?.length && NAMES.test(`${tool.name ?? ''} ${tool.title ?? ''}`);
}

const STOPS: Record<string, string> = {
  max_tokens: 'The answer became too long and was cut off. Ask it to go on.',
  max_turn_requests: "That took many steps, so it paused. Ask it to go on if it isn't done.",
  refusal: DECLINED,
};

/** Any app that follows the Agent Client Protocol, version 1. */
class AcpSession extends RpcSession {
  private session = '';
  private greeted = false;
  private using = '';
  /** How to change models, which differs between apps. */
  private choose: ((id: string) => Promise<unknown>) | null = null;
  private tools = new Map<string, any>();

  protected async prepare() {
    const { protocolVersion, authMethods } = await this.ask('initialize', {
      protocolVersion: 1, clientInfo: CLIENT, clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false },
    });
    if (protocolVersion !== 1) throw new ServiceError(`This version of ${this.service.name} doesn't work with OpenRiff yet.`);
    const { command, args, folder } = this.app!;
    const open = () => this.ask('session/new', { cwd: folder, mcpServers: [{ name: 'openriff', command, args, env: [] }] });
    const session = await open().catch(async (e) => {
      if (e.code !== -32000) throw e;
      const methodId = this.service.signInMethod;
      if (!this.maySignIn || !authMethods?.some((m: any) => m.id === methodId)) throw signedOut(this.service);
      // The app opens its sign-in page in the browser, and keeps the sign-in to itself.
      this.within(SIGN_IN, 'The sign-in took too long. Try again.');
      await this.ask('authenticate', { methodId });
      this.within(PATIENCE, `${this.service.name} took too long to start. Try again.`);
      return open();
    });
    this.session = session.sessionId;
    const option = session.configOptions?.find((o: any) => o.category === 'model' && o.type === 'select');
    if (option) {
      // Choices can come in groups.
      const choices = option.options.flatMap((o: any) => o.options ?? [o]);
      this.models = choices.map((o: any) => ({ id: o.value, name: o.name }));
      this.using = option.currentValue;
      this.choose = (value) => this.ask('session/set_config_option', { sessionId: this.session, configId: option.id, value });
    } else if (session.models) {
      this.models = session.models.availableModels.map((m: any) => ({ id: m.modelId, name: m.name }));
      this.using = session.models.currentModelId;
      this.choose = (modelId) => this.ask('session/set_model', { sessionId: this.session, modelId });
    }
    this.models.sort((a, b) => Number(b.id === this.using) - Number(a.id === this.using));
    if (!this.models.length) this.models = [{ id: '', name: `${this.service.name}'s own choice` }];
  }

  protected async turn(text: string): Promise<Reply> {
    if (this.choose && this.model.id && this.model.id !== this.using) {
      await this.choose(this.model.id);
      this.using = this.model.id;
    }
    // There is no separate place for instructions.
    const first = this.greeted ? '' : `<instructions>\n${this.system}\n\nUse only the openriff tools. Don't touch files or run commands.\n</instructions>\n\n`;
    this.greeted = true;
    const { stopReason } = await this.ask('session/prompt', { sessionId: this.session, prompt: [{ type: 'text', text: first + text }] });
    this.tools.clear();
    return { calls: [], ...(STOPS[stopReason] && { problem: STOPS[stopReason] }) };
  }

  protected interrupt() {
    if (this.session) this.tell('session/cancel', { sessionId: this.session });
  }

  protected asked(method: string, p: any) {
    if (method !== 'session/request_permission') return;
    const tool = { ...this.tools.get(p.toolCall.toolCallId), ...p.toolCall };
    const kind = isOurs(tool) ? 'allow' : 'reject';
    if (kind === 'reject') this.note(`${this.service.name} wanted to do something outside OpenRiff. That isn't allowed here.`);
    const option = p.options.find((o: any) => o.kind === `${kind}_once`) ?? p.options.find((o: any) => o.kind.startsWith(kind));
    return { outcome: option ? { outcome: 'selected', optionId: option.optionId } : { outcome: 'cancelled' } };
  }

  protected told(method: string, p: any) {
    if (method !== 'session/update' || p.sessionId !== this.session) return;
    const u = p.update;
    if (u.sessionUpdate === 'agent_message_chunk' && u.content.type === 'text') this.text(u.messageId ?? '', u.content.text);
    else if (u.sessionUpdate === 'tool_call' || u.sessionUpdate === 'tool_call_update') this.tools.set(u.toolCallId, { ...this.tools.get(u.toolCallId), ...u });
  }
}

export function openAppSession(service: Service, model: Model, system: string, open?: Opener): AppSession {
  const Kind = service.format === 'claude-app' ? ClaudeApp : service.format === 'codex-app' ? Codex : AcpSession;
  return new Kind(service, model, system, open);
}

/** Checks that an app works and is signed in, and lists its models. With `signIn`, it may ask the user to sign in, until that is aborted. */
export async function listAppModels(service: Service, signIn?: AbortSignal, open?: Opener): Promise<Model[]> {
  const session = openAppSession(service, { id: '', name: '' }, '', open);
  session.maySignIn = !!signIn;
  signIn?.addEventListener('abort', () => session.close(), { once: true });
  try {
    await session.start();
    return session.models;
  } finally {
    session.close();
  }
}
