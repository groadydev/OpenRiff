import { inApp } from '../audio/backend';

type FromRust = ArrayBuffer | { status: number; type: string } | { done: true } | { error: string };

let requests = 0;

/**
 * Works like `fetch`, but goes through the app instead of its web view. Local AIs
 * and some services turn down requests that come from a web page they don't know.
 */
async function appFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const { invoke, Channel } = await import('@tauri-apps/api/core');
  const { signal } = init;
  signal?.throwIfAborted();
  const id = ++requests;
  return new Promise((resolve, reject) => {
    let body!: ReadableStreamDefaultController<Uint8Array>;
    let open = true;
    const stream = new ReadableStream<Uint8Array>({
      start: (c) => { body = c; },
      cancel: () => { open = false; stop(); },
    });
    const stop = () => void invoke('http_cancel', { id });
    const fail = (e: unknown) => {
      if (open) body.error(e);
      open = false;
      reject(e);
    };
    signal?.addEventListener('abort', () => { stop(); fail(signal.reason); }, { once: true });
    const channel = new Channel<FromRust>((message) => {
      if (!open) return;
      if (message instanceof ArrayBuffer) body.enqueue(new Uint8Array(message));
      else if ('error' in message) fail(new TypeError(message.error));
      else if ('done' in message) { open = false; body.close(); }
      else resolve(new Response(stream, { status: message.status, headers: { 'content-type': message.type } }));
    });
    const headers = [...new Headers(init.headers)];
    invoke('http_request', { id, url: String(input instanceof Request ? input.url : input), method: init.method ?? 'GET', headers, body: init.body == null ? null : String(init.body), channel }).catch((e) => fail(new TypeError(String(e))));
  });
}

export const request: typeof fetch = inApp ? appFetch : (input, init) => fetch(input, init);

/** Reads the events of a streamed answer as they arrive. */
export async function* readEvents(response: Response): AsyncGenerator<any> {
  const reader = response.body!.pipeThrough(new TextDecoderStream() as unknown as ReadableWritablePair<string, Uint8Array>).getReader();
  let rest = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      rest += value ?? '';
      const lines = rest.split(/\r?\n/);
      rest = done ? '' : lines.pop()!;
      for (const line of lines) {
        const data = line.startsWith('data:') ? line.slice(5).trim() : '';
        if (data && data !== '[DONE]') yield JSON.parse(data);
      }
      if (done) return;
    }
  } finally {
    void reader.cancel().catch(() => {});
  }
}
