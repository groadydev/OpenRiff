import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MidiRegion } from '../model/types';
import type { ServiceId } from './services';

vi.hoisted(() => {
  const memory = new Map<string, string>();
  const storage = { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v), removeItem: (k: string) => void memory.delete(k) };
  for (const [name, value] of Object.entries({ window: globalThis, localStorage: storage, sessionStorage: storage })) Object.defineProperty(globalThis, name, { value, configurable: true });
});

/** Stands in for the desktop app: `desktop.app` answers each line that an AI app is sent. */
const desktop = vi.hoisted(() => ({
  app: null as null | ((message: any, does: { say: (m: object) => void; use: (name: string, input: object) => Promise<any>; end: (why: string) => void }) => void),
  sent: [] as any[], closed: 0, opened: [] as any[],
}));
vi.mock('@tauri-apps/api/core', () => {
  class Channel { constructor(public hear: (event: any) => void) {} }
  let channel: Channel;
  const answers = new Map<number, (line: string) => void>();
  const does = {
    say: (m: object) => channel.hear({ line: JSON.stringify(m) }),
    use: (name: string, input: object) => new Promise<any>((resolve) => {
      const id = answers.size + 1;
      answers.set(id, (line) => resolve(JSON.parse(line).result));
      channel.hear({ ask: { app: 0, id, line: JSON.stringify({ jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: input } }) } });
    }),
    end: (why: string) => channel.hear({ end: why }),
  };
  const invoke = async (command: string, args: any) => {
    if (command === 'agent_open') {
      channel = args.channel;
      desktop.opened.push(args);
      return { folder: '/empty', command: 'openriff', args: ['--mcp', 'file'] };
    }
    if (command === 'agent_say') {
      const message = JSON.parse(args.line);
      desktop.sent.push(message);
      queueMicrotask(() => desktop.app!(message, does));
    } else if (command === 'agent_answer') answers.get(args.question)!(args.line);
    else if (command === 'agent_close') desktop.closed++;
  };
  return { invoke, Channel };
});

/** Stands in for Puter's own code. */
const puter = vi.hoisted(() => ({ signedIn: false, refuse: null as any, asked: [] as any[], turns: [] as any[][] }));
vi.mock('@heyputer/puter.js', () => ({
  puter: {
    auth: {
      isSignedIn: () => puter.signedIn,
      signIn: async () => { if (puter.refuse) throw puter.refuse; puter.signedIn = true; },
      signOut: () => { puter.signedIn = false; },
    },
    ai: {
      listModels: async () => [
        { id: 'claude-opus-5-6', name: 'Opus', provider: 'claude', release_date: '2026-11-01' }, { id: 'claude-haiku-5-5', name: 'Haiku', provider: 'claude', release_date: '2026-09-01' },
        { id: 'x:claude-opus-5-6', provider: 'openrouter' }, { id: 'no-tools', provider: 'gemini', tool_call: false },
      ],
      chat: async (messages: any[], options: any) => {
        puter.asked.push({ messages: structuredClone(messages), model: options.model });
        const turn = puter.turns.shift()!;
        return (async function* () { for (const part of turn) yield await part; })();
      },
    },
  },
}));

const { studio } = await import('../studio');
const { ACTIONS, perform, readPitch } = await import('./actions');
const { check } = await import('./schema');
const { McpServer } = await import('./mcp');
const { assistant } = await import('./assistant');
const { serviceInfo, listModels, preferredModel } = await import('./services');
const { toEcho } = await import('./claude');
const { isOurs } = await import('./agents');
const { mentionedGenres } = await import('./genres');

const song = () => studio.state.project;
const did = async (name: string, input: unknown = {}) => {
  const outcome = await perform(name, input);
  if (outcome.failed) throw new Error(outcome.text);
  return outcome.text;
};
const failed = async (name: string, input: unknown = {}) => {
  const outcome = await perform(name, input);
  expect(outcome.failed).toBe(true);
  return outcome.text;
};

beforeAll(() => {
  vi.spyOn(studio, 'save').mockResolvedValue(undefined as never);
  studio.set({ ready: true });
});
beforeEach(async () => { await studio.newProject(); });
afterEach(() => { vi.unstubAllGlobals(); assistant.newChat(); });

