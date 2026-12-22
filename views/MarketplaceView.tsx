import React, { useState, useEffect, useRef, useMemo } from 'react';
import { ForumTier, PartListing, NicheType, NICHES, User, UserRole, NavigationIntent } from '../types';
import { canUserManageShopItem, getPlanAllowance, getUserShop } from '../utils/shopWorkspace';
import { apiGetListings, apiCreateListing, apiUpdateListing, apiDeleteListing } from '../utils/api';

interface ManualEntry {
  title: string;
  category: string;
  year: string;
  summary: string;
  safetyNote: string;
}

const MOCK_MANUALS: ManualEntry[] = [
  {
    title: "Ford 7.3 Service Manual",
    category: "Engine",
    year: "1999-2003",
    summary: "Injector torque specs, high-pressure oil pump pressure checks, glow plug relay pinouts, and cold-start troubleshooting.",
    safetyNote: "Relieve fuel rail and HPOP oil gallery pressure before disconnecting high-pressure lines."
  },
  {
    title: "Yamaha Banshee Electrical",
    category: "Quad",
    year: "1987-2006",
    summary: "Complete stator resistance chart, CDI ignition timing curves, TORS bypass wiring diagram, and lighting coil checks.",
    safetyNote: "Disconnect ignition primary before testing stator output to avoid voltage spikes."
  },
  {
    title: "John Deere 4020 Hydraulics",
    category: "Farm",
    year: "1963-1972",
    summary: "Closed-center hydraulic pump flow testing, priority valve shimming, and SCV detent overhaul steps.",
    safetyNote: "Lower all implements to the ground and cycle levers after shutdown to release hydraulic pressure."
  }
];

