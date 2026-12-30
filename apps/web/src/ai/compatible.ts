import { ACTIONS } from './actions';
import type { Clip } from './ears';
import { readEvents, request } from './net';
import { errorDetail, explain, ServiceError, unreachable, type Connection, type Model, type Service } from './services';
import { CUT_OFF, DECLINED, readCall, type Answered, type Listener, type Reply, type Session } from './session';

/** Calls a service, with errors the user can understand. */
async function call(service: Service, url: string, key: string, signal?: AbortSignal, body?: unknown): Promise<Response> {
  let response: Response;
  try {
    response = await request(url, {
      method: body ? 'POST' : 'GET', signal, body: body ? JSON.stringify(body) : undefined,
      headers: { ...(key && { Authorization: `Bearer ${key}` }), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    });
  } catch (e) {
    throw signal?.aborted ? e : unreachable(service);
  }
  if (!response.ok) throw explain(service, response.status, errorDetail(await response.text()));
  return response;
}

const NOT_FOR_CHAT = /embed|whisper|tts|audio|speech|transcri|realtime|image|imagen|dall-e|sora|veo|moderation|rerank|ocr|guard|-live|robotics/i;

/** What Google lets people use without paying. */
const FREE_GEMINI = /^(gemini-(helium|4-hydrogen|3\.[68]-flash|3\.[15]-flash-lite|3-flash-preview)|gemma-4)/;
/** Free ones on OpenRouter that are good at using tools. The last picks one by itself. */
const FREE_START = ['z-ai/glm-5.3:free', 'nvidia/nemotron-3-ultra-550b-a55b:free', 'openrouter/free'];

export async function listCompatibleModels(service: Service, url: string, key: string): Promise<Model[]> {
  // OpenRouter shows its models to everyone, so check the key separately.
  const account = service.id === 'openrouter' ? (await (await call(service, `${url}/key`, key)).json()).data : null;
  if (service.id === 'cohere') {
    const { models } = await (await call(service, 'https://api.cohere.com/v1/models?endpoint=chat&page_size=1000', key)).json();
    return models.filter((m: any) => !m.is_deprecated && (!m.features || m.features.includes('tools'))).map((m: any) => ({ id: m.name, name: m.name, free: true }));
  }
  const body = await (await call(service, `${url}/models`, key)).json();
  const all: any[] = Array.isArray(body) ? body : body.data ?? [];
  if (service.id === 'openrouter') {
    const models: Model[] = all.filter((m) => m.supported_parameters?.includes('tools') && !/:batch$/.test(m.id))
      .sort((a, b) => b.created - a.created)
      .map((m) => ({ id: m.id, name: m.name ?? m.id, ...(Number(m.pricing?.prompt) === 0 && Number(m.pricing?.completion) === 0 && { free: true }), ...(m.architecture?.input_modalities?.includes('audio') && { hears: true }) }));
    // Someone who never paid can't use the others, so don't start with one of those.
    const start = account?.is_free_tier && (FREE_START.map((id) => models.find((m) => m.id === id)).find((m) => m) ?? models.find((m) => m.free));
    return models.map((m) => (m === start ? { ...m, start: true } : m));
  }
  const models = all.map((m) => ({ id: String(m.id).replace(/^models\//, ''), created: Number(m.created) || 0 })).filter((m) => !NOT_FOR_CHAT.test(m.id));
  return models.filter((m) => service.id !== 'openai' || /^(gpt-[5-9]|o\d)/.test(m.id)).sort((a, b) => b.created - a.created).map(({ id }) => ({ id, name: id, ...(service.id === 'gemini' && FREE_GEMINI.test(id) && { free: true }) }));
}

const MOST_SOUNDS = 2;

/** The format that OpenAI once introduced and most services now understand. */
export class ChatSession implements Session {
  model: Model;
  private url: string;
  private key: string;
  /** `by` is the model that said it. */
  private messages: { by?: string; message: any; sounds?: Clip[] }[] = [];
  /** Models that turned out not to take sound after all. */
  private deaf = new Set<string>();

  constructor(private service: Service, connection: Connection, private system: string) {
    this.model = connection.model;
    this.url = connection.url;
    this.key = connection.key;
  }

  get hears() {
    const able = this.service.id === 'gemini' ? /^gemini/.test(this.model.id) : this.service.id === 'openrouter' && !!this.model.hears;
    return able && !this.deaf.has(this.model.id);
  }

  say(text: string, sound?: Clip) {
    // Some models need the two sides to take turns, also after an answer that was stopped.
    const last = this.messages.at(-1);
    if (last?.message.role === 'user') {
      last.message = { role: 'user', content: `${last.message.content}\n\n${text}` };
      if (sound) last.sounds = [...last.sounds ?? [], sound];
    } else this.messages.push({ message: { role: 'user', content: text }, ...(sound && { sounds: [sound] }) });
  }

  answer(results: Answered[]) {
    for (const r of results) this.messages.push({ message: { role: 'tool', tool_call_id: r.id, content: r.text } });
    // Results can only be text, so sound comes after them.
    for (const { sound } of results) if (sound) this.say(sound.about, sound);
  }

  /** Sends the conversation, and gives the answer piece by piece. */
  protected async *events(body: object, signal: AbortSignal): AsyncGenerator<any> {
    yield* readEvents(await call(this.service, `${this.url}/chat/completions`, this.key, signal, body));
  }

  async reply(on: Listener, signal: AbortSignal): Promise<Reply> {
    const sent = this.hears && this.messages.some((m) => m.sounds);
    try {
      return await this.attempt(on, signal);
    } catch (e) {
      // Not every place that runs a model takes sound, even if the model does.
      if (!sent || signal.aborted || !(e instanceof ServiceError) || !/audio|modalit|multimodal|content.*(type|part)/i.test(e.message)) throw e;
      this.deaf.add(this.model.id);
      return this.attempt(on, signal);
    }
  }

  private async attempt(on: Listener, signal: AbortSignal): Promise<Reply> {
    // Sound is large, so only the latest is sent again.
    const latest = this.hears ? this.messages.flatMap((m) => m.sounds ?? []).slice(-MOST_SOUNDS) : [];
    const messages = this.messages.map(({ by, message, sounds }) => {
      if (sounds) {
        const kept = sounds.filter((s) => latest.includes(s));
        const text = kept.length ? message.content : `${message.content}\n\n(The sound is no longer here.)`;
        return { ...message, content: kept.length ? [{ type: 'text', text }, ...kept.map((s) => ({ type: 'input_audio', input_audio: { data: s.data, format: 'wav' } }))] : text };
      }
      if (!by || by === this.model.id) return message;
      // A model can't read what another one thought.
      const { reasoning_details: _, reasoning_content: __, ...rest } = message;
      return rest;
    });
    const events = this.events({
      model: this.model.id, stream: true, messages: [{ role: 'system', content: this.system }, ...messages],
      tools: ACTIONS.map((a) => ({ type: 'function', function: { name: a.name, description: a.description, parameters: a.input } })),
      // OpenRouter sets aside credit for the longest possible answer, and caches Claude's input on request.
      ...(this.service.id === 'openrouter' && { max_tokens: 32000, ...(this.model.id.startsWith('anthropic/') && { cache_control: { type: 'ephemeral' } }) }),
    }, signal);

    let text = '';
    let thoughts = '';
    let reason = '';
    const details: any[] = [];
    const calls: any[] = [];
    for await (const event of events) {
      if (event.error) throw explain(this.service, Number(event.error.code) || 500, errorDetail(JSON.stringify(event)));
      const choice = event.choices?.[0];
      if (!choice) continue;
      reason = choice.finish_reason ?? reason;
      const delta = choice.delta ?? {};
      const added = Array.isArray(delta.content) ? delta.content.map((c: any) => (c.type === 'text' ? c.text : '')).join('') : delta.content;
      if (added) {
        text += added;
        on.text(added);
      }
      thoughts += delta.reasoning_content ?? '';
      if (delta.reasoning_details) details.push(...delta.reasoning_details);
      for (const part of delta.tool_calls ?? []) {
        const { index, function: fn = {}, ...rest } = part;
        // Not everyone numbers them. A new id then means a new call.
        const at = index ?? (part.id && part.id !== calls.at(-1)?.id ? calls.length : Math.max(0, calls.length - 1));
        const { name, arguments: json } = fn;
        const known = (calls[at] ??= { id: '', type: 'function', function: { name: '', arguments: '' } });
        for (const [k, v] of Object.entries(rest)) if (v) known[k] = v;
        if (name) known.function.name = name;
        known.function.arguments += typeof json === 'string' ? json : json ? JSON.stringify(json) : '';
      }
    }
    signal.throwIfAborted();

    if (reason === 'content_filter') return { calls: [], problem: DECLINED };
    const cut = reason === 'length';
    const asked = cut ? [] : calls.filter((c) => c?.function.name);
    asked.forEach((c) => { c.id ||= crypto.randomUUID(); });
    const read = asked.map((c) => readCall(c.id, c.function.name, c.function.arguments));
    // Broken input would make the service turn down the whole conversation later.
    asked.forEach((c, i) => { if (read[i].broken || !c.function.arguments.trim()) c.function.arguments = '{}'; });
    if (text || asked.length) {
      this.messages.push({
        by: this.model.id,
        message: {
          role: 'assistant', content: text || (asked.length ? null : ''), ...(asked.length && { tool_calls: asked }),
          ...(details.length ? { reasoning_details: details } : thoughts && { reasoning_content: thoughts }),
        },
      });
    } else if (!cut) throw new ServiceError(`${this.service.name} sent an empty answer. Try again, or choose another model.`);
    return { calls: read, ...(cut && { problem: CUT_OFF }) };
  }
}

/** OpenAI's own newer format, which its latest models need for using tools. */
export class ResponsesSession implements Session {
  model: Model;
  private url: string;
  private key: string;
  private items: any[] = [];
  /** Older models can't hand over their reasoning. */
  private plain = new Set<string>();

  constructor(private service: Service, connection: Connection, private system: string) {
    this.model = connection.model;
    this.url = connection.url;
    this.key = connection.key;
  }

  say(text: string) {
    this.items.push({ role: 'user', content: text });
  }

  answer(results: Answered[]) {
    for (const r of results) this.items.push({ type: 'function_call_output', call_id: r.id, output: r.text });
  }

  private ask(signal: AbortSignal) {
    return call(this.service, `${this.url}/responses`, this.key, signal, {
      model: this.model.id, instructions: this.system, stream: true, store: false,
      ...(!this.plain.has(this.model.id) && { include: ['reasoning.encrypted_content'] }),
      input: this.items.filter((i) => i.type !== 'reasoning' || i.by === this.model.id).map(({ by: _, ...item }) => item),
      tools: ACTIONS.map((a) => ({ type: 'function', name: a.name, description: a.description, parameters: a.input, strict: false })),
    });
  }

  async reply(on: Listener, signal: AbortSignal): Promise<Reply> {
    const response = await this.ask(signal).catch((e) => {
      if (!(e instanceof ServiceError) || !/encrypted/i.test(e.message)) throw e;
      this.plain.add(this.model.id);
      return this.ask(signal);
    });
    const output: any[] = [];
    let end: any = null;
    for await (const event of readEvents(response)) {
      if (event.type === 'response.output_text.delta') on.text(event.delta);
      else if (event.type === 'response.output_item.done') output.push(event.item);
      else if (event.type === 'response.completed' || event.type === 'response.incomplete') end = event.response;
      else if (event.type === 'response.failed' || event.type === 'error') {
        const error = event.response?.error ?? event.error ?? event;
        throw explain(this.service, error.code === 'rate_limit_exceeded' ? 429 : 400, String(error.message ?? ''));
      }
    }
    signal.throwIfAborted();
    if (!end) throw unreachable(this.service);
    if (end.status === 'incomplete') return { calls: [], problem: end.incomplete_details?.reason === 'content_filter' ? DECLINED : CUT_OFF };
    this.items.push(...output.map((i) => (i.type === 'reasoning' ? { ...i, by: this.model.id } : i)));
    return { calls: output.filter((i) => i.type === 'function_call').map((i) => readCall(i.call_id, i.name, i.arguments)) };
  }
}
