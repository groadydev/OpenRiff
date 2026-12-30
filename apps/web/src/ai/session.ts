import type { Outcome } from './actions';
import type { Clip } from './ears';
import type { Model } from './services';

export interface Call {
  id: string;
  name: string;
  input: unknown;
  /** Set if the AI's request couldn't be read. */
  broken?: string;
}

export interface Answered {
  id: string;
  text: string;
  failed: boolean;
  /** What it sounds like, for AIs that can hear. */
  sound?: Clip;
}

export interface Reply {
  calls: Call[];
  /** Something the user should know, if the answer ended early. */
  problem?: string;
  /** The AI paused and will carry on if asked again. */
  more?: boolean;
}

export interface Listener {
  text: (added: string) => void;
  /** A short update on what the AI is doing. */
  note: (text: string) => void;
  /** The answer starts over, so what was shown of it no longer counts. */
  restart: () => void;
  /** The AI did something by itself. Only AI apps do, others ask through `calls`. */
  act: (outcome: Outcome) => void;
}

/**
 * A conversation with an AI, kept in the format of its service. What has been said is never
 * changed afterwards, only added to, since services rely on that.
 */
export interface Session {
  model: Model;
  /** Whether the AI can take in sound, and not only text. */
  hears?: boolean;
  /** Adds what the user says. The sound is only for AIs that hear. */
  say(text: string, sound?: Clip): void;
  /** Adds what came out of each action the AI asked for. */
  answer(results: Answered[]): void;
  /** Lets the AI respond. If this fails or is stopped, the conversation can still go on. */
  reply(on: Listener, signal: AbortSignal): Promise<Reply>;
  /** Set when the conversation can't go on, so a new one is needed. */
  ended?: boolean;
  close?(): void;
}

/** Reads the input of an action from the JSON text a service sent. */
export function readCall(id: string, name: string, json: string): Call {
  try {
    return { id, name, input: json.trim() ? JSON.parse(json) : {} };
  } catch {
    return { id, name, input: {}, broken: "The input wasn't valid JSON. Send it again." };
  }
}

export const CUT_OFF = 'The answer became too long and was cut off. Ask it to go on, or to do less at a time.';
export const DECLINED = "The AI declined to answer this. Try putting it differently, or choose another model.";
