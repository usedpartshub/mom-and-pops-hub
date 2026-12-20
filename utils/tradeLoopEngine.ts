import {
  NicheType,
  TradeRingLoop,
  TradeRingParticipant,
  TradeVouch,
  User,
} from '../types';
import {
  TRADE_VOUCHES_STORAGE_KEY,
  safeReadCollection,
  safeWriteCollection,
} from './communityMatch';

export const TRADE_LOOPS_STORAGE_KEY = 'nexus_trade_loops';

export interface LoopCandidateInput {
  id: string;
  name: string;
  businessName?: string;
  niche: string;
  region: string;
  offers: string;
  needs: string;
  reputation?: number;
}

export async function fetchDiscoveredTradeLoops(
  niche?: string,
  customCandidates?: LoopCandidateInput[]
): Promise<{
  engine: string;
  loops: TradeRingLoop[];
}> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);

    const res = await fetch('/api/trade-loops/discover', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        niche: niche || 'all',
        ...(customCandidates && customCandidates.length >= 3 ? { customCandidates } : {}),
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      throw new Error(`Server returned ${res.status}`);
    }

    const data = await res.json();
    return {
      engine: data.engine || 'local',
      loops: Array.isArray(data.loops) ? data.loops : [],
    };
  } catch (err) {
    console.warn('Discovery API error, using stored loops:', err);
    return {
      engine: 'offline-cache',
      loops: getSavedTradeLoops(),
    };
  }
}

export function getSavedTradeLoops(): TradeRingLoop[] {
  return safeReadCollection<TradeRingLoop>(TRADE_LOOPS_STORAGE_KEY);
}

export function saveTradeLoop(loop: TradeRingLoop): void {
  const existing = getSavedTradeLoops();
  const index = existing.findIndex((l) => l.id === loop.id);
  const updated =
    index >= 0
      ? existing.map((l) => (l.id === loop.id ? loop : l))
      : [loop, ...existing];
  safeWriteCollection(TRADE_LOOPS_STORAGE_KEY, updated);
  window.dispatchEvent(new Event('nexus:trade-loops-updated'));
}

export function saveAllTradeLoops(loops: TradeRingLoop[]): void {
  safeWriteCollection(TRADE_LOOPS_STORAGE_KEY, loops);
  window.dispatchEvent(new Event('nexus:trade-loops-updated'));
}

export function acceptTradeRingParticipant(
  loopId: string,
  userId: string
): TradeRingLoop | null {
  const loops = getSavedTradeLoops();
  const loop = loops.find((l) => l.id === loopId);
  if (!loop) return null;

  const updatedParticipants = loop.participants.map((p) => {
    if (p.userId === userId || (!p.userId && p.userName.toLowerCase().includes('user'))) {
      return {
        ...p,
        milestoneStatus: 'accepted' as const,
      };
    }
    return p;
  });

  const allAccepted = updatedParticipants.every(
    (p) => p.milestoneStatus === 'accepted' || p.milestoneStatus === 'fulfilled' || p.milestoneStatus === 'verified'
  );

  const updatedLoop: TradeRingLoop = {
    ...loop,
    participants: updatedParticipants,
    status: allAccepted ? 'active' : 'forming',
  };

  saveTradeLoop(updatedLoop);
  return updatedLoop;
}

export function fulfillTradeRingMilestone(
  loopId: string,
  userId: string,
  note?: string
): TradeRingLoop | null {
  const loops = getSavedTradeLoops();
  const loop = loops.find((l) => l.id === loopId);
  if (!loop) return null;

  const updatedParticipants = loop.participants.map((p) => {
    if (p.userId === userId) {
      return {
        ...p,
        milestoneStatus: 'fulfilled' as const,
        fulfillmentNote: note || 'Service or goods delivered to neighbor.',
        fulfilledAt: new Date().toLocaleDateString(),
      };
    }
    return p;
  });

  const updatedLoop: TradeRingLoop = {
    ...loop,
    participants: updatedParticipants,
    status: 'active',
  };

  saveTradeLoop(updatedLoop);
  return updatedLoop;
}

export function verifyAndCompleteTradeRing(
  loopId: string,
  userId: string
): { loop: TradeRingLoop | null; allCompleted: boolean } {
  const loops = getSavedTradeLoops();
  const loop = loops.find((l) => l.id === loopId);
  if (!loop) return { loop: null, allCompleted: false };

  const updatedParticipants = loop.participants.map((p) => {
    if (p.userId === userId) {
      return {
        ...p,
        milestoneStatus: 'verified' as const,
      };
    }
    return p;
  });

  const allVerified = updatedParticipants.every((p) => p.milestoneStatus === 'verified');

  const updatedLoop: TradeRingLoop = {
    ...loop,
    participants: updatedParticipants,
    status: allVerified ? 'completed' : 'active',
    completedAt: allVerified ? new Date().toLocaleDateString() : undefined,
  };

  saveTradeLoop(updatedLoop);

  // If complete, record official trade vouches for all members in the circular chain!
  if (allVerified) {
    const existingVouches = safeReadCollection<TradeVouch>(TRADE_VOUCHES_STORAGE_KEY);
    const newVouches: TradeVouch[] = [];

    for (const p of updatedLoop.participants) {
      newVouches.push({
        id: `vouch-ring-${Date.now()}-${p.userId}`,
        title: `Circular Ring Trade: "${updatedLoop.title}"`,
        fromUserId: p.userId,
        fromUserName: p.businessName || p.userName,
        toUserId: p.givingToUserId,
        toUserName: p.givingToUserName,
        tradeType: 'barter',
        note: `Completed 3-way circular trade loop leg: Provided "${p.givingItem}" to ${p.givingToUserName}.`,
        createdAt: new Date().toLocaleDateString(),
      });
    }

    safeWriteCollection(TRADE_VOUCHES_STORAGE_KEY, [...newVouches, ...existingVouches]);
    window.dispatchEvent(new Event('nexus:inbox-updated'));
  }

  return { loop: updatedLoop, allCompleted: allVerified };
}

export function getUserTradeLoops(
  userId?: string,
  userNiche?: NicheType
): {
  myActiveLoops: TradeRingLoop[];
  suggestedLoops: TradeRingLoop[];
  completedLoops: TradeRingLoop[];
} {
  const all = getSavedTradeLoops();
  if (!userId) {
    return {
      myActiveLoops: all.filter((l) => l.status === 'active' || l.status === 'forming'),
      suggestedLoops: all.filter((l) => l.status === 'suggested'),
      completedLoops: all.filter((l) => l.status === 'completed'),
    };
  }

  const isMyLoop = (l: TradeRingLoop) =>
    l.participants.some((p) => p.userId === userId);

  return {
    myActiveLoops: all.filter((l) => isMyLoop(l) && (l.status === 'active' || l.status === 'forming')),
    suggestedLoops: all.filter((l) => l.status === 'suggested'),
    completedLoops: all.filter((l) => isMyLoop(l) && l.status === 'completed'),
  };
}
