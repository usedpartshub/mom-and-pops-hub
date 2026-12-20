import {
  ISORequest,
  NicheType,
  PartListing,
  ShopMemberSeat,
  ShopSeatRole,
  ShopWorkspace,
  User,
  UserRole,
} from '../types';
import { ISO_STORAGE_KEY, safeReadCollection, safeWriteCollection } from './communityMatch';

export const SHOPS_STORAGE_KEY = 'nexus_shops';
export const MARKETPLACE_STORAGE_KEY = 'nexus_marketplace_listings';

export interface PlanAllowance {
  planLabel: string;
  maxSeats: number; // Infinity for unlimited
  maxActiveListings: number;
  maxOpenRequests: number;
  maxFeaturedSlots: number;
}

export function getPlanAllowance(role?: UserRole): PlanAllowance {
  switch (role) {
    case UserRole.SUPERADMIN:
    case UserRole.VIP_FAMILY:
    case UserRole.ENTERPRISE:
      return {
        planLabel: role === UserRole.SUPERADMIN ? 'Architect / Enterprise' : 'Enterprise',
        maxSeats: Infinity,
        maxActiveListings: Infinity,
        maxOpenRequests: Infinity,
        maxFeaturedSlots: 10,
      };
    case UserRole.BUSINESS:
      return {
        planLabel: 'Business',
        maxSeats: 10,
        maxActiveListings: Infinity,
        maxOpenRequests: Infinity,
        maxFeaturedSlots: 3,
      };
    case UserRole.PROFESSIONAL:
      return {
        planLabel: 'Professional',
        maxSeats: 3,
        maxActiveListings: 25,
        maxOpenRequests: 10,
        maxFeaturedSlots: 0,
      };
    case UserRole.HOBBYIST:
    default:
      return {
        planLabel: 'Hobbyist',
        maxSeats: 1,
        maxActiveListings: 3,
        maxOpenRequests: 2,
        maxFeaturedSlots: 0,
      };
  }
}

export function getAllShops(): ShopWorkspace[] {
  return safeReadCollection<ShopWorkspace>(SHOPS_STORAGE_KEY);
}

export function saveAllShops(shops: ShopWorkspace[]): void {
  safeWriteCollection(SHOPS_STORAGE_KEY, shops);
  window.dispatchEvent(new Event('nexus:shops-updated'));
}

export function getUserShop(user: User | null): ShopWorkspace | null {
  if (!user) return null;
  const shops = getAllShops();
  const normalizedEmail = (user.email || '').trim().toLowerCase();

  return (
    shops.find((s) => s.id === user.shopId) ||
    shops.find((s) => s.ownerId === user.id) ||
    shops.find((s) =>
      s.members.some(
        (m) => m.userId === user.id || (normalizedEmail && m.email.toLowerCase() === normalizedEmail)
      )
    ) ||
    null
  );
}

export function createShopWorkspace(
  owner: User,
  shopName?: string,
  region?: string,
  niche?: NicheType
): ShopWorkspace {
  const existing = getUserShop(owner);
  if (existing) return existing;

  const cleanName = (shopName || owner.businessName || `${owner.name}'s Shop`).trim();
  const newShop: ShopWorkspace = {
    id: `shop-${Date.now()}`,
    name: cleanName,
    ownerId: owner.id,
    ownerName: owner.name,
    ownerEmail: owner.email,
    ownerRole: owner.role,
    niche: niche || owner.niche || NicheType.MECHANICAL,
    region: region || owner.region || 'Local Area',
    createdAt: new Date().toLocaleDateString(),
    members: [
      {
        id: `seat-${owner.id}`,
        userId: owner.id,
        name: owner.name,
        email: owner.email,
        seatRole: 'owner',
        status: 'active',
        joinedAt: new Date().toLocaleDateString(),
      },
    ],
  };

  const shops = getAllShops();
  saveAllShops([newShop, ...shops]);
  return newShop;
}

export function inviteMemberToShop(
  shopId: string,
  email: string,
  name: string,
  seatRole: Exclude<ShopSeatRole, 'owner'>,
  actingUser: User | null
): { ok: boolean; error?: string; shop?: ShopWorkspace } {
  const cleanEmail = email.trim().toLowerCase();
  const cleanName = name.trim() || cleanEmail.split('@')[0];
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return { ok: false, error: 'Please enter a valid teammate email address.' };
  }

  const shops = getAllShops();
  const targetShop = shops.find((s) => s.id === shopId);
  if (!targetShop) {
    return { ok: false, error: 'Shop workspace not found.' };
  }

  const mySeat = actingUser
    ? targetShop.members.find(
        (m) => m.userId === actingUser.id || m.email.toLowerCase() === actingUser.email.toLowerCase()
      )
    : undefined;
  const isAdmin =
    actingUser?.role === UserRole.SUPERADMIN || actingUser?.role === UserRole.VIP_FAMILY;

  if (!isAdmin && (!mySeat || (mySeat.seatRole !== 'owner' && mySeat.seatRole !== 'manager'))) {
    return { ok: false, error: 'Only the shop owner or manager can add team seats.' };
  }

  if (targetShop.members.some((m) => m.email.toLowerCase() === cleanEmail)) {
    return { ok: false, error: `${cleanEmail} already has a seat in this shop.` };
  }

  const allowance = getPlanAllowance(targetShop.ownerRole);
  if (targetShop.members.length >= allowance.maxSeats) {
    return {
      ok: false,
      error: `Seat limit reached (${targetShop.members.length}/${allowance.maxSeats} on ${allowance.planLabel} plan). Upgrade plan to invite more teammates.`,
    };
  }

  const newSeat: ShopMemberSeat = {
    id: `seat-${Date.now()}`,
    name: cleanName,
    email: cleanEmail,
    seatRole,
    status: 'pending',
    joinedAt: new Date().toLocaleDateString(),
  };

  const updatedShop: ShopWorkspace = {
    ...targetShop,
    members: [...targetShop.members, newSeat],
  };
  saveAllShops(shops.map((s) => (s.id === shopId ? updatedShop : s)));
  return { ok: true, shop: updatedShop };
}

