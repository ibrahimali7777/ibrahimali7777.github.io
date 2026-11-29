-- Which AI engine wrote llm_history (histories are provider-specific).
alter table conversations add column llm_provider text not null default 'claude' check (llm_provider in ('claude', 'gemini'));
