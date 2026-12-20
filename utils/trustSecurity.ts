import {
  MemberInquiry,
  ScamAnalysisResult,
  ScamReport,
  SponsorVouchCode,
  User,
  UserRole,
} from '../types';
import { safeReadCollection, safeWriteCollection } from './communityMatch';

export const SPONSOR_CODES_STORAGE_KEY = 'nexus_sponsor_codes';
export const SCAM_REPORTS_STORAGE_KEY = 'nexus_scam_reports';
export const BLOCKED_SENDERS_STORAGE_KEY = 'nexus_blocked_senders';
const COLD_RATE_LIMIT_KEY = 'nexus_cold_contact_log';

const MAX_COLD_PER_DAY = 5;

export interface ContactPermissionResult {
  allowed: boolean;
  isPaid: boolean;
  isSponsored: boolean;
  badge: 'Sovereign Shop' | 'Paid Professional' | 'Sponsored Neighbor' | 'Free Member (Needs Sponsor)';
  reason: string;
}

export function isPaidOrShopRole(user: User | null): boolean {
  if (!user) return false;
  return (
    user.role === UserRole.SUPERADMIN ||
    user.role === UserRole.VIP_FAMILY ||
    user.role === UserRole.BUSINESS ||
    user.role === UserRole.ENTERPRISE ||
    user.role === UserRole.PROFESSIONAL
  );
}

export function getContactPermission(user: User | null): ContactPermissionResult {
  if (!user) {
    return {
      allowed: false,
      isPaid: false,
      isSponsored: false,
      badge: 'Free Member (Needs Sponsor)',
      reason: 'Please log in to initiate contact with neighborhood shops.',
    };
  }

  const isPaid = isPaidOrShopRole(user);
  const isSponsored = Boolean(user.isSponsored);

  if (user.role === UserRole.SUPERADMIN || user.role === UserRole.VIP_FAMILY) {
    return {
      allowed: true,
      isPaid: true,
      isSponsored: true,
      badge: 'Sovereign Shop',
      reason: 'Full Architect & Verified permissions active.',
    };
  }

  if (user.role === UserRole.BUSINESS || user.role === UserRole.ENTERPRISE) {
    return {
      allowed: true,
      isPaid: true,
      isSponsored: true,
      badge: 'Sovereign Shop',
      reason: 'Verified Local Business node. Cold outreach permitted.',
    };
  }

  if (user.role === UserRole.PROFESSIONAL) {
    return {
      allowed: true,
      isPaid: true,
      isSponsored: true,
      badge: 'Paid Professional',
      reason: 'Verified Professional node. Cold outreach permitted.',
    };
  }

  if (isSponsored) {
    return {
      allowed: true,
      isPaid: false,
      isSponsored: true,
      badge: 'Sponsored Neighbor',
      reason: `Vouched by ${user.sponsoredByShopName || 'Local Shop'}. Cold outreach permitted.`,
    };
  }

  return {
    allowed: false,
    isPaid: false,
    isSponsored: false,
    badge: 'Free Member (Needs Sponsor)',
    reason:
      'Direct cold messaging is restricted to Verified Shops and Sponsored Neighbors to prevent spam and scams. You can reply to incoming messages anytime, get a sponsor code from a local business, or post a request on the public ISO board.',
  };
}

export function hasExistingConversation(
  currentUser: User | null,
  recipientId: string,
  inquiries: MemberInquiry[]
): boolean {
  if (!currentUser) return false;
  return inquiries.some(
    (inq) =>
      (inq.senderId === currentUser.id && inq.recipientId === recipientId) ||
      (inq.recipientId === currentUser.id && (inq.senderId === recipientId || inq.senderEmail === currentUser.email))
  );
}

export function checkColdRateLimit(userId: string): {
  allowed: boolean;
  remaining: number;
  maxPerDay: number;
} {
  try {
    const raw = localStorage.getItem(`${COLD_RATE_LIMIT_KEY}_${userId}`);
    const timestamps: number[] = raw ? JSON.parse(raw) : [];
    const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
    const recent = timestamps.filter((t) => t > oneDayAgo);

    if (recent.length >= MAX_COLD_PER_DAY) {
      return { allowed: false, remaining: 0, maxPerDay: MAX_COLD_PER_DAY };
    }
    return {
      allowed: true,
      remaining: MAX_COLD_PER_DAY - recent.length,
      maxPerDay: MAX_COLD_PER_DAY,
    };
  } catch {
    return { allowed: true, remaining: MAX_COLD_PER_DAY, maxPerDay: MAX_COLD_PER_DAY };
  }
}

