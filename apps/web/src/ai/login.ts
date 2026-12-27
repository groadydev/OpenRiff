import { inApp } from '../audio/backend';
import { studio } from '../studio';
import { request } from './net';
import { errorDetail, explain, serviceInfo, ServiceError, unreachable } from './services';

const PENDING = 'openriff.login';

const base64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const secret = () => base64url(crypto.getRandomValues(new Uint8Array(32)));

async function loginUrl(callback: string, verifier: string, state: string) {
  const challenge = base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  return `https://openrouter.ai/auth?${new URLSearchParams({ callback_url: callback, code_challenge: challenge, code_challenge_method: 'S256', state, key_label: 'OpenRiff' })}`;
}

/** Trades what the sign-in page sent back for a key. */
async function finish(answer: URLSearchParams, verifier: string, state: string): Promise<string> {
  const code = answer.get('code');
  if (!code) throw new ServiceError('The sign-in was cancelled.');
  // Someone else's link could otherwise connect their account here.
  if (answer.get('state') !== state) throw new ServiceError("The sign-in didn't match this window. Try again.");
  const service = serviceInfo('openrouter');
  const response = await request(`${service.url}/auth/keys`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, code_verifier: verifier, code_challenge_method: 'S256' }),
  }).catch(() => { throw unreachable(service); });
  const text = await response.text();
  if (!response.ok) throw explain(service, response.status, errorDetail(text));
  return JSON.parse(text).key;
}

/**
 * Signs in to OpenRouter and returns a key. In a browser the page goes there instead, and
 * `returnFromLogin` picks up when it comes back.
 */
export async function login(): Promise<string | null> {
  const verifier = secret();
  const state = secret();
  if (inApp) {
    const { invoke } = await import('@tauri-apps/api/core');
    const port = await invoke<number>('login_open');
    await openLink(await loginUrl(`http://localhost:${port}/callback`, verifier, state));
    return finish(new URLSearchParams(await invoke<string>('login_wait')), verifier, state);
  }
  await studio.save();
  if (studio.state.unsaved) throw new ServiceError("Your song couldn't be saved, so signing in now would lose changes.");
  sessionStorage.setItem(PENDING, JSON.stringify({ verifier, state }));
  location.assign(await loginUrl(location.origin + location.pathname, verifier, state));
  return null;
}

/** Whether the page was just opened by the sign-in page. */
export async function returnFromLogin(): Promise<string | null> {
  const pending = sessionStorage.getItem(PENDING);
  if (!pending) return null;
  sessionStorage.removeItem(PENDING);
  const answer = new URLSearchParams(location.search);
  if (!answer.has('code') && !answer.has('error')) return null;
  // Keep the code out of the address and history.
  history.replaceState(null, '', location.pathname);
  const { verifier, state } = JSON.parse(pending);
  return finish(answer, verifier, state);
}

/** Opens a web page outside the app. */
export async function openLink(url: string) {
  if (!inApp) {
    window.open(url, '_blank', 'noopener');
    return;
  }
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('open_link', { url });
}
