export interface D1PreparedStatementLike {
  bind(...values: unknown[]): D1PreparedStatementLike;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[]; success: boolean }>;
  run(): Promise<{ success: boolean }>;
}

export interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatementLike;
  batch(statements: D1PreparedStatementLike[]): Promise<unknown[]>;
}

export interface KVNamespaceLike {
  get(key: string, type?: 'text' | 'json'): Promise<unknown>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface R2BucketLike {
  put(key: string, value: ArrayBuffer | Uint8Array | string, options?: Record<string, unknown>): Promise<unknown>;
  delete(keys: string | string[]): Promise<void>;
}

export interface WorkersAiLike {
  run(model: string, input: Record<string, unknown>): Promise<unknown>;
}

export interface VectorizeIndexLike {
  query(
    vector: number[],
    options?: { topK?: number; returnMetadata?: 'all' | 'indexed' | 'none' },
  ): Promise<{ matches: { id: string; score: number; metadata?: Record<string, unknown> }[] }>;
}

export interface DurableObjectStubLike {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}

export interface DurableObjectNamespaceLike {
  idFromName(name: string): unknown;
  get(id: unknown): DurableObjectStubLike;
}

export interface FetcherLike {
  fetch(request: Request): Promise<Response>;
}

export interface EdgeEnv {
  ASSETS?: FetcherLike;
  DB?: D1DatabaseLike;
  KV?: KVNamespaceLike;
  R2_TEMP?: R2BucketLike;
  AI?: WorkersAiLike;
  VECTORIZE?: VectorizeIndexLike;
  COLLAB_ROOM?: DurableObjectNamespaceLike;

  APP_URL?: string;
  GEMINI_API_KEY?: string;
  OIDC_ISSUER?: string;
  OIDC_CLIENT_ID?: string;
  OIDC_CLIENT_SECRET?: string;
  OIDC_SCOPES?: string;
  TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
  BRAVE_API_KEY?: string;
  AZURE_SPEECH_KEY?: string;
  AZURE_SPEECH_REGION?: string;
  HF_API_TOKEN?: string;
  UNUL_INFERENCE_URL?: string;
  UNUL_INFERENCE_MODEL?: string;
  UNUL_INFERENCE_API_KEY?: string;
  CF_ACCOUNT_ID?: string;
  CF_AI_SEARCH_INDEX?: string;
  CF_API_TOKEN?: string;
}