export function recordColdContactAttempt(userId: string): void {
  try {
    const key = `${COLD_RATE_LIMIT_KEY}_${userId}`;
    const raw = localStorage.getItem(key);
    const timestamps: number[] = raw ? JSON.parse(raw) : [];
    const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
    const recent = [...timestamps.filter((t) => t > oneDayAgo), Date.now()];
    localStorage.setItem(key, JSON.stringify(recent));
  } catch {
    // Ignore quota errors
  }
}

export function generateSponsorVouchCode(issuerShop: User): SponsorVouchCode {
  const num = Math.floor(1000 + Math.random() * 9000);
  const code = `VOUCH-${num}`;
  const newEntry: SponsorVouchCode = {
    code,
    issuerShopId: issuerShop.id,
    issuerShopName: issuerShop.businessName || issuerShop.name,
    createdAt: new Date().toLocaleDateString(),
    status: 'active',
  };

  const existing = safeReadCollection<SponsorVouchCode>(SPONSOR_CODES_STORAGE_KEY);
  const updated = [newEntry, ...existing];
  safeWriteCollection(SPONSOR_CODES_STORAGE_KEY, updated);
  window.dispatchEvent(new Event('nexus:trust-updated'));
  return newEntry;
}

export function claimSponsorVouchCode(
  rawCode: string,
  user: User,
  allUsers: User[]
): {
  success: boolean;
  error?: string;
  updatedUser?: User;
  issuerName?: string;
} {
  const cleanCode = rawCode.trim().toUpperCase();
  if (!cleanCode) {
    return { success: false, error: 'Please enter a sponsor code.' };
  }

  const existingCodes = safeReadCollection<SponsorVouchCode>(SPONSOR_CODES_STORAGE_KEY);
  const matched = existingCodes.find(
    (c) => c.code.toUpperCase() === cleanCode && c.status === 'active'
  );

  if (!matched) {
    return {
      success: false,
      error: 'Invalid, expired, or already claimed sponsor code. Request one from a trusted local business.',
    };
  }

  if (matched.issuerShopId === user.id) {
    return {
      success: false,
      error: 'You cannot sponsor your own account.',
    };
  }

  const updatedCodes = existingCodes.map((c) =>
    c.code.toUpperCase() === cleanCode
      ? {
          ...c,
          status: 'claimed' as const,
          claimedByUserId: user.id,
          claimedByUserName: user.businessName || user.name,
          claimedAt: new Date().toLocaleDateString(),
        }
      : c
  );
  safeWriteCollection(SPONSOR_CODES_STORAGE_KEY, updatedCodes);

  const updatedUser: User = {
    ...user,
    isSponsored: true,
    sponsoredByShopId: matched.issuerShopId,
    sponsoredByShopName: matched.issuerShopName,
    sponsorCodeClaimed: matched.code,
    reputation: (user.reputation || 100) + 50,
  };

  window.dispatchEvent(new Event('nexus:trust-updated'));

  return {
    success: true,
    updatedUser,
    issuerName: matched.issuerShopName,
  };
}

export async function scanMessageWithGeminiFlash(
  text: string,
  subject?: string
): Promise<ScamAnalysisResult> {
  const fallbackScan = heuristicScamScan(text, subject);
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2000);

    const res = await fetch('/api/security/scan-message', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, subject }),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!res.ok) {
      return fallbackScan;
    }

    const data = await res.json();
    return {
      isSafe: Boolean(data.isSafe),
      riskLevel: data.riskLevel || 'safe',
      flags: Array.isArray(data.flags) ? data.flags : [],
      advisory: data.advisory || fallbackScan.advisory,
      scannedAt: data.scannedAt || new Date().toISOString(),
    };
  } catch {
    return fallbackScan;
  }
}