describe('actions', () => {
  it('builds a song that undoes step by step', async () => {
    await did('set_song', { bpm: '92', key: 'A min' });
    await did('add_track', { type: 'instrument', name: 'Keys', instrument: 'electric-piano', volume_db: -6 });
    await did('write_notes', { track: 'Keys', start_bar: 1, bars: 2, repeat: 4, notes: [{ start: 0, length: 4, pitches: ['A3', 'C4', 'E4'] }, { start: 4, length: 4, pitches: ['F3', 'A3', 'C4'], velocity: 70 }] });
    await did('add_track', { type: 'drums', name: 'Beat', instrument: 'lofi-kit' });
    await did('write_beat', { track: 'Beat', start_bar: 1, bars: 2, repeat: 4, rows: [{ drum: 'Kick', steps: 'x... .... x... ....' }, { drum: 'Closed hat', steps: 'x.o.' }] });
    const [keys, beat] = song().tracks;
    expect(song().bpm).toBe(92);
    expect(keys.volume).toBeCloseTo(0.501, 2);
    const chords = keys.regions[0] as MidiRegion;
    expect([chords.length, chords.clipLength, chords.notes.length]).toEqual([32, 8, 6]);
    expect(chords.notes[0]).toMatchObject({ pitch: 57, start: 0, duration: 4 });
    // Two kicks in each bar, and a hat on every eighth.
    expect((beat.regions[0] as MidiRegion).notes).toHaveLength(4 + 16);
    expect(await did('get_notes', { region: chords.id.slice(0, 8) })).toContain('[0,4,"A3",90]');
    for (let i = 0; i < 5; i++) await did('undo');
    expect(song().tracks).toHaveLength(0);
    expect(song().bpm).toBe(120);
  });

  it('edits regions and notes', async () => {
    await did('add_track', { type: 'instrument', name: 'Lead', instrument: 'saw-lead' });
    await did('write_notes', { track: 'Lead', start_bar: 1, bars: 1, notes: [{ start: 0.1, length: 1, pitches: ['C4'] }, { start: 2, length: 1, pitches: ['G4'] }] });
    const id = () => song().tracks[0].regions[0].id;
    await did('edit_notes', { region: id(), transpose: 2, quantize: 0.5, remove: [{ from: 2, to: 3 }], add: [{ start: 3, length: 1, pitches: ['Bb4'] }] });
    expect((song().tracks[0].regions[0] as MidiRegion).notes.map((n) => [n.pitch, n.start])).toEqual([[62, 0], [70, 3]]);
    await did('update_region', { region: id(), start_bar: 3, repeat_until_bar: 7 });
    await did('slice_region', { region: id(), bar: 5 });
    expect(song().tracks[0].regions.map((r) => [r.start, r.length])).toEqual([[8, 8], [16, 8]]);
    await did('copy_regions', { regions: song().tracks[0].regions.map((r) => r.id), to_bar: 9, times: 2 });
    expect(song().tracks[0].regions.map((r) => r.start)).toEqual([8, 16, 32, 40, 48, 56]);
    await did('delete_regions', { regions: song().tracks[0].regions.slice(2).map((r) => r.id) });
    expect(song().tracks[0].regions).toHaveLength(2);
    expect(await failed('get_notes', { region: 'deadbeef' })).toContain('no region');
  });

  it('shapes sounds and saves presets', async () => {
    await did('add_track', { type: 'drums', name: 'Drums', instrument: 'studio-kit' });
    await did('set_effects', { track: 'Drums', effects: [{ type: 'reverb', settings: { mix: 0.3 } }, { type: 'eq', on: false }] });
    expect(song().tracks[0].effects).toMatchObject([{ type: 'reverb', on: true, params: { mix: 0.3 } }, { type: 'eq', on: false }]);
    expect(await failed('set_effects', { track: 'Drums', effects: [{ type: 'reverb', settings: { mix: 3 } }] })).toContain('mix must be from 0 to 1');
    expect(await failed('set_effects', { track: 'Drums', effects: [{ type: 'reverb', settings: { wetness: 1 } }] })).toContain('no setting "wetness"');
    await did('save_preset', { name: 'Big room', track: 'Drums' });
    await did('add_track', { type: 'audio', name: 'Vocals', preset: 'big room' });
    expect(song().tracks[1].effects?.[0].params.mix).toBe(0.3);
    await did('delete_preset', { name: 'Big room' });
    expect(studio.settings.presets).toHaveLength(0);
    await did('update_track', { track: 'Vocals', position: 1, pan: -0.5, name: 'Voice' });
    expect(song().tracks.map((t) => t.name)).toEqual(['Voice', 'Drums']);
  });

  it('explains mistakes instead of making a mess', async () => {
    await did('add_track', { type: 'instrument', name: 'Keys', instrument: 'piano' });
    const before = song();
    expect(await failed('write_notes', { track: 'Keys', start_bar: 1, bars: 1, notes: [{ start: 4, length: 1, pitches: ['C4'] }] })).toContain('end at beat 4');
    expect(await failed('write_notes', { track: 'Keys', start_bar: 1, bars: 1, notes: [{ start: 0, length: 1, pitches: ['H4'] }] })).toContain("isn't a pitch");
    expect(await failed('write_notes', { track: 'Keys', bars: 1, notes: [] })).toContain('"start_bar" is missing');
    expect(await failed('write_beat', { track: 'Keys', start_bar: 1, bars: 1, rows: [] })).toContain('drums track');
    expect(await failed('update_track', { track: 'Bass', pan: 0 })).toContain('(Keys)');
    expect(await failed('update_track', { track: 'Keys', pan: 5 })).toContain('from -1 to 1');
    expect(await failed('fly', {})).toContain('no action');
    expect(song()).toBe(before);
  });

  it('reads pitches and checks input', () => {
    expect(['C4', 'f#3', 'Bb2', 'C-1', '64'].map(readPitch)).toEqual([60, 54, 46, 0, 64]);
    expect(() => readPitch('C99')).toThrow();
    expect(check({ type: 'object', properties: { a: { type: 'integer' } } }, { a: '3' })).toEqual({ a: 3 });
    expect(() => check({ type: 'object', properties: {} }, JSON.parse('{"__proto__":1}'))).toThrow();
  });
});

