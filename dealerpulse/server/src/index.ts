import { AnthropicLlm } from './agent/llm.js';
import { buildApp } from './app.js';
import { LogSender, WhatsAppSender } from './channels/sender.js';
import { config } from './config.js';
import { createPool, migrate } from './db.js';

const db = createPool(config.databaseUrl);
const applied = await migrate(db);
if (applied.length) console.log('[db] applied migrations:', applied.join(', '));

const app = await buildApp({
  db,
  llm: new AnthropicLlm(),
  sender: config.whatsapp.sendMode === 'log' ? new LogSender() : new WhatsAppSender(),
  agent: { model: config.agentModel, effort: config.agentEffort },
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
