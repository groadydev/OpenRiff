import { inApp } from '../audio/backend';
import type { Session } from './session';

export type ServiceId = 'openrouter' | 'claude' | 'openai' | 'gemini' | 'grok' | 'mistral' | 'deepseek' | 'groq' | 'cohere' | 'puter' | 'ollama' | 'lmstudio' | 'custom'
  | 'claude-app' | 'codex' | 'antigravity' | 'gemini-cli' | 'cursor' | 'copilot' | 'opencode' | 'goose' | 'grok-build';

export interface Service {
  id: ServiceId;
  name: string;
  /** How to talk to it. Most services understand the `chat` format. */
  format: 'claude' | 'responses' | 'chat' | 'puter' | AppFormat;
  /** Empty for AI apps, and for a service whose address the user gives. */
  url: string;
  /** Where to get a key. Without it, the service needs none. */
  keys?: string;
  /** Runs on the user's own computer. */
  local?: boolean;
  hint?: string;
  /** Can be used without paying. */
  free?: boolean;
  /** For AI apps: where to get it, and how to sign in. */
  site?: string;
  signIn?: string;
  /** For AI apps that open their own sign-in page when asked: what that's called. */
  signInMethod?: string;
}

/** How to talk to AI apps on this computer. Most understand the Agent Client Protocol. */
type AppFormat = 'claude-app' | 'codex-app' | 'acp';

export const SERVICES: Service[] = [
  { id: 'openrouter', name: 'OpenRouter', format: 'chat', url: 'https://openrouter.ai/api/v1', keys: 'https://openrouter.ai/settings/keys' },
  { id: 'claude', name: 'Claude', format: 'claude', url: 'https://api.anthropic.com', keys: 'https://platform.claude.com/settings/keys' },
  { id: 'openai', name: 'OpenAI', format: 'responses', url: 'https://api.openai.com/v1', keys: 'https://platform.openai.com/api-keys' },
  {
    id: 'gemini', name: 'Gemini', format: 'chat', url: 'https://generativelanguage.googleapis.com/v1beta/openai', keys: 'https://aistudio.google.com/apikey', free: true,
    hint: 'Free with a Google account, up to a daily limit. On the free plan, Google may use what you send to improve its products.',
  },
  {
    id: 'cohere', name: 'Cohere', format: 'chat', url: 'https://api.cohere.ai/compatibility/v1', keys: 'https://dashboard.cohere.com/api-keys', free: true,
    hint: 'A trial key is free and gives you 1,000 requests a month. A whole song takes many of them. Trial keys are for trying things out, not for business.',
  },
  { id: 'grok', name: 'Grok', format: 'chat', url: 'https://api.x.ai/v1', keys: 'https://console.x.ai' },
  { id: 'mistral', name: 'Mistral', format: 'chat', url: 'https://api.mistral.ai/v1', keys: 'https://console.mistral.ai/api-keys' },
  { id: 'deepseek', name: 'DeepSeek', format: 'chat', url: 'https://api.deepseek.com', keys: 'https://platform.deepseek.com/api_keys' },
  {
    id: 'groq', name: 'Groq', format: 'chat', url: 'https://api.groq.com/openai/v1', keys: 'https://console.groq.com/keys',
    hint: "Groq's free plan is too small for OpenRiff, so this needs a paid one.",
  },
  {
    id: 'ollama', name: 'Ollama', format: 'chat', free: true, url: 'http://localhost:11434/v1', local: true,
    hint: 'Choose a model that can use tools, and set the context length in Ollama to at least 32k. Otherwise it forgets what it can do.',
  },
  {
    id: 'lmstudio', name: 'LM Studio', format: 'chat', free: true, url: 'http://localhost:1234/v1', local: true,
    hint: 'Load a model that can use tools with a context length of at least 32k, then start the server under Developer.',
  },
  { id: 'custom', name: 'Another service', format: 'chat', url: '', hint: 'Works with any service that has an OpenAI-compatible address, usually ending in /v1.' },
];

const inTerminal = (command: string) => `Open a terminal, run "${command}" and sign in there.`;

/** AI apps that can be used through the desktop app. `agents.rs` knows how to start them. */
export const APPS: Service[] = [
  { id: 'claude-app', name: 'Claude Code', format: 'claude-app', url: '', site: 'https://claude.com/claude-code', signIn: inTerminal('claude') },
  { id: 'codex', name: 'Codex', format: 'codex-app', url: '', site: 'https://openai.com/codex', signIn: 'Open Codex and sign in with your ChatGPT account.' },
  { id: 'antigravity', name: 'Antigravity', format: 'acp', url: '', site: 'https://antigravity.google', signIn: 'Choose "Sign in with Google" in the AI settings.', signInMethod: 'oauth-personal' },
  { id: 'gemini-cli', name: 'Gemini CLI', format: 'acp', url: '', site: 'https://geminicli.com', signIn: inTerminal('gemini') },
  { id: 'cursor', name: 'Cursor', format: 'acp', url: '', site: 'https://cursor.com/cli', signIn: inTerminal('cursor-agent login') },
  { id: 'copilot', name: 'GitHub Copilot', format: 'acp', url: '', site: 'https://github.com/features/copilot/cli', signIn: inTerminal('copilot') },
  { id: 'opencode', name: 'OpenCode', format: 'acp', url: '', site: 'https://opencode.ai', signIn: inTerminal('opencode auth login') },
  { id: 'goose', name: 'Goose', format: 'acp', url: '', site: 'https://block.github.io/goose', signIn: inTerminal('goose configure') },
  { id: 'grok-build', name: 'Grok Build', format: 'acp', url: '', site: 'https://x.ai/cli', signIn: inTerminal('grok') },
];

