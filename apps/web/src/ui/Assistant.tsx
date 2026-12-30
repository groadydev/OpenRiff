import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { assistant, useAssistant, type Entry } from '../ai/assistant';
import { openLink } from '../ai/login';
import { APPS, isApp, serviceInfo, SERVICES, type Service, type ServiceId } from '../ai/services';
import { inApp, isDesktop, isPhone, platform } from '../audio/backend';
import { studio, useStudio } from '../studio';
import { IconButton } from './common';
import { Icon } from './icons';

const IDEAS = ['Make a laid-back lo-fi beat with keys and bass', 'Write a melody that fits my song', 'Add drums to what I have', 'Mix and master my song'];

export function AssistantPanel() {
  const connected = useAssistant((s) => !!s.connection);
  const entries = useAssistant((s) => s.entries);
  const [setup, setSetup] = useState(false);
  if (setup || (!connected && !entries.length)) return <Setup onDone={connected || entries.length ? () => setSetup(false) : undefined} />;
  return <Chat onSetup={() => setSetup(true)} />;
}

// --- Chat -----------------------------------------------------------------------

function Chat({ onSetup }: { onSetup: () => void }) {
  const entries = useAssistant((s) => s.entries);
  const working = useAssistant((s) => s.working);
  const connection = useAssistant((s) => s.connection);
  const [text, setText] = useState('');
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => void assistant.loadModels(), [connection?.service]);
  const following = useRef(true);
  useLayoutEffect(() => {
    if (following.current && log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [entries]);
  const send = (what: string) => {
    if (working || !what.trim()) return;
    following.current = true;
    setText('');
    void assistant.send(what);
  };
  return (
    <div className="assistant">
      <div className="assistant-bar">
        {connection ? <ModelPicker /> : <span className="hint">No AI connected here</span>}
        <IconButton icon="plus" label="New chat" disabled={!entries.length} onClick={() => assistant.newChat()} />
        <IconButton icon="settings" label="AI settings" onClick={onSetup} />
      </div>
      <div className="chat" ref={log} role="log" aria-label="Chat" onScroll={(e) => {
        const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
        following.current = scrollHeight - scrollTop - clientHeight < 40;
      }}>
        {!entries.length && (
          <div className="chat-ideas">
            <p>Tell me what you want to make or change. I can do anything here that you can, except record.</p>
            {IDEAS.map((idea) => <button key={idea} type="button" onClick={() => send(idea)}>{idea}</button>)}
          </div>
        )}
        {entries.map((e, i) => <EntryView key={e.id} entry={e} busy={working && i === entries.findLastIndex((x) => x.from === 'assistant')} />)}
      </div>
      {connection
        ? <form className="composer" onSubmit={(e) => { e.preventDefault(); send(text); }}>
            <textarea aria-label="Message" placeholder="Ask for a beat, a melody, a mix…" rows={2} value={text} onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
                e.preventDefault();
                send(text);
              }} />
            {working
              ? <button type="button" className="send" aria-label="Stop" title="Stop" onClick={() => assistant.stop()}><Icon name="stop" /></button>
              : <button type="submit" className="send" aria-label="Send" title="Send" disabled={!text.trim()}><Icon name="send" /></button>}
          </form>
        : <button type="button" className="button" onClick={onSetup}>Connect an AI to chat here</button>}
    </div>
  );
}

export function ModelPicker() {
  const connection = useAssistant((s) => s.connection)!;
  const models = useAssistant((s) => s.models);
  const { model } = connection;
  const all = models.some((m) => m.id === model.id) ? models : [model, ...models];
  const free = all.filter((m) => m.free);
  const option = (m: (typeof all)[number]) => <option key={m.id} value={m.id}>{m.name}</option>;
  return (
    <select aria-label="AI model" title={`${serviceInfo(connection.service).name}: ${model.name}`} value={model.id} onChange={(e) => assistant.chooseModel(e.target.value)}>
      {free.length ? <>
        <optgroup label="Free">{free.map(option)}</optgroup>
        <optgroup label="Paid">{all.filter((m) => !m.free).map(option)}</optgroup>
      </> : all.map(option)}
    </select>
  );
}

