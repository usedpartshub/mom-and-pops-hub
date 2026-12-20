import React, { useState, useEffect, useRef, useMemo } from 'react';
import { ForumTier, PartListing, NicheType, NICHES, User, UserRole, NavigationIntent } from '../types';
import { SAMPLE_MAP_MEMBERS } from '../utils/locationUtils';
import { canUserManageShopItem, getPlanAllowance, getUserShop } from '../utils/shopWorkspace';

const MARKETPLACE_STORAGE_KEY = 'nexus_marketplace_listings';

const MOCK_LISTINGS: PartListing[] = [
  {
    id: '1',
    title: '7.3 Powerstroke Injectors - Full Set',
    description: 'Freshly rebuilt set of stage 1 injectors. Perfect for a 1999-2003 Super Duty.',
    price: 1200,
    category: 'Diesel Parts',
    condition: 'rebuilt',
    sellerId: 's1',
    location: { lat: 49.2312, lng: -100.0152, city: 'Boissevain, MB' },
    images: []
  },
  {
    id: '2',
    title: 'Yamaha Banshee Frame - 1998',
    description: 'Straight frame, no cracks. Custom powder coat in royal blue.',
    price: 850,
    category: 'Motorcycle/Quad',
    condition: 'used',
    sellerId: 's2',
    location: { lat: 51.0447, lng: -114.0719, city: 'Calgary, AB' },
    images: []
  }
];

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

  const [listings, setListings] = useState<PartListing[]>(() => {
    try {
      const saved = localStorage.getItem(MARKETPLACE_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return MOCK_LISTINGS;
  });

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

  useEffect(() => {
    try {
      localStorage.setItem(MARKETPLACE_STORAGE_KEY, JSON.stringify(listings));
    } catch {
      // ignore quota errors
    }
  }, [listings]);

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
        const canManage = canUserManageShopItem(user, l.sellerId, l.shopId);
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
        // Sold items always sink to the bottom
        if (Boolean(a.isSold) !== Boolean(b.isSold)) return a.isSold ? 1 : -1;
        // Featured active items float to the top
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
      if (userShop) return l.shopId === userShop.id || l.sellerId === user.id;
      return l.sellerId === user.id;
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

  const handlePublishListing = (e: React.FormEvent) => {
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

    const parsedPrice = draftCondition === 'barter' ? 0 : Math.max(0, Number(draftPrice) || 0);
    const newListing: PartListing = {
      id: `listing-${Date.now()}`,
      title: draftTitle.trim(),
      description: draftDescription.trim(),
      price: parsedPrice,
      category: draftCategory.trim() || config.categories[0] || 'General',
      condition: draftCondition,
      sellerId: user.id,
      shopId: userShop?.id || user.shopId,
      shopName: userShop?.name || user.shopName || user.businessName,
      updatedBy: user.name,
      location: {
        lat: user?.location?.lat ?? 49.2312,
        lng: user?.location?.lng ?? -100.0152,
        city: draftCity.trim() || user?.region || 'Boissevain, MB'
      },
      images: draftImage ? [draftImage] : []
    };

    setListings(prev => [newListing, ...prev]);
    setShowPostModal(false);
    resetDraft();
  };

  const handleRemoveListing = (id: string) => {
    setListings(prev => prev.filter(l => l.id !== id));
  };

  const handleToggleSold = (id: string) => {
    setListings(prev =>
      prev.map(l =>
        l.id === id
          ? {
              ...l,
              isSold: !l.isSold,
              isFeatured: !l.isSold ? false : l.isFeatured,
              updatedBy: user?.name || 'Team',
            }
          : l
      )
    );
  };

  const handleToggleFeatured = (id: string) => {
    const current = listings.find(l => l.id === id);
    if (!current) return;
    if (!current.isFeatured) {
      if (allowance.maxFeaturedSlots === 0) {
        setActionBanner(
          `Featured slots unlock on Business (3 slots) and Enterprise (10 slots). Current plan: ${allowance.planLabel}.`
        );
        return;
      }
      const activeFeaturedCount = listings.filter(l => {
        if (l.isSold || !l.isFeatured) return false;
        if (userShop) return l.shopId === userShop.id || l.sellerId === user?.id;
        return l.sellerId === user?.id;
      }).length;
      if (activeFeaturedCount >= allowance.maxFeaturedSlots) {
        setActionBanner(
          `Featured slot limit (${allowance.maxFeaturedSlots}) reached on ${allowance.planLabel}. Unfeature another item first.`
        );
        return;
      }
    }
    setListings(prev =>
      prev.map(l =>
        l.id === id ? { ...l, isFeatured: !l.isFeatured, updatedBy: user?.name || 'Team' } : l
      )
    );
  };

  const handleDownloadManual = (manual: ManualEntry) => {
    const body = [
      `MOM AND POP'S HUB — WISDOM VAULT STUDY COPY`,
      `==================================================`,
      `TITLE: ${manual.title}`,
      `CATEGORY: ${manual.category}`,
      `YEARS COVERED: ${manual.year}`,
      ``,
      `TECHNICAL SUMMARY`,
      `${manual.summary}`,
      ``,
      `SAFETY PROTOCOL`,
      `${manual.safetyNote}`,
      ``,
      `Exported for offline shop reference.`
    ].join('\n');

    const blob = new Blob([body], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${manual.title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_vault_copy.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const openSellerProfile = (listing: PartListing) => {
    if (!onSelectMember) return;
    const pool = [...allUsers, ...SAMPLE_MAP_MEMBERS];
    const matched =
      pool.find((u) => u.id === listing.sellerId) ||
      (user && user.id === listing.sellerId ? user : null) ||
      ({
        id: listing.sellerId,
        name: `${listing.location.city} Seller`,
        email: `seller-${listing.sellerId}@momandpopshub.com`,
        role: UserRole.BUSINESS,
        reputation: 320,
        tier: ForumTier.SHOP_LEAD,
        niche,
        region: listing.location.city,
        businessName: `${listing.location.city} ${listing.category} Node`,
        serviceOffering: `${listing.title} (${listing.price > 0 ? `$${listing.price}` : 'Barter / Trade'})`,
        bio: listing.description,
        location: {
          lat: listing.location.lat,
          lng: listing.location.lng,
          label: listing.location.city,
        },
        showOnMap: true,
      } as User);

    const priceLabel = listing.price > 0 ? `$${listing.price}` : 'Barter / Trade';
    onSelectMember(matched, `${listing.title} (${priceLabel})`);
  };

  const toggleTrap = () => {
    setVaultTrapActive(!vaultTrapActive);
  };

  return (
    <div className="p-6 max-w-7xl mx-auto animate-in fade-in zoom-in-95 duration-500">
      <div className="mb-8 bg-slate-900/50 border border-white/10 rounded-[40px] p-8 holographic-glow overflow-hidden relative">
        <div className="absolute top-0 right-0 w-64 h-64 bg-blue-600/10 rounded-full blur-[80px] -z-10"></div>
        
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6 mb-8">
          <div>
            <h2 className="text-3xl font-orbitron font-bold tracking-tighter uppercase leading-none">
              {config.labels.marketplace.split(' ')[0]}<br/>
              <span className="text-blue-500 text-5xl">{config.labels.marketplace.split(' ').slice(1).join(' ')}</span>
            </h2>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              onClick={openPostFlow}
              className="px-7 py-4 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-orbitron font-black text-[10px] flex items-center gap-3 transition-all uppercase tracking-widest shadow-lg shadow-blue-900/30 whitespace-nowrap"
            >
              <i className="fas fa-plus"></i> Post Listing
            </button>
            <button 
              onClick={() => setShowManuals(!showManuals)}
              className={`px-7 py-4 rounded-2xl border font-orbitron text-[10px] flex items-center gap-3 transition-all uppercase tracking-widest whitespace-nowrap ${showManuals ? 'bg-indigo-600 border-indigo-400 text-white shadow-lg' : 'bg-slate-800 border-white/10 text-slate-400 hover:text-white'}`}
            >
              <i className="fas fa-book-open"></i> WISDOM VAULT
            </button>
            <button 
              onClick={toggleTrap}
              className={`px-7 py-4 rounded-2xl border font-orbitron text-[10px] flex items-center gap-3 transition-all uppercase tracking-widest whitespace-nowrap ${vaultTrapActive ? 'bg-red-600 border-red-400 text-white animate-pulse' : 'bg-slate-800 border-white/10 text-slate-400 hover:text-white'}`}
            >
              <i className={`fas ${vaultTrapActive ? 'fa-shield-virus' : 'fa-shield-halved'}`}></i> {vaultTrapActive ? 'TRAP ACTIVE' : 'VAULT SHIELD'}
            </button>
          </div>
        </div>

        <div className="space-y-4">
          <div className="relative flex-grow">
            <i className="fas fa-search absolute left-6 top-1/2 -translate-y-1/2 text-slate-500"></i>
            <input 
              type="text" 
              placeholder={`Search local ${config.label.toLowerCase()} items, parts, or cities...`}
              className="w-full bg-slate-800/80 border border-white/10 rounded-3xl py-5 pl-14 pr-6 text-white focus:outline-none focus:border-blue-500 transition-all shadow-inner text-lg"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <select
              value={regionFilter}
              onChange={(e) => setRegionFilter(e.target.value)}
              className="bg-slate-800/80 border border-white/10 rounded-2xl px-4 py-3 text-xs text-slate-200 outline-none focus:border-blue-500"
            >
              <option value="all">All Regions</option>
              {regions.map(r => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
            <select
              value={conditionFilter}
              onChange={(e) => setConditionFilter(e.target.value)}
              className="bg-slate-800/80 border border-white/10 rounded-2xl px-4 py-3 text-xs text-slate-200 outline-none focus:border-blue-500"
            >
              <option value="all">All Conditions</option>
              <option value="new">New</option>
              <option value="rebuilt">Rebuilt</option>
              <option value="used">Used</option>
              <option value="parts">Salvage / Parts</option>
              <option value="barter">Barter Only</option>
            </select>
            <input
              type="number"
              min="0"
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              placeholder="Max Price ($ CAD)"
              className="bg-slate-800/80 border border-white/10 rounded-2xl px-4 py-3 text-xs text-white outline-none focus:border-blue-500"
            />
            <button
              type="button"
              onClick={() => setShowSold(prev => !prev)}
              className={`px-4 py-3 rounded-2xl text-[10px] font-orbitron uppercase tracking-widest border transition-all ${
                showSold
                  ? 'bg-amber-600/20 border-amber-400/50 text-amber-200'
                  : 'bg-slate-800/80 border-white/10 text-slate-400 hover:text-white'
              }`}
            >
              {showSold ? 'Showing Sold Items' : 'Hide Sold Items'}
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setSelectedCategory('all')}
              className={`px-4 py-2 rounded-full text-[10px] font-orbitron uppercase tracking-widest border transition-all whitespace-nowrap ${selectedCategory === 'all' ? 'bg-blue-600 border-blue-500 text-white' : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'}`}
            >
              All Items ({listings.length})
            </button>
            <button
              onClick={() => setSelectedCategory('barter')}
              className={`px-4 py-2 rounded-full text-[10px] font-orbitron uppercase tracking-widest border transition-all whitespace-nowrap ${selectedCategory === 'barter' ? 'bg-emerald-600 border-emerald-400 text-white' : 'bg-emerald-600/10 border-emerald-500/30 text-emerald-400 hover:bg-emerald-600/20'}`}
            >
              Barter / Trade
            </button>
            {categories.map(cat => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-4 py-2 rounded-full text-[10px] font-orbitron uppercase tracking-widest border transition-all whitespace-nowrap ${selectedCategory === cat ? 'bg-blue-600 border-blue-500 text-white' : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'}`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {actionBanner && (
          <div className="mt-6 bg-amber-600/15 border border-amber-500/40 rounded-2xl px-5 py-3.5 text-xs text-amber-200 flex items-center justify-between gap-3">
            <span><i className="fas fa-circle-info mr-2"></i>{actionBanner}</span>
            <button type="button" onClick={() => setActionBanner(null)} className="hover:text-white">
              <i className="fas fa-times"></i>
            </button>
          </div>
        )}

        {showManuals && (
          <div className={`mt-8 border rounded-[40px] p-10 animate-in slide-in-from-top-4 shadow-2xl transition-all duration-700 ${vaultTrapActive ? 'bg-red-950/20 border-red-500/50' : 'bg-slate-900/80 border-indigo-500/30'}`}>
            <div className="flex flex-wrap justify-between items-center gap-4 mb-8">
               <div className="flex items-center gap-6">
                  <div className={`w-16 h-16 rounded-[25px] flex items-center justify-center text-2xl transition-all ${vaultTrapActive ? 'bg-red-600 text-white animate-spin-slow' : 'bg-indigo-600/20 text-indigo-400 border border-indigo-500/20'}`}>
                    <i className={`fas ${vaultTrapActive ? 'fa-spinner' : 'fa-vault'}`}></i>
                  </div>
                  <div>
                    <h3 className="font-orbitron font-bold text-xl text-white uppercase tracking-tighter">{vaultTrapActive ? 'Honey-pot Mode Active' : 'Sanctuary Vault'}</h3>
                    <p className="text-[10px] text-slate-500 font-orbitron uppercase tracking-widest">{vaultTrapActive ? 'Decoying Corporate Scrapers...' : 'Click any manual to read or download offline copy'}</p>
                  </div>
               </div>
               {vaultTrapActive && <div className="text-[9px] font-orbitron text-red-500 animate-pulse font-black uppercase tracking-[0.4em]">Time Displacement Logic Engaged</div>}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {MOCK_MANUALS.map((manual, idx) => (
                <button
                  type="button"
                  key={idx}
                  onClick={() => !vaultTrapActive && setSelectedManual(manual)}
                  className={`text-left p-6 rounded-3xl border transition-all group ${vaultTrapActive ? 'bg-black/40 border-red-500/20 grayscale cursor-not-allowed' : 'bg-slate-950 border-white/5 hover:bg-indigo-900/10 hover:border-indigo-500/30 cursor-pointer active:scale-95'}`}
                >
                  <div className="flex justify-between items-start gap-2 mb-2">
                    <h4 className="text-sm font-bold text-white">{vaultTrapActive ? `DECOY_${idx+100}_BLUEPRINT` : manual.title}</h4>
                    {!vaultTrapActive && <i className="fas fa-arrow-up-right-from-square text-xs text-indigo-400 opacity-60 group-hover:opacity-100"></i>}
                  </div>
                  <p className="text-[10px] text-slate-500 font-orbitron uppercase">{vaultTrapActive ? 'Recursive Logic Fragment' : `${manual.category} • ${manual.year}`}</p>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* MANUAL VIEWER MODAL */}
      {selectedManual && (
        <div className="fixed inset-0 z-[2000] bg-black/95 backdrop-blur-2xl flex items-center justify-center p-4 md:p-10 overflow-y-auto">
          <div className="bg-[#0a0a0c] border border-indigo-500/20 rounded-[40px] w-full max-w-4xl shadow-2xl animate-in zoom-in-95 my-auto flex flex-col overflow-hidden">
             <div className="p-8 md:p-12 flex justify-between items-start border-b border-white/5 bg-indigo-900/10">
                <div className="space-y-3">
                   <div className="text-[10px] font-orbitron text-indigo-400 uppercase tracking-[0.4em] font-black">Wisdom Vault Reference</div>
                   <h3 className="text-2xl md:text-4xl font-orbitron font-black text-white uppercase tracking-tighter leading-none">{selectedManual.title}</h3>
                   <div className="text-xs font-orbitron text-slate-400 uppercase tracking-widest">
                     {selectedManual.category} · {selectedManual.year}
                   </div>
                </div>
                <button
                  onClick={() => setSelectedManual(null)}
                  className="w-12 h-12 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-slate-400 hover:text-white hover:bg-red-500/20 hover:border-red-500/50 transition-all shrink-0"
                >
                   <i className="fas fa-times text-lg"></i>
                </button>
             </div>
             
             <div className="p-8 md:p-12 space-y-8 overflow-y-auto custom-scrollbar">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                   <div className="bg-white/5 border border-white/10 rounded-3xl p-6 space-y-3">
                      <h5 className="text-[10px] font-orbitron text-indigo-400 uppercase font-black tracking-widest">Technical Summary</h5>
                      <p className="text-sm text-slate-200 leading-relaxed">{selectedManual.summary}</p>
                   </div>
                   <div className="bg-white/5 border border-white/10 rounded-3xl p-6 space-y-3">
                      <h5 className="text-[10px] font-orbitron text-amber-400 uppercase font-black tracking-widest">Safety Protocol</h5>
                      <p className="text-sm text-slate-200 leading-relaxed">{selectedManual.safetyNote}</p>
                   </div>
                </div>

                <div className="bg-black/40 border border-white/10 rounded-3xl p-8 flex flex-col sm:flex-row items-center justify-between gap-6">
                   <div className="flex items-center gap-4">
                      <div className="w-14 h-14 rounded-2xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400 text-2xl">
                        <i className="fas fa-file-lines"></i>
                      </div>
                      <div>
                        <h4 className="text-base font-orbitron font-black text-white uppercase">Offline Study Reference</h4>
                        <p className="text-xs text-slate-400">Save a plain-text workshop guide directly to your device.</p>
                      </div>
                   </div>
                   <button
                     onClick={() => handleDownloadManual(selectedManual)}
                     className="bg-indigo-600 hover:bg-indigo-500 text-white px-8 py-4 rounded-2xl font-orbitron font-black text-xs uppercase tracking-widest transition-all shadow-xl whitespace-nowrap"
                   >
                     Download Study Copy
                   </button>
                </div>
             </div>
          </div>
        </div>
      )}

      {/* POST LISTING MODAL */}
      {showPostModal && (
        <div className="fixed inset-0 z-[2000] bg-black/90 backdrop-blur-xl flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-[#0a0a0c] border border-blue-500/30 rounded-[36px] w-full max-w-2xl p-8 md:p-10 space-y-6 my-auto shadow-2xl animate-in zoom-in-95">
            <div className="flex justify-between items-start gap-4">
              <div>
                <h3 className="text-2xl font-orbitron font-black text-white uppercase tracking-tight">
                  Post Marketplace <span className="text-blue-500">Listing</span>
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Add parts, tools, equipment, or trade items for nearby Hub members.
                </p>
              </div>
              <button
                onClick={() => setShowPostModal(false)}
                className="w-11 h-11 rounded-full bg-white/5 border border-white/10 text-slate-400 hover:text-white flex items-center justify-center"
              >
                <i className="fas fa-times"></i>
              </button>
            </div>

            {postError && (
              <div className="bg-red-950/40 border border-red-500/40 text-red-300 text-xs px-4 py-3 rounded-xl">
                {postError}
              </div>
            )}

            <form onSubmit={handlePublishListing} className="space-y-5">
              <div className="space-y-2">
                <label className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400 font-bold">
                  Item or Part Title
                </label>
                <input
                  type="text"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  placeholder="e.g. Lincoln MIG Welder 180 or Spare Tire"
                  className="w-full bg-white/5 border border-white/10 rounded-2xl px-5 py-3.5 text-sm text-white outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400 font-bold">
                    Category
                  </label>
                  <input
                    type="text"
                    value={draftCategory}
                    onChange={(e) => setDraftCategory(e.target.value)}
                    placeholder="Diesel Parts, Tools, Farm..."
                    className="w-full bg-white/5 border border-white/10 rounded-2xl px-5 py-3.5 text-sm text-white outline-none focus:border-blue-500"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400 font-bold">
                    Location / City
                  </label>
                  <input
                    type="text"
                    value={draftCity}
                    onChange={(e) => setDraftCity(e.target.value)}
                    placeholder="Boissevain, MB"
                    className="w-full bg-white/5 border border-white/10 rounded-2xl px-5 py-3.5 text-sm text-white outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400 font-bold">
                    Condition
                  </label>
                  <select
                    value={draftCondition}
                    onChange={(e) => setDraftCondition(e.target.value)}
                    className="w-full bg-slate-900 border border-white/10 rounded-2xl px-4 py-3.5 text-sm text-white outline-none focus:border-blue-500"
                  >
                    <option value="used">Used</option>
                    <option value="rebuilt">Rebuilt</option>
                    <option value="new">New</option>
                    <option value="parts">Salvage / For Parts</option>
                    <option value="barter">Barter / Trade Only</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400 font-bold">
                    Price ($ CAD — 0 for Barter)
                  </label>
                  <input
                    type="number"
                    min="0"
                    disabled={draftCondition === 'barter'}
                    value={draftCondition === 'barter' ? '0' : draftPrice}
                    onChange={(e) => setDraftPrice(e.target.value)}
                    placeholder="250"
                    className="w-full bg-white/5 border border-white/10 rounded-2xl px-5 py-3.5 text-sm text-white outline-none focus:border-blue-500 disabled:opacity-50"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400 font-bold">
                  Description
                </label>
                <textarea
                  rows={3}
                  value={draftDescription}
                  onChange={(e) => setDraftDescription(e.target.value)}
                  placeholder="Condition, specs, pickup location, or trade items you would accept..."
                  className="w-full bg-white/5 border border-white/10 rounded-2xl px-5 py-3.5 text-sm text-white outline-none focus:border-blue-500 resize-none"
                />
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400 font-bold">
                  Optional Photo
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    className="px-5 py-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-slate-300 font-orbitron uppercase tracking-widest"
                  >
                    <i className="fas fa-camera mr-2"></i>
                    {draftImage ? 'Change Photo' : 'Attach Photo'}
                  </button>
                  {draftImage && (
                    <button
                      type="button"
                      onClick={() => setDraftImage('')}
                      className="px-4 py-3 rounded-xl bg-red-600/10 border border-red-500/20 text-xs text-red-400 hover:bg-red-600 hover:text-white"
                    >
                      Remove Photo
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPostModal(false)}
                  className="px-6 py-3.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 font-orbitron text-[10px] font-black uppercase tracking-widest"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-8 py-3.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-orbitron text-[10px] font-black uppercase tracking-widest shadow-lg shadow-blue-900/30"
                >
                  Publish Listing
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {filteredListings.length === 0 ? (
        <div className="bg-slate-900/50 border border-white/10 rounded-[35px] p-12 text-center space-y-5">
          <i className="fas fa-box-open text-4xl text-slate-700"></i>
          <div className="space-y-2">
            <h3 className="text-xl font-orbitron font-black text-white uppercase">No Listings Match</h3>
            <p className="text-slate-400 text-sm">Clear your search filter or post the first listing in this category.</p>
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              onClick={() => {
                setSearchTerm('');
                setSelectedCategory('all');
                setRegionFilter('all');
                setConditionFilter('all');
                setMaxPrice('');
              }}
              className="bg-white/5 hover:bg-white/10 border border-white/10 text-white px-6 py-3 rounded-xl font-orbitron text-[10px] font-black uppercase tracking-widest"
            >
              Clear Search
            </button>
            <button
              onClick={openPostFlow}
              className="bg-blue-600 hover:bg-blue-500 text-white px-6 py-3 rounded-xl font-orbitron text-[10px] font-black uppercase tracking-widest"
            >
              Post Listing
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-10">
          {filteredListings.map(listing => {
            const hasValidImage = Boolean(listing.images?.[0]) && !failedImages[listing.id];
            const canManage = canUserManageShopItem(user, listing.sellerId, listing.shopId);

            return (
              <div
                key={listing.id}
                onClick={() => openSellerProfile(listing)}
                className={`group bg-slate-900/50 border rounded-[35px] overflow-hidden transition-all hover:shadow-2xl cursor-pointer flex flex-col justify-between ${
                  listing.isSold
                    ? 'border-white/5 opacity-75'
                    : listing.isFeatured
                    ? 'border-amber-400/60 shadow-[0_0_30px_rgba(251,191,36,0.12)]'
                    : 'border-white/10 hover:border-blue-500/50'
                }`}
              >
                <div className="relative h-56 overflow-hidden bg-gradient-to-br from-slate-900 via-slate-800 to-blue-950/60">
                  {hasValidImage ? (
                    <img
                      src={listing.images[0]}
                      alt={listing.title}
                      referrerPolicy="no-referrer"
                      onError={() => setFailedImages(prev => ({ ...prev, [listing.id]: true }))}
                      className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center space-y-3">
                      <div className="w-14 h-14 rounded-2xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400 text-2xl">
                        <i className={config.icon}></i>
                      </div>
                      <span className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400">
                        {listing.category} · {listing.condition}
                      </span>
                    </div>
                  )}
                  <div className="absolute top-5 left-5 flex flex-wrap gap-2">
                    {listing.isSold ? (
                      <div className="bg-rose-600/90 backdrop-blur-md px-4 py-1.5 rounded-xl border border-rose-400/40">
                        <span className="text-white font-black text-[8px] font-orbitron uppercase tracking-widest">
                          SOLD
                        </span>
                      </div>
                    ) : (
                      <div className="bg-emerald-600/85 backdrop-blur-md px-4 py-1.5 rounded-xl border border-emerald-400/30">
                        <span className="text-white font-black text-[8px] font-orbitron uppercase tracking-widest">
                          {listing.price === 0 ? 'Barter / Trade' : 'Barter Available'}
                        </span>
                      </div>
                    )}
                    {listing.isFeatured && !listing.isSold && (
                      <div className="bg-amber-500/90 backdrop-blur-md px-3 py-1.5 rounded-xl border border-amber-300/40">
                        <span className="text-black font-black text-[8px] font-orbitron uppercase tracking-widest">
                          ★ Featured
                        </span>
                      </div>
                    )}
                  </div>
                  {canManage && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveListing(listing.id);
                      }}
                      title="Remove listing"
                      className="absolute top-5 right-5 w-9 h-9 rounded-xl bg-black/70 hover:bg-red-600 border border-white/10 text-red-400 hover:text-white flex items-center justify-center transition-all"
                    >
                      <i className="fas fa-trash text-xs"></i>
                    </button>
                  )}
                  <div className="absolute bottom-5 right-5 bg-black/85 backdrop-blur-md px-5 py-2 rounded-2xl border border-white/10 tabular-nums">
                    <span className="text-white font-black text-lg">
                      {listing.isSold ? 'SOLD' : listing.price > 0 ? `$${listing.price.toLocaleString()}` : 'TRADE'}
                    </span>
                  </div>
                </div>
                <div className="p-8 flex flex-col flex-grow justify-between">
                  <div>
                    <div className="text-[10px] font-orbitron text-slate-400 uppercase tracking-widest mb-2 flex flex-wrap items-center gap-2">
                      <span>
                        <i className="fas fa-location-dot text-emerald-400 mr-1.5"></i>
                        {listing.location.city} · {listing.condition}
                      </span>
                      {listing.shopName && (
                        <span className="text-pink-400 font-bold">· {listing.shopName}</span>
                      )}
                    </div>
                    <h3 className="text-xl font-bold text-white group-hover:text-blue-400 transition-colors uppercase font-orbitron tracking-tighter mb-4">{listing.title}</h3>
                    <p className="text-slate-400 text-sm italic mb-6 leading-relaxed">"{listing.description}"</p>
                  </div>

                  <div className="space-y-3">
                    {canManage && (
                      <div className="flex flex-wrap gap-2" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => handleToggleSold(listing.id)}
                          className={`flex-1 py-2.5 px-3 rounded-xl font-orbitron text-[9px] font-black uppercase tracking-widest border transition-all ${
                            listing.isSold
                              ? 'bg-emerald-600/20 border-emerald-500/40 text-emerald-300'
                              : 'bg-white/5 border-white/10 text-slate-300 hover:bg-emerald-600/20'
                          }`}
                        >
                          {listing.isSold ? 'Relist' : 'Mark Sold'}
                        </button>
                        {!listing.isSold && (
                          <button
                            type="button"
                            onClick={() => handleToggleFeatured(listing.id)}
                            className={`flex-1 py-2.5 px-3 rounded-xl font-orbitron text-[9px] font-black uppercase tracking-widest border transition-all ${
                              listing.isFeatured
                                ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                                : 'bg-white/5 border-white/10 text-slate-300 hover:text-amber-300'
                            }`}
                          >
                            {listing.isFeatured ? 'Unfeature' : 'Feature'}
                          </button>
                        )}
                      </div>
                    )}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        openSellerProfile(listing);
                      }}
                      className="w-full bg-blue-600 hover:bg-blue-500 text-white py-4 rounded-2xl font-orbitron font-bold text-[11px] uppercase tracking-widest transition-all"
                    >
                      VIEW MEMBER PROFILE & CONTACT
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {authPrompt && (
        <div className="fixed inset-0 z-[2100] bg-black/90 backdrop-blur-xl flex items-center justify-center p-4">
          <div className="bg-[#0a0a0c] border border-blue-500/30 rounded-[32px] max-w-md w-full p-8 text-center space-y-5 shadow-2xl">
            <div className="w-14 h-14 rounded-2xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400 text-2xl mx-auto">
              <i className="fas fa-lock"></i>
            </div>
            <h3 className="text-xl font-orbitron font-black text-white uppercase">Member Sign-In Required</h3>
            <p className="text-xs text-slate-400 leading-relaxed">{authPrompt}</p>
            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setAuthPrompt(null);
                  onNavigate?.('login');
                }}
                className="flex-1 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-orbitron text-[10px] font-black uppercase tracking-widest"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthPrompt(null);
                  onNavigate?.('onboarding');
                }}
                className="flex-1 py-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white font-orbitron text-[10px] font-black uppercase tracking-widest"
              >
                Join Hub
              </button>
            </div>
            <button
              type="button"
              onClick={() => setAuthPrompt(null)}
              className="text-[10px] font-orbitron uppercase tracking-widest text-slate-500 hover:text-white"
            >
              Keep Browsing
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default MarketplaceView;
