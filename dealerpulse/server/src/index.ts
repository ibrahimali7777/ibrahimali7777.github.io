import { createClaudeEngine } from './agent/agent.js';
import type { AgentEngine } from './agent/engine.js';
import { createGeminiEngine, googleGeminiClient } from './agent/gemini.js';
import { AnthropicLlm } from './agent/llm.js';
import { buildApp } from './app.js';
import { LogSender, WhatsAppSender } from './channels/sender.js';
import { config } from './config.js';
import { createPool, migrate } from './db.js';

const db = createPool(config.databaseUrl);
const applied = await migrate(db);
if (applied.length) console.log('[db] applied migrations:', applied.join(', '));

let engine: AgentEngine;
if (config.aiProvider === 'gemini') {
  if (!config.geminiApiKey) throw new Error('AI_PROVIDER=gemini needs GEMINI_API_KEY');
  engine = createGeminiEngine(await googleGeminiClient(config.geminiApiKey), config.geminiModel);
  console.log(`[agent] using Gemini (${config.geminiModel})`);
} else {
  engine = createClaudeEngine(new AnthropicLlm(), { model: config.agentModel, effort: config.agentEffort });
  console.log(`[agent] using Claude (${config.agentModel})`);
}

const app = await buildApp({
  db,
  engine,
  sender: config.whatsapp.sendMode === 'log' ? new LogSender() : new WhatsAppSender(),
  jwtSecret: config.jwtSecret,
  corsOrigins: config.corsOrigins,
  whatsapp: { verifyToken: config.whatsapp.verifyToken, appSecret: config.whatsapp.appSecret },
  logger: true
});

await app.listen({ port: config.port, host: '0.0.0.0' });

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, async () => {
    await app.close();
    await db.end();
    process.exit(0);
  });
}