function EntryView({ entry, busy }: { entry: Entry; busy: boolean }) {
  const current = useStudio((s) => s.project);
  const { from, parts, problem, after } = entry;
  if (from === 'user') return <div className="said">{parts[0].text}</div>;
  const note = parts.find((p) => p.kind === 'note');
  return (
    <div className="answer">
      {typeof from === 'object' && <strong className="app-name">{from.app}</strong>}
      {parts.map((p, i) => (p.kind === 'text' ? <Text key={i} text={p.text} />
        : p.kind === 'action' && <div key={i} className={`action ${p.failed ? 'failed' : ''}`}><Icon name={p.failed ? 'close' : 'check'} />{p.text}</div>))}
      {busy && <div className="action" role="status"><i className="spinner" />{note?.text ?? 'Working…'}</div>}
      {problem && <p className="problem" role="alert">{problem}</p>}
      {after && !busy && after === current && (
        <button type="button" className="button small" onClick={() => studio.undo()}><Icon name="undo" />Undo this</button>
      )}
    </div>
  );
}

/** Shows the simple formatting that AIs use: paragraphs, lists, bold and code. */
function Text({ text }: { text: string }) {
  const inline = (line: string): ReactNode[] => line.split(/(\*\*[^*]+\*\*|`[^`]+`)/).map((piece, i) =>
    piece.startsWith('**') && piece.length > 4 ? <strong key={i}>{piece.slice(2, -2)}</strong> : piece.startsWith('`') && piece.length > 2 ? <code key={i}>{piece.slice(1, -1)}</code> : piece);
  return (
    <>
      {text.trim().split(/\n\s*\n/).map((block, i) => (
        <div key={i} className="paragraph">
          {block.split('\n').map((line, j) => {
            const [, bullet, rest] = /^\s*([-*•]|\d+[.)])\s+(.*)$/.exec(line) ?? [];
            if (bullet) return <div key={j} className="bullet"><span>{/\d/.test(bullet) ? bullet : '•'}</span><span>{inline(rest)}</span></div>;
            const heading = /^#{1,6}\s+(.*)$/.exec(line);
            return <div key={j}>{heading ? <strong>{heading[1]}</strong> : inline(line)}</div>;
          })}
        </div>
      ))}
    </>
  );
}

// --- Connecting -----------------------------------------------------------------

