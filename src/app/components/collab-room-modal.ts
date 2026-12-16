import { isPlatformBrowser } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, PLATFORM_ID, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { CollabAccessMode, CollabRoomSummary, CollabVisibility } from '../models/zodiac.models';
import { UiPrefs } from '../services/ui-prefs';
import { ZodiacStore } from '../services/zodiac-store';

@Component({
  selector: 'app-collab-room-modal',
  imports: [ReactiveFormsModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'close()' },
  template: `
    <div
      class="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="collab-modal-title"
      tabindex="-1"
      (click)="onBackdropClick($event)"
      (keydown.escape)="close()"
    >
      <div
        class="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden"
      >
        <!-- Header -->
        <div class="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h2 id="collab-modal-title" class="font-display text-lg font-semibold text-slate-950">
              {{ prefs.t('Ruang Diskusi Kolaboratif Real-Time', 'Real-Time Collaborative Chatroom') }}
            </h2>
            <p class="text-xs text-slate-500 mt-0.5">
              {{
                prefs.t(
                  'Diskusikan bahasa zodiak dan ajukan pertanyaan ke AI bersama teman dalam satu ruang langsung.',
                  'Explore zodiac insights and prompt the AI together with friends in a live shared room.'
                )
              }}
            </p>
          </div>
          <button
            type="button"
            (click)="close()"
            [attr.aria-label]="prefs.t('Tutup ruang kolaborasi', 'Close collaborative room')"
            class="p-2 text-slate-400 hover:text-slate-700 rounded-lg min-h-[38px] min-w-[38px] flex items-center justify-center"
          >
            <mat-icon class="!text-[20px] !w-[20px] !h-[20px]">close</mat-icon>
          </button>
        </div>

        <div class="p-5 overflow-y-auto flex-1 space-y-5">
          @if (store.collabError()) {
            <div role="alert" class="text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
              {{ store.collabError() }}
            </div>
          }

          <!-- ACTIVE LIVE ROOM VIEW -->
          @if (store.activeCollabRoom(); as room) {
            <div class="space-y-4">
              <div class="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div class="flex items-center gap-2">
                    <h3 class="font-display text-base font-semibold text-slate-950">{{ room.title }}</h3>
                    <span class="font-mono text-xs font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200">
                      {{ room.joinCode }}
                    </span>
                  </div>
                  <div class="text-xs text-slate-500 mt-0.5">
                    {{ store.collabParticipants().length }}
                    {{ prefs.t('peserta aktif', 'active participants') }}
                    ·
                    {{
                      store.collabStatus() === 'waiting'
                        ? prefs.t('Menunggu persetujuan host…', 'Waiting for host approval…')
                        : store.collabStatus() === 'connected'
                          ? prefs.t('Terhubung langsung', 'Connected live')
                          : prefs.t('Menghubungkan…', 'Connecting…')
                    }}
                  </div>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    (click)="copyInviteLink(room.joinCode)"
                    class="inline-flex items-center gap-1.5 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs font-medium px-3 py-2 rounded-lg min-h-[38px]"
                  >
                    <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">link</mat-icon>
                    <span>{{ copiedInvite() ? prefs.t('Tautan Tersalin!', 'Link Copied!') : prefs.t('Salin Tautan', 'Copy Invite Link') }}</span>
                  </button>
                  <button
                    type="button"
                    (click)="store.disconnectCollabRoom()"
                    class="inline-flex items-center gap-1.5 bg-white hover:bg-rose-50 border border-slate-300 text-rose-700 text-xs font-medium px-3 py-2 rounded-lg min-h-[38px]"
                  >
                    <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">exit_to_app</mat-icon>
                    <span>{{ prefs.t('Keluar Ruang', 'Leave Room') }}</span>
                  </button>
                </div>
              </div>

              @if (store.collabStatus() === 'waiting') {
                <div class="border border-amber-200 bg-amber-50 rounded-xl p-6 text-center space-y-2">
                  <mat-icon class="!text-[32px] !w-[32px] !h-[32px] text-amber-700">hourglass_top</mat-icon>
                  <div class="text-sm font-semibold text-amber-900">
                    {{ prefs.t('Anda berada di Ruang Tunggu', 'You are in the Waiting Room') }}
                  </div>
                  <p class="text-xs text-amber-800 max-w-md mx-auto">
                    {{ prefs.t('Host ruang akan segera mengizinkan Anda masuk ke percakapan.', 'The room host will admit you into the conversation shortly.') }}
                  </p>
                </div>
              } @else {
                <div class="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_220px] gap-4">
                  <!-- Live Messages + Input -->
                  <div class="border border-slate-200 rounded-xl flex flex-col h-[380px] overflow-hidden">
                    <div class="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/40">
                      @for (msg of store.collabMessages(); track msg.id) {
                        <div
                          class="rounded-xl px-3.5 py-2.5 text-sm leading-relaxed"
                          [class.bg-blue-50]="msg.role === 'assistant'"
                          [class.border]="true"
                          [class.border-blue-200]="msg.role === 'assistant'"
                          [class.bg-white]="msg.role === 'user'"
                          [class.border-slate-200]="msg.role === 'user'"
                          [class.bg-slate-100]="msg.role === 'system'"
                          [class.border-transparent]="msg.role === 'system'"
                        >
                          <div class="flex items-center justify-between gap-2 text-[11px] text-slate-500 mb-1">
                            <span class="font-semibold text-slate-800">{{ msg.senderName }}</span>
                            @if (msg.modelUsed) {
                              <span class="font-mono">{{ msg.modelUsed }}</span>
                            }
                          </div>
                          <div class="whitespace-pre-wrap text-slate-800">{{ msg.content }}</div>
                        </div>
                      } @empty {
                        <p class="text-xs text-slate-500 text-center py-10">
                          {{ prefs.t('Ruang siap digunakan. Kirim pesan diskusi atau tekan Tanya AI.', 'Room is ready. Send a chat message or click Ask AI.') }}
                        </p>
                      }
                    </div>

                    <form (submit)="onSendCollabMessage($event)" class="p-3 border-t border-slate-200 bg-white flex flex-wrap gap-2">
                      <input
                        type="text"
                        [formControl]="liveMessageControl"
                        [placeholder]="prefs.t('Ketik pesan untuk ruang atau pertanyaan ke AI…', 'Type a message for the room or a question for AI…')"
                        class="flex-1 min-w-[180px] bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-900 min-h-[40px]"
                      />
                      <button
                        type="submit"
                        class="inline-flex items-center gap-1 bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium px-3.5 py-2 rounded-lg min-h-[40px]"
                      >
                        <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">send</mat-icon>
                        <span>{{ prefs.t('Kirim', 'Send') }}</span>
                      </button>
                      @if (store.collabRoleIsOwner() || room.allowGuestPrompt) {
                        <button
                          type="button"
                          (click)="onAskAiInRoom()"
                          [disabled]="store.collabAiBusy()"
                          class="inline-flex items-center gap-1 bg-blue-800 hover:bg-blue-900 disabled:bg-slate-300 text-white text-xs font-medium px-3.5 py-2 rounded-lg min-h-[40px]"
                        >
                          <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">auto_awesome</mat-icon>
                          <span>{{ store.collabAiBusy() ? prefs.t('AI Berpikir…', 'AI Thinking…') : prefs.t('Tanya AI', 'Ask AI') }}</span>
                        </button>
                      }
                    </form>
                  </div>

                  <!-- Participants & Host Waiting Queue -->
                  <div class="border border-slate-200 rounded-xl p-3.5 space-y-4 bg-slate-50/50">
                    <div>
                      <div class="text-xs font-semibold text-slate-600 mb-2">
                        {{ prefs.t('Peserta Aktif', 'Participants') }} ({{ store.collabParticipants().length }})
                      </div>
                      <ul class="space-y-1.5 text-xs">
                        @for (p of store.collabParticipants(); track p.clientId) {
                          <li class="flex items-center justify-between gap-2 text-slate-800">
                            <span class="truncate">{{ p.name }}</span>
                            @if (p.isOwner) {
                              <span class="text-[10px] font-semibold text-blue-800">Host</span>
                            }
                          </li>
                        }
                      </ul>
                    </div>

                    @if (store.collabRoleIsOwner() && store.collabWaitingQueue().length > 0) {
                      <div class="border-t border-slate-200 pt-3 space-y-2">
                        <div class="text-xs font-semibold text-amber-800">
                          {{ prefs.t('Ruang Tunggu', 'Waiting Room') }} ({{ store.collabWaitingQueue().length }})
                        </div>
                        @for (w of store.collabWaitingQueue(); track w.clientId) {
                          <div class="bg-white border border-slate-200 rounded-lg p-2 space-y-1.5">
                            <div class="text-xs font-medium text-slate-900 truncate">{{ w.name }}</div>
                            <div class="flex gap-1.5">
                              <button
                                type="button"
                                (click)="store.admitWaitingGuest(w.clientId)"
                                class="flex-1 text-[11px] font-medium bg-emerald-700 text-white rounded px-2 py-1"
                              >
                                {{ prefs.t('Izinkan', 'Admit') }}
                              </button>
                              <button
                                type="button"
                                (click)="store.denyWaitingGuest(w.clientId)"
                                class="flex-1 text-[11px] font-medium bg-rose-600 text-white rounded px-2 py-1"
                              >
                                {{ prefs.t('Tolak', 'Deny') }}
                              </button>
                            </div>
                          </div>
                        }
                      </div>
                    }
                  </div>
                </div>
              }
            </div>
          } @else {
            <!-- LOBBY: JOIN OR CREATE ROOM -->
            <div class="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
              <!-- Join Existing Room -->
              <form [formGroup]="joinForm" (submit)="onJoinRoom($event)" class="border border-slate-200 rounded-xl p-4 space-y-3.5 bg-slate-50/40">
                <h3 class="font-display text-base font-semibold text-slate-950">
                  {{ prefs.t('Gabung ke Ruang Diskusi', 'Join a Collaborative Room') }}
                </h3>
                <p class="text-xs text-slate-600">
                  {{ prefs.t('Siapa saja dapat bergabung melalui tautan undangan atau kode akses 6 karakter.', 'Anyone can join via invite link or a 6-character join code.') }}
                </p>

                <div>
                  <label for="collab-join-code" class="block text-xs font-medium text-slate-600 mb-1">
                    {{ prefs.t('Kode Ruang (6 karakter)', 'Room Code (6 chars)') }}
                  </label>
                  <input
                    id="collab-join-code"
                    type="text"
                    formControlName="roomCode"
                    placeholder="ABC123"
                    class="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono uppercase tracking-wider text-slate-900 min-h-[42px]"
                  />
                </div>

                <div>
                  <label for="collab-nickname" class="block text-xs font-medium text-slate-600 mb-1">
                    {{ prefs.t('Nama Panggilan', 'Display Nickname') }}
                  </label>
                  <input
                    id="collab-nickname"
                    type="text"
                    formControlName="nickname"
                    [placeholder]="prefs.t('Nama Anda di ruang diskusi', 'Your name in the room')"
                    class="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-900 min-h-[42px]"
                  />
                </div>

                @if (needsPin()) {
                  <div>
                    <label for="collab-pin" class="block text-xs font-medium text-amber-800 mb-1">
                      {{ prefs.t('PIN Ruang Diperlukan', 'Room PIN Required') }}
                    </label>
                    <input
                      id="collab-pin"
                      type="password"
                      formControlName="pin"
                      placeholder="••••"
                      class="w-full bg-white border border-amber-400 rounded-lg px-3 py-2 text-sm font-mono text-slate-900 min-h-[42px]"
                    />
                  </div>
                }

                @if (needsAccessKey()) {
                  <div>
                    <label for="collab-key" class="block text-xs font-medium text-amber-800 mb-1">
                      {{ prefs.t('Kunci Akses Diperlukan', 'Access Key Required') }}
                    </label>
                    <input
                      id="collab-key"
                      type="text"
                      formControlName="accessKey"
                      placeholder="KEY-XXXXXX"
                      class="w-full bg-white border border-amber-400 rounded-lg px-3 py-2 text-sm font-mono text-slate-900 min-h-[42px]"
                    />
                  </div>
                }

                <button
                  type="submit"
                  [disabled]="joining()"
                  class="w-full inline-flex items-center justify-center gap-1.5 bg-blue-800 hover:bg-blue-900 disabled:bg-slate-300 text-white text-sm font-medium px-4 py-2.5 rounded-lg min-h-[42px]"
                >
                  <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">meeting_room</mat-icon>
                  <span>{{ joining() ? prefs.t('Bergabung…', 'Joining…') : prefs.t('Masuk Ruang', 'Join Room') }}</span>
                </button>
              </form>

              <!-- Create Room (OIDC Host Only) -->
              <div class="border border-slate-200 rounded-xl p-4 space-y-3.5">
                <h3 class="font-display text-base font-semibold text-slate-950">
                  {{ prefs.t('Buat Ruang Baru', 'Create New Room') }}
                </h3>

                @if (!store.oidcUser()) {
                  <p class="text-xs text-slate-600 leading-relaxed">
                    {{
                      prefs.t(
                        'Membuat ruang kolaborasi dengan kontrol privasi (PIN, Kunci Akses, Daftar Email, Ruang Tunggu) membutuhkan masuk menggunakan VZ Account.',
                        'Creating a collaborative room with privacy controls (PIN, Access Key, Email Allowlist, Waiting Room) requires signing in with VZ Account.'
                      )
                    }}
                  </p>
                  <button
                    type="button"
                    (click)="openLogin()"
                    class="inline-flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-medium px-4 py-2.5 rounded-lg min-h-[42px]"
                  >
                    <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">login</mat-icon>
                    <span>{{ prefs.t('Masuk dengan VZ Account', 'Sign in with VZ Account') }}</span>
                  </button>
                } @else {
                  <form [formGroup]="createForm" (submit)="onCreateRoom($event)" class="space-y-3">
                    <div>
                      <label for="create-title" class="block text-xs font-medium text-slate-600 mb-1">
                        {{ prefs.t('Judul Ruang', 'Room Title') }}
                      </label>
                      <input
                        id="create-title"
                        type="text"
                        formControlName="title"
                        [placeholder]="prefs.t('Bedah Peta Kelahiran Bersama', 'Group Birth Chart Study')"
                        class="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-900 min-h-[40px]"
                      />
                    </div>

                    <div class="grid grid-cols-2 gap-2.5">
                      <div>
                        <label for="create-vis" class="block text-xs font-medium text-slate-600 mb-1">
                          {{ prefs.t('Visibilitas', 'Visibility') }}
                        </label>
                        <select
                          id="create-vis"
                          formControlName="visibility"
                          class="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-xs text-slate-900 min-h-[40px]"
                        >
                          <option value="unlisted">{{ prefs.t('Tautan Saja', 'Unlisted') }}</option>
                          <option value="public">{{ prefs.t('Publik', 'Public') }}</option>
                          <option value="private">{{ prefs.t('Privat', 'Private') }}</option>
                        </select>
                      </div>
                      <div>
                        <label for="create-access" class="block text-xs font-medium text-slate-600 mb-1">
                          {{ prefs.t('Kontrol Akses', 'Access Mode') }}
                        </label>
                        <select
                          id="create-access"
                          formControlName="accessMode"
                          class="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-xs text-slate-900 min-h-[40px]"
                        >
                          <option value="open">{{ prefs.t('Terbuka (Kode/Link)', 'Open (Code/Link)') }}</option>
                          <option value="pin">PIN</option>
                          <option value="key">{{ prefs.t('Kunci Akses', 'Access Key') }}</option>
                          <option value="allowlist">{{ prefs.t('Daftar Email', 'Email Allowlist') }}</option>
                        </select>
                      </div>
                    </div>

                    @if (createForm.controls.accessMode.value === 'pin') {
                      <div>
                        <label for="create-pin" class="block text-xs font-medium text-slate-600 mb-1">
                          {{ prefs.t('PIN Ruang (4–8 karakter)', 'Room PIN (4–8 chars)') }}
                        </label>
                        <input
                          id="create-pin"
                          type="text"
                          formControlName="pin"
                          placeholder="2026"
                          class="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono text-slate-900 min-h-[40px]"
                        />
                      </div>
                    }

                    @if (createForm.controls.accessMode.value === 'allowlist') {
                      <div>
                        <label for="create-emails" class="block text-xs font-medium text-slate-600 mb-1">
                          {{ prefs.t('Email Diizinkan (pisahkan koma)', 'Allowed Emails (comma-separated)') }}
                        </label>
                        <input
                          id="create-emails"
                          type="text"
                          formControlName="allowedEmails"
                          placeholder="alice@example.com, bob@example.com"
                          class="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 min-h-[40px]"
                        />
                      </div>
                    }

                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-700 pt-1">
                      <label class="flex items-center gap-2 cursor-pointer">
                        <input type="checkbox" formControlName="waitingRoomEnabled" class="rounded" />
                        <span>{{ prefs.t('Aktifkan Ruang Tunggu', 'Enable Waiting Room') }}</span>
                      </label>
                      <label class="flex items-center gap-2 cursor-pointer">
                        <input type="checkbox" formControlName="allowGuestPrompt" class="rounded" />
                        <span>{{ prefs.t('Tamu boleh Tanya AI', 'Guests can prompt AI') }}</span>
                      </label>
                    </div>

                    <button
                      type="submit"
                      [disabled]="creatingRoom()"
                      class="w-full inline-flex items-center justify-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-medium px-4 py-2.5 rounded-lg min-h-[42px]"
                    >
                      <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">add_circle</mat-icon>
                      <span>{{ creatingRoom() ? prefs.t('Membuat…', 'Creating…') : prefs.t('Buat & Masuk Ruang', 'Create & Enter Room') }}</span>
                    </button>
                  </form>

                  @if (createdKeyBanner()) {
                    <div class="text-xs bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-lg p-3">
                      {{ prefs.t('Kunci akses ruang:', 'Room access key:') }}
                      <strong class="font-mono select-all">{{ createdKeyBanner() }}</strong>
                    </div>
                  }

                  @if (store.collabRooms().length > 0) {
                    <div class="border-t border-slate-200 pt-3 space-y-2">
                      <div class="text-xs font-semibold text-slate-600">
                        {{ prefs.t('Ruang Milik Anda', 'Your Rooms') }}
                      </div>
                      @for (r of store.collabRooms(); track r.id) {
                        <div class="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs">
                          <div class="min-w-0">
                            <div class="font-semibold text-slate-900 truncate">{{ r.title }}</div>
                            <div class="font-mono text-[11px] text-slate-500">{{ r.joinCode }} · {{ r.accessMode }}</div>
                          </div>
                          <div class="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              (click)="quickJoinOwnedRoom(r)"
                              class="px-2.5 py-1 rounded bg-blue-800 text-white text-[11px] font-medium"
                            >
                              {{ prefs.t('Buka', 'Open') }}
                            </button>
                            <button
                              type="button"
                              (click)="store.updateCollabRoom(r.id, { isRevoked: true, isActive: false })"
                              class="px-2 py-1 rounded border border-slate-300 text-rose-700 text-[11px]"
                            >
                              {{ prefs.t('Tutup', 'Close') }}
                            </button>
                          </div>
                        </div>
                      }
                    </div>
                  }
                }
              </div>
            </div>
          }
        </div>
      </div>
    </div>
  `,
})
export class CollabRoomModal {
  protected readonly store = inject(ZodiacStore);
  protected readonly prefs = inject(UiPrefs);
  private readonly platformId = inject(PLATFORM_ID);

