import { ACTIONS, type Outcome } from './actions';
import { GUIDE } from './guide';

// Newest first. Clients from before 2026 open with a handshake, and later ones state the version in every request.
const MODERN = ['2026-07-28'];
const EARLIER = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const VERSION = 'io.modelcontextprotocol/protocolVersion';

const server = { name: 'openriff', title: 'OpenRiff', version: '0.4.0' };
// Actions whose result the user can't undo, or that reach outside the song.
/** The apps whose AI gets to hear sound from tools. */
const HEARS = /gemini.?cli/i;
const LASTING = new Set(['delete_preset', 'download', 'projects']);

const tools = ACTIONS.map((a) => ({
  name: a.name, description: a.description, inputSchema: a.input,
  annotations: { readOnlyHint: !!a.reads, destructiveHint: LASTING.has(a.name), openWorldHint: false },
}));

const initialize = { protocolVersion: EARLIER[0], capabilities: { tools: {} }, serverInfo: server, instructions: GUIDE };

/** What the desktop app's `--mcp` helper says about OpenRiff while it isn't open. */
export const ABOUT = { versions: EARLIER, initialize, tools: { tools } };

class RpcError extends Error {
  constructor(readonly code: number, message: string, readonly data?: unknown) {
    super(message);
  }
}

/** Lets AI apps on this computer use the actions, following the Model Context Protocol. */
export class McpServer {
  private app = 'An AI app';

  /** `act` does what the named app asks for. */
  constructor(private act: (app: string, name: string, input: unknown) => Promise<Outcome>) {}

  /** Handles one line from an app. Returns the answer, or nothing if none is expected. */
  async handle(line: string): Promise<string | null> {
    let message: any;
    try {
      message = JSON.parse(line);
    } catch {
      return JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
    }
    if (!Array.isArray(message)) {
      const answer = await this.one(message);
      return answer && JSON.stringify(answer);
    }
    const answers = [];
    for (const m of message) answers.push(await this.one(m));
    const some = answers.filter(Boolean);
    return some.length ? JSON.stringify(some) : null;
  }

  private async one(message: any) {
    const { id, method, params = {} } = message ?? {};
    // Notifications, and answers to requests, which are never made.
    if (id === undefined || id === null) return null;
    try {
      if (typeof method !== 'string') throw new RpcError(-32600, 'Invalid request');
      const version = params?._meta?.[VERSION];
      if (version !== undefined && !MODERN.includes(version)) {
        throw new RpcError(-32022, 'Unsupported protocol version', { supported: [...MODERN, ...EARLIER], requested: version });
      }
      const result = await this.run(method, params, version !== undefined);
      return { jsonrpc: '2.0', id, result };
    } catch (e) {
      const { code, message: text, data } = e instanceof RpcError ? e : new RpcError(-32603, e instanceof Error ? e.message : String(e));
      return { jsonrpc: '2.0', id, error: { code, message: text, ...(data !== undefined && { data }) } };
    }
  }

  private async run(method: string, params: any, modern: boolean): Promise<unknown> {
    const complete = { resultType: 'complete', _meta: { 'io.modelcontextprotocol/serverInfo': server } };
    // What's on offer only changes with a new version of the app.
    const cached = { ...complete, ttlMs: 3_600_000, cacheScope: 'public' };
    const name = params._meta?.['io.modelcontextprotocol/clientInfo'] ?? params.clientInfo;
    if (name) this.app = String(name.title ?? name.name ?? this.app).slice(0, 60);
    switch (method) {
      case 'server/discover':
        return { ...cached, supportedVersions: MODERN, capabilities: { tools: {} }, instructions: GUIDE };
      case 'initialize':
        return { ...initialize, ...(EARLIER.includes(params.protocolVersion) && { protocolVersion: params.protocolVersion }) };
      case 'ping':
        return modern ? complete : {};
      case 'tools/list':
        return { ...(modern && cached), tools };
      case 'tools/call': {
        if (!ACTIONS.some((a) => a.name === params.name)) throw new RpcError(-32602, `Unknown tool: ${params.name}`);
        const outcome = await this.act(this.app, params.name, params.arguments);
        // Most apps can't pass sound on to their AI, and would show it as endless text.
        const sound = HEARS.test(this.app) ? await outcome.hear?.().catch(() => undefined) : undefined;
        const content = [{ type: 'text', text: outcome.text }, ...(sound ? [{ type: 'text', text: sound.about }, { type: 'audio', data: sound.data, mimeType: 'audio/wav' }] : [])];
        return { ...(modern && complete), content, isError: outcome.failed };
      }
      default:
        throw new RpcError(-32601, `Method not found: ${method}`);
    }
  }
}
