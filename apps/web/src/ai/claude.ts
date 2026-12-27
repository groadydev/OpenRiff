import Anthropic from '@anthropic-ai/sdk';
import { ACTIONS } from './actions';
import { request } from './net';
import { errorDetail, explain, ServiceError, unreachable, type Connection, type Model, type Service } from './services';
import { CUT_OFF, DECLINED, type Answered, type Listener, type Reply, type Session } from './session';

type Beta = Anthropic.Beta.AnthropicBeta;
type Message = Anthropic.Beta.Messages.BetaMessageParam;
type Block = Anthropic.Beta.Messages.BetaContentBlock;

const FALLBACKS: Beta = 'server-side-fallback-2026-07-01';
const UPDATES: Beta = 'thinking-display-updates-2026-08-18';

// The key is the user's own and stays on their device, so calling from the browser is fine.
const connect = (baseURL: string, apiKey: string) => new Anthropic({ apiKey, baseURL, dangerouslyAllowBrowser: true, fetch: request });

const TOOLS: Anthropic.Beta.Messages.BetaTool[] = ACTIONS.map((a) => ({
  name: a.name, description: a.description, eager_input_streaming: true, input_schema: a.input as Anthropic.Beta.Messages.BetaTool.InputSchema,
}));

function translate(service: Service, e: unknown): unknown {
  if (e instanceof Anthropic.APIUserAbortError || e instanceof ServiceError) return e;
  if (e instanceof Anthropic.APIConnectionError) return unreachable(service);
  if (e instanceof Anthropic.APIError) return explain(service, e.status ?? 500, errorDetail(JSON.stringify(e.error ?? {})));
  return e;
}

export async function listClaudeModels(service: Service, url: string, key: string): Promise<Model[]> {
  try {
    const page = await connect(url, key).beta.models.list({ limit: 100, betas: [FALLBACKS] });
    return page.data.filter((m) => !m.capabilities || m.capabilities.thinking.types.adaptive.supported).map((m) => ({
      id: m.id, name: m.display_name,
      traits: {
        fallbacks: !!m.allowed_fallback_models?.length,
        updates: /^claude-(fable-5|mythos-5|opus-5-[56]|sonnet-5-[56])/.test(m.id),
        maxTokens: Math.min(64000, m.max_tokens ?? 64000),
      },
    }));
  } catch (e) {
    throw translate(service, e);
  }
}

/** What to send back of an answer that another model took over halfway: the first model's unfinished work is left out. */
export function toEcho(content: Block[]): Block[] {
  const at = content.findLastIndex((b) => b.type === 'fallback');
  return content.filter((b, i) => i >= at || b.type === 'text' || b.type === 'fallback');
}

export class ClaudeSession implements Session {
  model: Model;
  private client: Anthropic;
  private messages: Message[] = [];

  constructor(private service: Service, connection: Connection, private system: string) {
    this.model = connection.model;
    this.client = connect(connection.url, connection.key);
  }

  say(text: string) {
    this.messages.push({ role: 'user', content: [{ type: 'text', text }] });
  }

  answer(results: Answered[]) {
    this.messages.push({ role: 'user', content: results.map((r) => ({ type: 'tool_result', tool_use_id: r.id, content: r.text, is_error: r.failed })) });
  }

  async reply(on: Listener, signal: AbortSignal): Promise<Reply> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.attempt(on, signal);
      } catch (e) {
        // A broken action or a dropped connection halfway is worth another try. Errors from the service aren't.
        if (signal.aborted || e instanceof Anthropic.APIError || e instanceof ServiceError || attempt >= 2) throw translate(this.service, e);
        on.restart();
      }
    }
  }

  private async attempt(on: Listener, signal: AbortSignal): Promise<Reply> {
    const { fallbacks = false, updates = false, maxTokens = 64000 } = this.model.traits ?? {};
    const stream = this.client.beta.messages.stream({
      model: this.model.id, max_tokens: maxTokens, system: this.system, tools: TOOLS, messages: this.messages,
      thinking: { type: 'adaptive', ...(updates && { display: 'updates' }) },
      output_config: { effort: 'medium' }, cache_control: { type: 'ephemeral' },
      // If the model declines a harmless request by mistake, another Claude model answers instead.
      ...(fallbacks && { fallbacks: 'default' }),
      betas: [...(fallbacks ? [FALLBACKS] : []), ...(updates ? [UPDATES] : [])],
    }, { signal });
    stream.on('text', on.text);
    stream.on('contentBlock', (b) => { if (b.type === 'thinking' && b.thinking.trim()) on.note(b.thinking.trim()); });
    const { content, stop_reason: reason } = await stream.finalMessage();

    // These aren't kept: a declined or unfinished answer can't be built on.
    if (reason === 'refusal') return { calls: [], problem: DECLINED };
    if (reason === 'schema_enforcement_failed') throw new Error('The answer had the wrong format.');
    if (reason === 'model_context_window_exceeded') return { calls: [], problem: 'The conversation has become too long. Start a new chat.' };
    const echo = toEcho(content);
    const calls = echo.filter((b) => b.type === 'tool_use');
    if (reason !== 'tool_use' && calls.length) return { calls: [], problem: CUT_OFF };
    if (echo.length) this.messages.push({ role: 'assistant', content: echo as Anthropic.Beta.Messages.BetaContentBlockParam[] });
    if (reason === 'max_tokens') return { calls: [], problem: CUT_OFF };
    return { calls: calls.map(({ id, name, input }) => ({ id, name, input })), more: reason === 'pause_turn' };
  }
}