export function updateShopSeatRole(
  shopId: string,
  seatId: string,
  nextRole: Exclude<ShopSeatRole, 'owner'>
): { ok: boolean; error?: string; shop?: ShopWorkspace } {
  const shops = getAllShops();
  const targetShop = shops.find((s) => s.id === shopId);
  if (!targetShop) return { ok: false, error: 'Shop not found.' };

  const targetSeat = targetShop.members.find((m) => m.id === seatId);
  if (!targetSeat) return { ok: false, error: 'Teammate seat not found.' };
  if (targetSeat.seatRole === 'owner') {
    return { ok: false, error: "The owner's seat cannot be reassigned." };
  }

  const updatedShop: ShopWorkspace = {
    ...targetShop,
    members: targetShop.members.map((m) =>
      m.id === seatId ? { ...m, seatRole: nextRole } : m
    ),
  };
  saveAllShops(shops.map((s) => (s.id === shopId ? updatedShop : s)));
  return { ok: true, shop: updatedShop };
}

export function removeShopSeat(
  shopId: string,
  seatId: string
): { ok: boolean; error?: string; shop?: ShopWorkspace } {
  const shops = getAllShops();
  const targetShop = shops.find((s) => s.id === shopId);
  if (!targetShop) return { ok: false, error: 'Shop not found.' };

  const targetSeat = targetShop.members.find((m) => m.id === seatId);
  if (!targetSeat) return { ok: false, error: 'Teammate seat not found.' };
  if (targetSeat.seatRole === 'owner') {
    return { ok: false, error: "The owner's seat cannot be removed." };
  }

  const updatedShop: ShopWorkspace = {
    ...targetShop,
    members: targetShop.members.filter((m) => m.id !== seatId),
  };
  saveAllShops(shops.map((s) => (s.id === shopId ? updatedShop : s)));
  return { ok: true, shop: updatedShop };
}

export function autoJoinInvitedUser(user: User): User {
  if (!user?.email) return user;
  const cleanEmail = user.email.trim().toLowerCase();
  const shops = getAllShops();
  let matchedShop: ShopWorkspace | null = null;
  let changed = false;

  const nextShops = shops.map((shop) => {
    const idx = shop.members.findIndex((m) => m.email.toLowerCase() === cleanEmail);
    if (idx === -1) return shop;
    matchedShop = shop;
    const seat = shop.members[idx];
    if (seat.status === 'pending' || seat.userId !== user.id) {
      changed = true;
      const updatedMembers = shop.members.map((m, i) =>
        i === idx
          ? {
              ...m,
              userId: user.id,
              name: user.name || m.name,
              status: 'active' as const,
            }
          : m
      );
      return { ...shop, members: updatedMembers };
    }
    return shop;
  });

  if (changed) {
    saveAllShops(nextShops);
  }

  if (matchedShop) {
    const found: ShopWorkspace = matchedShop;
    return {
      ...user,
      shopId: found.id,
      shopName: found.name,
      businessName: user.businessName || found.name,
    };
  }

  return user;
}

export function canUserManageShopItem(
  user: User | null,
  ownerUserId?: string,
  itemShopId?: string
): boolean {
  if (!user) return false;
  if (user.role === UserRole.SUPERADMIN || user.role === UserRole.VIP_FAMILY) return true;
  if (ownerUserId && user.id === ownerUserId) return true;
  if (itemShopId) {
    const userShop = getUserShop(user);
    if (userShop && userShop.id === itemShopId) return true;
  }
  return false;
}

export function getShopActivitySummary(
  shop: ShopWorkspace,
  listings?: PartListing[],
  requests?: ISORequest[]
) {
  const allListings = listings || safeReadCollection<PartListing>(MARKETPLACE_STORAGE_KEY);
  const allRequests = requests || safeReadCollection<ISORequest>(ISO_STORAGE_KEY);
  const allowance = getPlanAllowance(shop.ownerRole);

  const memberIds = new Set(
    [shop.ownerId, ...shop.members.map((m) => m.userId).filter(Boolean)] as string[]
  );

  const shopListings = allListings.filter(
    (l) => l.shopId === shop.id || memberIds.has(l.sellerId)
  );
  const liveListings = shopListings.filter((l) => !l.isSold);
  const soldListings = shopListings.filter((l) => Boolean(l.isSold));
  const featuredListings = liveListings.filter((l) => Boolean(l.isFeatured));

  const shopRequests = allRequests.filter(
    (r) => r.shopId === shop.id || memberIds.has(r.userId)
  );
  const openRequests = shopRequests.filter((r) => r.status !== 'completed');

  return {
    allowance,
    seatsUsed: shop.members.length,
    liveListingsCount: liveListings.length,
    soldListingsCount: soldListings.length,
    featuredCount: featuredListings.length,
    openRequestsCount: openRequests.length,
    shopListings,
    shopRequests,
  };
}
