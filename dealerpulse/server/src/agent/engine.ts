import type { AgentEvent, ToolContext } from './tools.js';

export type Provider = 'claude' | 'gemini';

export interface TurnInput {
  ctx: ToolContext;
  /** Provider-specific history from earlier turns (append-only). */
  history: unknown[];
  customerText: string;
}

export interface TurnResult {
  reply: string;
  history: unknown[];
  events: AgentEvent[];
  refused: boolean;
}

/** One AI backend that can run a customer turn with the dealership tools. */
export interface AgentEngine {
  provider: Provider;
  runTurn(input: TurnInput): Promise<TurnResult>;
}