/** Ways to connect an AI. `back` says where `onDone` goes. */
export function Setup({ onDone, back = 'Back to chat' }: { onDone?: () => void; back?: string }) {
  const connection = useAssistant((s) => s.connection);
  const connecting = useAssistant((s) => s.connecting);
  const problem = useAssistant((s) => s.problem);
  const apps = useAssistant((s) => s.apps);
  const [service, setService] = useState<ServiceId>('gemini');
  const [key, setKey] = useState('');
  const [url, setUrl] = useState('');
  const info = serviceInfo(service);
  const was = useRef(connection);
  useEffect(() => {
    if (connection && connection.key + connection.service + connection.url !== (was.current && was.current.key + was.current.service + was.current.url)) onDone?.();
    was.current = connection;
  }, [connection, onDone]);
  const choose = (id: ServiceId) => { setService(id); setKey(''); setUrl(''); };
  const keyBox = useRef<HTMLInputElement>(null);
  const google = apps.includes('antigravity');
  const group = (label: string, which: (s: Service) => boolean) => (
    <optgroup label={label}>{SERVICES.filter(which).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</optgroup>
  );
  return (
    <div className="finish assistant-setup">
      {onDone && <button type="button" className="button small" onClick={onDone}><Icon name="back" />{back}</button>}
      {connection
        ? <div className="connected">
            <span>Connected to <strong>{serviceInfo(connection.service).name}</strong></span>
            <button type="button" className="button small" onClick={() => void assistant.disconnect()}>Disconnect</button>
          </div>
        : <p>Connect an AI and tell it what you want. It can write beats and melodies, build whole songs, shape sounds, mix and master.</p>}
      {problem && <p className="problem" role="alert">{problem}</p>}

      <h3>Free to start</h3>
      {!inApp && <>
        <button type="button" className="button primary finish-go" disabled={!!connecting || connection?.service === 'puter'} onClick={() => void assistant.signInWithPuter()}>
          {connecting === 'puter' && <i className="spinner" />}{connection?.service === 'puter' ? 'Signed in with Puter' : 'Sign in with Puter'}
        </button>
        <p className="hint">Free, with no key to copy. A Puter account comes with some AI every month, from Claude, GPT, Gemini and others. The stronger the AI, the sooner it runs out.</p>
      </>}
      {isDesktop
        ? <button type="button" className="button primary finish-go" disabled={!!connecting || connection?.service === 'antigravity'} onClick={() => void assistant.signInWithGoogle()}>
            {connecting === 'antigravity' && <i className="spinner" />}{connection?.service === 'antigravity' ? 'Signed in with Google' : 'Sign in with Google'}
          </button>
        : <button type="button" className="button primary finish-go" disabled={!!connecting} onClick={() => {
            choose('gemini');
            requestAnimationFrame(() => keyBox.current?.focus());
            void openLink(serviceInfo('gemini').keys!);
          }}>Get Gemini with Google</button>}
      {connecting === 'antigravity' && <div className="assistant-row"><span className="hint">If a Google page opens in your browser, sign in there.</span>
        <button type="button" className="button small" onClick={() => void assistant.cancelSignIn()}>Cancel</button></div>}
      <p className="hint">{isDesktop
        ? 'For Gemini, with a free or paid Google account. It goes through Antigravity, Google\'s own AI app, so your Google sign-in stays with Google.'
        : 'Google only allows signing in directly from the OpenRiff desktop app. Here, sign in on the Google page that opens, create a free key, copy it, and paste it below.'}</p>
      {isDesktop && !google && <GetAntigravity />}
      <button type="button" className="button primary finish-go" disabled={!!connecting} onClick={() => void assistant.signInWithBrowser()}>
        {connecting === 'openrouter' && <i className="spinner" />}Sign in with OpenRouter
      </button>
      {inApp && connecting === 'openrouter' && <button type="button" className="button small" onClick={() => void assistant.cancelSignIn()}>Cancel</button>}
      <p className="hint">Its free AIs give you 50 requests a day, and a whole song takes many of them. Add credit to use hundreds of others, such as Claude, GPT and Gemini.</p>

      <h3>Use an AI app you have</h3>
      {isDesktop ? <InstalledApps /> : <p className="hint">With the OpenRiff desktop app, you can chat here through Claude Code, Codex, Antigravity and others, with the plan you already have there.</p>}

      <h3>Use your own key or a local AI</h3>
      <form onSubmit={(e) => { e.preventDefault(); void assistant.connect(service, key, info.url || url); }}>
        <select aria-label="AI service" value={service} onChange={(e) => choose(e.target.value as ServiceId)}>
          {group('Free with a key', (s) => !!s.free && !s.local)}
          {!isPhone && group('Free on this computer', (s) => !!s.local)}
          {group('With a key', (s) => !s.free && !s.local)}
        </select>
        {!info.url && <input aria-label="Address" type="url" placeholder="https://example.com/v1" required value={url} onChange={(e) => setUrl(e.target.value)} />}
        {!info.local && <input aria-label={`${info.name} key`} type="password" autoComplete="off" spellCheck={false} placeholder={info.keys ? 'Paste your API key' : 'API key, if it needs one'}
          required={!!info.keys} ref={keyBox} value={key} onChange={(e) => setKey(e.target.value)} />}
        <div className="assistant-row">
          <button type="submit" className="button" disabled={!!connecting}>{connecting && connecting === service && <i className="spinner" />}Connect</button>
          {info.keys && <button type="button" className="link" onClick={() => void openLink(info.keys!)}>Get a key</button>}
        </div>
      </form>
      {info.hint && <p className="hint">{info.hint}</p>}

      {isDesktop && <><h3>Control OpenRiff from another app</h3><AiApps /></>}

      <h3>What is shared</h3>
      <p className="hint">
        Your messages, and the song's tracks, notes, settings and lyrics, go to the AI you choose. AIs that can hear also get the sound of your instruments. Recordings never leave your device.
        {connection && isApp(connection.service) ? '' : isDesktop ? " Your key is kept in your system's password store." : isPhone ? ' Your key is kept in this app on your phone.' : ' Your key is kept in this browser, so only connect on a device you trust.'} The AI service may charge you for use.
      </p>
    </div>
  );
}

/** How to install Google's app, with the commands from antigravity.google. */
function GetAntigravity() {
  const [copied, setCopied] = useState(false);
  const windows = platform === 'windows';
  const command = windows ? 'irm https://antigravity.google/cli/install.ps1 | iex' : 'curl -fsSL https://antigravity.google/cli/install.sh | bash';
  return (
    <div className="ai-app">
      <div><span>The first time, install Antigravity</span>
        <button type="button" className="button small" onClick={() => void navigator.clipboard.writeText(command).then(() => setCopied(true)).catch(() => studio.toast("Couldn't copy. Select the text and copy it yourself.", true))}>{copied ? 'Copied' : 'Copy'}</button>
      </div>
      <pre>{command}</pre>
      <p className="hint">1. Open {windows ? 'PowerShell from the Start menu' : 'a terminal'}, paste this and press Enter.<br />2. When it's done, choose Sign in with Google.</p>
    </div>
  );
}

/** The AI apps on this computer, to chat with here. */
function InstalledApps() {
  const apps = useAssistant((s) => s.apps);
  const connecting = useAssistant((s) => s.connecting);
  const current = useAssistant((s) => s.connection?.service);
  const found = APPS.filter((a) => apps.includes(a.id));
  const missing = APPS.filter((a) => !apps.includes(a.id));
  return (
    <>
      {found.map((a) => (
        <button key={a.id} type="button" className="button ai-choice" disabled={!!connecting || current === a.id} onClick={() => void assistant.connect(a.id, '', '')}>
          {connecting === a.id ? <i className="spinner" /> : current === a.id && <Icon name="check" />}
          {current === a.id ? `Using ${a.name}` : `Use ${a.name}`}
        </button>
      ))}
      <p className="hint">{found.length
        ? 'Chat right here with the account and plan you already have in that app. Your limits there apply. OpenRiff never sees your sign-in.'
        : "None found on this computer. Install one, sign in, and restart OpenRiff. Then you can chat here with the plan you have there."}</p>
      {apps.includes('claude-app') || <p className="hint">Do you use Claude Desktop? Chatting here goes through Claude Code, which is included in the same paid Claude plans.</p>}
      <details>
        <summary>{found.length ? 'Other apps that work' : 'Apps that work'}</summary>
        <div className="ai-links">{missing.map((a) => <button key={a.id} type="button" className="link" onClick={() => void openLink(a.site!)}>{a.name}</button>)}</div>
      </details>
    </>
  );
}

function AiApps() {
  const open = useAssistant((s) => s.open);
  const program = useAssistant((s) => s.program);
  const [copied, setCopied] = useState('');
  const config = JSON.stringify({ mcpServers: { openriff: { command: program, args: ['--mcp'] } } }, null, 2);
  const ways: [string, string][] = [
    ['Claude Code', `claude mcp add --scope user openriff -- "${program}" --mcp`],
    ['Codex', `codex mcp add openriff -- "${program}" --mcp`],
    ['Claude Desktop, Cursor and others', config],
  ];
  return (
    <>
      <label className="row">
        <input type="checkbox" checked={open} onChange={(e) => void assistant.setOpen(e.target.checked)} />
        Let AI apps control OpenRiff
      </label>
      <p className="hint">For when you'd rather chat in Claude Desktop, Cursor or another app, and have it change the song that's open here. Uses MCP. Only programs on this computer can connect.</p>
      {open && ways.map(([name, text]) => (
        <div key={name} className="ai-app">
          <div><span>{name}</span>
            <button type="button" className="button small" onClick={() => void navigator.clipboard.writeText(text).then(() => setCopied(name)).catch(() => studio.toast("Couldn't copy. Select the text and copy it yourself.", true))}>{copied === name ? 'Copied' : 'Copy'}</button>
          </div>
          <pre>{text}</pre>
        </div>
      ))}
      {open && <p className="hint">Run the first two in a terminal. For the others, add the text to the app's MCP settings file. Then restart the app and ask it to do something in OpenRiff.</p>}
    </>
  );
}