const MarketplaceView: React.FC<{
  initialSearch?: string;
  niche?: NicheType;
  user?: User | null;
  allUsers?: User[];
  onSelectMember?: (member: User, offerContext?: string) => void;
  onNavigate?: (view: any, intent?: NavigationIntent) => void;
  intent?: NavigationIntent;
}> = ({ initialSearch = '', niche = NicheType.MECHANICAL, user = null, allUsers = [], onSelectMember, onNavigate, intent }) => {
  const config = NICHES[niche];
  const userShop = useMemo(() => getUserShop(user), [user?.id, user?.shopId]);
  const allowance = useMemo(() => getPlanAllowance(userShop?.ownerRole || user?.role), [userShop?.ownerRole, user?.role]);

  const [listings, setListings] = useState<PartListing[]>([]);
  const [loadingListings, setLoadingListings] = useState(true);

  const [searchTerm, setSearchTerm] = useState(intent?.marketplaceSearch ?? initialSearch);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [regionFilter, setRegionFilter] = useState<string>('all');
  const [conditionFilter, setConditionFilter] = useState<string>('all');
  const [maxPrice, setMaxPrice] = useState<string>('');
  const [showSold, setShowSold] = useState<boolean>(false);
  const [showManuals, setShowManuals] = useState(Boolean(intent?.marketplaceOpenVault));
  const [vaultTrapActive, setVaultTrapActive] = useState(Boolean(intent?.marketplaceArmShield));
  const [selectedManual, setSelectedManual] = useState<ManualEntry | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [authPrompt, setAuthPrompt] = useState<string | null>(null);
  const [actionBanner, setActionBanner] = useState<string | null>(null);

  const [showPostModal, setShowPostModal] = useState(false);
  const [postError, setPostError] = useState('');
  const [draftTitle, setDraftTitle] = useState('');
  const [draftCategory, setDraftCategory] = useState(config.categories[0] || 'Parts & Gear');
  const [draftPrice, setDraftPrice] = useState('');
  const [draftCondition, setDraftCondition] = useState('used');
  const [draftCity, setDraftCity] = useState(user?.region || 'Boissevain, MB');
  const [draftDescription, setDraftDescription] = useState('');
  const [draftImage, setDraftImage] = useState('');
  const photoInputRef = useRef<HTMLInputElement>(null);

  const fetchListings = async () => {
    try {
      setLoadingListings(true);
      const res = await apiGetListings();
      if (res.ok && Array.isArray(res.listings)) {
        const mapped: PartListing[] = res.listings.map((l: any) => ({
          id: l.id,
          title: l.title,
          description: l.description,
          price: l.type === 'need' ? 0 : 100,
          category: l.category || 'General',
          condition: l.status === 'sold' ? 'sold' : 'used',
          sellerId: l.owner_user_id,
          owner_user_id: l.owner_user_id,
          location: { lat: 49.2312, lng: -100.0152, city: l.general_area || 'Boissevain, MB' },
          isSold: l.status === 'sold',
          isFeatured: false,
        } as any));
        setListings(mapped);
      }
    } catch (err: any) {
      setActionBanner(err.message || 'Failed to load listings.');
    } finally {
      setLoadingListings(false);
    }
  };

  useEffect(() => {
    fetchListings();
  }, []);

  useEffect(() => {
    setShowManuals(Boolean(intent?.marketplaceOpenVault));
    setVaultTrapActive(Boolean(intent?.marketplaceArmShield));
    setSearchTerm(intent?.marketplaceSearch ?? initialSearch);
  }, [intent?.nonce, initialSearch]);

  const categories = Array.from(new Set(listings.map(l => l.category)));
  const regions = Array.from(new Set(listings.map(l => l.location.city).filter(Boolean)));

  const filteredListings = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    const maxP = maxPrice.trim() ? Number(maxPrice) : null;

    return listings
      .filter(l => {
        const canManage = canUserManageShopItem(user, l.sellerId || (l as any).owner_user_id, l.shopId);
        if (l.isSold && !showSold && !canManage) return false;
        const matchesSearch =
          !query ||
          l.title.toLowerCase().includes(query) ||
          l.description.toLowerCase().includes(query) ||
          l.category.toLowerCase().includes(query) ||
          (l.shopName || '').toLowerCase().includes(query) ||
          l.location.city.toLowerCase().includes(query);
        const matchesCategory =
          selectedCategory === 'all' ||
          (selectedCategory === 'barter'
            ? l.price === 0 || l.condition.toLowerCase().includes('barter')
            : l.category === selectedCategory);
        const matchesRegion = regionFilter === 'all' || l.location.city === regionFilter;
        const matchesCondition =
          conditionFilter === 'all' || l.condition.toLowerCase() === conditionFilter;
        const matchesPrice = maxP === null || Number.isNaN(maxP) || l.price <= maxP;
        return matchesSearch && matchesCategory && matchesRegion && matchesCondition && matchesPrice;
      })
      .sort((a, b) => {
        if (Boolean(a.isSold) !== Boolean(b.isSold)) return a.isSold ? 1 : -1;
        if (Boolean(a.isFeatured) !== Boolean(b.isFeatured)) return a.isFeatured ? -1 : 1;
        return 0;
      });
  }, [listings, searchTerm, selectedCategory, regionFilter, conditionFilter, maxPrice, showSold, user]);

  const resetDraft = () => {
    setDraftTitle('');
    setDraftCategory(config.categories[0] || 'Parts & Gear');
    setDraftPrice('');
    setDraftCondition('used');
    setDraftCity(user?.region || 'Boissevain, MB');
    setDraftDescription('');
    setDraftImage('');
    setPostError('');
  };

  const openPostFlow = () => {
    if (!user) {
      setAuthPrompt('Sign in or create a Hub account to publish listings to the regional Vault.');
      return;
    }
    const activeOwnedCount = listings.filter(l => {
      if (l.isSold) return false;
      const ownerId = (l as any).owner_user_id || l.sellerId;
      return ownerId === user.id;
    }).length;
    if (activeOwnedCount >= allowance.maxActiveListings) {
      setActionBanner(
        `Listing limit reached (${activeOwnedCount}/${allowance.maxActiveListings} active on ${allowance.planLabel} plan). Mark an item sold or upgrade your plan.`
      );
      return;
    }
    resetDraft();
    setShowPostModal(true);
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDraftImage(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePublishListing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setShowPostModal(false);
      setAuthPrompt('Sign in to publish listings.');
      return;
    }
    if (!draftTitle.trim() || !draftDescription.trim()) {
      setPostError('Please enter both an item title and description.');
      return;
    }

    try {
      const res = await apiCreateListing({
        type: draftCondition === 'barter' ? 'offer' : 'offer',
        title: draftTitle.trim(),
        description: draftDescription.trim(),
        category: draftCategory.trim() || config.categories[0] || 'General',
        generalArea: draftCity.trim() || user?.region || 'Boissevain, MB',
      });
      if (res.ok) {
        setShowPostModal(false);
        resetDraft();
        await fetchListings();
      } else {
        setPostError(res.error || 'Failed to publish listing.');
      }
    } catch (err: any) {
      setPostError(err.message || 'Failed to publish listing.');
    }
  };

  const handleRemoveListing = async (id: string) => {
    try {
      const res = await apiDeleteListing(id);
      if (res.ok) {
        await fetchListings();
      } else {
        setActionBanner(res.error || 'Failed to delete listing.');
      }
    } catch (err: any) {
      setActionBanner(err.message || 'Failed to delete listing.');
    }
  };

  const handleToggleSold = async (id: string) => {
    const target = listings.find(l => l.id === id);
    if (!target) return;
    const newStatus = target.isSold ? 'active' : 'sold';
    try {
      const res = await apiUpdateListing(id, { status: newStatus });
      if (res.ok) {
        await fetchListings();
      } else {
        setActionBanner(res.error || 'Failed to update listing status.');
      }
    } catch (err: any) {
      setActionBanner(err.message || 'Failed to update listing status.');
    }
  };

  const handleDownloadManual = (manual: ManualEntry) => {
    const body = [
      `MOM AND POP'S HUB — WISDOM VAULT STUDY COPY`,
      `==================================================`,
      `TITLE: ${manual.title}`,
      `CATEGORY: ${manual.category}`,
      `YEAR: ${manual.year}`,
      `--------------------------------------------------`,
      `SUMMARY:`,
      manual.summary,
      ``,
      `SAFETY PROTOCOL:`,
      manual.safetyNote,
      `==================================================`,
      `Preserved for local economic resilience.`,
    ].join('\n');

    const blob = new Blob([body], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${manual.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const isUserOwner = (l: PartListing) => {
    if (!user) return false;
    const ownerId = (l as any).owner_user_id || l.sellerId;
    const roleStr = String(user.role || '');
    const isAdmin = roleStr === 'admin' || roleStr === 'superadmin';
    return ownerId === user.id || isAdmin;
  };

  return (
    <div className="p-6 md:p-10 max-w-7xl mx-auto space-y-8 pb-24 text-left animate-in fade-in duration-500">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6">
        <div>
          <div className="flex items-center gap-3">
            <span className="px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/30 text-blue-400 font-orbitron text-[10px] uppercase tracking-widest font-black">
              {config.label} Vault
            </span>
            <span className="text-slate-500 text-xs font-orbitron uppercase tracking-wider">
              {listings.length} Active Listings
            </span>
          </div>
          <h2 className="text-4xl md:text-5xl font-orbitron font-black text-white uppercase tracking-tighter mt-3">
            Regional Parts <span className="text-blue-600">Exchange</span>
          </h2>
          <p className="text-slate-400 text-xs mt-2 max-w-2xl leading-relaxed">
            {config.description}
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => setShowManuals(!showManuals)}
            className={`px-5 py-3 rounded-2xl font-orbitron text-[10px] font-black uppercase tracking-widest border transition-all flex items-center gap-2 ${
              showManuals ? 'bg-blue-600 border-blue-500 text-white shadow-lg' : 'bg-white/5 border-white/10 text-slate-300 hover:text-white'
            }`}
          >
            <i className="fas fa-book-open"></i> Technical Vault ({MOCK_MANUALS.length})
          </button>
          <button
            type="button"
            onClick={openPostFlow}
            className="px-6 py-3 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-orbitron text-[10px] font-black uppercase tracking-widest transition-all shadow-lg shadow-blue-900/40 flex items-center gap-2"
          >
            <i className="fas fa-plus"></i> Post Listing
          </button>
        </div>
      </div>

      {actionBanner && (
        <div className="bg-blue-600/15 border border-blue-500/40 text-blue-200 px-5 py-3.5 rounded-2xl text-xs font-medium flex items-center justify-between gap-4">
          <span><i className="fas fa-circle-info mr-2"></i>{actionBanner}</span>
          <button onClick={() => setActionBanner(null)} className="text-blue-300 hover:text-white">
            <i className="fas fa-times"></i>
          </button>
        </div>
      )}

      {authPrompt && (
        <div className="bg-amber-600/15 border border-amber-500/40 text-amber-200 px-5 py-4 rounded-2xl text-xs font-medium flex items-center justify-between gap-4">
          <span><i className="fas fa-lock mr-2"></i>{authPrompt}</span>
          <div className="flex gap-2 shrink-0">
            <button
              onClick={() => onNavigate?.('login')}
              className="px-4 py-1.5 bg-amber-600 hover:bg-amber-500 text-white rounded-xl font-orbitron text-[10px] font-black uppercase"
            >
              Sign In
            </button>
            <button onClick={() => setAuthPrompt(null)} className="text-amber-300 hover:text-white">
              <i className="fas fa-times"></i>
            </button>
          </div>
        </div>
      )}

      {/* TECHNICAL MANUALS VAULT */}
      {showManuals && (
        <div className="bg-[#0a0a0c] border border-blue-500/30 rounded-[32px] p-8 space-y-6 animate-in fade-in duration-300">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-xl font-orbitron font-bold text-white uppercase flex items-center gap-2">
                <i className="fas fa-shield-halved text-blue-500"></i> Offline Technical Service Vault
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Verified repair manuals, torque specs, and diagnostic wiring charts for independent shops.
              </p>
            </div>
            <button
              onClick={() => setShowManuals(false)}
              className="text-slate-400 hover:text-white text-xs font-orbitron uppercase"
            >
              Close Vault
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {MOCK_MANUALS.map((manual, idx) => (
              <div key={idx} className="bg-black/50 border border-white/10 rounded-2xl p-6 space-y-4 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[10px] font-orbitron uppercase text-blue-400 font-bold">
                    <span>{manual.category}</span>
                    <span>{manual.year}</span>
                  </div>
                  <h4 className="text-lg font-bold text-white">{manual.title}</h4>
                  <p className="text-xs text-slate-300 leading-relaxed">{manual.summary}</p>
                  <div className="p-3 rounded-xl bg-amber-950/20 border border-amber-500/30 text-[11px] text-amber-200">
                    <strong className="font-orbitron uppercase text-[9px] block text-amber-400 mb-1">Safety Note:</strong>
                    {manual.safetyNote}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleDownloadManual(manual)}
                  className="w-full py-3 rounded-xl bg-blue-600/20 hover:bg-blue-600 border border-blue-500/40 text-blue-300 hover:text-white font-orbitron text-[10px] font-black uppercase tracking-widest transition-all"
                >
                  <i className="fas fa-download mr-2"></i> Download Study Copy
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* FILTER BAR */}
      <div className="bg-[#0a0a0c] border border-white/10 rounded-[28px] p-6 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="md:col-span-2 relative">
            <i className="fas fa-search absolute left-5 top-1/2 -translate-y-1/2 text-slate-500"></i>
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search parts, tools, equipment, or city..."
              className="w-full bg-black/50 border border-white/10 rounded-2xl pl-13 pr-5 py-4 text-sm text-white outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full bg-black/50 border border-white/10 rounded-2xl px-5 py-4 text-sm text-white outline-none focus:border-blue-500"
            >
              <option value="all">All Categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
              <option value="barter">Barter / Trade Only</option>
            </select>
          </div>

          <div>
            <select
              value={regionFilter}
              onChange={(e) => setRegionFilter(e.target.value)}
              className="w-full bg-black/50 border border-white/10 rounded-2xl px-5 py-4 text-sm text-white outline-none focus:border-blue-500"
            >
              <option value="all">All Locations</option>
              {regions.map((reg) => (
                <option key={reg} value={reg}>{reg}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* LISTINGS GRID */}
      {loadingListings ? (
        <div className="text-center py-20 text-slate-500 font-orbitron uppercase text-xs">
          Loading listings from secure server vault...
        </div>
      ) : filteredListings.length === 0 ? (
        <div className="bg-[#0a0a0c] border border-white/10 rounded-[32px] p-16 text-center space-y-4">
          <i className="fas fa-box-open text-4xl text-slate-700"></i>
          <h3 className="text-lg font-orbitron font-bold text-white uppercase">No Listings Found</h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            No parts match your filter criteria. Try clearing search terms or post your own part to the regional exchange.
          </p>
          <button
            type="button"
            onClick={openPostFlow}
            className="px-6 py-3 rounded-xl bg-blue-600 text-white font-orbitron text-[10px] font-black uppercase tracking-widest mt-2"
          >
            Post First Listing
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredListings.map((item) => {
            const owned = isUserOwner(item);
            const ownerId = (item as any).owner_user_id || item.sellerId;

            return (
              <div
                key={item.id}
                className={`bg-[#0a0a0c] border rounded-[28px] overflow-hidden flex flex-col justify-between transition-all ${
                  item.isSold ? 'border-white/5 opacity-60' : 'border-white/10 hover:border-blue-500/40'
                }`}
              >
                <div>
                  <div className="relative h-48 bg-black/60 flex items-center justify-center overflow-hidden border-b border-white/5">
                    {item.images && item.images.length > 0 && !failedImages[item.id] ? (
                      <img
                        src={item.images[0]}
                        alt={item.title}
                        onError={() => setFailedImages(prev => ({ ...prev, [item.id]: true }))}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="text-slate-600 flex flex-col items-center gap-2">
                        <i className="fas fa-cogs text-3xl"></i>
                        <span className="text-[9px] font-orbitron uppercase tracking-widest">Regional Vault Item</span>
                      </div>
                    )}
                    <div className="absolute top-4 left-4 flex flex-wrap gap-2">
                      <span className="px-3 py-1 rounded-full bg-black/70 backdrop-blur-md border border-white/10 text-[9px] font-orbitron uppercase tracking-widest text-blue-400 font-black">
                        {item.category}
                      </span>
                      {item.isSold && (
                        <span className="px-3 py-1 rounded-full bg-rose-600/80 backdrop-blur-md text-white text-[9px] font-orbitron uppercase tracking-widest font-black">
                          SOLD
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="p-6 space-y-3">
                    <div className="flex justify-between items-start gap-4">
                      <h4 className="text-lg font-bold text-white leading-snug">{item.title}</h4>
                      <span className="text-lg font-black text-emerald-400 font-mono shrink-0">
                        {item.price === 0 ? 'BARTER' : `$${item.price}`}
                      </span>
                    </div>

                    <p className="text-xs text-slate-300 line-clamp-3 leading-relaxed">
                      {item.description}
                    </p>

                    <div className="flex items-center justify-between text-[11px] text-slate-400 pt-2 border-t border-white/5">
                      <span><i className="fas fa-location-dot mr-1 text-slate-500"></i>{item.location.city}</span>
                      <span className="uppercase text-[9px] font-orbitron text-slate-500">{item.condition}</span>
                    </div>
                  </div>
                </div>

                <div className="p-6 pt-0 space-y-3">
                  {!owned && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!user) {
                          setAuthPrompt('Sign in to message sellers.');
                          return;
                        }
                        const threadId = `thread_${[user.id, ownerId].sort().join('_')}_${item.id}`;
                        onNavigate?.('inbox', { inquiryThreadId: threadId, inquiryRecipientId: ownerId });
                      }}
                      className="w-full py-3 rounded-xl bg-blue-600/20 hover:bg-blue-600 border border-blue-500/40 text-blue-300 hover:text-white font-orbitron text-[10px] font-black uppercase tracking-widest transition-all"
                    >
                      <i className="fas fa-envelope mr-2"></i> Message Seller
                    </button>
                  )}

                  {owned && (
                    <div className="flex gap-2 pt-2 border-t border-white/5">
                      <button
                        type="button"
                        onClick={() => handleToggleSold(item.id)}
                        className={`flex-1 py-2 rounded-lg font-orbitron text-[9px] font-black uppercase border transition-all ${
                          item.isSold
                            ? 'bg-emerald-600/20 border-emerald-500/40 text-emerald-300'
                            : 'bg-white/5 border-white/10 text-slate-300 hover:text-white'
                        }`}
                      >
                        {item.isSold ? 'Mark Active' : 'Mark Sold'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveListing(item.id)}
                        className="px-3 py-2 rounded-lg bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/30 text-rose-300 font-orbitron text-[9px] font-black uppercase transition-all"
                        title="Delete listing"
                      >
                        <i className="fas fa-trash"></i>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* POST LISTING MODAL */}
      {showPostModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#0e0e12] border border-white/10 rounded-[32px] max-w-lg w-full p-8 space-y-6 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center">
              <h3 className="text-xl font-orbitron font-bold text-white uppercase">Publish Part Listing</h3>
              <button onClick={() => setShowPostModal(false)} className="text-slate-400 hover:text-white">
                <i className="fas fa-times text-lg"></i>
              </button>
            </div>

            {postError && (
              <div className="p-3.5 rounded-2xl bg-rose-950/40 border border-rose-500/50 text-xs text-rose-300">
                {postError}
              </div>
            )}

            <form onSubmit={handlePublishListing} className="space-y-4">
              <div className="space-y-1">
                <label className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400">Title</label>
                <input
                  type="text"
                  required
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  placeholder="e.g. 7.3 Powerstroke Turbo Assembly"
                  className="w-full bg-black/50 border border-white/10 rounded-xl px-4 py-3 text-sm text-white outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400">Category</label>
                  <select
                    value={draftCategory}
                    onChange={(e) => setDraftCategory(e.target.value)}
                    className="w-full bg-black/50 border border-white/10 rounded-xl px-4 py-3 text-sm text-white outline-none focus:border-blue-500"
                  >
                    {config.categories.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                    <option value="Tools & Equipment">Tools & Equipment</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400">Condition</label>
                  <select
                    value={draftCondition}
                    onChange={(e) => setDraftCondition(e.target.value)}
                    className="w-full bg-black/50 border border-white/10 rounded-xl px-4 py-3 text-sm text-white outline-none focus:border-blue-500"
                  >
                    <option value="used">Used / Good</option>
                    <option value="rebuilt">Rebuilt</option>
                    <option value="new">New / NOS</option>
                    <option value="barter">Barter / Trade</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400">Price ($ or 0)</label>
                  <input
                    type="number"
                    min="0"
                    value={draftPrice}
                    onChange={(e) => setDraftPrice(e.target.value)}
                    placeholder="e.g. 350"
                    className="w-full bg-black/50 border border-white/10 rounded-xl px-4 py-3 text-sm text-white outline-none focus:border-blue-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400">City / Region</label>
                  <input
                    type="text"
                    value={draftCity}
                    onChange={(e) => setDraftCity(e.target.value)}
                    className="w-full bg-black/50 border border-white/10 rounded-xl px-4 py-3 text-sm text-white outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400">Description</label>
                <textarea
                  rows={4}
                  required
                  value={draftDescription}
                  onChange={(e) => setDraftDescription(e.target.value)}
                  placeholder="Detail part condition, compatibility, specs..."
                  className="w-full bg-black/50 border border-white/10 rounded-xl px-4 py-3 text-sm text-white outline-none focus:border-blue-500 resize-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400">Photo</label>
                <input
                  type="file"
                  accept="image/*"
                  ref={photoInputRef}
                  onChange={handlePhotoUpload}
                  className="w-full text-xs text-slate-400 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-orbitron file:bg-blue-600 file:text-white hover:file:bg-blue-500"
                />
              </div>

              <div className="flex gap-3 pt-4">
                <button
                  type="submit"
                  className="flex-1 py-3.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-orbitron text-[10px] font-black uppercase tracking-widest shadow-lg"
                >
                  Publish Listing
                </button>
                <button
                  type="button"
                  onClick={() => setShowPostModal(false)}
                  className="px-5 py-3.5 rounded-xl bg-white/5 text-slate-300 font-orbitron text-[10px] uppercase"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default MarketplaceView;
