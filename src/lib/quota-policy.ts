export type AccountQuotaTier = 'guest' | 'hash' | 'oidc';

export interface QuotaTierLimits {
  window3h: number;
  windowDay: number;
  windowWeek: number;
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

export const QUOTA_LIMITS_BY_TIER: Readonly<Record<AccountQuotaTier, QuotaTierLimits>> = {
  guest: { window3h: 10, windowDay: 25, windowWeek: 80 },
  hash: { window3h: 15, windowDay: 40, windowWeek: 150 },
  oidc: { window3h: 60, windowDay: 200, windowWeek: 800 },
};

export const ANTI_ABUSE_HASH_CREATE_LIMITS = {
  perHour: 5,
  perDay: 12,
} as const;

const THREE_HOURS_MS = 3 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;

export function getQuotaWindowKeys(nowMs = Date.now()): {
  slot3h: { key: string; resetAt: number; ttlSeconds: number };
  slotDay: { key: string; resetAt: number; ttlSeconds: number };
  slotWeek: { key: string; resetAt: number; ttlSeconds: number };
} {
  const idx3h = Math.floor(nowMs / THREE_HOURS_MS);
  const idxDay = Math.floor(nowMs / DAY_MS);
  const idxWeek = Math.floor(nowMs / WEEK_MS);

  const reset3h = (idx3h + 1) * THREE_HOURS_MS;
  const resetDay = (idxDay + 1) * DAY_MS;
  const resetWeek = (idxWeek + 1) * WEEK_MS;

  return {
    slot3h: { key: `3h:${idx3h}`, resetAt: reset3h, ttlSeconds: Math.max(60, Math.ceil((reset3h - nowMs) / 1000)) },
    slotDay: { key: `d:${idxDay}`, resetAt: resetDay, ttlSeconds: Math.max(60, Math.ceil((resetDay - nowMs) / 1000)) },
    slotWeek: { key: `w:${idxWeek}`, resetAt: resetWeek, ttlSeconds: Math.max(60, Math.ceil((resetWeek - nowMs) / 1000)) },
  };
}

export function evaluateQuotaSnapshot(
  tier: AccountQuotaTier,
  counts: { count3h: number; countDay: number; countWeek: number },
  nowMs = Date.now(),
): QuotaSnapshot {
  const limits = QUOTA_LIMITS_BY_TIER[tier];
  const slots = getQuotaWindowKeys(nowMs);

  let exceededWindow: '3h' | 'day' | 'week' | null = null;
  if (counts.count3h >= limits.window3h) exceededWindow = '3h';
  else if (counts.countDay >= limits.windowDay) exceededWindow = 'day';
  else if (counts.countWeek >= limits.windowWeek) exceededWindow = 'week';

  return {
    tier,
    window3h: {
      used: counts.count3h,
      limit: limits.window3h,
      remaining: Math.max(0, limits.window3h - counts.count3h),
      resetAt: slots.slot3h.resetAt,
    },
    windowDay: {
      used: counts.countDay,
      limit: limits.windowDay,
      remaining: Math.max(0, limits.windowDay - counts.countDay),
      resetAt: slots.slotDay.resetAt,
    },
    windowWeek: {
      used: counts.countWeek,
      limit: limits.windowWeek,
      remaining: Math.max(0, limits.windowWeek - counts.countWeek),
      resetAt: slots.slotWeek.resetAt,
    },
    exceededWindow,
  };
}

export function formatQuotaExceededMessage(snapshot: QuotaSnapshot): string {
  const winLabel =
    snapshot.exceededWindow === '3h'
      ? '3 jam'
      : snapshot.exceededWindow === 'day'
        ? 'harian'
        : 'mingguan';

  if (snapshot.tier === 'guest') {
    return `Kuota penggunaan tamu untuk jendela ${winLabel} telah tercapai. Buat Kode Sesi Anonim (hingga 15/3j) atau masuk dengan VZ Account (hingga 60/3j) untuk melanjutkan.`;
  }
  if (snapshot.tier === 'hash') {
    return `Kuota Kode Sesi untuk jendela ${winLabel} telah tercapai. Masuk dengan VZ Account untuk kuota hingga 4× lebih besar atau tunggu jendela kuota diperbarui.`;
  }
  return `Kuota akun untuk jendela ${winLabel} telah tercapai. Silakan tunggu hingga jendela kuota berikutnya dibuka kembali.`;
}
