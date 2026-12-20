import {
  AffiliateCommissionRates,
  AffiliateLedgerEntry,
  AffiliateRecurringSubscription,
  AffiliateRedemptionRequest,
  AffiliateRedemptionType,
  AffiliateSpendCategory,
  User,
} from '../types';
import { safeReadCollection, safeWriteCollection } from './communityMatch';

export const AFFILIATE_LEDGER_KEY = 'nexus_affiliate_ledger';
export const AFFILIATE_SUBS_KEY = 'nexus_affiliate_subscriptions';
export const AFFILIATE_REDEMPTIONS_KEY = 'nexus_affiliate_redemptions';
export const AFFILIATE_CONFIG_KEY = 'nexus_affiliate_config';
export const CAPTURED_REF_STORAGE_KEY = 'nexus_captured_referral_code';

export const POINTS_PER_DOLLAR = 100; // 100 points = $1.00 USD (cash or service equivalent)
export const MIN_MEMBERSHIP_COMMISSION_PCT = 20;
const GENESIS_HASH = 'MPHUB-AFF-GENESIS-2026';

export const DEFAULT_COMMISSION_RATES: AffiliateCommissionRates = {
  membershipPct: 20,
  adSpacePct: 20,
  servicesPct: 10,
  minCashoutPoints: 500, // $5.00 USD
};

// Deterministic 64-bit style chained fingerprint so ledger rows cannot be silently altered
function hashString(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + ((i + 1) * 17);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return (
    (h1 >>> 0).toString(16).padStart(8, '0') +
    (h2 >>> 0).toString(16).padStart(8, '0')
  ).toUpperCase();
}

export function computeLedgerEntryHash(
  prevHash: string,
  payload: Omit<AffiliateLedgerEntry, 'prevHash' | 'entryHash'>
): string {
  const canonical = [
    prevHash,
    payload.id,
    payload.referrerUserId,
    payload.referrerCode,
    payload.referredBusinessName,
    payload.category,
    payload.grossUsd.toFixed(2),
    payload.commissionPct.toFixed(2),
    String(payload.pointsAwarded),
    payload.billingCycle,
    payload.createdAt,
  ].join('|');
  return hashString(canonical);
}

export function verifyLedgerChain(entries: AffiliateLedgerEntry[]): {
  valid: boolean;
  validEntries: AffiliateLedgerEntry[];
  tamperedCount: number;
} {
  // Stored newest-first; validate oldest -> newest
  const chronological = [...entries].reverse();
  let expectedPrev = GENESIS_HASH;
  let tamperedCount = 0;
  const validEntries: AffiliateLedgerEntry[] = [];

  for (const entry of chronological) {
    const { prevHash, entryHash, ...rest } = entry;
    const expectedHash = computeLedgerEntryHash(expectedPrev, rest);
    if (prevHash !== expectedPrev || entryHash !== expectedHash) {
      tamperedCount++;
    } else {
      validEntries.push(entry);
      expectedPrev = entryHash;
    }
  }

  return {
    valid: tamperedCount === 0,
    validEntries: validEntries.reverse(),
    tamperedCount,
  };
}

export function getCommissionRates(): AffiliateCommissionRates {
  try {
    const raw = localStorage.getItem(AFFILIATE_CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        membershipPct: Math.max(
          MIN_MEMBERSHIP_COMMISSION_PCT,
          Number(parsed.membershipPct) || DEFAULT_COMMISSION_RATES.membershipPct
        ),
        adSpacePct: Number(parsed.adSpacePct) || DEFAULT_COMMISSION_RATES.adSpacePct,
        servicesPct: Number(parsed.servicesPct) || DEFAULT_COMMISSION_RATES.servicesPct,
        minCashoutPoints: Number(parsed.minCashoutPoints) || DEFAULT_COMMISSION_RATES.minCashoutPoints,
      };
    }
  } catch {
    // ignore
  }
  return DEFAULT_COMMISSION_RATES;
}

