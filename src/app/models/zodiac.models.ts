export type LensMode = 'seimbang' | 'simbolis' | 'ilmiah';

export type ActiveSection = 'chat' | 'calculator' | 'atlas' | 'documents';

export type SourceMode = 'korpus' | 'dokumen' | 'web' | 'murni';
export type ReasoningMode = 'fast' | 'low' | 'high' | 'hard';
export type GroundingProvider = 'google' | 'brave';
export type InstructionMode = 'off' | 'custom_only' | 'preset';
export type AccountQuotaTier = 'guest' | 'hash' | 'oidc';
export type SyncStatus = 'synced' | 'syncing' | 'local_pending' | 'offline';
export type StorageMode = 'd1' | 'local_only';

export interface CustomInstructionEntry {
  id: string;
  name: string;
  text: string;
  updatedAt: number;
}

export interface UserInstructionProfile {
  mode: InstructionMode;
  presetId: string;
  presetAddons: Record<string, string>;
  customProfiles: CustomInstructionEntry[];
  activeCustomId: string;
  updatedAt: number;
}

export interface ZodiacSignProfile {
  index: number;
  name: string;
  sanskrit: string;
  ecliptic_start: number;
  ecliptic_end: number;
  tropical_dates: string;
  sidereal_dates_2026: string;
  iau_dates: string;
  element: 'Api' | 'Tanah' | 'Udara' | 'Air';
  modality: string;
  polarity: string;
  traditional_ruler: string;
  modern_ruler: string;
  natural_house: string;
  opposite: string;
  archetype: string;
  integrated: string;
  shadow: string;
  memory_comm: string;
  friendly_signal: string;
  romantic_signal: string;
  work_strength: string;
  work_challenge: string;
  decans: [string, string, string][];
}

export interface AstrologyHouse {
  number: number;
  name: string;
  category: 'Angular' | 'Succedent' | 'Cadent';
  angle: string | null;
  natural_sign_mnemonic: string;
  planetary_joy: string | null;
  domains: string[];
}

export interface HouseSystemMeta {
  name: string;
  type: string;
  notes: string;
}

export interface AstrologyPlanet {
  name_id: string;
  name_en: string;
  category: string;
  approx_per_sign: string;
  avg_daily_speed: string;
  retrograde_cycle: string;
  psychological_domain: string;
  classical_dignity?: {
    domicile: string[];
    exaltation: { sign: string; exact_degree: number };
    detriment: string[];
    fall: string;
    joy_house: number;
  };
  modern_attribution?: {
    domicile: string[];
    detriment: string[];
  };
}

export interface DecanRow {
  decan_global_id: string;
  sign: string;
  element: string;
  decan_in_sign: string;
  degree_range: string;
  modern_triplicity_sign: string;
  modern_triplicity_ruler: string;
  chaldean_face_ruler: string;
}

export interface EmpiricalStudy {
  year: number;
  authors: string;
  scope: string;
  method: string;
  finding: string;
}

export interface Matrix144Row {
  sign_a: string;
  element_a: string;
  modality_a: string;
  sign_b: string;
  element_b: string;
  modality_b: string;
  angle_deg: string;
  aspect: string;
  category: string;
  structural_pattern: string;
}

export interface ZodiacCatalogResponse {
  signs: ZodiacSignProfile[];
  houses: {
    metadata: {
      house_systems: HouseSystemMeta[];
      hemispheres: Record<string, string>;
    };
    houses: AstrologyHouse[];
  };
  planets: {
    metadata: { note: string };
    planets: AstrologyPlanet[];
  };
  decans: DecanRow[];
  studies: EmpiricalStudy[];
  matrix144: Matrix144Row[];
}

export interface AiModelOption {
  id: string;
  label: string;
  shortLabel: string;
  provider: 'auto' | 'workers-ai' | 'gemini-free' | 'huggingface' | 'self-hosted';
  category: 'auto' | 'fast' | 'reasoning' | 'coding' | 'custom';
  description: string;
}

export interface PresetInstructionOption {
  id: string;
  label: string;
  shortLabel: string;
  directive: string;
}

export interface QuotaWindowSnapshot {
  used: number;
  limit: number;
  remaining: number;
  resetAt: number;
}

