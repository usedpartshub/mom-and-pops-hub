
import React, { useEffect, useRef, useState } from 'react';
import { User, ForumTier, UserRole, NicheType, NICHES } from '../types';
import { geocodeRegionFree, getDeterministicJitter } from '../utils/locationUtils';
import {
  HubSyncStatus,
  exportFullHubBackup,
  getSyncStatus,
  hydrateHubFromServer,
  importFullHubBackup,
  subscribeSyncStatus,
} from '../utils/hubSync';
import {
  SPONSOR_CODES_STORAGE_KEY,
  generateSponsorVouchCode,
  claimSponsorVouchCode,
  getBlockedUserIds,
  unblockUser,
  isPaidOrShopRole,
  getContactPermission,
} from '../utils/trustSecurity';
import { safeReadCollection } from '../utils/communityMatch';
import { SponsorVouchCode } from '../types';
import { getMemberPointsSummary, getOrAssignUserReferralCode } from '../utils/affiliateEngine';

interface ProfileViewProps {
  user: User | null;
  onUpdateUser: (user: User) => void;
  isDemo: boolean;
  niche?: NicheType;
  onNavigate?: (view: any) => void;
}

const DEFAULT_SETTINGS = {
  silentMode: false,
  persistentOverlay: true,
  showScanEffect: true,
  safetySwitchActive: true,
  tactileMode: false,
  tvMode: false,
  freedomAmbiance: true,
};