export function saveCommissionRates(rates: AffiliateCommissionRates): void {
  try {
    const normalized: AffiliateCommissionRates = {
      ...rates,
      membershipPct: Math.max(
        MIN_MEMBERSHIP_COMMISSION_PCT,
        Number(rates.membershipPct) || DEFAULT_COMMISSION_RATES.membershipPct
      ),
    };
    localStorage.setItem(AFFILIATE_CONFIG_KEY, JSON.stringify(normalized));
    window.dispatchEvent(new Event('nexus:affiliate-updated'));
  } catch {
    // ignore
  }
}

export function getCommissionPctForCategory(category: AffiliateSpendCategory): number {
  const rates = getCommissionRates();
  if (category === 'membership') return rates.membershipPct;
  if (category === 'ad_space') return rates.adSpacePct;
  return rates.servicesPct;
}

export function getOrAssignUserReferralCode(user: User): string {
  if (user.referralCode && user.referralCode.trim()) {
    return user.referralCode.trim().toUpperCase();
  }
  const cleanName = (user.businessName || user.name || 'NODE')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6) || 'NODE';
  const suffix = hashString(`${user.id}:${user.email || cleanName}`).slice(0, 4);
  return `AFF-${cleanName}-${suffix}`;
}

export function captureReferralCodeFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get('ref') || params.get('aff');
    if (ref && ref.trim()) {
      const normalized = ref.trim().toUpperCase();
      localStorage.setItem(CAPTURED_REF_STORAGE_KEY, normalized);
      return normalized;
    }
    return localStorage.getItem(CAPTURED_REF_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function getCapturedReferralCode(): string {
  try {
    return localStorage.getItem(CAPTURED_REF_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function clearCapturedReferralCode(): void {
  try {
    localStorage.removeItem(CAPTURED_REF_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function resolveReferrerByCode(
  code: string,
  allUsers: User[]
): { userId: string; name: string; referralCode: string } | null {
  const normalized = code.trim().toUpperCase();
  if (!normalized) return null;

  const pool = [...allUsers];
  try {
    const currentRaw = localStorage.getItem('nexus_current_user');
    if (currentRaw) {
      const current = JSON.parse(currentRaw) as User;
      if (current && !pool.some(u => u.id === current.id)) {
        pool.push(current);
      }
    }
  } catch {
    // ignore
  }

  for (const u of pool) {
    const userCode = getOrAssignUserReferralCode(u);
    if (userCode === normalized || u.id.toUpperCase() === normalized) {
      return {
        userId: u.id,
        name: u.businessName || u.name,
        referralCode: userCode,
      };
    }
  }
  return null;
}

export function getAffiliateLedger(): AffiliateLedgerEntry[] {
  return safeReadCollection<AffiliateLedgerEntry>(AFFILIATE_LEDGER_KEY);
}

export function getAffiliateSubscriptions(): AffiliateRecurringSubscription[] {
  return safeReadCollection<AffiliateRecurringSubscription>(AFFILIATE_SUBS_KEY);
}

export function getAffiliateRedemptions(): AffiliateRedemptionRequest[] {
  return safeReadCollection<AffiliateRedemptionRequest>(AFFILIATE_REDEMPTIONS_KEY);
}

export function getCurrentBillingMonth(): string {
  return new Date().toISOString().slice(0, 7); // YYYY-MM
}

export function recordAffiliateSpendEvent(params: {
  referrerUserId: string;
  referrerName: string;
  referrerCode: string;
  referredUserId?: string;
  referredBusinessName: string;
  category: AffiliateSpendCategory;
  description: string;
  grossUsd: number;
  commissionPctOverride?: number;
  isRecurring?: boolean;
  billingCycle?: string;
  subscriptionId?: string;
}): AffiliateLedgerEntry | null {
  if (params.grossUsd <= 0 || !params.referrerUserId) return null;
  if (params.referredUserId && params.referredUserId === params.referrerUserId) {
    return null; // Prevent self-referral farming
  }

  const commissionPct =
    params.commissionPctOverride !== undefined
      ? params.commissionPctOverride
      : getCommissionPctForCategory(params.category);

  const commissionUsd = params.grossUsd * (commissionPct / 100);
  const pointsAwarded = Math.max(1, Math.round(commissionUsd * POINTS_PER_DOLLAR));

  const existing = getAffiliateLedger();
  const prevHash = existing.length > 0 ? existing[0].entryHash : GENESIS_HASH;
  const createdAt = new Date().toISOString();
  const billingCycle = params.billingCycle || getCurrentBillingMonth();

  const basePayload: Omit<AffiliateLedgerEntry, 'prevHash' | 'entryHash'> = {
    id: `aff_evt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    referrerUserId: params.referrerUserId,
    referrerName: params.referrerName,
    referrerCode: params.referrerCode.toUpperCase(),
    referredUserId: params.referredUserId,
    referredBusinessName: params.referredBusinessName,
    category: params.category,
    description: params.description,
    grossUsd: Number(params.grossUsd.toFixed(2)),
    commissionPct,
    pointsAwarded,
    isRecurring: !!params.isRecurring,
    billingCycle,
    subscriptionId: params.subscriptionId,
    status: 'verified',
    createdAt,
  };

  const entryHash = computeLedgerEntryHash(prevHash, basePayload);
  const fullEntry: AffiliateLedgerEntry = {
    ...basePayload,
    prevHash,
    entryHash,
  };

  safeWriteCollection(AFFILIATE_LEDGER_KEY, [fullEntry, ...existing]);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('nexus:affiliate-updated'));
  }
  return fullEntry;
}

export function registerRecurringAffiliateDeal(params: {
  referrerUserId: string;
  referrerName: string;
  referrerCode: string;
  referredUserId?: string;
  referredBusinessName: string;
  category: AffiliateSpendCategory;
  title: string;
  monthlyUsd: number;
  sourceType: AffiliateRecurringSubscription['sourceType'];
  sourceId?: string;
  creditCurrentMonthImmediately?: boolean;
}): { subscription: AffiliateRecurringSubscription; entry: AffiliateLedgerEntry | null } | null {
  if (params.monthlyUsd <= 0 || !params.referrerUserId) return null;
  if (params.referredUserId && params.referredUserId === params.referrerUserId) return null;

  const subs = getAffiliateSubscriptions();
  const currentMonth = getCurrentBillingMonth();
  const commissionPct = getCommissionPctForCategory(params.category);

  const existing = params.sourceId
    ? subs.find(s => s.sourceId === params.sourceId && s.sourceType === params.sourceType)
    : undefined;

  let subscription: AffiliateRecurringSubscription;
  if (existing) {
    subscription = {
      ...existing,
      referrerUserId: params.referrerUserId,
      referrerName: params.referrerName,
      referrerCode: params.referrerCode.toUpperCase(),
      referredBusinessName: params.referredBusinessName,
      monthlyUsd: Number(params.monthlyUsd.toFixed(2)),
      commissionPct,
      status: 'active',
    };
    safeWriteCollection(
      AFFILIATE_SUBS_KEY,
      subs.map(s => (s.id === existing.id ? subscription : s))
    );
  } else {
    subscription = {
      id: `aff_sub_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      referrerUserId: params.referrerUserId,
      referrerName: params.referrerName,
      referrerCode: params.referrerCode.toUpperCase(),
      referredUserId: params.referredUserId,
      referredBusinessName: params.referredBusinessName,
      category: params.category,
      title: params.title,
      monthlyUsd: Number(params.monthlyUsd.toFixed(2)),
      commissionPct,
      status: 'active',
      sourceType: params.sourceType,
      sourceId: params.sourceId,
      createdAt: new Date().toISOString(),
    };
    safeWriteCollection(AFFILIATE_SUBS_KEY, [subscription, ...subs]);
  }

  let entry: AffiliateLedgerEntry | null = null;
  if (params.creditCurrentMonthImmediately !== false && subscription.lastCreditedMonth !== currentMonth) {
    entry = recordAffiliateSpendEvent({
      referrerUserId: subscription.referrerUserId,
      referrerName: subscription.referrerName,
      referrerCode: subscription.referrerCode,
      referredUserId: subscription.referredUserId,
      referredBusinessName: subscription.referredBusinessName,
      category: subscription.category,
      description: `${subscription.title} (${currentMonth} billing)`,
      grossUsd: subscription.monthlyUsd,
      commissionPctOverride: subscription.commissionPct,
      isRecurring: true,
      billingCycle: currentMonth,
      subscriptionId: subscription.id,
    });

    if (entry) {
      const latestSubs = getAffiliateSubscriptions();
      safeWriteCollection(
        AFFILIATE_SUBS_KEY,
        latestSubs.map(s => (s.id === subscription.id ? { ...s, lastCreditedMonth: currentMonth } : s))
      );
      subscription.lastCreditedMonth = currentMonth;
    }
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('nexus:affiliate-updated'));
  }
  return { subscription, entry };
}

export function processDueRecurringCommissions(targetMonth: string = getCurrentBillingMonth()): {
  creditedCount: number;
  totalPointsCredited: number;
} {
  const subs = getAffiliateSubscriptions();
  const ledger = getAffiliateLedger();
  let creditedCount = 0;
  let totalPointsCredited = 0;

  const updatedSubs = subs.map(sub => {
    if (sub.status !== 'active') return sub;
    if (sub.lastCreditedMonth === targetMonth) return sub;

    // Idempotency guard against duplicate entries in the ledger for this subscription + month
    const alreadyCredited = ledger.some(
      e => e.subscriptionId === sub.id && e.billingCycle === targetMonth && e.status === 'verified'
    );
    if (alreadyCredited) {
      return { ...sub, lastCreditedMonth: targetMonth };
    }

    const entry = recordAffiliateSpendEvent({
      referrerUserId: sub.referrerUserId,
      referrerName: sub.referrerName,
      referrerCode: sub.referrerCode,
      referredUserId: sub.referredUserId,
      referredBusinessName: sub.referredBusinessName,
      category: sub.category,
      description: `Recurring Monthly: ${sub.title} (${targetMonth})`,
      grossUsd: sub.monthlyUsd,
      commissionPctOverride: sub.commissionPct,
      isRecurring: true,
      billingCycle: targetMonth,
      subscriptionId: sub.id,
    });

    if (entry) {
      creditedCount++;
      totalPointsCredited += entry.pointsAwarded;
      return { ...sub, lastCreditedMonth: targetMonth };
    }
    return sub;
  });

  safeWriteCollection(AFFILIATE_SUBS_KEY, updatedSubs);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('nexus:affiliate-updated'));
  }
  return { creditedCount, totalPointsCredited };
}

export function getMemberPointsSummary(userId: string) {
  const ledger = getAffiliateLedger();
  const chainCheck = verifyLedgerChain(ledger);
  const redemptions = getAffiliateRedemptions();
  const subs = getAffiliateSubscriptions();

  const userEntries = chainCheck.validEntries.filter(
    e => e.referrerUserId === userId && e.status === 'verified'
  );
  const userRedemptions = redemptions.filter(r => r.userId === userId && r.status !== 'canceled');
  const userActiveSubs = subs.filter(s => s.referrerUserId === userId && s.status === 'active');

  const totalEarnedPoints = userEntries.reduce((sum, e) => sum + e.pointsAwarded, 0);
  const committedPoints = userRedemptions.reduce((sum, r) => sum + r.pointsRedeemed, 0);
  const paidOutPoints = userRedemptions
    .filter(r => r.status === 'paid')
    .reduce((sum, r) => sum + r.pointsRedeemed, 0);
  const pendingPoints = userRedemptions
    .filter(r => r.status === 'pending')
    .reduce((sum, r) => sum + r.pointsRedeemed, 0);

  const availablePoints = Math.max(0, totalEarnedPoints - committedPoints);
  const recurringMonthlyPoints = userActiveSubs.reduce(
    (sum, s) => sum + Math.round(s.monthlyUsd * (s.commissionPct / 100) * POINTS_PER_DOLLAR),
    0
  );

  return {
    totalEarnedPoints,
    availablePoints,
    availableUsd: availablePoints / POINTS_PER_DOLLAR,
    paidOutPoints,
    paidOutUsd: paidOutPoints / POINTS_PER_DOLLAR,
    pendingPoints,
    pendingUsd: pendingPoints / POINTS_PER_DOLLAR,
    recurringMonthlyPoints,
    recurringMonthlyUsd: recurringMonthlyPoints / POINTS_PER_DOLLAR,
    activeRecurringCount: userActiveSubs.length,
    referredDealsCount: userEntries.length,
    chainValid: chainCheck.valid,
    tamperedCount: chainCheck.tamperedCount,
  };
}

export function requestPointRedemption(params: {
  user: User;
  points: number;
  redemptionType: AffiliateRedemptionType;
  destination: string;
}): { ok: boolean; error?: string; request?: AffiliateRedemptionRequest } {
  const rates = getCommissionRates();
  const summary = getMemberPointsSummary(params.user.id);
  const pts = Math.floor(Number(params.points));

  if (!Number.isFinite(pts) || pts < rates.minCashoutPoints) {
    return {
      ok: false,
      error: `Minimum redemption is ${rates.minCashoutPoints.toLocaleString()} pts ($${(rates.minCashoutPoints / POINTS_PER_DOLLAR).toFixed(2)}).`,
    };
  }
  if (pts > summary.availablePoints) {
    return { ok: false, error: 'Insufficient verified points balance.' };
  }
  if (!params.destination.trim()) {
    return { ok: false, error: 'Please provide a payout email/handle or service note.' };
  }

  const isInstantServiceCredit =
    params.redemptionType === 'service_credit' ||
    params.redemptionType === 'ad_credit' ||
    params.redemptionType === 'membership_credit';

  const request: AffiliateRedemptionRequest = {
    id: `red_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    userId: params.user.id,
    userName: params.user.businessName || params.user.name,
    pointsRedeemed: pts,
    usdValue: Number((pts / POINTS_PER_DOLLAR).toFixed(2)),
    redemptionType: params.redemptionType,
    destination: params.destination.trim(),
    status: isInstantServiceCredit ? 'paid' : 'pending',
    payoutNote: isInstantServiceCredit ? 'Applied as Hub service/ad credit' : undefined,
    createdAt: new Date().toISOString(),
    processedAt: isInstantServiceCredit ? new Date().toISOString() : undefined,
  };

  const existing = getAffiliateRedemptions();
  safeWriteCollection(AFFILIATE_REDEMPTIONS_KEY, [request, ...existing]);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('nexus:affiliate-updated'));
  }
  return { ok: true, request };
}

export function updateRedemptionStatus(
  id: string,
  status: 'paid' | 'canceled',
  payoutNote?: string
): void {
  const existing = getAffiliateRedemptions();
  const updated = existing.map(r =>
    r.id === id
      ? {
          ...r,
          status,
          payoutNote: payoutNote || r.payoutNote,
          processedAt: new Date().toISOString(),
        }
      : r
  );
  safeWriteCollection(AFFILIATE_REDEMPTIONS_KEY, updated);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('nexus:affiliate-updated'));
  }
}