/** Signs in without a key, but only from websites. */
const PUTER: Service = { id: 'puter', name: 'Puter', format: 'puter', url: 'https://api.puter.com', free: true };

export const isApp = (id: ServiceId) => APPS.some((a) => a.id === id);

export const serviceInfo = (id: ServiceId) => [...SERVICES, PUTER, ...APPS].find((s) => s.id === id)!;

export interface Model {
  id: string;
  name: string;
  free?: boolean;
  /** The best one to start with, for this user. */
  start?: boolean;
  /** Can listen to sound. */
  hears?: boolean;
  /** What a Claude model supports. */
  traits?: { fallbacks: boolean; updates: boolean; maxTokens: number };
}

export interface Connection {
  service: ServiceId;
  key: string;
  url: string;
  model: Model;
}

/** An error whose message is meant for the user. */
export class ServiceError extends Error {}

/** Good models to start with, best first. */
const GOOD_MODELS: Partial<Record<ServiceId, string[]>> = {
  openrouter: ['anthropic/claude-opus-5.6'],
  claude: ['claude-opus-5-6'],
  gemini: ['gemini-4-hydrogen', 'gemini-3.8-flash', 'gemini-3.5-flash-lite'],
  cohere: ['command-a-plus-05-2026'],
  // Good for its price, since the free amount is measured in money.
  puter: ['claude-haiku-5-5', 'gpt-6-luna'],
};

/** What to start with: a good known model, or else the first (newest) in the list. */
export const preferredModel = (service: ServiceId, models: Model[]): Model | undefined =>
  models.find((m) => m.start) ?? GOOD_MODELS[service]?.map((id) => models.find((m) => m.id === id)).find((m) => m) ?? models[0];

/** Turns a failed answer from a service into something the user can act on. */
export function explain(service: Service, status: number, detail: string): ServiceError {
  const { name } = service;
  const said = detail ? ` It said: ${detail.replace(/\s+/g, ' ').slice(0, 300)}` : '';
  // Not everyone uses the right status for this.
  if (status === 401 || (status < 500 && /\bapi key\b/i.test(detail))) return new ServiceError(`${name} didn't accept the key. Connect again with a working one.`);
  if (status === 402) return new ServiceError(`Your ${name} account is out of credit. Add some, or choose a free model.`);
  if (status === 403) return new ServiceError(`${name} didn't allow this.${said}`);
  if (status === 404) return new ServiceError(`${name} doesn't have that model or address.${said}`);
  if (status === 413) return new ServiceError('The conversation has become too long. Start a new chat.');
  if (status === 429) return new ServiceError(`${name} is limiting how much you can use right now. Wait a moment, or check your plan.${said}`);
  if (status >= 500) return new ServiceError(`${name} is having problems. Try again in a moment.`);
  return new ServiceError(`${name} couldn't answer.${said || ` Error ${status}.`}`);
}

export function unreachable(service: Service): ServiceError {
  return new ServiceError(service.local
    ? `Couldn't reach ${service.name}. Check that it's running${inApp ? '' : ' and that its server allows requests from websites (CORS)'}.`
    : `Couldn't reach ${service.name}. Check your connection.`);
}

/** The message inside a failed answer, whatever shape it has. */
export function errorDetail(text: string): string {
  try {
    const body = JSON.parse(text);
    const e = Array.isArray(body) ? body[0]?.error : body.error;
    return String(e?.metadata?.raw ?? e?.message ?? (typeof e === 'string' ? e : body.message ?? body.detail ?? ''));
  } catch {
    return text.startsWith('<') ? '' : text;
  }
}

/** Lists the models that can be used here, newest first. This also checks that the key works.
 *  With `signIn`, an AI app may ask the user to sign in first, until that is aborted. */
export async function listModels(service: Service, url: string, key: string, signIn?: AbortSignal): Promise<Model[]> {
  if (isApp(service.id)) return (await import('./agents')).listAppModels(service, signIn);
  if (service.format === 'claude') return (await import('./claude')).listClaudeModels(service, url, key);
  if (service.format === 'puter') return (await import('./puter')).listPuterModels();
  return (await import('./compatible')).listCompatibleModels(service, url, key);
}

export async function openSession(c: Connection, system: string): Promise<Session> {
  const service = serviceInfo(c.service);
  if (isApp(service.id)) return (await import('./agents')).openAppSession(service, c.model, system);
  if (service.format === 'claude') return new (await import('./claude')).ClaudeSession(service, c, system);
  if (service.format === 'puter') return new (await import('./puter')).PuterSession(service, c, system);
  const { ChatSession, ResponsesSession } = await import('./compatible');
  return new (service.format === 'responses' ? ResponsesSession : ChatSession)(service, c, system);
}
