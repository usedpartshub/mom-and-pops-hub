import { ISOOffer, ISORequest, MemberInquiry, NICHES, User, UserRole } from '../types';
import { SAMPLE_MAP_MEMBERS } from './locationUtils';

export const INQUIRIES_STORAGE_KEY = 'nexus_member_inquiries';
export const ISO_STORAGE_KEY = 'nexus_iso_requests';
export const ISO_OFFERS_STORAGE_KEY = 'nexus_iso_offers';
export const TRADE_VOUCHES_STORAGE_KEY = 'nexus_trade_vouches';

export interface ShopMatch {
  member: User;
  score: number;
  reasons: string[];
}

export function safeReadCollection<T>(key: string, fallback: T[] = []): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export function safeWriteCollection<T>(key: string, items: T[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

export function getCommunityShopPool(allUsers: User[] = []): User[] {
  const combined = [...allUsers, ...SAMPLE_MAP_MEMBERS];
  const byId = new Map<string, User>();
  for (const member of combined) {
    if (!member?.id) continue;
    if (!byId.has(member.id)) {
      byId.set(member.id, member);
    }
  }
  return Array.from(byId.values()).filter(
    (m) =>
      Boolean(m.showOnMap) ||
      Boolean(m.serviceOffering) ||
      Boolean(m.businessName) ||
      m.role === UserRole.BUSINESS ||
      m.role === UserRole.ENTERPRISE ||
      m.role === UserRole.PROFESSIONAL ||
      m.role === UserRole.SUPERADMIN
  );
}

const STOP_WORDS = new Set([
  'need', 'help', 'with', 'this', 'that', 'from', 'have', 'your', 'about',
  'looking', 'for', 'the', 'and', 'local', 'shop', 'barter', 'trade', 'near',
]);

function extractKeywords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
}

export function findMatchingShopsForRequest(
  request: ISORequest,
  allUsers: User[] = [],
  limit = 4
): ShopMatch[] {
  const pool = getCommunityShopPool(allUsers);
  const requestTokens = extractKeywords(`${request.title} ${request.description}`);
  const requestRegion = (request.region || '').toLowerCase().trim();

  const matches: ShopMatch[] = [];

  for (const member of pool) {
    if (member.id === request.userId) continue;

    let score = 0;
    const reasons: string[] = [];

    if (member.niche === request.niche) {
      score += 50;
      reasons.push(NICHES[request.niche].label);
    }

    const memberRegion = `${member.region || ''} ${member.location?.label || ''}`.toLowerCase();
    if (requestRegion && memberRegion.includes(requestRegion.split(',')[0].trim())) {
      score += 30;
      reasons.push(`Near ${request.region}`);
    }

    const skillText = `${member.serviceOffering || ''} ${member.bio || ''} ${member.businessName || ''}`.toLowerCase();
    const matchedKeywords = requestTokens.filter((token) => skillText.includes(token));
    if (matchedKeywords.length > 0) {
      score += Math.min(35, matchedKeywords.length * 14);
      reasons.push(`Skill: ${matchedKeywords[0]}`);
    }

    if (request.isSurvival && (member.serviceOffering || '').toLowerCase().includes('barter')) {
      score += 15;
      reasons.push('Barter Ready');
    }

    if (score >= 30) {
      const repBonus = Math.min(12, Math.floor((member.reputation || 0) / 100));
      matches.push({
        member,
        score: score + repBonus,
        reasons: reasons.slice(0, 3),
      });
    }
  }

  return matches.sort((a, b) => b.score - a.score).slice(0, limit);
}

export function countUnreadInboxForUser(user: User | null): number {
  if (!user) return 0;
  const inquiries = safeReadCollection<MemberInquiry>(INQUIRIES_STORAGE_KEY);
  const offers = safeReadCollection<ISOOffer>(ISO_OFFERS_STORAGE_KEY);

  const unreadInquiries = inquiries.filter(
    (inq) =>
      inq.recipientId === user.id &&
      (inq.status === undefined || inq.status === 'unread')
  ).length;

  const pendingOffers = offers.filter(
    (offer) => offer.requesterId === user.id && offer.status === 'pending'
  ).length;

  return unreadInquiries + pendingOffers;
}
