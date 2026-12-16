import { isPlatformBrowser } from '@angular/common';
import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { computed, inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  AccountQuotaTier,
  ActiveSection,
  AiModelOption,
  AppClientConfig,
  ChatCitation,
  ChatMessage,
  ChatSession,
  CollabAccessMode,
  CollabLiveMessage,
  CollabParticipant,
  CollabRoomSummary,
  CollabVisibility,
  CustomPersona,
  DocumentAnalysisResult,
  GroundingProvider,
  InstructionMode,
  LensMode,
  MemoryStatsSnapshot,
  OidcUserProfile,
  PresetInstructionOption,
  QuotaSnapshot,
  QuotedMessageRef,
  ReasoningMode,
  SourceMode,
  StorageMode,
  SyncStatus,
  UploadedDocChunk,
  UserInstructionProfile,
  WebSourceRef,
  ZodiacCatalogResponse,
} from '../models/zodiac.models';
import {
  createDefaultInstructionProfile,
  getActiveCustomEntry,
  getActivePresetAddon,
  mergeInstructionProfiles,
  normalizeInstructionMode,
  sanitizeInstructionProfile,
} from '../../lib/instruction-profile';
import { UiPrefs } from './ui-prefs';

const SESSIONS_STORAGE_KEY = 'cakrawala_zodiak_sessions_v2';
const LEGACY_SESSIONS_KEY = 'cakrawala_zodiak_sessions_v1';
const SESSION_CODE_KEY = 'cakrawala_zodiak_session_code_v1';
const DOC_CHUNKS_KEY = 'cakrawala_zodiak_doc_chunks_v1';
const INSTRUCTION_PROFILE_KEY = 'cakrawala_zodiak_instruction_profile_v1';
const RECYCLE_BIN_MS = 14 * 24 * 60 * 60 * 1000;

interface ChatApiResponse {
  reply: string;
  citations: ChatCitation[];
  webSources?: WebSourceRef[];
  deterministicNotes: string[];
  suggestedFollowUps: string[];
  modelUsed?: string;
  providerUsed?: string;
  routeReason?: string;
  reasoningTrace?: string;
  memoryStats?: MemoryStatsSnapshot;
  quota?: QuotaSnapshot;
}

const DEFAULT_QUOTA: QuotaSnapshot = {
  tier: 'guest',
  window3h: { used: 0, limit: 10, remaining: 10, resetAt: Date.now() + 3 * 3600 * 1000 },
  windowDay: { used: 0, limit: 25, remaining: 25, resetAt: Date.now() + 24 * 3600 * 1000 },
  windowWeek: { used: 0, limit: 80, remaining: 80, resetAt: Date.now() + 7 * 24 * 3600 * 1000 },
  exceededWindow: null,
};

@Injectable({ providedIn: 'root' })
export class ZodiacStore {
  private readonly http = inject(HttpClient);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly prefs = inject(UiPrefs);

  readonly activeSection = signal<ActiveSection>('chat');
  readonly accessModalOpen = signal(false);
  readonly accessModalTab = signal<'account' | 'code'>('account');
  readonly personaModalOpen = signal(false);
  readonly collabModalOpen = signal(false);
  readonly changelogModalOpen = signal(false);
  readonly pendingRoomCode = signal<string>('');

  readonly instructionProfile = signal<UserInstructionProfile>(createDefaultInstructionProfile());
  readonly instructionSyncStatus = signal<'local' | 'syncing' | 'synced'>('local');
  readonly activeCustomInstruction = computed(() => getActiveCustomEntry(this.instructionProfile()));
  readonly activePresetAddon = computed(() => getActivePresetAddon(this.instructionProfile()));
  private instructionSyncTimer: ReturnType<typeof setTimeout> | null = null;

  readonly catalog = signal<ZodiacCatalogResponse | null>(null);
  readonly catalogLoading = signal(false);
  readonly catalogError = signal<string | null>(null);

  readonly clientConfig = signal<AppClientConfig | null>(null);
  readonly models = computed<AiModelOption[]>(() => this.clientConfig()?.models ?? []);
  readonly presets = computed<PresetInstructionOption[]>(() => this.clientConfig()?.presets ?? []);

  readonly sessionCode = signal<string | null>(null);
  readonly oidcUser = signal<OidcUserProfile | null>(null);
  readonly oidcLoading = signal(false);
  readonly authError = signal<string | null>(null);
  readonly quota = signal<QuotaSnapshot>(DEFAULT_QUOTA);
  readonly authTier = computed<AccountQuotaTier>(() => {
    if (this.oidcUser()) return 'oidc';
    if (this.sessionCode()) return 'hash';
    return 'guest';
  });

  readonly isOnline = signal(true);
  readonly storageMode = signal<StorageMode>('local_only');
  readonly syncStatus = signal<SyncStatus>('synced');
  readonly lastSyncedAt = signal<number | null>(null);

  readonly sessions = signal<ChatSession[]>([]);
  readonly activeSessionId = signal<string>('');
  readonly selectedLens = signal<LensMode>('seimbang');
  readonly quotedMessage = signal<QuotedMessageRef | null>(null);
  readonly chatLoading = signal(false);
  readonly chatError = signal<string | null>(null);
  readonly needsNewSessionTurnstile = signal(false);

  readonly personas = signal<CustomPersona[]>([]);
  readonly personasLoading = signal(false);

  readonly docLoading = signal(false);
  readonly docError = signal<string | null>(null);
  readonly docResult = signal<DocumentAnalysisResult | null>(null);
  readonly uploadedDocChunks = signal<UploadedDocChunk[]>([]);

  readonly speakingMessageId = signal<string | null>(null);
  readonly voiceError = signal<string | null>(null);
  private currentAudioEl: HTMLAudioElement | null = null;

  readonly collabRooms = signal<CollabRoomSummary[]>([]);
  readonly activeCollabRoom = signal<CollabRoomSummary | null>(null);
  readonly collabRoleIsOwner = signal(false);
  readonly collabNickname = signal('');
  readonly collabClientId = signal('');
  readonly collabStatus = signal<'idle' | 'connecting' | 'waiting' | 'connected' | 'denied'>('idle');
  readonly collabParticipants = signal<CollabParticipant[]>([]);
  readonly collabWaitingQueue = signal<CollabParticipant[]>([]);
  readonly collabMessages = signal<CollabLiveMessage[]>([]);
  readonly collabError = signal<string | null>(null);
  readonly collabAiBusy = signal(false);
  private collabWs: WebSocket | null = null;
  private collabReconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private collabWsParams: { roomId: string; name: string; isOwner: boolean; isGuest: boolean; waiting: boolean } | null = null;

