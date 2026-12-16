import { randomBytesWeb, sha256HexWeb, timingSafeEqualStrings } from './auth-session';

export type CollabVisibility = 'public' | 'unlisted' | 'private';
export type CollabAccessMode = 'open' | 'pin' | 'key' | 'allowlist';

export interface CollabAccessKey {
  id: string;
  label: string;
  keyHash: string;
  maxUses: number;
  usedCount: number;
  revoked: boolean;
}

export interface CollabRoomPolicySpec {
  id: string;
  joinCode: string;
  ownerOidcSub: string;
  ownerName: string;
  title: string;
  visibility: CollabVisibility;
  accessMode: CollabAccessMode;
  pinHash: string | null;
  waitingRoomEnabled: boolean;
  allowGuestPrompt: boolean;
  requireNickname: boolean;
  allowedEmails: string[];
  accessKeys: CollabAccessKey[];
  isActive: boolean;
  isRevoked: boolean;
  expiresAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface CollabJoinInput {
  isOwner: boolean;
  isAuthenticatedOidc: boolean;
  userEmail?: string | null;
  guestNickname?: string | null;
  pin?: string | null;
  accessKey?: string | null;
  nowMs?: number;
}

export type CollabAccessDecisionStatus =
  | 'admitted'
  | 'waiting_room'
  | 'revoked'
  | 'expired'
  | 'locked'
  | 'auth_required'
  | 'nickname_required'
  | 'pin_required'
  | 'pin_invalid'
  | 'key_required'
  | 'key_invalid'
  | 'not_in_allowlist';

export interface CollabAccessDecision {
  allowed: boolean;
  status: CollabAccessDecisionStatus;
  reason: string;
  matchedAccessKeyId?: string;
}

const JOIN_CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export function generateCollabJoinCode(): string {
  const bytes = randomBytesWeb(6);
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += JOIN_CODE_ALPHABET[bytes[i] % JOIN_CODE_ALPHABET.length];
  }
  return code;
}

export async function hashSecretValue(secret: string): Promise<string> {
  return sha256HexWeb(`zodiak-room:${secret.trim()}`);
}

export async function evaluateCollabAccess(
  room: CollabRoomPolicySpec,
  input: CollabJoinInput,
): Promise<CollabAccessDecision> {
  const now = input.nowMs ?? Date.now();

  if (room.isRevoked) {
    return { allowed: false, status: 'revoked', reason: 'Ruang kolaborasi ini telah dicabut oleh host.' };
  }
  if (room.expiresAt !== null && now > room.expiresAt) {
    return { allowed: false, status: 'expired', reason: 'Masa aktif ruang kolaborasi ini sudah berakhir.' };
  }

  if (input.isOwner) {
    return { allowed: true, status: 'admitted', reason: 'Host ruang diizinkan masuk langsung.' };
  }

  if (!room.isActive) {
    return { allowed: false, status: 'locked', reason: 'Ruang sedang dikunci sementara oleh host.' };
  }

  if (room.visibility === 'private' && !input.isAuthenticatedOidc) {
    return {
      allowed: false,
      status: 'auth_required',
      reason: 'Ruang privat mengharuskan peserta masuk dengan VZ Account.',
    };
  }

  if (room.requireNickname && !input.isAuthenticatedOidc && !(input.guestNickname?.trim())) {
    return {
      allowed: false,
      status: 'nickname_required',
      reason: 'Masukkan nama panggilan terlebih dahulu sebelum bergabung.',
    };
  }

  let matchedAccessKeyId: string | undefined;

  if (room.accessMode === 'pin') {
    if (!input.pin?.trim()) {
      return { allowed: false, status: 'pin_required', reason: 'Ruang ini dilindungi PIN.' };
    }
    const candidateHash = await hashSecretValue(input.pin);
    if (!room.pinHash || !timingSafeEqualStrings(candidateHash, room.pinHash)) {
      return { allowed: false, status: 'pin_invalid', reason: 'PIN ruang tidak sesuai.' };
    }
  } else if (room.accessMode === 'key') {
    if (!input.accessKey?.trim()) {
      return { allowed: false, status: 'key_required', reason: 'Ruang ini memerlukan Kunci Akses undangan.' };
    }
    const candidateHash = await hashSecretValue(input.accessKey);
    const match = room.accessKeys.find(
      (k) => !k.revoked && k.usedCount < k.maxUses && timingSafeEqualStrings(candidateHash, k.keyHash),
    );
    if (!match) {
      return {
        allowed: false,
        status: 'key_invalid',
        reason: 'Kunci akses tidak valid, sudah dicabut, atau mencapai batas pemakaian.',
      };
    }
    matchedAccessKeyId = match.id;
  } else if (room.accessMode === 'allowlist') {
    const email = input.userEmail?.trim().toLowerCase() ?? '';
    const allowedSet = new Set(room.allowedEmails.map((e) => e.trim().toLowerCase()));
    if (!email || !allowedSet.has(email)) {
      return {
        allowed: false,
        status: 'not_in_allowlist',
        reason: 'Email Anda belum terdaftar pada daftar izin (allowlist) ruang ini.',
      };
    }
  }

  if (room.waitingRoomEnabled) {
    return {
      allowed: false,
      status: 'waiting_room',
      reason: 'Menunggu persetujuan host di ruang tunggu.',
      matchedAccessKeyId,
    };
  }

  return {
    allowed: true,
    status: 'admitted',
    reason: 'Berhasil bergabung ke ruang kolaborasi.',
    matchedAccessKeyId,
  };
}