export interface QuotaSnapshot {
  tier: AccountQuotaTier;
  window3h: QuotaWindowSnapshot;
  windowDay: QuotaWindowSnapshot;
  windowWeek: QuotaWindowSnapshot;
  exceededWindow: '3h' | 'day' | 'week' | null;
}

export interface OidcUserProfile {
  sub: string;
  name: string;
  email: string;
}

export interface AppClientConfig {
  models: AiModelOption[];
  presets: PresetInstructionOption[];
  turnstileSiteKey: string;
  turnstileEnforced: boolean;
  oidcConfigured: boolean;
  providers: {
    workersAi: boolean;
    gemini: boolean;
    huggingface: boolean;
    selfHosted: boolean;
    braveSearch: boolean;
    azureTts: boolean;
    aiSearch: boolean;
    vectorize: boolean;
    d1: boolean;
  };
  quota: QuotaSnapshot;
}

export interface CustomPersona {
  id: string;
  name: string;
  description: string;
  systemPrompt: string;
  defaultModelId: string;
  defaultSourceMode: SourceMode;
  defaultReasoningMode: ReasoningMode;
  preferredVoice: string;
  createdAt: number;
  updatedAt: number;
}

export interface QuotedMessageRef {
  messageId: string;
  role: 'user' | 'assistant';
  excerpt: string;
  isPartialSelection: boolean;
}

export interface WebSourceRef {
  title: string;
  url: string;
  snippet?: string;
}

export interface MemoryStatsSnapshot {
  totalConsidered: number;
  verbatimCount: number;
  compressedTurnsCount: number;
  pastThreadsMerged: number;
  estimatedCharsSaved: number;
}

export interface ChatCitation {
  id: string;
  title: string;
  category: string;
  excerpt: string;
  score: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  citations?: ChatCitation[];
  webSources?: WebSourceRef[];
  deterministicNotes?: string[];
  suggestedFollowUps?: string[];
  quotedMessage?: QuotedMessageRef | null;
  modelUsed?: string;
  providerUsed?: string;
  routeReason?: string;
  reasoningTrace?: string;
  memoryStats?: MemoryStatsSnapshot;
}

export interface ChatSession {
  id: string;
  title: string;
  lens: LensMode;
  sourceMode: SourceMode;
  modelId: string;
  reasoningMode: ReasoningMode;
  groundingProvider: GroundingProvider;
  instructionMode: InstructionMode;
  presetInstructionId: string;
  customInstruction: string;
  personaId: string | null;
  pinned: boolean;
  parentThreadId: string | null;
  deletedAt: number | null;
  createdAt: number;
  updatedAt: number;
  dirty?: boolean;
  messages: ChatMessage[];
}

export interface UploadedDocChunk {
  id: string;
  fileName: string;
  chunkIndex: number;
  content: string;
}

export interface DocumentAnalysisResult {
  docId?: string;
  fileName: string;
  fileTypeLabel: string;
  fileSizeBytes: number;
  indexedChunksCount?: number;
  indexedChunks?: UploadedDocChunk[];
  summary: string;
  keyPoints: string[];
  extractedData: { label: string; value: string }[];
  answer: string;
  zodiacInsight: string;
}

export type CollabVisibility = 'public' | 'unlisted' | 'private';
export type CollabAccessMode = 'open' | 'pin' | 'key' | 'allowlist';

export interface CollabRoomSummary {
  id: string;
  joinCode: string;
  title: string;
  ownerName?: string;
  visibility: CollabVisibility;
  accessMode: CollabAccessMode;
  waitingRoomEnabled: boolean;
  allowGuestPrompt: boolean;
  requireNickname: boolean;
  isActive: boolean;
  isRevoked?: boolean;
  expiresAt: number | null;
  accessKeysCount?: number;
  generatedAccessKey?: string | null;
}

export interface CollabParticipant {
  clientId: string;
  name: string;
  isOwner: boolean;
  isGuest: boolean;
  status: 'admitted' | 'waiting';
  joinedAt: number;
}

export interface CollabLiveMessage {
  id: string;
  senderName: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  modelUsed?: string;
  createdAt: number;
}