describe('AI apps', () => {
  const server = new McpServer((_, name, input) => perform(name, input));
  const ask = async (message: object) => JSON.parse((await server.handle(JSON.stringify({ jsonrpc: '2.0', id: 1, ...message })))!);
  const meta = (version: string) => ({ _meta: { 'io.modelcontextprotocol/protocolVersion': version } });

  it('greets apps from before and after 2026', async () => {
    expect((await ask({ method: 'initialize', params: { protocolVersion: '2025-06-18', clientInfo: { name: 'x' } } })).result.protocolVersion).toBe('2025-06-18');
    expect((await ask({ method: 'initialize', params: { protocolVersion: '1999-01-01' } })).result.protocolVersion).toBe('2025-11-25');
    expect(await server.handle('{"jsonrpc":"2.0","method":"notifications/initialized"}')).toBeNull();
    expect((await ask({ method: 'server/discover', params: meta('2026-07-28') })).result).toMatchObject({ resultType: 'complete', supportedVersions: ['2026-07-28'], capabilities: { tools: {} } });
    expect((await ask({ method: 'tools/list', params: meta('2030-01-01') })).error).toMatchObject({ code: -32022, data: { requested: '2030-01-01' } });
    expect((await ask({ method: 'nope' })).error.code).toBe(-32601);
    expect(JSON.parse((await server.handle('{'))!).error.code).toBe(-32700);
  });

  it('lists and runs actions', async () => {
    const { tools } = (await ask({ method: 'tools/list' })).result;
    expect(tools).toHaveLength(ACTIONS.length);
    expect(tools[0].annotations.readOnlyHint).toBe(true);
    expect((await ask({ method: 'tools/call', params: { name: 'set_song', arguments: { bpm: 77 } } })).result.isError).toBe(false);
    expect(song().bpm).toBe(77);
    expect((await ask({ method: 'tools/call', params: { name: 'set_song', arguments: { bpm: 7 } } })).result.isError).toBe(true);
  });
});

// --- Conversations with pretend services ------------------------------------------

const stream = (events: object[], named = false) => new Response(
  events.map((e: any) => `${named ? `event: ${e.type}\n` : ''}data: ${JSON.stringify(e)}\n\n`).join(''), { headers: { 'content-type': 'text/event-stream' } });

/** Answers each request in turn, and keeps what was sent. */
function pretend(...answers: (() => Response)[]) {
  const sent: any[] = [];
  vi.stubGlobal('fetch', async (_: unknown, init?: RequestInit) => {
    sent.push(init?.body ? JSON.parse(String(init.body)) : null);
    return (answers.shift() ?? (() => new Response('{}', { status: 500 })))();
  });
  return sent;
}
const use = (service: ServiceId, id: string) => {
  const connection = { service, key: 'k', url: serviceInfo(service).url, model: { id, name: id, traits: { fallbacks: true, updates: true, maxTokens: 64000 } } };
  assistant.state = { ...assistant.state, connection };
};
const last = () => assistant.state.entries.at(-1)!;
const shown = () => last().parts.map((p) => p.text);

/** One turn that changes the tempo and adds a track, then answers. */
const claudeTurn = (content: object[], reason: string) => () => stream([
  { type: 'message_start', message: { id: 'm', type: 'message', role: 'assistant', model: 'claude-opus-5-6', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } },
  ...content.flatMap((b: any, index) => {
    const { input, text, thinking } = b;
    const start = b.type === 'tool_use' ? { ...b, input: {} } : b.type === 'text' ? { ...b, text: '' } : b.type === 'thinking' ? { ...b, thinking: '', signature: '' } : b;
    const delta = b.type === 'tool_use' ? [{ type: 'input_json_delta', partial_json: JSON.stringify(input) }] : b.type === 'text' ? [{ type: 'text_delta', text }]
      : b.type === 'thinking' ? [{ type: 'thinking_delta', thinking }, { type: 'signature_delta', signature: 'sig' }] : [];
    return [{ type: 'content_block_start', index, content_block: start }, ...delta.map((d) => ({ type: 'content_block_delta', index, delta: d })), { type: 'content_block_stop', index }];
  }),
  { type: 'message_delta', delta: { stop_reason: reason, stop_sequence: null }, usage: { output_tokens: 5 } }, { type: 'message_stop' },
], true);

