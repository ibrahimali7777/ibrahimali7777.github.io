import Anthropic from '@anthropic-ai/sdk';

export type LlmParams = Anthropic.Beta.Messages.MessageCreateParamsNonStreaming;
export type LlmMessage = Anthropic.Beta.Messages.BetaMessage;

/** Minimal surface the agent needs; tests inject a scripted fake. */
export interface Llm {
  create(params: LlmParams): Promise<LlmMessage>;
}

export class AnthropicLlm implements Llm {
  private client: Anthropic;
  constructor(client = new Anthropic()) {
    this.client = client;
  }
  create(params: LlmParams): Promise<LlmMessage> {
    // Server-side fallback: if the model declines on a safety classifier, the API
    // re-runs the turn on a suitable fallback model inside the same call.
    return this.client.beta.messages.create({
      ...params,
      betas: [...(params.betas ?? []), 'server-side-fallback-2026-07-01'],
      fallbacks: 'default'
    });
  }
}