  readonly activeSessions = computed<ChatSession[]>(() => {
    return this.sessions()
      .filter((s) => s.deletedAt === null)
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.updatedAt - a.updatedAt;
      });
  });

  readonly trashedSessions = computed<ChatSession[]>(() => {
    const cutoff = Date.now() - RECYCLE_BIN_MS;
    return this.sessions()
      .filter((s) => s.deletedAt !== null && s.deletedAt >= cutoff)
      .sort((a, b) => (b.deletedAt ?? 0) - (a.deletedAt ?? 0));
  });

  readonly uploadedDocFiles = computed<{ fileName: string; chunkCount: number }[]>(() => {
    const map = new Map<string, number>();
    for (const c of this.uploadedDocChunks()) {
      map.set(c.fileName, (map.get(c.fileName) ?? 0) + 1);
    }
    return Array.from(map.entries()).map(([fileName, chunkCount]) => ({ fileName, chunkCount }));
  });

  readonly activeSession = computed<ChatSession>(() => {
    const active = this.activeSessions();
    const id = this.activeSessionId();
    const found = active.find((s) => s.id === id);
    if (found) return found;
    return active[0] ?? this.createEmptySession(this.selectedLens());
  });

  constructor() {
    this.initLocalState();
    void this.loadCatalog();
    if (isPlatformBrowser(this.platformId)) {
      this.isOnline.set(navigator.onLine);
      window.addEventListener('online', () => {
        this.isOnline.set(true);
        void this.syncSessionsNow();
      });
      window.addEventListener('offline', () => {
        this.isOnline.set(false);
        this.syncStatus.set('offline');
      });
      void this.bootstrapClientIdentity();
    }
  }

  private apiBase(): string {
    if (isPlatformBrowser(this.platformId) && window.location.pathname.startsWith('/zodiak')) {
      return '/zodiak/api';
    }
    return '/api';
  }

  private authOptions(): { headers: HttpHeaders; withCredentials: boolean } {
    let headers = new HttpHeaders();
    const code = this.sessionCode();
    if (code) {
      headers = headers.set('x-session-code', code);
    }
    return { headers, withCredentials: true };
  }

  private normalizeSession(raw: Partial<ChatSession>): ChatSession {
    const now = Date.now();
    return {
      id: raw.id || `ses-${now}-${Math.random().toString(36).slice(2, 7)}`,
      title: raw.title || this.prefs.t('Obrolan Baru', 'New Chat'),
      lens: raw.lens ?? 'seimbang',
      sourceMode: raw.sourceMode ?? 'korpus',
      modelId: raw.modelId ?? 'auto',
      reasoningMode: raw.reasoningMode ?? 'fast',
      groundingProvider: raw.groundingProvider ?? 'google',
      instructionMode: normalizeInstructionMode(raw.instructionMode),
      presetInstructionId: raw.presetInstructionId ?? 'default',
      customInstruction: raw.customInstruction ?? '',
      personaId: raw.personaId ?? null,
      pinned: Boolean(raw.pinned),
      parentThreadId: raw.parentThreadId ?? null,
      deletedAt: typeof raw.deletedAt === 'number' ? raw.deletedAt : null,
      createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : now,
      updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : now,
      dirty: Boolean(raw.dirty),
      messages: Array.isArray(raw.messages) ? raw.messages : [],
    };
  }

  private createEmptySession(lens: LensMode = 'seimbang', sourceMode: SourceMode = 'korpus'): ChatSession {
    const now = Date.now();
    const prof = this.instructionProfile();
    return {
      id: `ses-${now}-${Math.random().toString(36).slice(2, 7)}`,
      title: this.prefs.t('Obrolan Baru', 'New Chat'),
      lens,
      sourceMode,
      modelId: 'auto',
      reasoningMode: 'fast',
      groundingProvider: 'google',
      instructionMode: prof.mode,
      presetInstructionId: prof.presetId,
      customInstruction:
        prof.mode === 'custom_only'
          ? getActiveCustomEntry(prof).text
          : prof.mode === 'preset'
            ? getActivePresetAddon(prof)
            : '',
      personaId: null,
      pinned: false,
      parentThreadId: null,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
      dirty: false,
      messages: [],
    };
  }

  private initLocalState(): void {
    if (isPlatformBrowser(this.platformId)) {
      try {
        const savedCode = localStorage.getItem(SESSION_CODE_KEY);
        if (savedCode && savedCode.startsWith('ZK-')) {
          this.sessionCode.set(savedCode);
        }
        const savedProfileRaw = localStorage.getItem(INSTRUCTION_PROFILE_KEY);
        if (savedProfileRaw) {
          this.instructionProfile.set(sanitizeInstructionProfile(JSON.parse(savedProfileRaw)));
        }
        const savedChunks = localStorage.getItem(DOC_CHUNKS_KEY);
        if (savedChunks) {
          const parsedChunks = JSON.parse(savedChunks) as UploadedDocChunk[];
          if (Array.isArray(parsedChunks)) {
            this.uploadedDocChunks.set(parsedChunks.slice(0, 60));
          }
        }
        const saved = localStorage.getItem(SESSIONS_STORAGE_KEY) || localStorage.getItem(LEGACY_SESSIONS_KEY);
        if (saved) {
          const parsed = JSON.parse(saved) as Partial<ChatSession>[];
          if (Array.isArray(parsed) && parsed.length > 0) {
            const cutoff = Date.now() - RECYCLE_BIN_MS;
            const normalized = parsed
              .map((s) => this.normalizeSession(s))
              .filter((s) => s.deletedAt === null || s.deletedAt >= cutoff);
            if (normalized.length > 0) {
              this.sessions.set(normalized);
              const firstActive = normalized.find((s) => s.deletedAt === null);
              if (firstActive) {
                this.activeSessionId.set(firstActive.id);
                this.selectedLens.set(firstActive.lens);
                return;
              }
            }
          }
        }
      } catch {
        // Ignore corrupted local storage
      }
    }
    const fresh = this.createEmptySession('seimbang');
    this.sessions.set([fresh]);
    this.activeSessionId.set(fresh.id);
  }

  private persistLocal(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(this.sessions().slice(0, 50)));
      localStorage.setItem(DOC_CHUNKS_KEY, JSON.stringify(this.uploadedDocChunks().slice(0, 60)));
    } catch {
      // Ignore storage quota errors
    }
  }

  private persistInstructionProfileLocal(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      localStorage.setItem(INSTRUCTION_PROFILE_KEY, JSON.stringify(this.instructionProfile()));
    } catch {
      // Ignore storage quota errors
    }
  }

  private async bootstrapClientIdentity(): Promise<void> {
    await this.loadClientConfig();
    await this.refreshAuthStatus();
    if (this.oidcUser()) {
      void this.loadPersonas();
      void this.loadCollabRooms();
      void this.loadRemoteInstructionProfile();
    }
    if (this.authTier() !== 'guest') {
      void this.syncSessionsNow();
    }
  }

  async loadClientConfig(): Promise<void> {
    try {
      const cfg = await firstValueFrom(
        this.http.get<AppClientConfig>(`${this.apiBase()}/config`, this.authOptions()),
      );
      this.clientConfig.set(cfg);
      if (cfg.quota) this.quota.set(cfg.quota);
      this.storageMode.set(cfg.providers.d1 ? 'd1' : 'local_only');
    } catch {
      // Offline fallback works locally
    }
  }

  async refreshAuthStatus(): Promise<void> {
    try {
      const status = await firstValueFrom(
        this.http.get<{
          connected: boolean;
          authMode: AccountQuotaTier;
          user: OidcUserProfile | null;
          quota: QuotaSnapshot;
        }>(`${this.apiBase()}/auth/status`, this.authOptions()),
      );
      this.oidcUser.set(status.connected ? status.user : null);
      if (status.quota) this.quota.set(status.quota);
    } catch {
      // Ignore offline status check
    }
  }

  async loadCatalog(): Promise<void> {
    if (this.catalog() || this.catalogLoading()) return;
    this.catalogLoading.set(true);
    this.catalogError.set(null);
    try {
      const data = await firstValueFrom(this.http.get<ZodiacCatalogResponse>(`${this.apiBase()}/catalog`));
      this.catalog.set(data);
    } catch {
      this.catalogError.set(
        this.prefs.t(
          'Gagal memuat katalog data zodiak. Silakan muat ulang halaman.',
          'Failed to load zodiac catalog data. Please refresh the page.',
        ),
      );
    } finally {
      this.catalogLoading.set(false);
    }
  }

  setSection(section: ActiveSection): void {
    this.activeSection.set(section);
  }

  openAccessModal(tab?: 'account' | 'code'): void {
    this.authError.set(null);
    if (tab) {
      this.accessModalTab.set(tab);
    } else if (!this.oidcUser() && this.sessionCode()) {
      this.accessModalTab.set('code');
    } else {
      this.accessModalTab.set('account');
    }
    this.accessModalOpen.set(true);
  }

  openPersonaModal(): void {
    this.personaModalOpen.set(true);
    if (this.oidcUser()) {
      void this.loadPersonas();
    }
  }

  openCollabModal(prefillRoomCode = ''): void {
    if (prefillRoomCode) {
      this.pendingRoomCode.set(prefillRoomCode);
    }
    this.collabError.set(null);
    this.collabModalOpen.set(true);
    if (this.oidcUser()) {
      void this.loadCollabRooms();
    }
  }

  openChangelogModal(): void {
    this.changelogModalOpen.set(true);
  }

  async syncSessionsNow(): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) return;
    if (!this.isOnline()) {
      this.syncStatus.set('offline');
      return;
    }
    if (this.authTier() === 'guest') {
      this.syncStatus.set('synced');
      return;
    }

    this.syncStatus.set('syncing');
    try {
      const payloadThreads = this.sessions().map((s) => ({
        id: s.id,
        title: s.title,
        lens: s.lens,
        sourceMode: s.sourceMode,
        modelId: s.modelId,
        reasoningMode: s.reasoningMode,
        groundingProvider: s.groundingProvider,
        instructionMode: s.instructionMode,
        presetInstructionId: s.presetInstructionId,
        customInstruction: s.customInstruction,
        personaId: s.personaId,
        pinned: s.pinned,
        parentThreadId: s.parentThreadId,
        deletedAt: s.deletedAt,
        createdAt: s.createdAt,
        updatedAt: s.updatedAt,
        messages: s.messages,
      }));

      const res = await firstValueFrom(
        this.http.post<{
          storageMode: StorageMode;
          threads: Partial<ChatSession>[];
          syncedAt?: number;
        }>(`${this.apiBase()}/sync/sessions`, { threads: payloadThreads }, this.authOptions()),
      );

      this.storageMode.set(res.storageMode);
      if (Array.isArray(res.threads) && res.threads.length > 0) {
        const merged = new Map<string, ChatSession>();
        for (const local of this.sessions()) {
          merged.set(local.id, { ...local, dirty: false });
        }
        for (const remRaw of res.threads) {
          const rem = this.normalizeSession({ ...remRaw, dirty: false });
          const existing = merged.get(rem.id);
          if (!existing || rem.updatedAt >= existing.updatedAt) {
            merged.set(rem.id, rem);
          }
        }
        this.sessions.set(Array.from(merged.values()));
        this.persistLocal();
      } else {
        this.sessions.update((list) => list.map((s) => ({ ...s, dirty: false })));
        this.persistLocal();
      }
      this.lastSyncedAt.set(res.syncedAt ?? Date.now());
      this.syncStatus.set(res.storageMode === 'd1' ? 'synced' : 'local_pending');
    } catch {
      this.storageMode.set('local_only');
      this.syncStatus.set(this.isOnline() ? 'local_pending' : 'offline');
    }
  }

  private scheduleAutoSync(): void {
    this.persistLocal();
    if (this.authTier() === 'guest') return;
    if (!this.isOnline()) {
      this.syncStatus.set('offline');
      return;
    }
    this.syncStatus.set('local_pending');
    void this.syncSessionsNow();
  }

  async createSessionCode(turnstileToken?: string): Promise<string | null> {
    this.authError.set(null);
    try {
      const res = await firstValueFrom(
        this.http.post<{ sessionCode: string; storageMode: StorageMode; quota: QuotaSnapshot }>(
          `${this.apiBase()}/session-code/create`,
          { turnstileToken },
          this.authOptions(),
        ),
      );
      this.sessionCode.set(res.sessionCode);
      if (isPlatformBrowser(this.platformId)) {
        localStorage.setItem(SESSION_CODE_KEY, res.sessionCode);
      }
      this.storageMode.set(res.storageMode);
      if (res.quota) this.quota.set(res.quota);
      void this.syncSessionsNow();
      return res.sessionCode;
    } catch (err) {
      this.authError.set(
        this.extractErrorMessage(err, this.prefs.t('Gagal membuat kode sesi baru.', 'Failed to create session code.')),
      );
      return null;
    }
  }

  async restoreSessionCode(rawCode: string): Promise<boolean> {
    this.authError.set(null);
    try {
      const res = await firstValueFrom(
        this.http.post<{
          sessionCode: string;
          storageMode: StorageMode;
          threads: Partial<ChatSession>[];
          quota: QuotaSnapshot;
        }>(`${this.apiBase()}/session-code/restore`, { sessionCode: rawCode.trim() }, this.authOptions()),
      );
      this.sessionCode.set(res.sessionCode);
      if (isPlatformBrowser(this.platformId)) {
        localStorage.setItem(SESSION_CODE_KEY, res.sessionCode);
      }
      this.storageMode.set(res.storageMode);
      if (res.quota) this.quota.set(res.quota);

      if (Array.isArray(res.threads) && res.threads.length > 0) {
        const merged = new Map<string, ChatSession>();
        for (const s of this.sessions()) merged.set(s.id, s);
        for (const r of res.threads) {
          const norm = this.normalizeSession({ ...r, dirty: false });
          const ex = merged.get(norm.id);
          if (!ex || norm.updatedAt >= ex.updatedAt) merged.set(norm.id, norm);
        }
        const list = Array.from(merged.values());
        this.sessions.set(list);
        const activeFirst = list.find((s) => s.deletedAt === null);
        if (activeFirst) this.activeSessionId.set(activeFirst.id);
        this.persistLocal();
      }
      return true;
    } catch (err) {
      this.authError.set(
        this.extractErrorMessage(
          err,
          this.prefs.t('Kode sesi tidak valid atau gagal dipulihkan.', 'Invalid or unrestorable session code.'),
        ),
      );
      return false;
    }
  }

  clearSessionCode(): void {
    this.sessionCode.set(null);
    if (isPlatformBrowser(this.platformId)) {
      localStorage.removeItem(SESSION_CODE_KEY);
    }
    void this.refreshAuthStatus();
  }

  async startOidcLoginPopup(): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) return;
    this.authError.set(null);
    this.oidcLoading.set(true);
    try {
      const res = await firstValueFrom(
        this.http.get<{ url: string }>(`${this.apiBase()}/auth/url`, this.authOptions()),
      );
      const popupRef = window.open(res.url, 'vz_oidc_login', 'width=520,height=680');
      if (!popupRef) {
        this.oidcLoading.set(false);
        this.authError.set(
          this.prefs.t(
            'Pop-up diblokir browser. Izinkan jendela pop-up untuk masuk dengan VZ Account.',
            'Pop-up blocked by browser. Allow pop-ups to sign in with VZ Account.',
          ),
        );
        return;
      }

      await new Promise<void>((resolve) => {
        let settled = false;
        const cleanup = (): void => {
          if (settled) return;
          settled = true;
          window.removeEventListener('message', onMessage);
          clearInterval(pollTimer);
          this.oidcLoading.set(false);
          resolve();
        };

        const onMessage = (event: MessageEvent): void => {
          if (event.origin !== window.location.origin) return;
          if (event.source !== popupRef) return;
          const payload = event.data as { type?: string; reason?: string } | null;
          if (payload?.type === 'OAUTH_AUTH_SUCCESS') {
            cleanup();
            void this.onOidcConnected();
          } else if (payload?.type === 'OAUTH_AUTH_ERROR') {
            this.authError.set(payload.reason || this.prefs.t('Proses masuk gagal.', 'Sign-in failed.'));
            cleanup();
          }
        };

        window.addEventListener('message', onMessage);
        const pollTimer = setInterval(() => {
          if (popupRef.closed) {
            cleanup();
            void this.refreshAuthStatus();
          }
        }, 500);
      });
    } catch (err) {
      this.oidcLoading.set(false);
      this.authError.set(
        this.extractErrorMessage(
          err,
          this.prefs.t('Login VZ Account belum aktif saat ini.', 'VZ Account sign-in is not yet configured.'),
        ),
      );
    }
  }

  private async onOidcConnected(): Promise<void> {
    await this.refreshAuthStatus();
    if (this.oidcUser()) {
      void this.loadPersonas();
      void this.loadCollabRooms();
      void this.loadRemoteInstructionProfile();
      void this.syncSessionsNow();
    }
  }

  async logoutOidc(): Promise<void> {
    this.authError.set(null);
    try {
      await firstValueFrom(this.http.post(`${this.apiBase()}/auth/logout`, {}, this.authOptions()));
    } catch {
      // Continue clearing local state
    }
    this.oidcUser.set(null);
    this.personas.set([]);
    this.collabRooms.set([]);
    this.instructionSyncStatus.set('local');
    this.updateActiveSession({ personaId: null });
    await this.refreshAuthStatus();
  }

  startNewSession(sourceMode?: SourceMode): void {
    const fresh = this.createEmptySession(this.selectedLens(), sourceMode ?? this.activeSession().sourceMode);
    this.sessions.update((list) => [fresh, ...list]);
    this.activeSessionId.set(fresh.id);
    this.quotedMessage.set(null);
    this.chatError.set(null);
    this.activeSection.set('chat');
    this.persistLocal();
  }

  selectSession(sessionId: string): void {
    const found = this.sessions().find((s) => s.id === sessionId && s.deletedAt === null);
    if (!found) return;
    this.activeSessionId.set(found.id);
    this.selectedLens.set(found.lens);
    this.quotedMessage.set(null);
    this.chatError.set(null);
  }

  togglePinSession(sessionId: string): void {
    this.sessions.update((list) =>
      list.map((s) =>
        s.id === sessionId ? { ...s, pinned: !s.pinned, updatedAt: Date.now(), dirty: true } : s,
      ),
    );
    this.scheduleAutoSync();
  }

  duplicateSession(sessionId: string): void {
    const orig = this.sessions().find((s) => s.id === sessionId);
    if (!orig) return;
    const now = Date.now();
    const copySuffix = this.prefs.t('(Salinan)', '(Copy)');
    const copy: ChatSession = {
      ...orig,
      id: `ses-${now}-${Math.random().toString(36).slice(2, 7)}`,
      title: `${orig.title} ${copySuffix}`,
      pinned: false,
      parentThreadId: orig.id,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
      dirty: true,
      messages: orig.messages.map((m, idx) => ({
        ...m,
        id: `m-${now}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      })),
    };
    this.sessions.update((list) => [copy, ...list]);
    this.activeSessionId.set(copy.id);
    this.quotedMessage.set(null);
    this.scheduleAutoSync();
  }

  forkSessionAtMessage(sessionId: string, assistantMessageId: string): void {
    const orig = this.sessions().find((s) => s.id === sessionId);
    if (!orig) return;
    const cutIdx = orig.messages.findIndex((m) => m.id === assistantMessageId);
    if (cutIdx < 0) return;

    const now = Date.now();
    const forkedMessages = orig.messages.slice(0, cutIdx + 1).map((m, idx) => ({
      ...m,
      id: `m-${now}-f${idx}-${Math.random().toString(36).slice(2, 5)}`,
    }));

    const forked: ChatSession = {
      ...orig,
      id: `ses-${now}-${Math.random().toString(36).slice(2, 7)}`,
      title: `${orig.title} (Fork)`,
      pinned: false,
      parentThreadId: orig.id,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
      dirty: true,
      messages: forkedMessages,
    };

    this.sessions.update((list) => [forked, ...list]);
    this.activeSessionId.set(forked.id);
    this.quotedMessage.set(null);
    this.scheduleAutoSync();
  }

  softDeleteSession(sessionId: string): void {
    const now = Date.now();
    this.sessions.update((list) =>
      list.map((s) =>
        s.id === sessionId ? { ...s, pinned: false, deletedAt: now, updatedAt: now, dirty: true } : s,
      ),
    );
    const remainingActive = this.activeSessions();
    if (remainingActive.length === 0) {
      const fresh = this.createEmptySession(this.selectedLens());
      this.sessions.update((list) => [fresh, ...list]);
      this.activeSessionId.set(fresh.id);
    } else if (this.activeSessionId() === sessionId) {
      this.activeSessionId.set(remainingActive[0].id);
      this.selectedLens.set(remainingActive[0].lens);
    }
    this.scheduleAutoSync();
  }

  restoreSession(sessionId: string): void {
    this.sessions.update((list) =>
      list.map((s) =>
        s.id === sessionId ? { ...s, deletedAt: null, updatedAt: Date.now(), dirty: true } : s,
      ),
    );
    this.activeSessionId.set(sessionId);
    this.scheduleAutoSync();
  }

  permanentDeleteSession(sessionId: string): void {
    this.sessions.update((list) => list.filter((s) => s.id !== sessionId));
    this.persistLocal();
  }

  deleteIndividualMessage(sessionId: string, messageId: string): void {
    this.sessions.update((list) =>
      list.map((s) =>
        s.id === sessionId
          ? {
              ...s,
              updatedAt: Date.now(),
              dirty: true,
              messages: s.messages.filter((m) => m.id !== messageId),
            }
          : s,
      ),
    );
    if (this.quotedMessage()?.messageId === messageId) {
      this.quotedMessage.set(null);
    }
    this.scheduleAutoSync();
  }

  private updateActiveSession(patch: Partial<ChatSession>): void {
    const id = this.activeSession().id;
    this.sessions.update((list) =>
      list.map((s) => (s.id === id ? { ...s, ...patch, updatedAt: Date.now(), dirty: true } : s)),
    );
    this.persistLocal();
  }

  setLens(lens: LensMode): void {
    this.selectedLens.set(lens);
    this.updateActiveSession({ lens });
  }

  setSourceMode(sourceMode: SourceMode): void {
    this.updateActiveSession({ sourceMode });
  }

  setModelId(modelId: string): void {
    this.updateActiveSession({ modelId });
  }

  setReasoningMode(reasoningMode: ReasoningMode): void {
    this.updateActiveSession({ reasoningMode });
  }

  setGroundingProvider(groundingProvider: GroundingProvider): void {
    this.updateActiveSession({ groundingProvider });
  }

  private commitInstructionProfile(next: UserInstructionProfile): void {
    const stamped: UserInstructionProfile = { ...next, updatedAt: Date.now() };
    this.instructionProfile.set(stamped);
    this.persistInstructionProfileLocal();

    const effectiveCustom =
      stamped.mode === 'custom_only'
        ? getActiveCustomEntry(stamped).text
        : stamped.mode === 'preset'
          ? getActivePresetAddon(stamped)
          : '';
    this.updateActiveSession({
      instructionMode: stamped.mode,
      presetInstructionId: stamped.presetId,
      customInstruction: effectiveCustom,
    });

    if (this.oidcUser() && this.isOnline()) {
      this.instructionSyncStatus.set('syncing');
      if (this.instructionSyncTimer) clearTimeout(this.instructionSyncTimer);
      this.instructionSyncTimer = setTimeout(() => {
        void this.pushInstructionProfileRemote();
      }, 450);
    } else {
      this.instructionSyncStatus.set('local');
    }
  }

  async loadRemoteInstructionProfile(): Promise<void> {
    if (!this.oidcUser() || !isPlatformBrowser(this.platformId)) return;
    this.instructionSyncStatus.set('syncing');
    try {
      const res = await firstValueFrom(
        this.http.get<{ storageMode: StorageMode; profile: UserInstructionProfile | null }>(
          `${this.apiBase()}/instructions/profile`,
          this.authOptions(),
        ),
      );
      if (res.profile) {
        const merged = mergeInstructionProfiles(this.instructionProfile(), sanitizeInstructionProfile(res.profile));
        this.instructionProfile.set(merged);
        this.persistInstructionProfileLocal();
        this.updateActiveSession({
          instructionMode: merged.mode,
          presetInstructionId: merged.presetId,
          customInstruction:
            merged.mode === 'custom_only'
              ? getActiveCustomEntry(merged).text
              : merged.mode === 'preset'
                ? getActivePresetAddon(merged)
                : '',
        });
        if (merged.updatedAt > res.profile.updatedAt) {
          await this.pushInstructionProfileRemote();
          return;
        }
      } else {
        await this.pushInstructionProfileRemote();
        return;
      }
      this.instructionSyncStatus.set('synced');
    } catch {
      this.instructionSyncStatus.set('local');
    }
  }

  async pushInstructionProfileRemote(): Promise<void> {
    if (!this.oidcUser() || !isPlatformBrowser(this.platformId) || !this.isOnline()) {
      this.instructionSyncStatus.set('local');
      return;
    }
    this.instructionSyncStatus.set('syncing');
    try {
      await firstValueFrom(
        this.http.put<{ storageMode: StorageMode; profile: UserInstructionProfile }>(
          `${this.apiBase()}/instructions/profile`,
          { profile: this.instructionProfile() },
          this.authOptions(),
        ),
      );
      this.instructionSyncStatus.set('synced');
    } catch {
      this.instructionSyncStatus.set('local');
    }
  }

  setInstructionMode(mode: InstructionMode): void {
    const cur = this.instructionProfile();
    this.commitInstructionProfile({ ...cur, mode });
  }

  setPresetInstruction(presetInstructionId: string): void {
    const cur = this.instructionProfile();
    this.commitInstructionProfile({
      ...cur,
      mode: 'preset',
      presetId: presetInstructionId,
    });
  }

  setActivePresetAddon(text: string): void {
    const cur = this.instructionProfile();
    this.commitInstructionProfile({
      ...cur,
      presetAddons: {
        ...cur.presetAddons,
        [cur.presetId]: text.slice(0, 1500),
      },
    });
  }

  selectCustomInstructionProfile(id: string): void {
    const cur = this.instructionProfile();
    if (!cur.customProfiles.some((c) => c.id === id)) return;
    this.commitInstructionProfile({
      ...cur,
      mode: 'custom_only',
      activeCustomId: id,
    });
  }

  addCustomInstructionProfile(customName?: string): void {
    const cur = this.instructionProfile();
    if (cur.customProfiles.length >= 20) return;
    const now = Date.now();
    const idx = cur.customProfiles.length + 1;
    const labelPrefix = this.prefs.t('Kustom', 'Custom');
    const newId = `custom-${now}-${Math.random().toString(36).slice(2, 5)}`;
    const nextEntry = {
      id: newId,
      name: (customName?.trim() || `${labelPrefix} ${idx}`).slice(0, 48),
      text: '',
      updatedAt: now,
    };
    this.commitInstructionProfile({
      ...cur,
      mode: 'custom_only',
      customProfiles: [...cur.customProfiles, nextEntry],
      activeCustomId: newId,
    });
  }

  renameCustomInstructionProfile(id: string, rawName: string): void {
    const cur = this.instructionProfile();
    const cleaned = rawName.trim().slice(0, 48);
    if (!cleaned) return;
    const now = Date.now();
    this.commitInstructionProfile({
      ...cur,
      customProfiles: cur.customProfiles.map((c) => (c.id === id ? { ...c, name: cleaned, updatedAt: now } : c)),
    });
  }

  updateActiveCustomInstructionText(text: string): void {
    const cur = this.instructionProfile();
    const activeId = cur.activeCustomId;
    const now = Date.now();
    this.commitInstructionProfile({
      ...cur,
      customProfiles: cur.customProfiles.map((c) =>
        c.id === activeId ? { ...c, text: text.slice(0, 2000), updatedAt: now } : c,
      ),
    });
  }

  deleteCustomInstructionProfile(id: string): void {
    const cur = this.instructionProfile();
    if (cur.customProfiles.length <= 1) {
      this.updateActiveCustomInstructionText('');
      return;
    }
    const remaining = cur.customProfiles.filter((c) => c.id !== id);
    const nextActive = cur.activeCustomId === id ? remaining[0].id : cur.activeCustomId;
    this.commitInstructionProfile({
      ...cur,
      customProfiles: remaining,
      activeCustomId: nextActive,
    });
  }

  setCustomInstruction(customInstruction: string): void {
    const mode = this.instructionProfile().mode;
    if (mode === 'custom_only') {
      this.updateActiveCustomInstructionText(customInstruction);
    } else if (mode === 'preset') {
      this.setActivePresetAddon(customInstruction);
    }
  }

  setPersonaId(personaId: string | null): void {
    if (!personaId) {
      this.updateActiveSession({ personaId: null });
      return;
    }
    const found = this.personas().find((p) => p.id === personaId);
    if (found) {
      this.updateActiveSession({
        personaId: found.id,
        modelId: found.defaultModelId || this.activeSession().modelId,
        sourceMode: found.defaultSourceMode || this.activeSession().sourceMode,
        reasoningMode: found.defaultReasoningMode || this.activeSession().reasoningMode,
      });
    } else {
      this.updateActiveSession({ personaId });
    }
  }

  setQuotedMessage(ref: QuotedMessageRef | null): void {
    this.quotedMessage.set(ref);
  }

  clearQuotedMessage(): void {
    this.quotedMessage.set(null);
  }

  async askFromOtherView(prompt: string, sourceMode?: SourceMode): Promise<void> {
    if (sourceMode) {
      this.setSourceMode(sourceMode);
    }
    this.activeSection.set('chat');
    await this.sendChatMessage(prompt);
  }

  async sendChatMessage(rawText: string, turnstileToken?: string): Promise<void> {
    const text = rawText.trim();
    if (!text || this.chatLoading()) return;

    const current = this.activeSession();
    const isNewSession = current.messages.length === 0;
    const activeQuote = this.quotedMessage();

    const userMsg: ChatMessage = {
      id: `m-${Date.now()}-u`,
      role: 'user',
      content: text,
      timestamp: Date.now(),
      quotedMessage: activeQuote ?? null,
    };

    const priorHistory = current.messages.map((m) => ({
      role: m.role,
      content: m.content,
    }));

    const pastThreads = this.activeSessions()
      .filter((s) => s.id !== current.id && s.messages.length > 0)
      .slice(0, 16)
      .map((s) => ({
        id: s.id,
        title: s.title,
        updatedAt: s.updatedAt,
        messages: s.messages.slice(-6).map((m) => ({ role: m.role, content: m.content })),
      }));

    const nextTitle =
      current.messages.length === 0
        ? text.length > 44
          ? `${text.slice(0, 44)}…`
          : text
        : current.title;

    this.sessions.update((list) =>
      list.map((s) =>
        s.id === current.id
          ? {
              ...s,
              title: nextTitle,
              lens: this.selectedLens(),
              updatedAt: Date.now(),
              dirty: true,
              messages: [...s.messages, userMsg],
            }
          : s,
      ),
    );
    this.quotedMessage.set(null);
    this.persistLocal();

    this.chatLoading.set(true);
    this.chatError.set(null);
    this.needsNewSessionTurnstile.set(false);

    const activeProf = this.instructionProfile();
    const effectiveInstructionMode = activeProf.mode;
    const effectivePresetId = effectiveInstructionMode === 'preset' ? activeProf.presetId : '';
    const effectiveCustomInstruction =
      effectiveInstructionMode === 'off'
        ? ''
        : effectiveInstructionMode === 'custom_only'
          ? getActiveCustomEntry(activeProf).text
          : getActivePresetAddon(activeProf);

    try {
      const resp = await firstValueFrom(
        this.http.post<ChatApiResponse>(
          `${this.apiBase()}/chat`,
          {
            threadId: current.id,
            message: text,
            lens: this.selectedLens(),
            uiLang: this.prefs.lang(),
            sourceMode: current.sourceMode,
            modelId: current.modelId,
            reasoningMode: current.reasoningMode,
            groundingProvider: current.groundingProvider,
            instructionMode: effectiveInstructionMode,
            presetInstructionId: effectivePresetId,
            customInstruction: effectiveCustomInstruction,
            personaId: this.oidcUser() ? current.personaId : null,
            quotedMessage: activeQuote ?? undefined,
            history: priorHistory,
            pastThreads,
            uploadedDocChunks: current.sourceMode === 'dokumen' ? this.uploadedDocChunks() : undefined,
            isNewSession,
            turnstileToken,
          },
          this.authOptions(),
        ),
      );

      if (resp.quota) {
        this.quota.set(resp.quota);
      }

      const assistantMsg: ChatMessage = {
        id: `m-${Date.now()}-a`,
        role: 'assistant',
        content: resp.reply,
        timestamp: Date.now(),
        citations: resp.citations ?? [],
        webSources: resp.webSources ?? [],
        deterministicNotes: resp.deterministicNotes ?? [],
        suggestedFollowUps: resp.suggestedFollowUps ?? [],
        modelUsed: resp.modelUsed,
        providerUsed: resp.providerUsed,
        routeReason: resp.routeReason,
        reasoningTrace: resp.reasoningTrace,
        memoryStats: resp.memoryStats,
      };

      this.sessions.update((list) =>
        list.map((s) =>
          s.id === current.id
            ? { ...s, updatedAt: Date.now(), dirty: true, messages: [...s.messages, assistantMsg] }
            : s,
        ),
      );
      this.scheduleAutoSync();
    } catch (err) {
      const httpErr = err as HttpErrorResponse;
      if (typeof httpErr?.error === 'object' && httpErr.error !== null) {
        const errBody = httpErr.error as Record<string, unknown>;
        if (errBody['quota']) {
          this.quota.set(errBody['quota'] as QuotaSnapshot);
        }
        if (errBody['requireTurnstile']) {
          this.needsNewSessionTurnstile.set(true);
        }
      }
      this.chatError.set(
        this.extractErrorMessage(
          err,
          this.prefs.t(
            'Tidak dapat menghubungi asisten AI saat ini. Silakan coba lagi.',
            'Unable to reach the AI assistant right now. Please try again.',
          ),
        ),
      );
    } finally {
      this.chatLoading.set(false);
    }
  }

  async loadPersonas(): Promise<void> {
    if (!this.oidcUser()) return;
    this.personasLoading.set(true);
    try {
      const res = await firstValueFrom(
        this.http.get<{ personas: CustomPersona[] }>(`${this.apiBase()}/personas`, this.authOptions()),
      );
      this.personas.set(res.personas ?? []);
    } catch {
      // Keep existing state
    } finally {
      this.personasLoading.set(false);
    }
  }

  async savePersona(payload: {
    id?: string;
    name: string;
    description: string;
    systemPrompt: string;
    defaultModelId: string;
    defaultSourceMode: SourceMode;
    defaultReasoningMode: ReasoningMode;
    preferredVoice: string;
  }): Promise<CustomPersona | null> {
    try {
      const res = await firstValueFrom(
        this.http.post<{ persona: CustomPersona }>(`${this.apiBase()}/personas`, payload, this.authOptions()),
      );
      this.personas.update((list) => {
        const exists = list.some((p) => p.id === res.persona.id);
        return exists
          ? list.map((p) => (p.id === res.persona.id ? res.persona : p))
          : [res.persona, ...list];
      });
      return res.persona;
    } catch {
      return null;
    }
  }

  async deletePersona(personaId: string): Promise<void> {
    try {
      await firstValueFrom(
        this.http.delete(`${this.apiBase()}/personas/${encodeURIComponent(personaId)}`, this.authOptions()),
      );
      this.personas.update((list) => list.filter((p) => p.id !== personaId));
      if (this.activeSession().personaId === personaId) {
        this.setPersonaId(null);
      }
    } catch {
      // Ignore
    }
  }

  async analyzeDocument(payload: {
    fileName: string;
    mimeType: string;
    base64Data: string;
    question: string;
    mode: 'ringkasan' | 'ekstrak' | 'tanya';
  }): Promise<DocumentAnalysisResult | null> {
    this.docLoading.set(true);
    this.docError.set(null);
    try {
      const res = await firstValueFrom(
        this.http.post<DocumentAnalysisResult & { quota?: QuotaSnapshot }>(
          `${this.apiBase()}/analyze-document`,
          { ...payload, threadId: this.activeSession().id },
          this.authOptions(),
        ),
      );
      if (res.quota) this.quota.set(res.quota);
      this.docResult.set(res);
      if (Array.isArray(res.indexedChunks) && res.indexedChunks.length > 0) {
        this.uploadedDocChunks.update((prev) => {
          const withoutSameFile = prev.filter((c) => c.fileName !== res.fileName);
          return [...res.indexedChunks!, ...withoutSameFile].slice(0, 60);
        });
        this.persistLocal();
      }
      return res;
    } catch (err) {
      this.docError.set(
        this.extractErrorMessage(
          err,
          this.prefs.t(
            'Gagal menganalisis dokumen. Pastikan ukuran berkas maksimal 10 MB dan format didukung.',
            'Failed to analyze document. Ensure file size is under 10 MB and format is supported.',
          ),
        ),
      );
      return null;
    } finally {
      this.docLoading.set(false);
    }
  }

  stopTts(): void {
    if (this.currentAudioEl) {
      this.currentAudioEl.pause();
      this.currentAudioEl = null;
    }
    if (isPlatformBrowser(this.platformId) && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    this.speakingMessageId.set(null);
  }

  async playTts(messageId: string, text: string, voice?: string): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) return;
    if (this.speakingMessageId() === messageId) {
      this.stopTts();
      return;
    }
    this.stopTts();
    this.voiceError.set(null);
    this.speakingMessageId.set(messageId);

    const cleanText = text.replace(/[#*_`>~]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 2200);
    const langTag = this.prefs.lang() === 'en' ? 'en-US' : 'id-ID';
    const defaultVoice = this.prefs.lang() === 'en' ? 'en-US-JennyNeural' : 'id-ID-GadisNeural';

    try {
      const res = await firstValueFrom(
        this.http.post<{ audioBase64: string; mimeType: string; provider: string }>(
          `${this.apiBase()}/voice/tts`,
          { text: cleanText, voice: voice || defaultVoice, lang: langTag },
          this.authOptions(),
        ),
      );
      const audio = new Audio(`data:${res.mimeType};base64,${res.audioBase64}`);
      this.currentAudioEl = audio;
      audio.onended = () => {
        if (this.speakingMessageId() === messageId) this.speakingMessageId.set(null);
      };
      audio.onerror = () => {
        if (this.speakingMessageId() === messageId) this.speakingMessageId.set(null);
      };
      await audio.play();
    } catch {
      if ('speechSynthesis' in window) {
        const utter = new SpeechSynthesisUtterance(cleanText);
        utter.lang = langTag;
        utter.onend = () => {
          if (this.speakingMessageId() === messageId) this.speakingMessageId.set(null);
        };
        utter.onerror = () => {
          if (this.speakingMessageId() === messageId) this.speakingMessageId.set(null);
        };
        window.speechSynthesis.speak(utter);
      } else {
        this.speakingMessageId.set(null);
        this.voiceError.set(
          this.prefs.t(
            'Pemutaran suara tidak didukung di perangkat ini.',
            'Voice playback is not supported on this device.',
          ),
        );
      }
    }
  }

  async transcribeAudio(audioBase64: string, mimeType: string): Promise<string | null> {
    this.voiceError.set(null);
    try {
      const res = await firstValueFrom(
        this.http.post<{ text: string; provider: string }>(
          `${this.apiBase()}/voice/stt`,
          { audioBase64, mimeType },
          this.authOptions(),
        ),
      );
      return res.text?.trim() || null;
    } catch (err) {
      this.voiceError.set(
        this.extractErrorMessage(
          err,
          this.prefs.t('Gagal mengenali suara. Silakan coba lagi.', 'Speech recognition failed. Please try again.'),
        ),
      );
      return null;
    }
  }

  async loadCollabRooms(): Promise<void> {
    if (!this.oidcUser()) {
      this.collabRooms.set([]);
      return;
    }
    try {
      const res = await firstValueFrom(
        this.http.get<{ rooms: CollabRoomSummary[]; canCreate: boolean }>(
          `${this.apiBase()}/collab/rooms`,
          this.authOptions(),
        ),
      );
      this.collabRooms.set(res.rooms ?? []);
    } catch {
      // Keep current list
    }
  }

  async createCollabRoom(payload: {
    title: string;
    visibility: CollabVisibility;
    accessMode: CollabAccessMode;
    pin?: string;
    keyMaxUses?: number;
    allowedEmails?: string[];
    waitingRoomEnabled: boolean;
    allowGuestPrompt: boolean;
    requireNickname: boolean;
    expiresInHours: number;
  }): Promise<CollabRoomSummary | null> {
    this.collabError.set(null);
    try {
      const res = await firstValueFrom(
        this.http.post<{ room: CollabRoomSummary }>(
          `${this.apiBase()}/collab/rooms`,
          payload,
          this.authOptions(),
        ),
      );
      await this.loadCollabRooms();
      return res.room;
    } catch (err) {
      this.collabError.set(
        this.extractErrorMessage(err, this.prefs.t('Gagal membuat ruang kolaborasi.', 'Failed to create room.')),
      );
      return null;
    }
  }

  async updateCollabRoom(
    roomId: string,
    patch: { isActive?: boolean; isRevoked?: boolean; waitingRoomEnabled?: boolean; allowGuestPrompt?: boolean },
  ): Promise<void> {
    this.collabError.set(null);
    try {
      await firstValueFrom(
        this.http.patch(`${this.apiBase()}/collab/rooms/${encodeURIComponent(roomId)}`, patch, this.authOptions()),
      );
      await this.loadCollabRooms();
    } catch (err) {
      this.collabError.set(
        this.extractErrorMessage(err, this.prefs.t('Gagal memperbarui pengaturan ruang.', 'Failed to update room.')),
      );
    }
  }

  async joinCollabRoom(payload: {
    roomCode: string;
    nickname?: string;
    pin?: string;
    accessKey?: string;
  }): Promise<{ ok: boolean; decisionStatus?: string; roomPreview?: Partial<CollabRoomSummary> }> {
    this.collabError.set(null);
    try {
      const res = await firstValueFrom(
        this.http.post<{
          status: 'admitted' | 'waiting_room';
          isOwner: boolean;
          room: CollabRoomSummary;
        }>(`${this.apiBase()}/collab/rooms/join`, payload, this.authOptions()),
      );

      const displayName =
        this.oidcUser()?.name || payload.nickname?.trim() || `Guest-${Math.floor(100 + Math.random() * 899)}`;
      this.activeCollabRoom.set(res.room);
      this.collabRoleIsOwner.set(res.isOwner);
      this.collabNickname.set(displayName);
      this.collabMessages.set([]);
      this.collabParticipants.set([]);
      this.collabWaitingQueue.set([]);

      this.connectCollabWs({
        roomId: res.room.id,
        name: displayName,
        isOwner: res.isOwner,
        isGuest: !this.oidcUser(),
        waiting: res.status === 'waiting_room' && !res.isOwner,
      });
      return { ok: true };
    } catch (err) {
      const httpErr = err as HttpErrorResponse;
      const body =
        typeof httpErr?.error === 'object' && httpErr.error !== null
          ? (httpErr.error as Record<string, unknown>)
          : {};
      this.collabError.set(
        this.extractErrorMessage(err, this.prefs.t('Gagal bergabung ke ruang kolaborasi.', 'Failed to join room.')),
      );
      return {
        ok: false,
        decisionStatus: typeof body['decisionStatus'] === 'string' ? body['decisionStatus'] : undefined,
        roomPreview: (body['roomPreview'] as Partial<CollabRoomSummary> | undefined) ?? undefined,
      };
    }
  }

  private connectCollabWs(params: {
    roomId: string;
    name: string;
    isOwner: boolean;
    isGuest: boolean;
    waiting: boolean;
  }): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.closeCollabSocketOnly();
    this.collabWsParams = params;
    this.collabStatus.set(params.waiting ? 'waiting' : 'connecting');

    const clientId = this.collabClientId() || `cli-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    this.collabClientId.set(clientId);

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const qs = new URLSearchParams({
      clientId,
      name: params.name,
      isOwner: params.isOwner ? '1' : '0',
      isGuest: params.isGuest ? '1' : '0',
      waiting: params.waiting ? '1' : '0',
    });
    const wsUrl = `${proto}//${window.location.host}${this.apiBase()}/collab/rooms/${encodeURIComponent(params.roomId)}/ws?${qs.toString()}`;

    const ws = new WebSocket(wsUrl);
    this.collabWs = ws;

    ws.onmessage = (ev) => {
      try {
        const data = JSON.parse(String(ev.data)) as Record<string, unknown>;
        const type = String(data['type'] ?? '');
        if (type === 'room:waiting') {
          this.collabStatus.set('waiting');
        } else if (type === 'room:denied') {
          this.collabStatus.set('denied');
          this.collabError.set(String(data['reason'] ?? 'Access denied by host.'));
          this.collabWsParams = null;
        } else if (type === 'room:init') {
          this.collabStatus.set('connected');
          this.collabParticipants.set((data['participants'] as CollabParticipant[]) ?? []);
          this.collabWaitingQueue.set((data['waitingQueue'] as CollabParticipant[]) ?? []);
          this.collabMessages.set((data['messages'] as CollabLiveMessage[]) ?? []);
        } else if (type === 'presence:update') {
          this.collabParticipants.set((data['participants'] as CollabParticipant[]) ?? []);
        } else if (type === 'room:waiting_update') {
          this.collabWaitingQueue.set((data['waitingQueue'] as CollabParticipant[]) ?? []);
        } else if (type === 'message:new') {
          const msg = data['message'] as CollabLiveMessage | undefined;
          if (msg) {
            this.collabMessages.update((list) => (list.some((m) => m.id === msg.id) ? list : [...list, msg]));
          }
        }
      } catch {
        // Ignore malformed frame
      }
    };

    ws.onclose = () => {
      if (this.collabWsParams && this.collabStatus() === 'connected') {
        this.collabReconnectTimer = setTimeout(() => {
          if (this.collabWsParams) {
            this.connectCollabWs({ ...this.collabWsParams, waiting: false });
          }
        }, 2000);
      }
    };
  }

  sendCollabUserMessage(content: string): void {
    const clean = content.trim();
    if (!clean || !this.collabWs || this.collabWs.readyState !== WebSocket.OPEN) return;
    this.collabWs.send(
      JSON.stringify({
        type: 'message:send',
        id: `cm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        content: clean,
      }),
    );
  }

  async askAiInCollabRoom(promptText: string): Promise<void> {
    const clean = promptText.trim();
    if (!clean || this.collabAiBusy() || !this.collabWs || this.collabWs.readyState !== WebSocket.OPEN) return;

    this.sendCollabUserMessage(clean);
    this.collabAiBusy.set(true);
    this.collabError.set(null);

    try {
      const history = this.collabMessages()
        .slice(-10)
        .filter((m) => m.role === 'user' || m.role === 'assistant')
        .map((m) => ({
          role: m.role as 'user' | 'assistant',
          content: m.role === 'user' ? `${m.senderName}: ${m.content}` : m.content,
        }));

      const resp = await firstValueFrom(
        this.http.post<ChatApiResponse>(
          `${this.apiBase()}/chat`,
          {
            message: clean,
            lens: this.selectedLens(),
            uiLang: this.prefs.lang(),
            sourceMode: 'korpus',
            modelId: this.activeSession().modelId,
            reasoningMode: this.activeSession().reasoningMode,
            history,
          },
          this.authOptions(),
        ),
      );
      if (resp.quota) this.quota.set(resp.quota);

      if (this.collabWs && this.collabWs.readyState === WebSocket.OPEN) {
        this.collabWs.send(
          JSON.stringify({
            type: 'ai:broadcast',
            id: `cm-ai-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            content: resp.reply,
            modelUsed: resp.modelUsed,
          }),
        );
      }
    } catch (err) {
      this.collabError.set(
        this.extractErrorMessage(
          err,
          this.prefs.t('Gagal meminta jawaban AI untuk ruang kolaborasi.', 'Failed to request AI reply for the room.'),
        ),
      );
    } finally {
      this.collabAiBusy.set(false);
    }
  }

  admitWaitingGuest(clientId: string): void {
    if (!this.collabWs || this.collabWs.readyState !== WebSocket.OPEN) return;
    this.collabWs.send(JSON.stringify({ type: 'host:admit', clientId }));
  }

  denyWaitingGuest(clientId: string): void {
    if (!this.collabWs || this.collabWs.readyState !== WebSocket.OPEN) return;
    this.collabWs.send(JSON.stringify({ type: 'host:deny', clientId }));
  }

  disconnectCollabRoom(): void {
    this.collabWsParams = null;
    this.closeCollabSocketOnly();
    this.activeCollabRoom.set(null);
    this.collabStatus.set('idle');
    this.collabParticipants.set([]);
    this.collabWaitingQueue.set([]);
    this.collabMessages.set([]);
    this.collabError.set(null);
  }

  private closeCollabSocketOnly(): void {
    if (this.collabReconnectTimer) {
      clearTimeout(this.collabReconnectTimer);
      this.collabReconnectTimer = null;
    }
    if (this.collabWs) {
      try {
        this.collabWs.onclose = null;
        this.collabWs.close();
      } catch {
        // Ignore
      }
      this.collabWs = null;
    }
  }

  private extractErrorMessage(err: unknown, fallback: string): string {
    const httpErr = err as HttpErrorResponse;
    if (typeof httpErr?.error === 'object' && httpErr.error !== null && 'error' in httpErr.error) {
      return String((httpErr.error as Record<string, unknown>)['error']);
    }
    return fallback;
  }
}