describe('conversations', () => {
  it('works with Claude, and undoes a whole turn at once', async () => {
    use('claude', 'claude-opus-5-6');
    const sent = pretend(
      claudeTurn([{ type: 'thinking', thinking: 'Setting the tempo.' }, { type: 'tool_use', id: 't1', name: 'set_song', input: { bpm: 90 } }, { type: 'tool_use', id: 't2', name: 'add_track', input: { type: 'spoon', name: 'x' } }], 'tool_use'),
      claudeTurn([{ type: 'tool_use', id: 't3', name: 'add_track', input: { type: 'drums', name: 'Beat', instrument: 'studio-kit' } }], 'tool_use'),
      claudeTurn([{ type: 'text', text: 'Done!' }], 'end_turn'),
      claudeTurn([{ type: 'text', text: 'Hi again' }], 'end_turn'),
    );
    await assistant.send('Make a beat');
    expect(shown()).toEqual(['Set the tempo to 90', "Tried add track, but it didn't work", 'Added Beat', 'Done!']);
    expect(last().problem).toBeUndefined();
    expect(last().after).toBe(song());
    expect(sent[0]).toMatchObject({ model: 'claude-opus-5-6', fallbacks: 'default', thinking: { type: 'adaptive', display: 'updates' } });
    expect(sent[0].messages[0].content[0].text).toMatch(/^<song>\n\{.*"bpm":120.*Make a beat$/s);
    // The AI's words go back untouched, followed by both results in one message.
    expect(sent[1].messages[1].content[0]).toMatchObject({ type: 'thinking', thinking: 'Setting the tempo.', signature: 'sig' });
    expect(sent[1].messages[2].content).toMatchObject([{ tool_use_id: 't1', is_error: false }, { tool_use_id: 't2', is_error: true }]);
    expect(song().tracks).toHaveLength(1);
    studio.undo();
    expect([song().tracks.length, song().bpm]).toEqual([0, 120]);
    studio.redo();
    await assistant.send('Hello');
    // Nothing earlier in the conversation has changed.
    expect(sent[3].messages.slice(0, 5)).toEqual(sent[2].messages);
    expect(sent[3].messages.at(-1).content[0].text).toBe('Hello');
  });

  it('leaves out what a replaced Claude model had started', () => {
    const blocks = [{ type: 'thinking' }, { type: 'text' }, { type: 'tool_use' }, { type: 'fallback' }, { type: 'thinking' }, { type: 'tool_use' }] as any[];
    expect(toEcho(blocks).map((b) => b.type)).toEqual(['text', 'fallback', 'thinking', 'tool_use']);
    expect(toEcho(blocks.slice(0, 3))).toHaveLength(3);
  });

  it('works with the common format', async () => {
    use('openrouter', 'some/model');
    const delta = (d: object, finish_reason: string | null = null) => ({ choices: [{ delta: d, finish_reason }] });
    const sent = pretend(
      () => stream([
        delta({ reasoning_details: [{ type: 'reasoning.text', text: 'Hm', index: 0 }] }), delta({ content: 'Sure. ' }),
        delta({ tool_calls: [{ index: 0, id: 'a', type: 'function', extra_content: { sig: 1 }, function: { name: 'set_song', arguments: '{"bp' } }] }),
        delta({ tool_calls: [{ index: 0, function: { arguments: 'm":100}' } }] }),
        delta({ tool_calls: [{ index: 1, id: 'b', type: 'function', function: { name: 'get_song', arguments: '{oops' } }] }), delta({}, 'tool_calls'),
      ]),
      () => stream([delta({ content: 'Now 100.' }), delta({}, 'stop')]),
    );
    await assistant.send('Faster');
    expect(shown()).toEqual(['Sure. ', 'Set the tempo to 100', 'Had to start over', 'Now 100.']);
    const [, , answer, one, two] = sent[1].messages;
    expect(answer).toMatchObject({ role: 'assistant', content: 'Sure. ', reasoning_details: [{ text: 'Hm' }], tool_calls: [{ id: 'a', extra_content: { sig: 1 }, function: { arguments: '{"bpm":100}' } }, { id: 'b', function: { arguments: '{}' } }] });
    expect([one.tool_call_id, two.tool_call_id]).toEqual(['a', 'b']);
  });

  it('works with a free Puter account', async () => {
    puter.refuse = { error: 'auth_window_closed', msg: 'x' };
    await assistant.signInWithPuter();
    expect(assistant.state).toMatchObject({ problem: 'The sign-in was cancelled.', connecting: null });
    puter.refuse = null;
    await assistant.signInWithPuter();
    expect(assistant.state).toMatchObject({ problem: '', connection: { service: 'puter', model: { id: 'claude-haiku-5-5' } }, models: [{ id: 'claude-opus-5-6' }, { id: 'claude-haiku-5-5' }] });
    puter.turns = [
      [{ type: 'reasoning', reasoning: 'Hm' }, { type: 'reasoning_detail', detail: { type: 'thinking' } }, { type: 'text', text: 'Sure. ' },
        { type: 'tool_use', id: 'a', name: 'set_song', input: { bpm: 100 } }, { type: 'tool_use', id: 'b', name: 'set_song', input: { key: 'A min' } }, { type: 'usage', finish_reason: 'tool_calls' }],
      [{ type: 'text', text: 'Done.' }, { type: 'usage', finish_reason: 'stop' }],
      [{ type: 'error', code: 'insufficient_funds', status: 402, message: 'x' }],
    ];
    await assistant.send('Faster');
    expect(shown()).toEqual(['Sure. ', 'Set the tempo to 100', 'Set the key to A min', 'Done.']);
    const [, , answer, one, two] = puter.asked[1].messages;
    expect(answer).toEqual({ role: 'assistant', reasoning_details: [{ type: 'thinking' }], content: [
      { type: 'text', text: 'Sure. ' }, { type: 'tool_use', id: 'a', name: 'set_song', input: '{"bpm":100}' }, { type: 'tool_use', id: 'b', name: 'set_song', input: '{"key":"A min"}' },
    ] });
    expect([one.tool_call_id, two.tool_call_id]).toEqual(['a', 'b']);
    await assistant.send('More');
    expect(last().problem).toContain("used up this month's free AI");
    puter.turns = [[{ type: 'text', text: 'Well' }, new Promise(() => {})]];
    const slow = assistant.send('Again');
    await vi.waitFor(() => expect(shown()).toEqual(['Well']));
    assistant.stop();
    await slow;
    expect(last().problem).toBe('Stopped.');
    await assistant.disconnect();
    expect(puter.signedIn).toBe(false);
  });

  it('starts with an AI that is free for those who never paid', async () => {
    const answer = (body: object) => () => new Response(JSON.stringify(body));
    const price = (prompt: string) => ({ prompt, completion: prompt });
    const models = answer({ data: [
      { id: 'anthropic/claude-opus-5.6', created: 3, supported_parameters: ['tools'], pricing: price('0.1') }, { id: 'new/one:free', created: 2, supported_parameters: ['tools'], pricing: price('0') },
      { id: 'openrouter/free', created: 1, supported_parameters: ['tools'], pricing: price('0') },
    ] });
    for (const [is_free_tier, id] of [[true, 'openrouter/free'], [false, 'anthropic/claude-opus-5.6']] as const) {
      pretend(answer({ data: { is_free_tier } }), models);
      expect(preferredModel('openrouter', await listModels(serviceInfo('openrouter'), 'https://x.test', 'k'))!.id).toBe(id);
    }
    pretend(answer({ data: ['gemini-4-carbon', 'gemini-3.8-flash', 'gemini-4-hydrogen', 'gemini-3.8-flash-tts', 'gemini-4-live'].map((id) => ({ id: `models/${id}` })) }));
    const gemini = await listModels(serviceInfo('gemini'), 'https://x.test', 'k');
    expect(gemini.map((m) => [m.id, !!m.free])).toEqual([['gemini-4-carbon', false], ['gemini-3.8-flash', true], ['gemini-4-hydrogen', true]]);
    expect(preferredModel('gemini', gemini)!.id).toBe('gemini-4-hydrogen');
    pretend(answer({ models: [{ name: 'command-new', features: ['tools'] }, { name: 'command-old', features: [] }, { name: 'gone', is_deprecated: true }] }));
    expect(await listModels(serviceInfo('cohere'), 'https://x.test', 'k')).toEqual([{ id: 'command-new', name: 'command-new', free: true }]);
  });

  it("works with OpenAI's newer format", async () => {
    use('openai', 'gpt-x');
    const items = [{ type: 'reasoning', id: 'r', encrypted_content: 'zz' }, { type: 'function_call', id: 'f', call_id: 'c', name: 'set_song', arguments: '{"bpm":80}' }];
    const sent = pretend(
      () => new Response('{"error":{"message":"Encrypted content is not supported with this model."}}', { status: 400 }),
      () => stream([...items.map((item) => ({ type: 'response.output_item.done', item })), { type: 'response.completed', response: { status: 'completed' } }]),
      () => stream([{ type: 'response.output_text.delta', delta: 'Slower now.' }, { type: 'response.completed', response: { status: 'completed' } }]),
    );
    await assistant.send('Slower');
    expect(shown()).toEqual(['Set the tempo to 80', 'Slower now.']);
    expect(sent[0].include).toEqual(['reasoning.encrypted_content']);
    expect(sent[1].include).toBeUndefined();
    expect(sent[2].input.slice(1)).toMatchObject([items[0], items[1], { type: 'function_call_output', call_id: 'c' }]);
  });

  it('says what went wrong, and can go on afterwards', async () => {
    use('openrouter', 'some/model');
    const sent = pretend(
      () => new Response('{"error":{"message":"No credits"}}', { status: 402 }),
      () => stream([{ choices: [{ delta: { content: 'Back.' }, finish_reason: 'stop' }] }]),
    );
    await assistant.send('One');
    expect(last().problem).toContain('out of credit');
    await assistant.send('Two');
    expect(shown()).toEqual(['Back.']);
    expect(sent[1].messages).toHaveLength(2);
    expect(sent[1].messages[1].content).toMatch(/One\n\nTwo$/);
    pretend(() => new Response('{}', { status: 401 }));
    await expect(listModels(serviceInfo('claude'), 'https://x.test', 'bad')).rejects.toThrow("didn't accept the key");
  });

  it('can be stopped in the middle', async () => {
    use('claude', 'claude-opus-5-6');
    const sent = pretend(
      claudeTurn([{ type: 'tool_use', id: 't1', name: 'set_song', input: { bpm: 90 } }, { type: 'tool_use', id: 't2', name: 'set_song', input: { bpm: 60 } }], 'tool_use'),
      claudeTurn([{ type: 'text', text: 'OK' }], 'end_turn'),
    );
    const off = studio.subscribe(() => { if (song().bpm === 90) assistant.stop(); });
    await assistant.send('Go');
    off();
    expect(last().problem).toBe('Stopped.');
    expect(assistant.state.working).toBe(false);
    expect(song().bpm).toBe(90);
    await assistant.send('Go on');
    expect(sent[1].messages[2].content.map((c: any) => c.is_error)).toEqual([false, true]);
    expect(shown()).toEqual(['OK']);
  });
});

// --- Listening ----------------------------------------------------------------------

describe('listening', () => {
  const analysis = { lufs: -14, peak: -1, bands: Array(10).fill(-20) };
  beforeEach(() => {
    vi.spyOn(studio, 'listen').mockResolvedValue(analysis);
    vi.spyOn(studio, 'listenToEach').mockImplementation(async (_, tracks) => tracks.map(() => analysis));
    vi.spyOn(studio, 'bounce').mockResolvedValue({ rate: 48000, channels: [new Float32Array(4800), new Float32Array(4800)] });
    vi.stubGlobal('OfflineAudioContext', class {
      destination = {};
      constructor(public channels: number, public frames: number) {}
      createBuffer() { return { copyToChannel() {} }; }
      createBufferSource() { return { connect() {}, start() {} }; }
      async startRendering() { return { getChannelData: () => new Float32Array(this.frames) }; }
    });
  });
  const part = async (name: string, instrument: string, velocity?: number) => {
    const text = await did('add_track', { type: 'instrument', name, instrument });
    await did('write_notes', { track: name, start_bar: 1, bars: 2, notes: Array.from({ length: 8 }, (_, i) => ({ start: i, length: 1, pitches: ['C4'], velocity: velocity ?? 70 + i * 4 })) });
    return text;
  };

  it('objects to synths where the genre has real instruments', async () => {
    expect(await part('Early', 'saw-lead')).toContain('genre_guide');
    await did('delete_track', { track: 'Early' });
    await did('genre_guide', { genres: ['bossa nova'] });
    const said = await part('Tune', 'saw-lead');
    expect(said).toMatch(/Bossa nova doesn't normally use.*update_track/);
    expect(await part('Keys', 'guitar', 90)).not.toContain('synthesizer');
    const report = await did('listen');
    expect(report).toContain('Synthesizers where Bossa nova would have real instruments: Tune (saw-lead)');
    expect(report).toContain('Every note is equally loud, which sounds like a machine: Keys (guitar)');
    expect(report).toContain('There are no drums');
    expect(await did('update_track', { track: 'Tune', instrument: 'flute' })).toBe('Done.');
    expect(await did('listen')).not.toContain('Synthesizers');
    // Genres made of synths may use them.
    await did('genre_guide', { genres: ['trance'] });
    expect(await part('Lead', 'saw-lead')).not.toContain('synthesizer');
    expect(await failed('listen', { from_bar: 90 })).toContain('ends at bar 3');
  });

  it('finds the genres that a description names', () => {
    const named = (text: string) => mentionedGenres(text).map((e) => e.genre.name);
    expect(named('A moody deep house track')).toEqual(['Deep house']);
    expect(named('Bossa nova with some boom-bap drums')).toEqual(['Bossa nova', 'Boom bap']);
    expect(named('Something for my cat')).toEqual([]);
  });

  const call = (id: string, name: string, input: object) => ({ choices: [{ delta: { tool_calls: [{ id, type: 'function', function: { name, arguments: JSON.stringify(input) } }] }, finish_reason: 'tool_calls' }] });
  const says = (content: string) => () => stream([{ choices: [{ delta: { content }, finish_reason: 'stop' }] }]);
  const notes = { track: 'Tune', start_bar: 1, bars: 1, notes: [{ start: 0, length: 1, pitches: ['C4'] }] };

  it('lets AIs that can hear have the sound, and checks a whole song before it is done', async () => {
    use('gemini', 'gemini-4-hydrogen');
    const sent = pretend(
      () => stream([call('a', 'add_track', { type: 'instrument', name: 'Tune', instrument: 'piano' })]),
      () => stream([call('b', 'write_notes', notes)]),
      says('All done.'),
      () => stream([call('c', 'listen', { track: 'Tune' })]),
      says('Now it is.'),
    );
    await assistant.quickstart('A bossa nova');
    expect(shown()).toEqual(['Added Tune', expect.any(String), 'All done.', 'Listened to the song', 'Listened to Tune', 'Now it is.']);
    expect(sent[0].messages[1].content).toMatch(/# Bossa nova/);
    const review = sent[3].messages.at(-1);
    expect(review.role).toBe('user');
    expect(review.content[0].text).toMatch(/Before you finish[\s\S]*problems[\s\S]*bars 1 to 2/);
    expect(review.content[1]).toMatchObject({ type: 'input_audio', input_audio: { format: 'wav', data: expect.stringMatching(/^UklGR/) } });
    expect(sent[4].messages.slice(-2)).toMatchObject([{ role: 'tool', tool_call_id: 'c' }, { role: 'user', content: [{ type: 'text' }, { type: 'input_audio' }] }]);
    expect(sent).toHaveLength(5);
  });

  it('goes on without sound where that is not possible', async () => {
    use('gemini', 'gemini-4-hydrogen');
    await part('Tune', 'piano');
    const sent = pretend(
      () => stream([call('a', 'listen', {})]),
      () => new Response('{"error":{"message":"Audio input is not supported."}}', { status: 400 }),
      says('Fine.'),
    );
    await assistant.send('How is it?');
    expect(shown()).toEqual(['Listened to the song', 'Fine.']);
    expect(JSON.stringify(sent[1])).toContain('input_audio');
    expect(JSON.stringify(sent[2])).not.toContain('input_audio');
    // Others only get the report.
    use('openrouter', 'some/model');
    const others = pretend(() => stream([call('a', 'listen', {})]), says('Fine.'));
    await assistant.send('How is it?');
    expect(others[1].messages.at(-1)).toMatchObject({ role: 'tool' });
  });

  it('never sends recordings', async () => {
    await part('Tune', 'piano');
    await did('add_track', { type: 'audio', name: 'Voice' });
    const { hear } = await perform('listen', {});
    expect((await hear!())!.about).toContain('recordings are left out');
    expect(vi.mocked(studio.bounce).mock.calls[0][0].tracks.map((t) => t.name)).toEqual(['Tune']);
  });
});

// --- Pretend AI apps on this computer ---------------------------------------------

describe('chatting through AI apps', () => {
  beforeEach(() => { Object.assign(desktop, { app: null, sent: [], opened: [], closed: 0 }); });
  const said = (what: string) => desktop.sent.filter((m) => m.method === what || m.type === what || m.request?.subtype === what);

  const claude = (turn: (n: number, does: any) => Promise<void> | void, account: object = { email: 'x' }) => {
    let n = 0;
    desktop.app = (m, does) => {
      if (m.type === 'control_request') {
        does.say({ type: 'control_response', response: { subtype: 'success', request_id: m.request_id, response: { models: [{ value: 'default' }, { value: 'haiku', displayName: 'Haiku' }], account } } });
        if (m.request.subtype === 'interrupt') does.say({ type: 'result', subtype: 'error_during_execution', is_error: true });
      } else if (m.type === 'user') void turn(++n, does);
    };
  };
  const words = (does: any, text: string) => {
    does.say({ type: 'stream_event', parent_tool_use_id: null, event: { type: 'content_block_start', content_block: { type: 'text' } } });
    does.say({ type: 'stream_event', parent_tool_use_id: null, event: { type: 'content_block_delta', delta: { type: 'text_delta', text } } });
  };

  it('works with Claude Code', async () => {
    use('claude-app', 'haiku');
    claude(async (n, does) => {
      if (n === 1) {
        words(does, 'On it.');
        expect((await does.use('set_song', { bpm: 90 })).isError).toBe(false);
        await does.use('add_track', { type: 'drums', name: 'Beat', instrument: 'studio-kit' });
      }
      words(does, 'Done!');
      words(does, 'Anything else?');
      does.say({ type: 'result', subtype: 'success', is_error: false, stop_reason: 'end_turn', result: 'Done!' });
    });
    await assistant.send('Make a beat');
    expect(shown()).toEqual(['On it.', 'Set the tempo to 90', 'Added Beat', 'Done!\n\nAnything else?']);
    expect(last()).toMatchObject({ after: song() });
    expect(said('set_model')[0].request.model).toBe('haiku');
    studio.undo();
    expect([song().tracks.length, song().bpm]).toEqual([0, 120]);
    studio.redo();
    await assistant.send('Thanks');
    // The same conversation goes on, and it knows its own changes.
    expect(desktop.opened).toHaveLength(1);
    expect(said('user').at(-1).message.content[0].text).toBe('Thanks');
    assistant.newChat();
    expect(desktop.closed).toBe(1);
  });

  it('stops for good, and says when it needs a sign-in', async () => {
    use('claude-app', 'default');
    let late: any;
    claude(async (n, does) => {
      if (n > 1) return does.say({ type: 'result', subtype: 'success', is_error: true, result: 'Not logged in · Please run /login' });
      await does.use('set_song', { bpm: 90 });
      assistant.stop();
      late = await does.use('set_song', { bpm: 60 });
    });
    await assistant.send('Go');
    await vi.waitFor(() => expect(late).toBeDefined());
    expect(last().problem).toBe('Stopped.');
    expect([late.isError, song().bpm]).toEqual([true, 90]);
    await assistant.send('Go on');
    expect(last().problem).toMatch(/isn't signed in/);
    claude(() => {}, { tokenSource: 'none', apiProvider: 'firstParty' });
    await assistant.connect('claude-app', '', '');
    expect(assistant.state.problem).toMatch(/isn't signed in/);
  });

  it('starts over with the song when the app closes', async () => {
    use('claude-app', 'default');
    claude((_, does) => does.end('oh no\nout of memory'));
    await assistant.send('One');
    expect(last().problem).toBe('Claude Code closed unexpectedly. It said: out of memory');
    claude((_, does) => { words(does, 'Hi'); does.say({ type: 'result', is_error: false }); });
    await assistant.send('Two');
    expect(shown()).toEqual(['Hi']);
    expect(desktop.opened).toHaveLength(2);
    expect(said('user').at(-1).message.content[0].text).toMatch(/^<song>/);
  });

  it('works with Codex', async () => {
    const results: Record<string, object> = {
      initialize: {}, 'account/read': { account: { type: 'chatgpt' }, requiresOpenaiAuth: true },
      'model/list': { data: [{ id: 'small', displayName: 'Small' }, { id: 'big', displayName: 'Big', isDefault: true }, { id: 'secret', hidden: true }] },
      'config/read': { config: { mcp_servers: { files: {} } } }, 'thread/start': { thread: { id: 't' } }, 'turn/start': { turn: { id: 'u' } },
    };
    desktop.app = async (m, does) => {
      if (m.method && results[m.method]) does.say({ id: m.id, result: results[m.method] });
      if (m.method !== 'turn/start') return;
      does.say({ id: 'x', method: 'item/commandExecution/requestApproval', params: {} });
      await does.use('set_song', { bpm: 101 });
      for (const [itemId, delta] of [['a', 'One '], ['a', 'line.'], ['b', 'Another.']]) does.say({ method: 'item/agentMessage/delta', params: { threadId: 't', itemId, delta } });
      does.say({ method: 'turn/completed', params: { threadId: 't', turn: { id: 'u', status: 'completed' } } });
    };
    await assistant.connect('codex', '', '');
    expect(assistant.state).toMatchObject({ problem: '', connection: { service: 'codex', model: { id: 'big' } }, models: [{ id: 'big' }, { id: 'small' }] });
    await assistant.send('Faster');
    expect(shown()).toEqual(['Set the tempo to 101', 'One line.\n\nAnother.']);
    expect(said('thread/start')[0].params).toMatchObject({ approvalPolicy: 'never', sandbox: 'read-only', model: 'big', config: { features: { shell_tool: false }, mcp_servers: { files: { enabled: false }, openriff: { command: 'openriff' } } } });
    expect(desktop.sent.find((m) => m.id === 'x').result).toEqual({ decision: 'decline' });
    results['account/read'] = { account: null, requiresOpenaiAuth: true };
    await assistant.connect('codex', '', '');
    expect(assistant.state.problem).toMatch(/Codex isn't signed in/);
    await assistant.disconnect();
  });

  it('works with apps that follow the common protocol, and keeps them to the song', async () => {
    const options = [{ optionId: 'always', kind: 'allow_always' }, { optionId: 'yes', kind: 'allow_once' }, { optionId: 'no', kind: 'reject_once' }];
    const update = (does: any, u: object) => does.say({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: 's', update: u } });
    let letIn = false;
    let signedIn = false, methods: object[] = [];
    const before = desktop.sent.length;
    const since = (method: string) => desktop.sent.slice(before).filter((m) => m.method === method);
    desktop.app = async (m, does) => {
      const answer = (result: object) => does.say({ jsonrpc: '2.0', id: m.id, result });
      if (m.method === 'initialize') answer({ protocolVersion: 1, authMethods: methods });
      if (m.method === 'authenticate' && m.params.methodId === 'oauth-personal' && letIn) { signedIn = true; answer({}); }
      if (m.method === 'session/new' && !signedIn) does.say({ jsonrpc: '2.0', id: m.id, error: { code: -32000, message: 'Authentication required' } });
      else if (m.method === 'session/new') answer({ sessionId: 's', configOptions: [{ id: 'm', category: 'model', type: 'select', currentValue: 'b', options: [{ group: 'g', name: 'G', options: [{ value: 'a', name: 'A' }, { value: 'b', name: 'B' }] }] }] });
      if (m.method === 'session/set_config_option') answer({ configOptions: [] });
      if (m.method !== 'session/prompt') return;
      update(does, { sessionUpdate: 'tool_call', toolCallId: '1', title: 'set_song (openriff MCP Server)', kind: 'other' });
      does.say({ jsonrpc: '2.0', id: 'ours', method: 'session/request_permission', params: { sessionId: 's', toolCall: { toolCallId: '1' }, options } });
      does.say({ jsonrpc: '2.0', id: 'theirs', method: 'session/request_permission', params: { sessionId: 's', toolCall: { toolCallId: '2', title: 'rm -rf set_song', kind: 'execute' }, options } });
      await does.use('set_song', { bpm: 66 });
      update(does, { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Slow.' } });
      answer({ stopReason: 'end_turn' });
    };
    await assistant.connect('antigravity', '', '');
    expect(assistant.state.problem).toBe('Antigravity isn\'t signed in. Choose "Sign in with Google" in the AI settings. Then try again.');
    expect(since('authenticate')).toEqual([]);
    methods = [{ id: 'oauth-personal', name: 'Continue with Google' }];
    // The user closes the sign-in page.
    const waiting = assistant.connect('antigravity', '', '');
    await vi.waitFor(() => expect(since('authenticate')).toHaveLength(1));
    await assistant.cancelSignIn();
    await waiting;
    expect(assistant.state).toMatchObject({ problem: 'The sign-in was cancelled.', connecting: null, connection: null });
    letIn = true;
    await assistant.connect('antigravity', '', '');
    expect(assistant.state.problem).toBe('');
    expect(assistant.state.models.map((x) => x.id)).toEqual(['b', 'a']);
    assistant.chooseModel('a');
    await assistant.send('Slower');
    expect(shown()).toEqual(['Set the tempo to 66', 'Slow.']);
    expect(said('session/set_config_option')[0].params).toMatchObject({ configId: 'm', value: 'a' });
    const chosen = (id: string) => desktop.sent.find((m) => m.id === id).result.outcome.optionId;
    expect([chosen('ours'), chosen('theirs')]).toEqual(['yes', 'no']);
    // Quickstart begins with a new song and chat, and doesn't show what it adds to the description.
    const old = song().id;
    studio.set({ home: true });
    await assistant.quickstart('A slow waltz');
    expect(song().id).not.toBe(old);
    expect(song().bpm).toBe(66);
    expect(studio.state).toMatchObject({ home: false, side: 'assistant' });
    expect(assistant.state.entries[0]).toMatchObject({ from: 'user', parts: [{ text: 'A slow waltz' }] });
    expect(said('session/prompt').at(-1)!.params.prompt[0].text).toMatch(/Make the whole song[\s\S]*A slow waltz/);
    await assistant.send('More');
    expect(said('session/prompt').map((m) => m.params.prompt[0].text.includes('<instructions>'))).toEqual([true, true, false]);
    await assistant.disconnect();
  });

  it('tells OpenRiff\'s tools from others', () => {
    expect(isOurs({ name: 'mcp_openriff_set_song' })).toBe(true);
    expect(isOurs({ title: 'Run command: ls' })).toBe(false);
    expect(isOurs({ title: 'listen', kind: 'read', locations: [{ path: 'x' }] })).toBe(false);
  });
});
