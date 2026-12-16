-- Cakrawala Zodiak — Cloudflare D1 Relational Schema

CREATE TABLE IF NOT EXISTS anon_accounts (
  id TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL UNIQUE,
  created_ip_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS chat_threads (
  id TEXT PRIMARY KEY,
  owner_key TEXT NOT NULL,
  title TEXT NOT NULL,
  lens TEXT NOT NULL DEFAULT 'seimbang',
  source_mode TEXT NOT NULL DEFAULT 'korpus',
  model_id TEXT NOT NULL DEFAULT 'auto',
  reasoning_mode TEXT NOT NULL DEFAULT 'fast',
  grounding_provider TEXT NOT NULL DEFAULT 'google',
  instruction_mode TEXT NOT NULL DEFAULT 'preset',
  preset_instruction_id TEXT NOT NULL DEFAULT 'default',
  custom_instruction TEXT NOT NULL DEFAULT '',
  persona_id TEXT,
  pinned INTEGER NOT NULL DEFAULT 0,
  parent_thread_id TEXT,
  deleted_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_chat_threads_owner ON chat_threads(owner_key, deleted_at, pinned DESC, updated_at DESC);

CREATE TABLE IF NOT EXISTS user_instruction_profiles (
  owner_oidc_sub TEXT PRIMARY KEY,
  mode TEXT NOT NULL DEFAULT 'preset',
  preset_id TEXT NOT NULL DEFAULT 'default',
  preset_addons_json TEXT NOT NULL DEFAULT '{}',
  custom_profiles_json TEXT NOT NULL DEFAULT '[]',
  active_custom_id TEXT NOT NULL DEFAULT 'custom-1',
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS chat_messages (
  id TEXT PRIMARY KEY,
  thread_id TEXT NOT NULL,
  owner_key TEXT NOT NULL,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  quoted_json TEXT,
  citations_json TEXT,
  web_sources_json TEXT,
  deterministic_notes_json TEXT,
  followups_json TEXT,
  model_used TEXT,
  provider_used TEXT,
  route_reason TEXT,
  reasoning_trace TEXT,
  memory_stats_json TEXT,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_chat_messages_thread ON chat_messages(thread_id, created_at ASC);

CREATE TABLE IF NOT EXISTS custom_personas (
  id TEXT PRIMARY KEY,
  owner_oidc_sub TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  system_prompt TEXT NOT NULL,
  default_model_id TEXT NOT NULL DEFAULT 'auto',
  default_source_mode TEXT NOT NULL DEFAULT 'korpus',
  default_reasoning_mode TEXT NOT NULL DEFAULT 'fast',
  preferred_voice TEXT NOT NULL DEFAULT 'id-ID-GadisNeural',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_custom_personas_owner ON custom_personas(owner_oidc_sub, updated_at DESC);

CREATE TABLE IF NOT EXISTS uploaded_documents (
  id TEXT PRIMARY KEY,
  owner_key TEXT NOT NULL,
  thread_id TEXT,
  file_name TEXT NOT NULL,
  file_type TEXT NOT NULL,
  file_size_bytes INTEGER NOT NULL,
  r2_key TEXT,
  summary TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS uploaded_doc_chunks (
  id TEXT PRIMARY KEY,
  doc_id TEXT NOT NULL,
  owner_key TEXT NOT NULL,
  file_name TEXT NOT NULL,
  chunk_index INTEGER NOT NULL,
  content TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_uploaded_doc_chunks_owner ON uploaded_doc_chunks(owner_key, doc_id, chunk_index ASC);

CREATE TABLE IF NOT EXISTS collab_rooms (
  id TEXT PRIMARY KEY,
  join_code TEXT NOT NULL UNIQUE,
  owner_oidc_sub TEXT NOT NULL,
  owner_name TEXT NOT NULL,
  title TEXT NOT NULL,
  visibility TEXT NOT NULL DEFAULT 'unlisted',
  access_mode TEXT NOT NULL DEFAULT 'open',
  pin_hash TEXT,
  waiting_room_enabled INTEGER NOT NULL DEFAULT 0,
  allow_guest_prompt INTEGER NOT NULL DEFAULT 1,
  require_nickname INTEGER NOT NULL DEFAULT 1,
  allowed_emails_json TEXT NOT NULL DEFAULT '[]',
  is_active INTEGER NOT NULL DEFAULT 1,
  is_revoked INTEGER NOT NULL DEFAULT 0,
  expires_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS collab_access_keys (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL,
  label TEXT NOT NULL DEFAULT 'Undangan',
  key_hash TEXT NOT NULL,
  max_uses INTEGER NOT NULL DEFAULT 25,
  used_count INTEGER NOT NULL DEFAULT 0,
  revoked INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS collab_messages (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL,
  sender_name TEXT NOT NULL,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  model_used TEXT,
  created_at INTEGER NOT NULL
);
