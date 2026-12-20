import React, { useState, useEffect, useMemo } from 'react';
import {
  ISORequest,
  NicheType,
  NICHES,
  PartListing,
  ShopSeatRole,
  ShopWorkspace,
  User,
} from '../types';
import { ISO_STORAGE_KEY, safeReadCollection, safeWriteCollection } from '../utils/communityMatch';
import {
  MARKETPLACE_STORAGE_KEY,
  createShopWorkspace,
  getPlanAllowance,
  getShopActivitySummary,
  getUserShop,
  inviteMemberToShop,
  removeShopSeat,
  updateShopSeatRole,
} from '../utils/shopWorkspace';

const TEAM_ACTIVITY_KEY = 'nexus_team_activity';

interface TeamActivityItem {
  id: string;
  text: string;
  timestamp: string;
}

const SEAT_ROLE_LABELS: Record<ShopSeatRole, string> = {
  owner: 'Owner',
  manager: 'Manager',
  staff: 'Staff',
};

interface TeamManagementViewProps {
  user?: User | null;
  niche?: NicheType;
  onUpdateUser?: (user: User) => void;
  onNavigate?: (view: any, intent?: any) => void;
}

const TeamManagementView: React.FC<TeamManagementViewProps> = ({
  user = null,
  niche = NicheType.MECHANICAL,
  onUpdateUser,
  onNavigate,
}) => {
  const config = NICHES[niche];

  const [shop, setShop] = useState<ShopWorkspace | null>(() => getUserShop(user));
  const [activeTab, setActiveTab] = useState<'team' | 'shelf'>('team');

  // Create shop state if none exists
  const [newShopName, setNewShopName] = useState(user?.businessName || '');
  const [newShopRegion, setNewShopRegion] = useState(user?.region || 'Boissevain, MB');
  const [newShopNiche, setNewShopNiche] = useState<NicheType>(user?.niche || niche);

  // Team UI states
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | ShopSeatRole>('all');
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Invite modal
  const [showInvite, setShowInvite] = useState(false);
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<Exclude<ShopSeatRole, 'owner'>>('staff');
  const [inviteError, setInviteError] = useState('');

  // Shared shelf state
  const [listings, setListings] = useState<PartListing[]>(() =>
    safeReadCollection<PartListing>(MARKETPLACE_STORAGE_KEY)
  );
  const [requests, setRequests] = useState<ISORequest[]>(() =>
    safeReadCollection<ISORequest>(ISO_STORAGE_KEY)
  );

  const [activity, setActivity] = useState<TeamActivityItem[]>(() => {
    try {
      const saved = localStorage.getItem(TEAM_ACTIVITY_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    setShop(getUserShop(user));
  }, [user?.id, user?.shopId]);

  useEffect(() => {
    const syncAll = () => {
      setShop(getUserShop(user));
      setListings(safeReadCollection<PartListing>(MARKETPLACE_STORAGE_KEY));
      setRequests(safeReadCollection<ISORequest>(ISO_STORAGE_KEY));
    };
    window.addEventListener('nexus:shops-updated', syncAll);
    window.addEventListener('nexus:sync-hydrated', syncAll);
    return () => {
      window.removeEventListener('nexus:shops-updated', syncAll);
      window.removeEventListener('nexus:sync-hydrated', syncAll);
    };
  }, [user?.id]);

  useEffect(() => {
    try {
      localStorage.setItem(TEAM_ACTIVITY_KEY, JSON.stringify(activity));
    } catch {
      // ignore storage errors
    }
  }, [activity]);

  const addActivity = (text: string) => {
    const entry: TeamActivityItem = {
      id: `act-${Date.now()}`,
      text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setActivity((prev) => [entry, ...prev].slice(0, 15));
  };

  const handleOpenShop = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const created = createShopWorkspace(user, newShopName, newShopRegion, newShopNiche);
    setShop(created);
    onUpdateUser?.({
      ...user,
      shopId: created.id,
      shopName: created.name,
      businessName: user.businessName || created.name,
    });
    addActivity(`Opened shared shop workspace "${created.name}"`);
    setBanner({
      type: 'ok',
      text: `Shop "${created.name}" is now live. Teammates you invite can manage your shared shelf.`,
    });
  };

  const allowance = useMemo(
    () => getPlanAllowance(shop?.ownerRole || user?.role),
    [shop?.ownerRole, user?.role]
  );

  const shopSummary = useMemo(() => {
    if (!shop) return null;
    return getShopActivitySummary(shop, listings, requests);
  }, [shop, listings, requests]);

  const mySeat = useMemo(() => {
    if (!shop || !user) return null;
    return (
      shop.members.find(
        (m) =>
          m.userId === user.id || m.email.toLowerCase() === (user.email || '').toLowerCase()
      ) || null
    );
  }, [shop, user]);

  const canManageSeats =
    mySeat?.seatRole === 'owner' ||
    mySeat?.seatRole === 'manager' ||
    user?.role === 'superadmin' ||
    user?.role === 'vip_family';

  const filteredSeats = useMemo(() => {
    if (!shop) return [];
    const q = searchQuery.trim().toLowerCase();
    return shop.members.filter((m) => {
      const matchesRole = roleFilter === 'all' || m.seatRole === roleFilter;
      const matchesQuery =
        !q ||
        m.name.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        m.seatRole.toLowerCase().includes(q);
      return matchesRole && matchesQuery;
    });
  }, [shop, searchQuery, roleFilter]);

  const handleInviteTeammate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!shop) return;
    setInviteError('');
    const result = inviteMemberToShop(shop.id, inviteEmail, inviteName, inviteRole, user);
    if (!result.ok || !result.shop) {
      setInviteError(result.error || 'Could not send teammate invite.');
      return;
    }
    setShop(result.shop);
    addActivity(
      `Invited ${inviteEmail.trim().toLowerCase()} as ${SEAT_ROLE_LABELS[inviteRole]} to ${shop.name}`
    );
    setBanner({
      type: 'ok',
      text: `Seat reserved for ${inviteEmail.trim().toLowerCase()}. They join automatically when signing in with that email.`,
    });
    setInviteName('');
    setInviteEmail('');
    setInviteRole('staff');
    setShowInvite(false);
  };

  const handleRoleChange = (seatId: string, nextRole: Exclude<ShopSeatRole, 'owner'>) => {
    if (!shop) return;
    const res = updateShopSeatRole(shop.id, seatId, nextRole);
    if (!res.ok || !res.shop) {
      setBanner({ type: 'err', text: res.error || 'Could not update role.' });
      return;
    }
    setShop(res.shop);
    addActivity(`Updated teammate role to ${SEAT_ROLE_LABELS[nextRole]}`);
    setBanner({ type: 'ok', text: 'Updated teammate seat role.' });
  };

  const handleRemoveSeat = (seatId: string, email: string) => {
    if (!shop) return;
    const res = removeShopSeat(shop.id, seatId);
    if (!res.ok || !res.shop) {
      setBanner({ type: 'err', text: res.error || 'Could not remove seat.' });
      return;
    }
    setShop(res.shop);
    setConfirmRemoveId(null);
    addActivity(`Removed seat for ${email}`);
    setBanner({ type: 'ok', text: `Removed ${email} from shop team.` });
  };

  const handleToggleSold = (listingId: string) => {
    const next = listings.map((l) =>
      l.id === listingId
        ? {
            ...l,
            isSold: !l.isSold,
            isFeatured: !l.isSold ? false : l.isFeatured,
            updatedBy: user?.name || 'Team Member',
          }
        : l
    );
    setListings(next);
    safeWriteCollection(MARKETPLACE_STORAGE_KEY, next);
    const target = next.find((l) => l.id === listingId);
    addActivity(
      `${user?.name || 'Teammate'} marked "${target?.title}" as ${target?.isSold ? 'SOLD' : 'LIVE'}`
    );
  };

  const handleToggleFeatured = (listingId: string) => {
    if (!shopSummary) return;
    const current = listings.find((l) => l.id === listingId);
    if (!current) return;
    if (!current.isFeatured && shopSummary.featuredCount >= allowance.maxFeaturedSlots) {
      setBanner({
        type: 'err',
        text: `Featured slot limit (${allowance.maxFeaturedSlots}) reached for the ${allowance.planLabel} plan.`,
      });
      return;
    }
    const next = listings.map((l) =>
      l.id === listingId
        ? { ...l, isFeatured: !l.isFeatured, updatedBy: user?.name || 'Team Member' }
        : l
    );
    setListings(next);
    safeWriteCollection(MARKETPLACE_STORAGE_KEY, next);
    addActivity(
      `${user?.name || 'Teammate'} ${!current.isFeatured ? 'featured' : 'unfeatured'} "${current.title}"`
    );
  };

  const handleDeleteListing = (listingId: string) => {
    const target = listings.find((l) => l.id === listingId);
    const next = listings.filter((l) => l.id !== listingId);
    setListings(next);
    safeWriteCollection(MARKETPLACE_STORAGE_KEY, next);
    if (target) {
      addActivity(`${user?.name || 'Teammate'} removed listing "${target.title}"`);
    }
  };

  const handleUpdateIsoStatus = (isoId: string, nextStatus: 'open' | 'assigned' | 'completed') => {
    const next = requests.map((r) =>
      r.id === isoId
        ? {
            ...r,
            status: nextStatus,
            completedAt: nextStatus === 'completed' ? new Date().toLocaleDateString() : r.completedAt,
          }
        : r
    );
    setRequests(next);
    safeWriteCollection(ISO_STORAGE_KEY, next);
    const target = next.find((r) => r.id === isoId);
    addActivity(`${user?.name || 'Teammate'} marked ISO "${target?.title}" as ${nextStatus}`);
  };

  if (!user) {
    return (
      <div className="max-w-3xl mx-auto py-16 text-center space-y-5">
        <i className="fas fa-store text-4xl text-slate-600"></i>
        <h2 className="text-3xl font-orbitron font-black text-white uppercase">Shop Workspace</h2>
        <p className="text-sm text-slate-400">
          Sign in to open a shared Shop Workspace, invite staff seats, and manage team listings together.
        </p>
        <button
          type="button"
          onClick={() => onNavigate?.('login')}
          className="px-6 py-3 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-orbitron font-bold text-xs uppercase tracking-widest"
        >
          Sign In to Access Shop
        </button>
      </div>
    );
  }

  if (!shop) {
    return (
      <div className="max-w-3xl mx-auto py-8 space-y-8 text-left animate-in fade-in duration-500">
        <div className="bg-[#0f172a] border border-white/10 rounded-[36px] p-8 md:p-12 space-y-6 shadow-2xl">
          <div className="space-y-2">
            <span className="text-[10px] font-orbitron font-black uppercase tracking-widest text-pink-400">
              Shop Back Office Setup
            </span>
            <h2 className="text-3xl md:text-4xl font-orbitron font-black text-white uppercase tracking-tight">
              Open Your Shop <span className="text-pink-500">Workspace</span>
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              Create one shared shelf for your business so managers and staff can manage listings, process ISO needs, and share one plan allowance together.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            <div className="p-3.5 rounded-2xl bg-black/40 border border-white/5">
              <div className="text-[9px] font-orbitron text-slate-400 uppercase">Current Plan</div>
              <div className="text-sm font-bold text-white mt-1">{allowance.planLabel}</div>
            </div>
            <div className="p-3.5 rounded-2xl bg-black/40 border border-white/5">
              <div className="text-[9px] font-orbitron text-slate-400 uppercase">Team Seats</div>
              <div className="text-sm font-bold text-pink-400 mt-1">
                {allowance.maxSeats === Infinity ? 'Unlimited' : allowance.maxSeats}
              </div>
            </div>
            <div className="p-3.5 rounded-2xl bg-black/40 border border-white/5">
              <div className="text-[9px] font-orbitron text-slate-400 uppercase">Listings Cap</div>
              <div className="text-sm font-bold text-emerald-400 mt-1">
                {allowance.maxActiveListings === Infinity ? 'Unlimited' : allowance.maxActiveListings}
              </div>
            </div>
            <div className="p-3.5 rounded-2xl bg-black/40 border border-white/5">
              <div className="text-[9px] font-orbitron text-slate-400 uppercase">Featured Slots</div>
              <div className="text-sm font-bold text-cyan-400 mt-1">{allowance.maxFeaturedSlots}</div>
            </div>
          </div>

          <form onSubmit={handleOpenShop} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400 font-bold">
                Shop / Business Name
              </label>
              <input
                type="text"
                required
                value={newShopName}
                onChange={(e) => setNewShopName(e.target.value)}
                placeholder="e.g. Boissevain Bakery & Hearth"
                className="w-full bg-black/60 border border-white/10 rounded-2xl px-5 py-3.5 text-sm text-white outline-none focus:border-pink-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400 font-bold">
                  Region / Town
                </label>
                <input
                  type="text"
                  required
                  value={newShopRegion}
                  onChange={(e) => setNewShopRegion(e.target.value)}
                  className="w-full bg-black/60 border border-white/10 rounded-2xl px-5 py-3.5 text-sm text-white outline-none focus:border-pink-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400 font-bold">
                  Primary Trade / Niche
                </label>
                <select
                  value={newShopNiche}
                  onChange={(e) => setNewShopNiche(e.target.value as NicheType)}
                  className="w-full bg-black/60 border border-white/10 rounded-2xl px-5 py-3.5 text-sm text-white outline-none focus:border-pink-500"
                >
                  {Object.values(NICHES).map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-4 rounded-2xl bg-pink-600 hover:bg-pink-500 text-white font-orbitron font-black text-xs uppercase tracking-widest shadow-xl transition-all"
            >
              Launch Shared Shop Workspace
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 space-y-8 pb-24 text-left">
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-6">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-[10px] font-orbitron uppercase tracking-widest text-slate-400">
            <span className="text-pink-400 font-bold">{shop.name}</span>
            <span aria-hidden="true">·</span>
            <span>{NICHES[shop.niche]?.label || config.label}</span>
            <span aria-hidden="true">·</span>
            <span>{shop.region}</span>
            <span aria-hidden="true">·</span>
            <span className="text-emerald-400">{allowance.planLabel} Plan</span>
          </div>
          <h2 className="text-4xl md:text-5xl font-orbitron font-black text-white uppercase tracking-tighter leading-none">
            SHOP <span className="text-pink-500">BACK OFFICE</span>
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex bg-slate-900/80 border border-white/10 p-1 rounded-2xl">
            <button
              type="button"
              onClick={() => setActiveTab('team')}
              className={`px-5 py-2.5 rounded-xl font-orbitron text-[10px] font-black uppercase tracking-widest transition-all ${
                activeTab === 'team' ? 'bg-pink-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Team Seats ({shop.members.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('shelf')}
              className={`px-5 py-2.5 rounded-xl font-orbitron text-[10px] font-black uppercase tracking-widest transition-all ${
                activeTab === 'shelf' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Shared Shop Shelf ({shopSummary?.shopListings.length || 0})
            </button>
          </div>

          {canManageSeats && (
            <button
              type="button"
              onClick={() => {
                setInviteError('');
                setShowInvite(true);
              }}
              className="bg-pink-600 hover:bg-pink-500 text-white font-orbitron font-black text-[10px] px-6 py-3.5 rounded-2xl shadow-xl transition-all uppercase tracking-widest whitespace-nowrap"
            >
              <i className="fas fa-user-plus mr-2"></i> Add Seat
            </button>
          )}
        </div>
      </div>

      {banner && (
        <div
          className={`rounded-2xl px-6 py-4 flex items-center justify-between gap-4 border text-xs ${
            banner.type === 'ok'
              ? 'bg-emerald-600/15 border-emerald-500/35 text-emerald-200'
              : 'bg-rose-600/15 border-rose-500/35 text-rose-200'
          }`}
        >
          <span>
            <i className={`fas ${banner.type === 'ok' ? 'fa-check-circle' : 'fa-triangle-exclamation'} mr-2`}></i>
            {banner.text}
          </span>
          <button onClick={() => setBanner(null)} className="hover:text-white">
            <i className="fas fa-times"></i>
          </button>
        </div>
      )}

      {/* PLAN ALLOWANCE METERS */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
        <StatSmall
          label="Team Seats"
          value={`${shop.members.length} / ${allowance.maxSeats === Infinity ? '∞' : allowance.maxSeats}`}
          tone="pink"
          icon="fa-users"
        />
        <StatSmall
          label="Live Listings"
          value={`${shopSummary?.liveListingsCount || 0} / ${allowance.maxActiveListings === Infinity ? '∞' : allowance.maxActiveListings}`}
          tone="blue"
          icon="fa-boxes-stacked"
        />
        <StatSmall
          label="Featured Slots"
          value={`${shopSummary?.featuredCount || 0} / ${allowance.maxFeaturedSlots}`}
          tone="emerald"
          icon="fa-star"
        />
        <StatSmall
          label="Sold / Closed"
          value={shopSummary?.soldListingsCount || 0}
          tone="emerald"
          icon="fa-check-double"
        />
      </div>

      {/* TAB 1: TEAM SEATS */}
      {activeTab === 'team' && (
        <div className="space-y-6">
          <div className="flex flex-col md:flex-row gap-4 items-stretch md:items-center justify-between">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search teammates by name or email..."
              className="flex-grow bg-[#0f172a] border border-white/10 rounded-2xl px-5 py-3 text-sm text-white outline-none focus:border-pink-500"
            />
            <div className="flex flex-wrap gap-2">
              {(['all', 'owner', 'manager', 'staff'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRoleFilter(r)}
                  className={`px-4 py-2.5 rounded-xl text-[10px] font-orbitron uppercase tracking-widest border transition-all ${
                    roleFilter === r
                      ? 'bg-pink-600 border-pink-500 text-white'
                      : 'bg-[#0f172a] border-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  {r === 'all' ? 'All Seats' : SEAT_ROLE_LABELS[r]}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-[#0f172a] border border-white/10 rounded-[32px] overflow-hidden shadow-2xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-black/40 text-[10px] font-orbitron text-slate-500 uppercase tracking-widest font-black">
                  <tr>
                    <th className="px-6 py-4">Teammate</th>
                    <th className="px-6 py-4">Seat Role</th>
                    <th className="px-6 py-4">Invite Status</th>
                    <th className="px-6 py-4">Added</th>
                    <th className="px-6 py-4 text-right">Seat Controls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {filteredSeats.map((seat) => (
                    <tr key={seat.id} className="hover:bg-white/5 transition-colors">
                      <td className="px-6 py-5">
                        <div className="font-bold text-white text-sm">{seat.name}</div>
                        <div className="text-xs text-slate-400 font-mono">{seat.email}</div>
                      </td>
                      <td className="px-6 py-5">
                        {seat.seatRole === 'owner' || !canManageSeats ? (
                          <span className="text-xs font-orbitron uppercase tracking-wider text-pink-400 font-bold">
                            {SEAT_ROLE_LABELS[seat.seatRole]}
                          </span>
                        ) : (
                          <select
                            value={seat.seatRole}
                            onChange={(e) =>
                              handleRoleChange(seat.id, e.target.value as Exclude<ShopSeatRole, 'owner'>)
                            }
                            className="bg-black/60 border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white outline-none focus:border-pink-500"
                          >
                            <option value="manager">Manager</option>
                            <option value="staff">Staff</option>
                          </select>
                        )}
                      </td>
                      <td className="px-6 py-5 text-xs">
                        <span
                          className={
                            seat.status === 'active' ? 'text-emerald-400 font-semibold' : 'text-amber-400'
                          }
                        >
                          {seat.status === 'active' ? 'Active Member' : 'Pending First Sign-In'}
                        </span>
                      </td>
                      <td className="px-6 py-5 text-xs text-slate-400 font-mono">{seat.joinedAt}</td>
                      <td className="px-6 py-5 text-right">
                        {seat.seatRole === 'owner' ? (
                          <span className="text-[10px] font-mono text-slate-500">Protected Owner Seat</span>
                        ) : canManageSeats ? (
                          confirmRemoveId === seat.id ? (
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleRemoveSeat(seat.id, seat.email)}
                                className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-[10px] font-orbitron uppercase"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmRemoveId(null)}
                                className="px-2.5 py-1.5 rounded-lg bg-white/5 text-slate-300 text-[10px] font-orbitron uppercase"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmRemoveId(seat.id)}
                              className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-rose-600/20 text-slate-300 hover:text-rose-300 text-[10px] font-orbitron uppercase"
                            >
                              Remove
                            </button>
                          )
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SHARED SHOP SHELF */}
      {activeTab === 'shelf' && shopSummary && (
        <div className="space-y-8">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h3 className="text-lg font-orbitron font-bold text-white uppercase tracking-tight">
                Shared Shop Listings ({shopSummary.shopListings.length})
              </h3>
              <button
                type="button"
                onClick={() => onNavigate?.('marketplace')}
                className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-orbitron text-[10px] font-black uppercase tracking-widest"
              >
                Open Marketplace Vault
              </button>
            </div>

            {shopSummary.shopListings.length === 0 ? (
              <div className="p-10 rounded-[28px] bg-[#0f172a] border border-white/10 text-center text-xs text-slate-400">
                No listings posted through {shop.name} yet. Post from the Marketplace Vault and your whole team can manage them here.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {shopSummary.shopListings.map((item) => (
                  <div
                    key={item.id}
                    className={`p-5 rounded-[24px] border flex flex-col justify-between gap-4 ${
                      item.isSold
                        ? 'bg-slate-900/40 border-white/5 opacity-75'
                        : 'bg-[#0f172a] border-white/10'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                        <span>
                          {item.category} · {item.condition}
                          {item.isFeatured ? ' · ★ Featured' : ''}
                        </span>
                        <span className={item.isSold ? 'text-rose-400 font-bold' : 'text-emerald-400 font-bold'}>
                          {item.isSold ? 'SOLD' : item.price === 0 ? 'BARTER' : `$${item.price.toLocaleString()}`}
                        </span>
                      </div>
                      <h4 className="text-base font-bold text-white">{item.title}</h4>
                      <p className="text-xs text-slate-400 line-clamp-2">{item.description}</p>
                      {item.updatedBy && (
                        <div className="text-[10px] text-slate-500">Last updated by {item.updatedBy}</div>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2 pt-2 border-t border-white/5">
                      <button
                        type="button"
                        onClick={() => handleToggleSold(item.id)}
                        className={`px-3.5 py-2 rounded-xl text-[10px] font-orbitron uppercase tracking-widest border transition-all ${
                          item.isSold
                            ? 'bg-emerald-600/20 border-emerald-500/40 text-emerald-300'
                            : 'bg-white/5 border-white/10 text-slate-200 hover:bg-emerald-600/20'
                        }`}
                      >
                        {item.isSold ? 'Relist Active' : 'Mark Sold'}
                      </button>

                      {!item.isSold && allowance.maxFeaturedSlots > 0 && (
                        <button
                          type="button"
                          onClick={() => handleToggleFeatured(item.id)}
                          className={`px-3.5 py-2 rounded-xl text-[10px] font-orbitron uppercase tracking-widest border transition-all ${
                            item.isFeatured
                              ? 'bg-amber-600/20 border-amber-500/40 text-amber-300'
                              : 'bg-white/5 border-white/10 text-slate-300 hover:text-amber-300'
                          }`}
                        >
                          {item.isFeatured ? 'Unfeature' : 'Feature'}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleDeleteListing(item.id)}
                        className="px-3.5 py-2 rounded-xl bg-rose-600/10 hover:bg-rose-600/30 border border-rose-500/20 text-rose-300 text-[10px] font-orbitron uppercase tracking-widest ml-auto"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h3 className="text-lg font-orbitron font-bold text-white uppercase tracking-tight">
                Team ISO Requests ({shopSummary.shopRequests.length})
              </h3>
              <button
                type="button"
                onClick={() => onNavigate?.('iso')}
                className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-orbitron uppercase tracking-widest text-slate-300"
              >
                Open ISO Board
              </button>
            </div>

            {shopSummary.shopRequests.length === 0 ? (
              <div className="p-8 rounded-[28px] bg-[#0f172a] border border-white/10 text-center text-xs text-slate-400">
                No ISO requests posted by {shop.name} yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {shopSummary.shopRequests.map((req) => (
                  <div
                    key={req.id}
                    className="p-5 rounded-[24px] bg-[#0f172a] border border-white/10 space-y-3"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-cyan-400 font-semibold">{req.budget}</span>
                      <span className="font-mono uppercase text-slate-400">{req.status}</span>
                    </div>
                    <h4 className="text-base font-bold text-white">{req.title}</h4>
                    <div className="flex gap-2 pt-2 border-t border-white/5">
                      {req.status !== 'completed' && (
                        <button
                          type="button"
                          onClick={() => handleUpdateIsoStatus(req.id, 'completed')}
                          className="px-3.5 py-2 rounded-xl bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 text-[10px] font-orbitron uppercase tracking-widest"
                        >
                          Mark Completed
                        </button>
                      )}
                      {req.status === 'completed' && (
                        <button
                          type="button"
                          onClick={() => handleUpdateIsoStatus(req.id, 'open')}
                          className="px-3.5 py-2 rounded-xl bg-white/5 border border-white/10 text-slate-300 text-[10px] font-orbitron uppercase tracking-widest"
                        >
                          Reopen Need
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Activity Log */}
      {activity.length > 0 && (
        <div className="bg-[#0f172a] border border-white/10 rounded-[28px] p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-[11px] font-orbitron text-slate-400 uppercase tracking-widest font-black">
              Shop Activity Log
            </h3>
            <button onClick={() => setActivity([])} className="text-xs text-slate-500 hover:text-white">
              Clear
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {activity.map((item) => (
              <div
                key={item.id}
                className="bg-black/30 border border-white/5 rounded-xl px-4 py-2.5 flex justify-between items-center gap-3 text-xs"
              >
                <span className="text-slate-300">{item.text}</span>
                <span className="text-[10px] font-mono text-slate-500 shrink-0">{item.timestamp}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Invite Seat Modal */}
      {showInvite && (
        <div className="fixed inset-0 z-[1000] bg-black/90 backdrop-blur-xl flex items-center justify-center p-4">
          <form
            onSubmit={handleInviteTeammate}
            className="bg-[#0f172a] border border-pink-500/30 rounded-[32px] w-full max-w-lg p-8 space-y-5 shadow-2xl"
          >
            <div className="flex justify-between items-center">
              <h3 className="text-xl font-orbitron font-black text-white uppercase tracking-tight">
                Invite Shop Teammate
              </h3>
              <button
                type="button"
                onClick={() => setShowInvite(false)}
                className="text-slate-400 hover:text-white text-xl"
              >
                <i className="fas fa-times"></i>
              </button>
            </div>

            {inviteError && (
              <div className="bg-rose-950/40 border border-rose-500/40 text-rose-300 text-xs px-4 py-3 rounded-xl">
                {inviteError}
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="text-[10px] font-orbitron text-slate-400 uppercase tracking-widest font-black mb-1.5 block">
                  Teammate Email
                </label>
                <input
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="partner@localshop.ca"
                  className="w-full bg-black/60 border border-white/10 rounded-xl px-4 py-3 text-sm text-white outline-none focus:border-pink-500"
                />
              </div>

              <div>
                <label className="text-[10px] font-orbitron text-slate-400 uppercase tracking-widest font-black mb-1.5 block">
                  Name (Optional)
                </label>
                <input
                  type="text"
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  placeholder="e.g. Sam Manager"
                  className="w-full bg-black/60 border border-white/10 rounded-xl px-4 py-3 text-sm text-white outline-none focus:border-pink-500"
                />
              </div>

              <div>
                <label className="text-[10px] font-orbitron text-slate-400 uppercase tracking-widest font-black mb-1.5 block">
                  Seat Role
                </label>
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as Exclude<ShopSeatRole, 'owner'>)}
                  className="w-full bg-black/60 border border-white/10 rounded-xl px-4 py-3 text-sm text-white outline-none focus:border-pink-500"
                >
                  <option value="staff">Staff (Manage shop listings & requests)</option>
                  <option value="manager">Manager (Manage listings & team seats)</option>
                </select>
              </div>

              <p className="text-[11px] text-slate-400">
                Seats used: {shop.members.length} /{' '}
                {allowance.maxSeats === Infinity ? 'Unlimited' : allowance.maxSeats} on {allowance.planLabel}.
                Invited teammates join automatically on first sign-in with this email.
              </p>

              <button
                type="submit"
                className="w-full py-3.5 rounded-2xl bg-pink-600 hover:bg-pink-500 text-white font-orbitron font-black text-xs uppercase tracking-widest shadow-xl transition-all"
              >
                Send Shop Seat Invite
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

const StatSmall = ({
  label,
  value,
  tone,
  icon,
}: {
  label: string;
  value: string | number;
  tone: 'pink' | 'blue' | 'emerald';
  icon: string;
}) => {
  const toneClass =
    tone === 'pink'
      ? 'bg-pink-600/10 text-pink-400 border-pink-500/20'
      : tone === 'blue'
      ? 'bg-blue-600/10 text-blue-400 border-blue-500/20'
      : 'bg-emerald-600/10 text-emerald-400 border-emerald-500/20';

  return (
    <div className="bg-[#0f172a] border border-white/10 p-6 rounded-[28px] flex items-center justify-between shadow-xl">
      <div>
        <div className="text-[10px] font-orbitron text-slate-400 uppercase tracking-widest font-black mb-1">
          {label}
        </div>
        <div className="text-2xl font-black text-white font-orbitron tracking-tighter">{value}</div>
      </div>
      <div className={`w-11 h-11 rounded-2xl flex items-center justify-center border ${toneClass}`}>
        <i className={`fas ${icon} text-lg`}></i>
      </div>
    </div>
  );
};

export default TeamManagementView;
