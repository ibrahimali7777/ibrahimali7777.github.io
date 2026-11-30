import 'node:process';

function env(name: string, fallback?: string): string {
  const v = process.env[name];
  if (v === undefined || v === '') {
    if (fallback !== undefined) return fallback;
    throw new Error(`Missing required environment variable ${name}`);
  }
  return v;
}

export const config = {
  port: Number(env('PORT', '8080')),
  databaseUrl: env('DATABASE_URL', 'postgres://postgres@localhost:5432/dealerpulse'),
  jwtSecret: env('JWT_SECRET', process.env.NODE_ENV === 'production' ? undefined : 'dev-only-secret-change-me'),
  corsOrigins: env('CORS_ORIGINS', 'http://localhost:8765').split(',').map((s) => s.trim()).filter(Boolean),
  /** Which AI runs the agent: "claude" (default) or "gemini". */
  aiProvider: env('AI_PROVIDER', 'claude') as 'claude' | 'gemini',
  agentModel: env('AGENT_MODEL', 'claude-opus-5-5'),
  geminiApiKey: env('GEMINI_API_KEY', ''),
  geminiModel: env('GEMINI_MODEL', 'gemini-2.5-flash'),
  agentEffort: env('AGENT_EFFORT', 'low') as 'low' | 'medium' | 'high',
  whatsapp: {
    verifyToken: env('WHATSAPP_VERIFY_TOKEN', ''),
    appSecret: env('WHATSAPP_APP_SECRET', ''),
    accessToken: env('WHATSAPP_ACCESS_TOKEN', ''),
    graphVersion: env('WHATSAPP_GRAPH_VERSION', 'v23.0'),
    sendMode: env('WHATSAPP_SEND_MODE', 'live') as 'live' | 'log'
  }
};
export type Config = typeof config;