const ProfileView: React.FC<ProfileViewProps> = ({ user, onUpdateUser, isDemo, niche = NicheType.MECHANICAL, onNavigate }) => {
  const config = NICHES[niche];
  const [formData, setFormData] = useState({
    name: user?.name || '',
    email: user?.email || '',
    businessName: user?.businessName || '',
    region: user?.region || '',
    bio: user?.bio || (user?.settings?.tvMode ? "TV Mode Active" : `Restoring the neighborhood, one ${config.label} project at a time.`),
    tactileMode: user?.settings?.tactileMode ?? false,
    freedomAmbiance: user?.settings?.freedomAmbiance ?? true,
    showOnMap: user?.showOnMap || false,
    serviceOffering: user?.serviceOffering || '',
    locationLabel: user?.location?.label || user?.region || '',
    lat: user?.location?.lat ?? 49.2312,
    lng: user?.location?.lng ?? -100.0558,
  });

  const [isSaving, setIsSaving] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);
  const [interfaceNotice, setInterfaceNotice] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<HubSyncStatus>(() => getSyncStatus());
  const [backupNotice, setBackupNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [isBackingUp, setIsBackingUp] = useState(false);
  const backupFileInputRef = useRef<HTMLInputElement | null>(null);

  const [sponsorCodes, setSponsorCodes] = useState<SponsorVouchCode[]>(() =>
    safeReadCollection<SponsorVouchCode>(SPONSOR_CODES_STORAGE_KEY)
  );
  const [sponsorInput, setSponsorInput] = useState('');
  const [sponsorFeedback, setSponsorFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [blockedUserIds, setBlockedUserIds] = useState<string[]>(() =>
    user ? getBlockedUserIds(user.id) : []
  );
  const [showBlockedSenders, setShowBlockedSenders] = useState(false);

  useEffect(() => {
    if (!user) return;
    setFormData(prev => ({
      ...prev,
      name: user.name || '',
      email: user.email || '',
      businessName: user.businessName || '',
      region: user.region || '',
      bio: user.bio || prev.bio,
      tactileMode: user.settings?.tactileMode ?? false,
      freedomAmbiance: user.settings?.freedomAmbiance ?? true,
      showOnMap: user.showOnMap || false,
      serviceOffering: user.serviceOffering || '',
      locationLabel: user.location?.label || user.region || '',
      lat: user.location?.lat ?? prev.lat,
      lng: user.location?.lng ?? prev.lng,
    }));
  }, [user?.id]);

  useEffect(() => {
    document.documentElement.classList.toggle('tactile-overdrive', !!formData.tactileMode);
  }, [formData.tactileMode]);

  useEffect(() => {
    return subscribeSyncStatus(setSyncStatus);
  }, []);

  useEffect(() => {
    const handleTrustRefresh = () => {
      setSponsorCodes(safeReadCollection<SponsorVouchCode>(SPONSOR_CODES_STORAGE_KEY));
      if (user) {
        setBlockedUserIds(getBlockedUserIds(user.id));
      }
    };
    window.addEventListener('nexus:trust-updated', handleTrustRefresh);
    window.addEventListener('nexus:sync-hydrated', handleTrustRefresh);
    return () => {
      window.removeEventListener('nexus:trust-updated', handleTrustRefresh);
      window.removeEventListener('nexus:sync-hydrated', handleTrustRefresh);
    };
  }, [user?.id]);

  const handleGenerateSponsorCode = () => {
    if (!user) return;
    const newEntry = generateSponsorVouchCode(user);
    setSponsorCodes(prev => [newEntry, ...prev.filter(c => c.code !== newEntry.code)]);
    setSponsorFeedback({
      type: 'ok',
      text: `Generated Sponsor Code: ${newEntry.code}! Give this to a local neighbor to unlock their cold messaging.`,
    });
    setTimeout(() => setSponsorFeedback(null), 6000);
  };

  const handleClaimSponsor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const allKnownUsers = safeReadCollection<User>('nexus_all_users');
    const res = claimSponsorVouchCode(sponsorInput, user, allKnownUsers);
    if (!res.success || !res.updatedUser) {
      setSponsorFeedback({ type: 'err', text: res.error || 'Failed to claim sponsor code.' });
      return;
    }
    onUpdateUser(res.updatedUser);
    setSponsorInput('');
    setSponsorCodes(safeReadCollection<SponsorVouchCode>(SPONSOR_CODES_STORAGE_KEY));
    setSponsorFeedback({
      type: 'ok',
      text: `Sponsorship verified! You are now vouched by ${res.issuerName} (+50 reputation). Cold outreach unlocked.`,
    });
    setTimeout(() => setSponsorFeedback(null), 6000);
  };

  const handleUnblockUser = (targetId: string) => {
    if (!user) return;
    unblockUser(user.id, targetId);
    setBlockedUserIds(prev => prev.filter(id => id !== targetId));
    setSponsorFeedback({ type: 'ok', text: 'Sender unblocked.' });
    setTimeout(() => setSponsorFeedback(null), 3000);
  };

  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const handleSyncNow = async () => {
    setBackupNotice(null);
    const ok = await hydrateHubFromServer({ forceRefresh: true, timeoutMs: 5000 });
    setBackupNotice(
      ok
        ? { type: 'ok', text: 'Synced shared collections with SQLite server.' }
        : { type: 'err', text: 'Server unavailable; using local browser storage.' }
    );
  };

  const handleExportBackup = async () => {
    setIsBackingUp(true);
    setBackupNotice(null);
    try {
      const payload = await exportFullHubBackup();
      const count = Object.keys(payload.collections).length;
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 10);
      link.href = url;
      link.download = `MOM_POPS_HUB_BACKUP_${stamp}.json`;
      link.click();
      URL.revokeObjectURL(url);
      setBackupNotice({
        type: 'ok',
        text: `Exported ${count} Hub collections (${payload.engine}).`,
      });
    } catch {
      setBackupNotice({ type: 'err', text: 'Could not generate backup file.' });
    } finally {
      setIsBackingUp(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsBackingUp(true);
    setBackupNotice(null);
    try {
      const rawText = await file.text();
      const result = await importFullHubBackup(rawText, importMode);
      setBackupNotice({
        type: 'ok',
        text: result.serverSynced
          ? `Restored ${result.importedKeys.length} collections to SQLite & browser (${importMode}).`
          : `Restored ${result.importedKeys.length} collections locally (${importMode}).`,
      });
    } catch (err) {
      setBackupNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to restore backup.',
      });
    } finally {
      setIsBackingUp(false);
    }
  };

  const handleSave = async () => {
    if (!user) return;
    setIsSaving(true);

    let finalLat = formData.lat;
    let finalLng = formData.lng;

    // If they enabled map visibility and haven't customized coordinates yet, resolve from region
    if (formData.showOnMap && !user.location && formData.region) {
      const resolved = await geocodeRegionFree(formData.region, user.id);
      finalLat = resolved.lat;
      finalLng = resolved.lng;
    }

    const updatedUser: User = {
      ...user,
      name: formData.name,
      businessName: formData.businessName,
      region: formData.region,
      bio: formData.bio,
      showOnMap: formData.showOnMap,
      serviceOffering: formData.serviceOffering.trim() || undefined,
      location: formData.showOnMap || user.location
        ? {
            lat: Number(finalLat),
            lng: Number(finalLng),
            label: formData.locationLabel.trim() || formData.region || 'Neighborhood Area',
          }
        : undefined,
      settings: {
        ...DEFAULT_SETTINGS,
        ...(user.settings || {}),
        tactileMode: formData.tactileMode,
        freedomAmbiance: formData.freedomAmbiance,
      }
    };

    setTimeout(() => {
      onUpdateUser(updatedUser);
      setIsSaving(false);
      setLocationNotice('Profile & interface preferences saved.');
      setTimeout(() => setLocationNotice(null), 3000);
    }, 300);
  };

  const handleLocateFromRegion = async () => {
    setIsLocating(true);
    setLocationNotice(null);
    const query = formData.locationLabel || formData.region || 'Boissevain';
    const coords = await geocodeRegionFree(query, user?.id || formData.businessName || 'member');
    setFormData(prev => ({ ...prev, lat: coords.lat, lng: coords.lng }));
    setIsLocating(false);
    setLocationNotice(`Centered approximate pin near ${query} (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}).`);
  };

  const handleUseBrowserGps = () => {
    if (!navigator.geolocation) {
      setLocationNotice('Browser location unavailable; use region lookup instead.');
      return;
    }
    setIsLocating(true);
    setLocationNotice(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        // Apply small privacy jitter (~500m) so home addresses aren't exact rooftop pins
        const jitter = getDeterministicJitter(user?.id || 'privacy');
        const approxLat = Number((pos.coords.latitude + jitter.dLat * 0.4).toFixed(5));
        const approxLng = Number((pos.coords.longitude + jitter.dLng * 0.4).toFixed(5));
        setFormData(prev => ({ ...prev, lat: approxLat, lng: approxLng }));
        setIsLocating(false);
        setLocationNotice('Approximate neighborhood pin updated from device location (with privacy offset).');
      },
      () => {
        setIsLocating(false);
        setLocationNotice('Location permission denied. You can still match from your region name.');
      },
      { timeout: 6000 }
    );
  };

  const toggleSetting = (key: 'tactileMode' | 'freedomAmbiance') => {
    const newState = !formData[key];
    const nextFormData = { ...formData, [key]: newState };
    setFormData(nextFormData);

    if (key === 'tactileMode') {
      document.documentElement.classList.toggle('tactile-overdrive', newState);
    }

    if (user) {
      onUpdateUser({
        ...user,
        settings: {
          ...DEFAULT_SETTINGS,
          ...(user.settings || {}),
          tactileMode: nextFormData.tactileMode,
          freedomAmbiance: nextFormData.freedomAmbiance,
        }
      });
      setInterfaceNotice('Interface settings saved.');
      setTimeout(() => setInterfaceNotice(null), 2500);
    }
  };

  const effectiveUser = user || {
    id: 'demo',
    name: 'Guest Mechanic',
    email: 'guest@usedpartshub.ca',
    role: UserRole.HOBBYIST,
    avatar: 'https://picsum.photos/id/100/150/150',
    reputation: 150,
    tier: ForumTier.GREASE_MONKEY,
    businessName: 'Guest Shop',
    region: 'Boissevain, MB'
  };

  return (
    <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 space-y-8 pb-20 text-left">
      <div className="bg-slate-900 border border-blue-500/20 rounded-[40px] p-10 relative overflow-hidden shadow-2xl">
        <div className="flex flex-col md:flex-row gap-10 items-center">
          <div className="w-32 h-32 md:w-40 md:h-40 rounded-full border-4 border-blue-600 p-2 shadow-2xl overflow-hidden">
            <img src={effectiveUser.avatar || 'https://picsum.photos/id/10/150/150'} alt="Avatar" className="w-full h-full rounded-full object-cover" />
          </div>
          <div className="flex-grow text-center md:text-left">
            <h2 className="text-4xl font-orbitron font-black uppercase tracking-tighter text-white mb-2">{effectiveUser.name}</h2>
            <div className="flex flex-wrap gap-3 justify-center md:justify-start">
              <span className="text-[10px] font-orbitron font-bold text-blue-400 bg-blue-500/10 px-4 py-1.5 rounded-full border border-blue-500/20 uppercase tracking-[0.2em]">{effectiveUser.tier}</span>
              <span className="text-[10px] font-orbitron font-bold text-emerald-400 bg-emerald-500/10 px-4 py-1.5 rounded-full border border-emerald-500/20 uppercase tracking-[0.2em]">{effectiveUser.role}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-8">
          <div className="bg-slate-900/50 border border-white/10 rounded-[40px] p-10 shadow-2xl">
            <h3 className="text-xl font-orbitron font-bold text-white uppercase tracking-tighter mb-8 flex items-center gap-4">
              <i className="fas fa-id-card text-blue-500"></i> Sovereign Identity
            </h3>
            
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-[10px] font-orbitron text-slate-500 uppercase tracking-widest font-black ml-4">Full Name</label>
                  <input 
                    type="text" 
                    value={formData.name}
                    onChange={(e) => setFormData({...formData, name: e.target.value})}
                    className="w-full bg-black/40 border border-white/10 rounded-2xl px-6 py-4 text-white outline-none focus:border-blue-500 transition-all"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-orbitron text-slate-500 uppercase tracking-widest font-black ml-4">Email Address</label>
                  <input 
                    type="email" 
                    value={formData.email}
                    disabled
                    className="w-full bg-black/20 border border-white/5 rounded-2xl px-6 py-4 text-slate-500 outline-none cursor-not-allowed"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-[10px] font-orbitron text-slate-500 uppercase tracking-widest font-black ml-4">Business Name</label>
                  <input 
                    type="text" 
                    value={formData.businessName}
                    onChange={(e) => setFormData({...formData, businessName: e.target.value})}
                    className="w-full bg-black/40 border border-white/10 rounded-2xl px-6 py-4 text-white outline-none focus:border-blue-500 transition-all"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-orbitron text-slate-500 uppercase tracking-widest font-black ml-4">Regional Node (City/State)</label>
                  <input 
                    type="text" 
                    value={formData.region}
                    onChange={(e) => setFormData({...formData, region: e.target.value})}
                    className="w-full bg-black/40 border border-white/10 rounded-2xl px-6 py-4 text-white outline-none focus:border-blue-500 transition-all"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-orbitron text-slate-500 uppercase tracking-widest font-black ml-4">Hub Bio</label>
                <textarea 
                  value={formData.bio}
                  onChange={(e) => setFormData({...formData, bio: e.target.value})}
                  rows={3}
                  className="w-full bg-black/40 border border-white/10 rounded-2xl px-6 py-4 text-white outline-none focus:border-blue-500 transition-all resize-none"
                />
              </div>

              {/* Optional Member Map Visibility Controls */}
              <div className={`p-6 rounded-3xl border transition-all space-y-5 ${formData.showOnMap ? 'bg-emerald-600/10 border-emerald-500/40' : 'bg-black/40 border-white/10'}`}>
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-orbitron font-bold text-white uppercase tracking-wider flex items-center gap-2">
                      <i className="fas fa-map-location-dot text-emerald-400"></i>
                      Show Home Business on Member Map
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1">
                      Optional: Let other members discover your services at a glance on the local map.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFormData(prev => ({ ...prev, showOnMap: !prev.showOnMap }))}
                    className={`w-14 h-7 rounded-full relative transition-all shrink-0 ${formData.showOnMap ? 'bg-emerald-500' : 'bg-slate-800'}`}
                    aria-label="Toggle map visibility"
                  >
                    <div className={`absolute top-1 w-5 h-5 bg-white rounded-full transition-all ${formData.showOnMap ? 'left-8' : 'left-1'}`}></div>
                  </button>
                </div>

                {formData.showOnMap && (
                  <div className="space-y-4 pt-4 border-t border-white/10">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="text-[10px] font-orbitron text-slate-400 uppercase tracking-widest font-black ml-2">Service Offered</label>
                        <input
                          type="text"
                          value={formData.serviceOffering}
                          onChange={(e) => setFormData({ ...formData, serviceOffering: e.target.value })}
                          placeholder="e.g. Pool Maintenance, Mobile Welding"
                          className="w-full bg-black/50 border border-white/10 rounded-xl px-4 py-3 text-sm text-white outline-none focus:border-emerald-500"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-[10px] font-orbitron text-slate-400 uppercase tracking-widest font-black ml-2">Neighborhood / Area Label</label>
                        <input
                          type="text"
                          value={formData.locationLabel}
                          onChange={(e) => setFormData({ ...formData, locationLabel: e.target.value })}
                          placeholder="e.g. North Boissevain"
                          className="w-full bg-black/50 border border-white/10 rounded-xl px-4 py-3 text-sm text-white outline-none focus:border-emerald-500"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={handleLocateFromRegion}
                        disabled={isLocating}
                        className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-orbitron uppercase tracking-widest text-slate-200 transition-all flex items-center gap-2"
                      >
                        <i className={`fas ${isLocating ? 'fa-spinner fa-spin' : 'fa-search-location'} text-blue-400`}></i>
                        Match Pin to Region
                      </button>
                      <button
                        type="button"
                        onClick={handleUseBrowserGps}
                        disabled={isLocating}
                        className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-orbitron uppercase tracking-widest text-slate-200 transition-all flex items-center gap-2"
                      >
                        <i className="fas fa-crosshairs text-emerald-400"></i>
                        Use Approx. Current Area
                      </button>
                      <span className="text-[10px] font-mono text-slate-500 ml-auto">
                        Pin: {Number(formData.lat).toFixed(4)}, {Number(formData.lng).toFixed(4)}
                      </span>
                    </div>
                  </div>
                )}

                {locationNotice && (
                  <p className="text-xs text-emerald-400 font-medium">{locationNotice}</p>
                )}
              </div>

              {effectiveUser.handshakeKey && (
                <div className="p-6 bg-blue-600/10 border border-blue-500/30 rounded-2xl space-y-2">
                  <label className="text-[10px] font-orbitron font-black text-blue-500 uppercase tracking-widest">Handshake Key (Private)</label>
                  <div className="text-xl font-orbitron font-black text-white tracking-[0.2em] flex items-center justify-between">
                    <span>{effectiveUser.handshakeKey}</span>
                    <button 
                      onClick={() => navigator.clipboard.writeText(effectiveUser.handshakeKey!)}
                      className="text-[10px] bg-blue-600 hover:bg-blue-500 px-3 py-1 rounded-lg transition-all"
                    >
                      COPY
                    </button>
                  </div>
                  <p className="text-[8px] text-blue-400 font-bold uppercase tracking-widest">Use this key to log in from any device.</p>
                </div>
              )}

              <div className="pt-4">
                <button 
                  onClick={handleSave}
                  disabled={isSaving}
                  className="bg-blue-600 hover:bg-blue-500 text-white px-10 py-4 rounded-2xl font-orbitron font-black text-xs uppercase tracking-widest shadow-xl transition-all active:scale-95 disabled:opacity-50 flex items-center gap-3"
                >
                  {isSaving ? <i className="fas fa-sync fa-spin"></i> : <i className="fas fa-save"></i>}
                  {isSaving ? "SYNCING..." : "SAVE IDENTITY"}
                </button>
              </div>
            </div>
          </div>

          {/* COMMUNITY TRUST & ANTI-SCAM SPONSOR DESK */}
          <div className="bg-slate-900/50 border border-white/10 rounded-[40px] p-10 shadow-2xl space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-xl font-orbitron font-bold text-white uppercase tracking-tighter flex items-center gap-4">
                  <i className="fas fa-shield-halved text-emerald-400"></i> Anti-Scam Web of Trust
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Protects neighborhood shops and members from wire fraud, fake checks, and cold spam without leaking private phone numbers or street addresses.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[10px] font-orbitron font-bold uppercase tracking-widest px-3 py-1.5 rounded-full border bg-emerald-500/10 border-emerald-500/30 text-emerald-300">
                  <i className="fas fa-bolt text-yellow-400 mr-1.5"></i>Gemini Flash Sentinel
                </span>
              </div>
            </div>

            {sponsorFeedback && (
              <div
                className={`p-4 rounded-2xl border text-xs font-medium flex items-center justify-between gap-4 ${
                  sponsorFeedback.type === 'ok'
                    ? 'bg-emerald-600/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-rose-600/15 border-rose-500/40 text-rose-300'
                }`}
              >
                <span>
                  <i className={`fas ${sponsorFeedback.type === 'ok' ? 'fa-check-circle' : 'fa-triangle-exclamation'} mr-2`}></i>
                  {sponsorFeedback.text}
                </span>
                <button
                  type="button"
                  onClick={() => setSponsorFeedback(null)}
                  className="hover:text-white"
                >
                  <i className="fas fa-times"></i>
                </button>
              </div>
            )}

            {/* CASE 1: VERIFIED SHOP / PAID MEMBER SPONSOR GENERATOR */}
            {isPaidOrShopRole(user) ? (
              <div className="space-y-5 bg-black/40 border border-blue-500/20 rounded-3xl p-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-orbitron font-bold text-white uppercase tracking-wider flex items-center gap-2">
                      <i className="fas fa-handshake text-blue-400"></i>
                      Sponsor Trusted Neighbors
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1 max-w-xl">
                      Generate 4-digit Sponsor Codes in person for neighbors you trust. Redeeming a code links them to your shop, grants them +50 reputation, and unlocks cold outreach to other local shops.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleGenerateSponsorCode}
                    className="px-5 py-3 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-orbitron font-black text-[10px] uppercase tracking-widest shadow-lg transition-all shrink-0 flex items-center gap-2"
                  >
                    <i className="fas fa-plus-circle"></i>
                    Issue Sponsor Code
                  </button>
                </div>

                {/* List of Issued Sponsor Codes */}
                <div className="space-y-3 pt-2">
                  <div className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400 font-bold">
                    Your Shop's Active & Claimed Vouchers ({sponsorCodes.filter(c => c.issuerShopId === user?.id).length})
                  </div>
                  {sponsorCodes.filter(c => c.issuerShopId === user?.id).length === 0 ? (
                    <div className="p-4 rounded-2xl bg-white/5 border border-white/5 text-center text-xs text-slate-500">
                      No sponsor codes generated yet. Click "Issue Sponsor Code" when meeting a trusted neighbor in person.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {sponsorCodes
                        .filter(c => c.issuerShopId === user?.id)
                        .map((code) => {
                          const isClaimed = code.status === 'claimed';
                          return (
                            <div
                              key={code.code}
                              className={`p-4 rounded-2xl border transition-all flex items-center justify-between gap-3 ${
                                isClaimed
                                  ? 'bg-slate-900/60 border-white/10'
                                  : 'bg-emerald-950/20 border-emerald-500/30'
                              }`}
                            >
                              <div className="space-y-1">
                                <div className="flex items-center gap-2">
                                  <span className="font-mono font-bold text-white tracking-widest text-sm">
                                    {code.code}
                                  </span>
                                  <span
                                    className={`text-[8px] font-orbitron uppercase tracking-widest px-2 py-0.5 rounded-full border ${
                                      isClaimed
                                        ? 'bg-slate-800 border-white/10 text-slate-400'
                                        : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400 font-bold'
                                    }`}
                                  >
                                    {isClaimed ? 'Claimed' : 'Active'}
                                  </span>
                                </div>
                                <div className="text-[10px] text-slate-400">
                                  {isClaimed
                                    ? `Claimed by ${code.claimedByUserName || 'Neighbor'} on ${code.claimedAt}`
                                    : `Created ${code.createdAt}`}
                                </div>
                              </div>
                              {!isClaimed && (
                                <button
                                  type="button"
                                  onClick={() => handleCopyCode(code.code)}
                                  className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[9px] font-orbitron uppercase tracking-widest text-slate-200"
                                >
                                  {copiedCode === code.code ? (
                                    <span className="text-emerald-400"><i className="fas fa-check mr-1"></i>Copied</span>
                                  ) : (
                                    <span><i className="fas fa-copy mr-1"></i>Copy</span>
                                  )}
                                </button>
                              )}
                            </div>
                          );
                        })}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              /* CASE 2: FREE / HOBBYIST MEMBER SPONSORSHIP STATUS */
              <div className="space-y-4 bg-black/40 border border-white/10 rounded-3xl p-6">
                {user?.isSponsored ? (
                  <div className="p-4 rounded-2xl bg-emerald-950/30 border border-emerald-500/40 space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="text-emerald-400 text-lg"><i className="fas fa-shield-check"></i></span>
                      <span className="text-xs font-orbitron font-bold text-emerald-300 uppercase tracking-wider">
                        Sponsored Neighbor Node
                      </span>
                    </div>
                    <p className="text-xs text-slate-300">
                      You are vouched by <span className="text-white font-bold">{user.sponsoredByShopName}</span> via voucher <span className="font-mono text-emerald-400">{user.sponsorCodeClaimed}</span> (+50 reputation earned).
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Cold direct inquiries and ISO job offers are unlocked for your account across the network.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="p-4 rounded-2xl bg-amber-950/20 border border-amber-500/30 space-y-2">
                      <div className="flex items-center gap-2">
                        <span className="text-amber-400 text-base"><i className="fas fa-lock"></i></span>
                        <span className="text-xs font-orbitron font-bold text-amber-300 uppercase tracking-wider">
                          Cold Direct Messaging Protected
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        To protect local mom & pop shops from unsolicited automated spam, direct cold messaging is reserved for verified shops and sponsored neighbors.
                      </p>
                      <p className="text-[11px] text-slate-400">
                        You can still post freely on the public ISO board, reply to any shop that contacts you, or enter a 4-digit Sponsor Code obtained in person from any verified local shop.
                      </p>
                    </div>

                    <form onSubmit={handleClaimSponsor} className="space-y-2 pt-1">
                      <label className="text-[10px] font-orbitron text-slate-400 uppercase tracking-widest font-black ml-2">
                        Redeem 4-Digit Sponsor Code
                      </label>
                      <div className="flex flex-col sm:flex-row gap-3">
                        <input
                          type="text"
                          value={sponsorInput}
                          onChange={(e) => setSponsorInput(e.target.value.toUpperCase())}
                          placeholder="e.g. VOUCH-4891"
                          className="flex-grow bg-black/60 border border-white/10 rounded-2xl px-5 py-3 text-sm text-white font-mono uppercase tracking-widest outline-none focus:border-emerald-500"
                        />
                        <button
                          type="submit"
                          className="px-6 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-orbitron font-bold text-xs uppercase tracking-widest shadow-lg transition-all shrink-0"
                        >
                          Verify & Unlock
                        </button>
                      </div>
                    </form>
                  </div>
                )}
              </div>
            )}

            {/* BLOCKED SENDERS MANAGEMENT */}
            <div className="pt-4 border-t border-white/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="text-xs text-slate-400">
                <span className="text-white font-bold">{blockedUserIds.length}</span> sender(s) currently blocked / quarantined.
              </div>
              {blockedUserIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowBlockedSenders(!showBlockedSenders)}
                  className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-orbitron uppercase tracking-widest text-slate-300"
                >
                  {showBlockedSenders ? 'Hide Blocked Senders' : 'Manage Blocked Senders'}
                </button>
              )}
            </div>

            {showBlockedSenders && blockedUserIds.length > 0 && (
              <div className="space-y-2 p-4 rounded-2xl bg-black/50 border border-white/10">
                <div className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400 font-bold mb-2">
                  Blocked Accounts
                </div>
                {blockedUserIds.map((id) => (
                  <div key={id} className="flex items-center justify-between py-2 border-b border-white/5 last:border-0 text-xs">
                    <span className="font-mono text-slate-400">User ID: {id}</span>
                    <button
                      type="button"
                      onClick={() => handleUnblockUser(id)}
                      className="px-3 py-1 rounded-lg bg-rose-600/20 hover:bg-rose-600/40 border border-rose-500/30 text-rose-300 text-[10px] font-orbitron uppercase tracking-widest"
                    >
                      Unblock
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-8">
          <div className="bg-slate-900/50 border border-white/10 rounded-[40px] p-10 shadow-2xl">
            <h3 className="text-xl font-orbitron font-bold text-white uppercase tracking-tighter mb-8 flex items-center gap-4">
              <i className="fas fa-sliders text-blue-500"></i> Interface
            </h3>
            
            <div className="space-y-6">
               <div className={`p-6 rounded-3xl border transition-all ${formData.tactileMode ? 'bg-blue-600/10 border-blue-500' : 'bg-slate-950 border-white/5'}`}>
                  <div className="flex justify-between items-center mb-4">
                     <h4 className="text-[10px] font-bold text-white uppercase font-orbitron tracking-widest">Tactile Overdrive</h4>
                     <button onClick={() => toggleSetting('tactileMode')} className={`w-12 h-6 rounded-full relative transition-all ${formData.tactileMode ? 'bg-blue-600' : 'bg-slate-800'}`}>
                        <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${formData.tactileMode ? 'left-7' : 'left-1'}`}></div>
                     </button>
                  </div>
                  <p className="text-[10px] text-slate-500 italic leading-relaxed">
                    "Fat Finger" mode for shop-floor accessibility.
                  </p>
               </div>

               <div className={`p-6 rounded-3xl border transition-all ${formData.freedomAmbiance ? 'bg-indigo-600/10 border-indigo-500' : 'bg-slate-950 border-white/5'}`}>
                  <div className="flex justify-between items-center mb-4">
                     <h4 className="text-[10px] font-bold text-white uppercase font-orbitron tracking-widest">Freedom Ambiance</h4>
                     <button onClick={() => toggleSetting('freedomAmbiance')} className={`w-12 h-6 rounded-full relative transition-all ${formData.freedomAmbiance ? 'bg-indigo-600' : 'bg-slate-800'}`}>
                        <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${formData.freedomAmbiance ? 'left-7' : 'left-1'}`}></div>
                     </button>
                  </div>
                  <p className="text-[10px] text-slate-500 italic leading-relaxed">
                    Stress-free audio frequencies.
                  </p>
               </div>
               {interfaceNotice && (
                 <p className="text-xs text-emerald-400 font-medium text-center">{interfaceNotice}</p>
               )}
            </div>
          </div>

          <div className="bg-emerald-900/10 border border-emerald-500/20 rounded-[40px] p-10 text-center space-y-4">
            <div className="text-3xl font-black text-white font-orbitron">{effectiveUser.reputation}</div>
            <div className="text-[10px] font-orbitron text-emerald-500 uppercase tracking-widest font-black">Reputation Score</div>
            <p className="text-[9px] text-slate-500 italic">"Verified by the neighborhood mesh."</p>
          </div>

          {user && (() => {
            const affCode = getOrAssignUserReferralCode(user);
            const ptsSummary = getMemberPointsSummary(user.id);
            return (
              <div className="bg-slate-900/60 border border-emerald-500/25 rounded-[40px] p-8 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="text-[10px] font-orbitron uppercase tracking-widest text-emerald-400 font-black">
                    Affiliate Points Wallet
                  </div>
                  <span className="text-[10px] font-mono text-cyan-300">{affCode}</span>
                </div>
                <div>
                  <div className="text-2xl font-black text-white font-orbitron">
                    {ptsSummary.availablePoints.toLocaleString()} pts
                  </div>
                  <div className="text-xs text-emerald-300">
                    = ${ptsSummary.availableUsd.toFixed(2)} Cash or Services
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopyCode(affCode)}
                    className="flex-1 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[9px] font-orbitron uppercase text-slate-200"
                  >
                    {copiedCode === affCode ? 'Copied!' : 'Copy Code'}
                  </button>
                  {onNavigate && (
                    <button
                      type="button"
                      onClick={() => onNavigate('affiliates')}
                      className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-[9px] font-orbitron font-black uppercase text-white"
                    >
                      Cash Out / View
                    </button>
                  )}
                </div>
              </div>
            );
          })()}

          <div className="bg-slate-900/50 border border-white/10 rounded-[40px] p-8 shadow-2xl space-y-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-orbitron font-bold text-white uppercase tracking-tight flex items-center gap-3">
                <i className="fas fa-database text-cyan-400"></i> Shared DB & Backup
              </h3>
              <span
                className={`text-[9px] font-orbitron uppercase tracking-widest px-2.5 py-1 rounded-full border ${
                  syncStatus.connected
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                    : 'bg-amber-500/10 border-amber-500/30 text-amber-400'
                }`}
              >
                {syncStatus.connected ? 'SQLite Live' : 'Local Mode'}
              </span>
            </div>

            <div className="p-4 rounded-2xl bg-black/40 border border-white/5 space-y-1.5 text-[11px] text-slate-300">
              <div className="flex justify-between">
                <span className="text-slate-500">Engine</span>
                <span className="font-mono text-cyan-300">{syncStatus.engine}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Shared Collections</span>
                <span className="font-mono text-white">{syncStatus.syncedCollections}</span>
              </div>
              {syncStatus.lastSyncedAt && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Last Sync</span>
                  <span className="font-mono text-slate-300">
                    {new Date(syncStatus.lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              )}
            </div>

            <div className="space-y-3">
              <button
                type="button"
                onClick={handleSyncNow}
                disabled={syncStatus.syncing}
                className="w-full py-3 rounded-2xl bg-cyan-600/20 hover:bg-cyan-600/30 border border-cyan-500/30 text-cyan-200 font-orbitron font-bold text-[10px] uppercase tracking-widest transition-all disabled:opacity-50"
              >
                <i className={`fas ${syncStatus.syncing ? 'fa-sync fa-spin' : 'fa-rotate'} mr-2`}></i>
                {syncStatus.syncing ? 'Syncing...' : 'Sync Now'}
              </button>

              <button
                type="button"
                onClick={handleExportBackup}
                disabled={isBackingUp}
                className="w-full py-3 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-orbitron font-bold text-[10px] uppercase tracking-widest transition-all disabled:opacity-50"
              >
                <i className="fas fa-download mr-2"></i>
                Export Full Backup (.json)
              </button>

              <div className="pt-2 border-t border-white/10 space-y-2.5">
                <div className="flex items-center justify-between text-[10px] font-orbitron uppercase tracking-widest text-slate-400">
                  <span>Restore Mode</span>
                  <div className="flex bg-black/50 rounded-xl p-0.5 border border-white/10">
                    <button
                      type="button"
                      onClick={() => setImportMode('merge')}
                      className={`px-2.5 py-1 rounded-lg transition-all ${
                        importMode === 'merge' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Merge
                    </button>
                    <button
                      type="button"
                      onClick={() => setImportMode('replace')}
                      className={`px-2.5 py-1 rounded-lg transition-all ${
                        importMode === 'replace' ? 'bg-amber-600 text-white' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Replace
                    </button>
                  </div>
                </div>

                <input
                  ref={backupFileInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={handleImportFile}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => backupFileInputRef.current?.click()}
                  disabled={isBackingUp}
                  className="w-full py-3 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 font-orbitron font-bold text-[10px] uppercase tracking-widest transition-all disabled:opacity-50"
                >
                  <i className="fas fa-upload mr-2 text-emerald-400"></i>
                  Import Backup (.json)
                </button>
              </div>
            </div>

            {backupNotice && (
              <p
                className={`text-xs font-medium ${
                  backupNotice.type === 'ok' ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {backupNotice.text}
              </p>
            )}
          </div>
        </div>
      </div>

      <style>{`
        .tactile-overdrive button, 
        .tactile-overdrive input, 
        .tactile-overdrive .cursor-pointer {
          padding: 1.2rem !important;
          min-height: 3.5rem !important;
          font-size: 1.1rem !important;
        }
      `}</style>
    </div>
  );
};

export default ProfileView;
