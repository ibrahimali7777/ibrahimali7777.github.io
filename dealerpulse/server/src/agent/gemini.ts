import type { Content, GenerateContentParameters, GenerateContentResponse, Part } from '@google/genai';
import { detectLang, FALLBACK_REPLY, MAX_TOOL_ROUNDS } from './agent.js';
import type { AgentEngine, TurnInput, TurnResult } from './engine.js';
import { systemPrompt } from './prompt.js';
import { runTool, TOOL_DEFS, turnHeader, type AgentEvent } from './tools.js';

/** Minimal surface the Gemini engine needs; tests inject a scripted fake. */
export interface GeminiClient {
  generateContent(params: GenerateContentParameters): Promise<Pick<GenerateContentResponse, 'candidates' | 'promptFeedback'>>;
}

/** Same tools as the Claude agent, declared for Gemini function calling. */
export const GEMINI_FUNCTIONS = TOOL_DEFS.map((t) => {
  const { additionalProperties: _a, ...schema } = t.input_schema as Record<string, unknown>;
  return { name: t.name, description: t.description, parametersJsonSchema: schema };
});

export function createGeminiEngine(client: GeminiClient, model: string): AgentEngine {
  return {
    provider: 'gemini',
    async runTurn({ ctx, history: prior, customerText }: TurnInput): Promise<TurnResult> {
      const history = [...(prior as Content[])];
      history.push({ role: 'user', parts: [{ text: `${turnHeader(ctx)}\n${customerText}` }] });
      const system = systemPrompt(ctx.dealer.name, ctx.dealer.timezone, ctx.dealer.settings);
      const events: AgentEvent[] = [];
      const fallback = (reason: string): TurnResult => {
        // keep the history valid: every user turn gets a model turn
        history.push({ role: 'model', parts: [{ text: FALLBACK_REPLY[detectLang(customerText)] }] });
        return { reply: FALLBACK_REPLY[detectLang(customerText)], history, events: [...events, { type: 'handoff', reason, summary: 'Escalated to staff: the assistant could not finish its reply.' }], refused: reason === 'blocked' };
      };

      for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
        const res = await client.generateContent({
          model,
          contents: history,
          config: { systemInstruction: system, tools: [{ functionDeclarations: GEMINI_FUNCTIONS }], maxOutputTokens: 8192 }
        });
        const cand = res.candidates?.[0];
        const content = cand?.content;
        if (!content?.parts?.length) return fallback(res.promptFeedback?.blockReason ? 'blocked' : `empty response (${cand?.finishReason ?? 'unknown'})`);
        // Send the model turn back unchanged next time (keeps thought signatures valid).
        history.push({ role: 'model', parts: content.parts });

        const calls = content.parts.filter((p): p is Part & { functionCall: NonNullable<Part['functionCall']> } => !!p.functionCall);
        if (calls.length === 0) {
          const reply = content.parts.filter((p) => p.text && !p.thought).map((p) => p.text).join('').trim();
          if (!reply) return fallback(`no text (${cand?.finishReason ?? 'unknown'})`);
          return { reply, history, events, refused: false };
        }
        if (cand?.finishReason === 'MAX_TOKENS') {
          history.push({ role: 'user', parts: calls.map((c) => ({ functionResponse: { id: c.functionCall.id, name: c.functionCall.name, response: { error: 'Not run: the response was cut off.' } } })) });
          return fallback('response cut off');
        }

        // All results for one model turn go back together, in call order.
        const responses: Part[] = [];
        for (const c of calls) {
          let out;
          try {
            out = await runTool(c.functionCall.name ?? '', c.functionCall.args ?? {}, ctx);
          } catch (e) {
            console.error('[gemini] tool failed', c.functionCall.name, e);
            out = { content: JSON.stringify({ error: 'Internal error running this tool. Apologise and offer to hand over to staff.' }), isError: true };
          }
          if (out.event) events.push(out.event);
          const parsed = JSON.parse(out.content) as Record<string, unknown>;
          responses.push({ functionResponse: { id: c.functionCall.id, name: c.functionCall.name, response: out.isError ? { error: parsed.error ?? parsed } : parsed } });
        }
        history.push({ role: 'user', parts: responses });
      }
      history.push({ role: 'model', parts: [{ text: FALLBACK_REPLY[detectLang(customerText)] }] });
      return { reply: FALLBACK_REPLY[detectLang(customerText)], history, events: [...events, { type: 'handoff', reason: 'too many tool rounds', summary: 'Escalated to staff: the assistant got stuck.' }], refused: false };
    }
  };
}

/** Real client using Google's official SDK. Reads GEMINI_API_KEY. */
export async function googleGeminiClient(apiKey: string): Promise<GeminiClient> {
  const { GoogleGenAI } = await import('@google/genai');
  const ai = new GoogleGenAI({ apiKey });
  return { generateContent: (p) => ai.models.generateContent(p) };
}