  readonly joining = signal(false);
  readonly creatingRoom = signal(false);
  readonly needsPin = signal(false);
  readonly needsAccessKey = signal(false);
  readonly copiedInvite = signal(false);
  readonly createdKeyBanner = signal<string | null>(null);

  readonly liveMessageControl = new FormControl('', { nonNullable: true });

  readonly joinForm = new FormGroup({
    roomCode: new FormControl('', { nonNullable: true }),
    nickname: new FormControl('', { nonNullable: true }),
    pin: new FormControl('', { nonNullable: true }),
    accessKey: new FormControl('', { nonNullable: true }),
  });

  readonly createForm = new FormGroup({
    title: new FormControl('', { nonNullable: true }),
    visibility: new FormControl<CollabVisibility>('unlisted', { nonNullable: true }),
    accessMode: new FormControl<CollabAccessMode>('open', { nonNullable: true }),
    pin: new FormControl('', { nonNullable: true }),
    allowedEmails: new FormControl('', { nonNullable: true }),
    waitingRoomEnabled: new FormControl(false, { nonNullable: true }),
    allowGuestPrompt: new FormControl(true, { nonNullable: true }),
    requireNickname: new FormControl(true, { nonNullable: true }),
    expiresInHours: new FormControl(24, { nonNullable: true }),
  });

