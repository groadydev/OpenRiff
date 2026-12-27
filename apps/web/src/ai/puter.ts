import type { Puter } from '@heyputer/puter.js';
import { ChatSession } from './compatible';
import { errorDetail, explain, serviceInfo, ServiceError, unreachable, type Model } from './services';

// Puter gives people who visit a website AI on their own free account, without a key. It has to
// go through Puter's own code, which also remembers who is signed in.

const service = serviceInfo('puter');

let loading: Promise<Puter> | null = null;

/** Gets Puter's code, which is only needed by those who use it. */
function load(): Promise<Puter> {
  // It would otherwise keep a connection open for files, and greet developers in the console.
  Object.assign(globalThis, { puter_socket_enabled: false, PUTER_QUIET: true });
  return (loading ??= import('@heyputer/puter.js').then((m) => m.puter, () => { loading = null; throw unreachable(service); }));
}

/** Its errors aren't always `Error`s, and come in a few shapes. */
function readable(e: any): unknown {
  if (e instanceof Error && !('code' in e)) return e;
  const inner = e?.error && typeof e.error === 'object' ? e.error : e;
  const code = String(inner?.code ?? e?.error ?? '');
  if (/auth_canceled|auth_window_closed/.test(code)) return new ServiceError('The sign-in was cancelled.');
  if (code === 'popup_blocked') return new ServiceError('Your browser blocked the sign-in window. Allow pop-ups for this page, then try again.');
  if (code === 'insufficient_funds') return new ServiceError("You've used up this month's free AI on Puter. Choose another AI in the AI settings, or wait until next month.");
  if (/network|timeout/.test(code)) return unreachable(service);
  return explain(service, Number(inner?.status) || (/token|unauthorized/.test(code) ? 401 : 400), errorDetail(JSON.stringify(inner ?? '')));
}

/** Opens Puter's sign-in window, unless the user is signed in already. */
export async function signInToPuter() {
  const puter = await load();
  if (puter.auth.isSignedIn()) return;
  await puter.auth.signIn().catch((e) => { throw readable(e); });
}

export async function signOutOfPuter() {
  (await load()).auth.signOut();
}

/** Puter offers hundreds of models, many of them twice. These are the ones straight from their makers. */
const MAKERS = ['claude', 'openai-completion', 'openai-responses', 'gemini', 'xai', 'mistral', 'deepseek', 'zai', 'moonshotai', 'minimax'];

export async function listPuterModels(): Promise<Model[]> {
  const all: any[] = await (await load()).ai.listModels().catch((e) => { throw readable(e); });
  const seen = new Set<string>();
  return all
    .filter((m) => MAKERS.includes(m.provider) && m.tool_call !== false && (m.modalities?.output ?? ['text']).join() === 'text')
    .sort((a, b) => String(b.release_date ?? '').localeCompare(String(a.release_date ?? '')))
    .filter((m) => !seen.has(m.id) && seen.add(m.id))
    .map((m) => ({ id: m.id, name: m.name ?? m.id }));
}

/** Speaks the usual format on the outside, with Puter's own pieces turned into it. */
export class PuterSession extends ChatSession {
  protected override async *events({ model, messages, tools }: any, signal: AbortSignal): AsyncGenerator<any> {
    const puter = await load();
    let count = 0;
    let parts: AsyncIterator<any> | undefined;
    // Puter's code can't be told to stop, so this stops listening to it instead.
    const stopped = new Promise<never>((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
    stopped.catch(() => {});
    try {
      signal.throwIfAborted();
      // Puter forgets the tool calls of messages that also have text, unless both are written as pieces.
      const pieces = messages.map((m: any) => {
        if (!m.content || !m.tool_calls) return m;
        const { tool_calls, content, ...rest } = m;
        const calls = tool_calls.map((c: any) => ({ type: 'tool_use', id: c.id, name: c.function.name, input: c.function.arguments, ...(c.extra_content && { extra_content: c.extra_content }) }));
        return { ...rest, content: [{ type: 'text', text: content }, ...calls] };
      });
      const answer = puter.ai.chat(pieces, { model, tools, stream: true } as object) as unknown as Promise<AsyncIterable<any>>;
      answer.catch(() => {});
      parts = (await Promise.race([answer, stopped]))[Symbol.asyncIterator]();
      for (;;) {
        const { done, value: p } = await Promise.race([parts.next(), stopped]);
        if (done) break;
        const delta = p.type === 'text' ? { content: p.text }
          : p.type === 'reasoning_detail' ? { reasoning_details: [p.detail] }
            : p.type === 'tool_use' ? {
              tool_calls: [{ index: count++, id: p.id, type: 'function', extra_content: p.extra_content, function: { name: p.name, arguments: typeof p.input === 'string' ? p.input : JSON.stringify(p.input ?? {}) } }],
            } : null;
        if (p.type === 'error') throw p;
        if (delta || p.finish_reason) yield { choices: [{ delta: delta ?? {}, finish_reason: p.finish_reason }] };
      }
    } catch (e) {
      signal.throwIfAborted();
      throw readable(e);
    } finally {
      parts?.return?.()?.catch(() => {});
    }
  }
}
