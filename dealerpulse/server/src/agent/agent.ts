import type Anthropic from '@anthropic-ai/sdk';
import type { Llm } from './llm.js';
import { systemPrompt } from './prompt.js';
import type { AgentEngine } from './engine.js';
import { runTool, TOOL_DEFS, turnHeader, type AgentEvent, type ToolContext } from './tools.js';

type MessageParam = Anthropic.Beta.Messages.BetaMessageParam;
type ToolResult = Anthropic.Beta.Messages.BetaToolResultBlockParam;

export const MAX_TOOL_ROUNDS = 8;

export interface AgentOptions { model: string; effort: 'low' | 'medium' | 'high' }

export interface TurnResult {
  reply: string;
  /** Full API history after this turn (append-only, including thinking blocks). */
  history: MessageParam[];
  events: AgentEvent[];
  refused: boolean;
}

/** Fallback replies used when the model can't produce one (refusal, error). */
export const FALLBACK_REPLY: Record<string, string> = {
  en: "Sorry — I've passed your message to our service team and an advisor will get back to you shortly.",
  ur: 'Maazrat — maine aapka message hamari service team ko bhej diya hai, advisor jald aap se rabta karega.',
  ar: 'عذراً — حولت رسالتك لفريق الخدمة، وبيتواصل معك مستشار الخدمة قريباً.'
};

export function detectLang(text: string): 'en' | 'ur' | 'ar' {
  if (/[؀-ۿ]/.test(text)) return /[ٹڈڑںےھگ]/.test(text) ? 'ur' : 'ar';
  const words = text.toLowerCase().match(/[a-z']+/g) ?? [];
  const ur = ['hai', 'hain', 'karwani', 'karwana', 'karni', 'chahiye', 'mujhe', 'meri', 'mera', 'gari', 'gaari', 'kitna', 'kitne', 'kab', 'aaj', 'kal', 'theek', 'nahi', 'kya', 'aap', 'baje', 'assalam', 'shukriya', 'tayyar', 'kahan', 'haan', 'subah', 'shaam', 'naam', 'mein', 'ki', 'ka', 'ke'];
  const hits = words.filter((w) => ur.includes(w)).length;
  return hits >= 2 ? 'ur' : 'en';
}

/** Runs one customer turn through Claude with tools. History is append-only: earlier
 *  turns are sent back unchanged (thinking blocks included) so prompt caching and
 *  preserved thinking keep working. */
export async function runAgentTurn(args: {
  llm: Llm;
  opts: AgentOptions;
  ctx: ToolContext;
  history: MessageParam[];
  customerText: string;
}): Promise<TurnResult> {
  const { llm, opts, ctx } = args;
  const history = [...args.history];
  const header = turnHeader(ctx);
  history.push({ role: 'user', content: [{ type: 'text', text: `${header}\n${args.customerText}` }] });

  const system = systemPrompt(ctx.dealer.name, ctx.dealer.timezone, ctx.dealer.settings);
  const events: AgentEvent[] = [];

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const response = await llm.create({
      model: opts.model,
      max_tokens: 16000,
      system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
      cache_control: { type: 'ephemeral' },
      output_config: { effort: opts.effort },
      tools: TOOL_DEFS,
      messages: history
    });

    history.push({ role: 'assistant', content: response.content });

    const toolUses = response.content.filter((b): b is Anthropic.Beta.Messages.BetaToolUseBlock => b.type === 'tool_use');
    if (toolUses.length > 0 && response.stop_reason !== 'tool_use') {
      // Cut off mid tool call (max_tokens / refusal): close every tool_use so the
      // history stays valid for the next request, and don't run anything.
      history.push({ role: 'user', content: toolUses.map((tu) => ({ type: 'tool_result' as const, tool_use_id: tu.id, content: 'Not run: the response was cut off.', is_error: true })) });
      return { reply: FALLBACK_REPLY[detectLang(args.customerText)], history, events: [...events, { type: 'handoff', reason: `response cut off (${response.stop_reason})`, summary: 'Escalated to staff: the assistant could not finish its reply.' }], refused: response.stop_reason === 'refusal' };
    }

    if (response.stop_reason === 'refusal') {
      return { reply: FALLBACK_REPLY[detectLang(args.customerText)], history, events: [...events, { type: 'handoff', reason: 'model declined', summary: 'Escalated to staff: the assistant could not help with this request.' }], refused: true };
    }
    if (response.stop_reason === 'pause_turn') continue;

    if (toolUses.length === 0) {
      const reply = response.content
        .filter((b): b is Anthropic.Beta.Messages.BetaTextBlock => b.type === 'text')
        .map((b) => b.text)
        .join('\n')
        .trim();
      return { reply: reply || FALLBACK_REPLY[detectLang(args.customerText)], history, events, refused: false };
    }

    // All results for one assistant turn go back in a single user message.
    const results: ToolResult[] = [];
    for (const tu of toolUses) {
      let out;
      try {
        out = await runTool(tu.name, tu.input, ctx);
      } catch (e) {
        console.error('[agent] tool failed', tu.name, e);
        out = { content: JSON.stringify({ error: 'Internal error running this tool. Apologise and offer to hand over to staff.' }), isError: true };
      }
      if (out.event) events.push(out.event);
      results.push({ type: 'tool_result', tool_use_id: tu.id, content: out.content, ...(out.isError ? { is_error: true } : {}) });
    }
    history.push({ role: 'user', content: results });
  }

  return { reply: FALLBACK_REPLY[detectLang(args.customerText)], history, events: [...events, { type: 'handoff', reason: 'too many tool rounds', summary: 'Escalated to staff: the assistant got stuck.' }], refused: false };
}


/** Claude engine: the Messages API loop above behind the common engine interface. */
export function createClaudeEngine(llm: Llm, opts: AgentOptions): AgentEngine {
  return {
    provider: 'claude',
    runTurn: ({ ctx, history, customerText }) => runAgentTurn({ llm, opts, ctx, history: history as MessageParam[], customerText })
  };
}