  constructor() {
    const prefill = this.store.pendingRoomCode();
    if (prefill) {
      this.joinForm.controls.roomCode.setValue(prefill.toUpperCase());
      this.store.pendingRoomCode.set('');
    }
  }

  async onJoinRoom(event: Event): Promise<void> {
    event.preventDefault();
    const val = this.joinForm.getRawValue();
    if (!val.roomCode.trim()) return;
    this.joining.set(true);
    try {
      const res = await this.store.joinCollabRoom({
        roomCode: val.roomCode.trim().toUpperCase(),
        nickname: val.nickname.trim() || undefined,
        pin: val.pin.trim() || undefined,
        accessKey: val.accessKey.trim() || undefined,
      });
      if (!res.ok) {
        if (res.decisionStatus === 'pin_required') this.needsPin.set(true);
        if (res.decisionStatus === 'key_required') this.needsAccessKey.set(true);
      } else {
        this.needsPin.set(false);
        this.needsAccessKey.set(false);
      }
    } finally {
      this.joining.set(false);
    }
  }

  async onCreateRoom(event: Event): Promise<void> {
    event.preventDefault();
    const val = this.createForm.getRawValue();
    const title = val.title.trim() || this.prefs.t('Diskusi Zodiak Bersama', 'Group Zodiac Discussion');
    const emails = val.allowedEmails
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    this.creatingRoom.set(true);
    this.createdKeyBanner.set(null);
    try {
      const room = await this.store.createCollabRoom({
        title,
        visibility: val.visibility,
        accessMode: val.accessMode,
        pin: val.pin.trim() || undefined,
        allowedEmails: emails.length > 0 ? emails : undefined,
        waitingRoomEnabled: val.waitingRoomEnabled,
        allowGuestPrompt: val.allowGuestPrompt,
        requireNickname: val.requireNickname,
        expiresInHours: val.expiresInHours,
      });
      if (room) {
        if (room.generatedAccessKey) {
          this.createdKeyBanner.set(room.generatedAccessKey);
        }
        await this.store.joinCollabRoom({
          roomCode: room.joinCode,
          nickname: this.store.oidcUser()?.name,
        });
      }
    } finally {
      this.creatingRoom.set(false);
    }
  }

  async quickJoinOwnedRoom(r: CollabRoomSummary): Promise<void> {
    await this.store.joinCollabRoom({
      roomCode: r.joinCode,
      nickname: this.store.oidcUser()?.name,
    });
  }

  onSendCollabMessage(event: Event): void {
    event.preventDefault();
    const text = this.liveMessageControl.value.trim();
    if (!text) return;
    this.store.sendCollabUserMessage(text);
    this.liveMessageControl.setValue('');
  }

  async onAskAiInRoom(): Promise<void> {
    const text = this.liveMessageControl.value.trim();
    if (!text) return;
    this.liveMessageControl.setValue('');
    await this.store.askAiInCollabRoom(text);
  }

  async copyInviteLink(joinCode: string): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) return;
    const url = `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(joinCode)}`;
    try {
      await navigator.clipboard.writeText(url);
      this.copiedInvite.set(true);
      setTimeout(() => this.copiedInvite.set(false), 1800);
    } catch {
      // Ignore
    }
  }

  openLogin(): void {
    this.close();
    this.store.openAccessModal();
  }

  close(): void {
    this.store.collabModalOpen.set(false);
  }

  onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.close();
    }
  }
}