export function heuristicScamScan(rawText: string, rawSubject?: string): ScamAnalysisResult {
  const combined = `${rawSubject || ''} ${rawText}`.toLowerCase();
  const flags: string[] = [];
  let riskLevel: 'safe' | 'low' | 'suspicious' | 'scam' = 'safe';

  const scamPatterns = [
    { pattern: /\b(gift\s*card|itunes|steam\s*card|apple\s*card)\b/i, flag: 'Gift card payment request', level: 'scam' },
    { pattern: /\b(western\s*union|moneygram|wire\s*transfer\s*to)\b/i, flag: 'Untraceable wire transfer', level: 'scam' },
    { pattern: /\b(cashier'?s?\s*check|certified\s*check\s*for\s*more|overpay)\b/i, flag: 'Overpayment / fake check scheme', level: 'scam' },
    { pattern: /\b(shipping\s*agent|courier\s*will\s*pick\s*up|movers\s*fee)\b/i, flag: 'Third-party pickup / shipping redirection', level: 'suspicious' },
    { pattern: /\b(whatsapp|telegram|t\.me\/|bit\.ly\/|tinyurl)\b/i, flag: 'Off-platform redirect / shortened link', level: 'suspicious' },
    { pattern: /\b(urgent\s*help|family\s*emergency|send\s*pin|security\s*code)\b/i, flag: 'High-pressure credential/PIN solicitation', level: 'suspicious' },
    { pattern: /\b(crypto|bitcoin|usdt|eth\s*wallet)\b/i, flag: 'Crypto remittance request', level: 'suspicious' },
  ];

  for (const item of scamPatterns) {
    if (item.pattern.test(combined)) {
      flags.push(item.flag);
      if (item.level === 'scam' || riskLevel !== 'scam') {
        riskLevel = item.level as any;
      }
    }
  }

  return {
    isSafe: riskLevel !== 'scam',
    riskLevel,
    flags,
    advisory:
      flags.length === 0
        ? 'No scam patterns detected. Standard local trade inquiry.'
        : riskLevel === 'scam'
        ? 'High-risk scam indicators detected. Never accept gift cards, overpayment checks, or untraceable wire transfers.'
        : 'Caution: Potential off-platform redirect or suspicious payment method noted.',
    scannedAt: new Date().toISOString(),
  };
}

export function getBlockedUserIds(myUserId: string): string[] {
  const allBlocks = safeReadCollection<{ myId: string; blockedId: string; date: string }>(
    BLOCKED_SENDERS_STORAGE_KEY
  );
  return allBlocks.filter((b) => b.myId === myUserId).map((b) => b.blockedId);
}

export function isUserBlockedByMe(myUserId: string, targetUserId: string): boolean {
  if (!myUserId || !targetUserId) return false;
  return getBlockedUserIds(myUserId).includes(targetUserId);
}

export function blockUser(myUserId: string, targetUserId: string): void {
  if (!myUserId || !targetUserId || myUserId === targetUserId) return;
  const allBlocks = safeReadCollection<{ myId: string; blockedId: string; date: string }>(
    BLOCKED_SENDERS_STORAGE_KEY
  );
  if (!allBlocks.some((b) => b.myId === myUserId && b.blockedId === targetUserId)) {
    const updated = [{ myId: myUserId, blockedId: targetUserId, date: new Date().toLocaleDateString() }, ...allBlocks];
    safeWriteCollection(BLOCKED_SENDERS_STORAGE_KEY, updated);
    window.dispatchEvent(new Event('nexus:trust-updated'));
  }
}

export function unblockUser(myUserId: string, targetUserId: string): void {
  const allBlocks = safeReadCollection<{ myId: string; blockedId: string; date: string }>(
    BLOCKED_SENDERS_STORAGE_KEY
  );
  const updated = allBlocks.filter((b) => !(b.myId === myUserId && b.blockedId === targetUserId));
  safeWriteCollection(BLOCKED_SENDERS_STORAGE_KEY, updated);
  window.dispatchEvent(new Event('nexus:trust-updated'));
}

export function reportScamUser(report: {
  reportedUserId: string;
  reportedUserName: string;
  reporterId: string;
  reporterName: string;
  context: string;
  reason: string;
}): ScamReport {
  const newReport: ScamReport = {
    id: `report-${Date.now()}`,
    ...report,
    createdAt: new Date().toLocaleString(),
    status: 'quarantined',
  };

  const existing = safeReadCollection<ScamReport>(SCAM_REPORTS_STORAGE_KEY);
  const updated = [newReport, ...existing];
  safeWriteCollection(SCAM_REPORTS_STORAGE_KEY, updated);
  blockUser(report.reporterId, report.reportedUserId);
  window.dispatchEvent(new Event('nexus:trust-updated'));
  return newReport;
}
