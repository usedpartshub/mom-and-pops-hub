
import React, { useState, useMemo } from 'react';
import { NicheType, NICHES, User, UserRole, ForumTier } from '../types';
import { motion } from 'motion/react';
import { resolveRegionCoordinates } from '../utils/locationUtils';
import {
  clearCapturedReferralCode,
  getCapturedReferralCode,
  getOrAssignUserReferralCode,
  registerRecurringAffiliateDeal,
  resolveReferrerByCode,
} from '../utils/affiliateEngine';

interface OnboardingViewProps {
  onComplete: (user: User) => void;
  initialNiche?: NicheType;
  initialTier?: string;
  allUsers?: User[];
}

const OnboardingView: React.FC<OnboardingViewProps> = ({ onComplete, initialNiche, initialTier, allUsers = [] }) => {
  const [step, setStep] = useState(1);
  const [businessName, setBusinessName] = useState('');
  const [region, setRegion] = useState('Boissevain');
  const [referralCodeInput, setReferralCodeInput] = useState(() => getCapturedReferralCode());
  const [selectedNiche, setSelectedNiche] = useState<NicheType>(initialNiche || NicheType.MECHANICAL);
  const [goals, setGoals] = useState('');
  const [showOnMap, setShowOnMap] = useState(false);
  const [serviceOffering, setServiceOffering] = useState('');
  const [neighborhoodLabel, setNeighborhoodLabel] = useState('');
  const [experience, setExperience] = useState('Intermediate');
  const [paymentConfirmed, setPaymentConfirmed] = useState(false);
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);

  const handshakeKey = useMemo(() => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let key = 'HUB-';
    for (let i = 0; i < 4; i++) key += chars.charAt(Math.floor(Math.random() * chars.length));
    key += '-';
    for (let i = 0; i < 4; i++) key += chars.charAt(Math.floor(Math.random() * chars.length));
    return key;
  }, []);

  const subdomain = useMemo(() => {
    if (!businessName || !region) return '';
    const cleanName = businessName.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
    const cleanRegion = region.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
    return `${cleanRegion}-${cleanName}.momandpopshub.com`;
  }, [businessName, region]);

  const handleComplete = () => {
    const roleMap: Record<string, UserRole> = {
      'hobbyist': UserRole.HOBBYIST,
      'professional': UserRole.PROFESSIONAL,
      'business': UserRole.BUSINESS,
      'enterprise': UserRole.ENTERPRISE
    };
    const tierMap: Record<string, ForumTier> = {
      'hobbyist': ForumTier.GREASE_MONKEY,
      'professional': ForumTier.MASTER_TECH,
      'business': ForumTier.HUB_MAGNATE,
      'enterprise': ForumTier.HUB_ARCHITECT
    };

    const userId = `user-${Date.now()}`;
    const resolvedCoords = showOnMap ? resolveRegionCoordinates(region, `${businessName}-${userId}`) : undefined;
    const matchedReferrer = referralCodeInput.trim()
      ? resolveReferrerByCode(referralCodeInput, allUsers)
      : null;

    const draftUser: User = {
      id: userId,
      name: businessName,
      email: `${businessName.toLowerCase().replace(/\s/g, '')}@momandpopshub.com`,
      role: initialTier ? (roleMap[initialTier] || UserRole.HOBBYIST) : UserRole.HOBBYIST,
      reputation: 100,
      tier: initialTier ? (tierMap[initialTier] || ForumTier.GREASE_MONKEY) : ForumTier.GREASE_MONKEY,
      niche: selectedNiche,
      region,
      businessName,
      subdomain,
      handshakeKey,
      bio: goals,
      showOnMap,
      serviceOffering: serviceOffering.trim() || undefined,
      referredByCode: matchedReferrer?.referralCode || (referralCodeInput.trim().toUpperCase() || undefined),
      referredByUserId: matchedReferrer?.userId,
      referredByName: matchedReferrer?.name,
      location: resolvedCoords
        ? {
            lat: resolvedCoords.lat,
            lng: resolvedCoords.lng,
            label: neighborhoodLabel.trim() || region,
          }
        : undefined,
      settings: {
        silentMode: false,
        persistentOverlay: true,
        showScanEffect: true,
        safetySwitchActive: true,
        tactileMode: false,
        tvMode: false
      }
    };
    draftUser.referralCode = getOrAssignUserReferralCode(draftUser);

    const tierMonthlyUsd =
      initialTier === 'professional' ? 29 : initialTier === 'business' ? 99 : initialTier === 'enterprise' ? 299 : 0;

    if (tierMonthlyUsd > 0 && matchedReferrer) {
      registerRecurringAffiliateDeal({
        referrerUserId: matchedReferrer.userId,
        referrerName: matchedReferrer.name,
        referrerCode: matchedReferrer.referralCode,
        referredUserId: draftUser.id,
        referredBusinessName: draftUser.businessName || draftUser.name,
        category: 'membership',
        title: `${initialTier?.toUpperCase()} Membership (${draftUser.businessName || draftUser.name})`,
        monthlyUsd: tierMonthlyUsd,
        sourceType: 'membership',
        sourceId: draftUser.id,
      });
    }

    clearCapturedReferralCode();
    onComplete(draftUser);
  };

  const isPaidTier = initialTier && initialTier !== 'hobbyist';
  const totalSteps = isPaidTier ? 5 : 4;

  const handleProcessPayment = () => {
    setIsProcessingPayment(true);
    setTimeout(() => {
      setIsProcessingPayment(false);
      setPaymentConfirmed(true);
      setStep(5);
    }, 2000);
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-[#050505] text-white">
      <div className="max-w-2xl w-full space-y-12">
        
        {/* Progress Bar */}
        <div className="flex gap-2">
          {(isPaidTier ? [1, 2, 3, 4, 5] : [1, 2, 3, 4]).map(s => (
            <div key={s} className={`h-1 flex-grow rounded-full transition-all duration-500 ${step >= s ? 'bg-blue-600' : 'bg-white/10'}`}></div>
          ))}
        </div>

        <motion.div 
          key={step}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-8"
        >
          {step === 1 && (
            <div className="space-y-8">
              <div className="space-y-2">
                <h2 className="text-4xl md:text-6xl font-orbitron font-black uppercase tracking-tighter">Identity <span className="text-blue-600">Sync</span></h2>
                <p className="text-slate-500 font-orbitron text-[10px] uppercase tracking-widest">Define your node in the neighborhood mesh.</p>
              </div>
              
              <div className="space-y-6">
                <div className="space-y-2">
                  <label className="text-[10px] font-orbitron font-black text-slate-500 uppercase tracking-widest">Business Name</label>
                  <input 
                    type="text" 
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="e.g. Flower Shop, Auto Parts, Joe's Diner"
                    className="w-full bg-white/5 border border-white/10 rounded-2xl p-6 text-xl font-orbitron outline-none focus:border-blue-500 transition-all"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-orbitron font-black text-slate-500 uppercase tracking-widest">Region / City</label>
                  <input 
                    type="text" 
                    value={region}
                    onChange={(e) => setRegion(e.target.value)}
                    placeholder="e.g. Boissevain, Brandon, Winnipeg"
                    className="w-full bg-white/5 border border-white/10 rounded-2xl p-6 text-xl font-orbitron outline-none focus:border-blue-500 transition-all"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-orbitron font-black text-slate-500 uppercase tracking-widest">
                    Invited By Member Referral Code (Optional)
                  </label>
                  <input
                    type="text"
                    value={referralCodeInput}
                    onChange={(e) => setReferralCodeInput(e.target.value.toUpperCase())}
                    placeholder="e.g. AFF-BOISSE-1A2B"
                    className="w-full bg-white/5 border border-white/10 rounded-2xl px-6 py-4 text-sm font-mono uppercase tracking-widest text-emerald-300 outline-none focus:border-emerald-500 transition-all"
                  />
                </div>
              </div>

              <button 
                disabled={!businessName || !region}
                onClick={() => setStep(2)}
                className="w-full bg-blue-600 hover:bg-blue-500 disabled:opacity-50 py-6 rounded-2xl font-orbitron font-black uppercase tracking-widest transition-all"
              >
                Next: Select Niche
              </button>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-8">
              <div className="space-y-2">
                <h2 className="text-4xl md:text-6xl font-orbitron font-black uppercase tracking-tighter">Niche <span className="text-emerald-500">Selection</span></h2>
                <p className="text-slate-500 font-orbitron text-[10px] uppercase tracking-widest">Categorize your expertise for the local SEO takeover.</p>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-3 gap-4 max-h-[400px] overflow-y-auto pr-2 custom-scrollbar">
                {Object.values(NICHES).map(niche => (
                  <button
                    key={niche.id}
                    onClick={() => setSelectedNiche(niche.id)}
                    className={`p-6 rounded-2xl border transition-all text-left space-y-4 ${selectedNiche === niche.id ? 'bg-emerald-600/20 border-emerald-500 text-white' : 'bg-white/5 border-white/10 text-slate-500 hover:border-white/20'}`}
                  >
                    <i className={`${niche.icon} text-2xl`}></i>
                    <div>
                      <div className="text-[10px] font-orbitron font-black uppercase tracking-widest">{niche.label}</div>
                      <div className="text-[8px] opacity-60 line-clamp-1">{niche.description}</div>
                    </div>
                  </button>
                ))}
              </div>

              <div className="flex gap-4">
                <button onClick={() => setStep(1)} className="flex-1 bg-white/5 hover:bg-white/10 py-6 rounded-2xl font-orbitron font-black uppercase tracking-widest transition-all">Back</button>
                <button onClick={() => setStep(3)} className="flex-1 bg-emerald-600 hover:bg-emerald-500 py-6 rounded-2xl font-orbitron font-black uppercase tracking-widest transition-all">Next: Define Goals</button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-8">
              <div className="space-y-2">
                <h2 className="text-4xl md:text-6xl font-orbitron font-black uppercase tracking-tighter">Strategic <span className="text-amber-500">Goals</span></h2>
                <p className="text-slate-500 font-orbitron text-[10px] uppercase tracking-widest">What are you building in the neighborhood manifold?</p>
              </div>

              <div className="space-y-6">
                <div className="space-y-2">
                  <label className="text-[10px] font-orbitron font-black text-slate-500 uppercase tracking-widest">Primary Objective</label>
                  <textarea 
                    value={goals}
                    onChange={(e) => setGoals(e.target.value)}
                    placeholder="e.g. I want to dominate local SEO for used parts and build a barter network for labor."
                    className="w-full bg-white/5 border border-white/10 rounded-2xl p-6 h-32 font-orbitron outline-none focus:border-amber-500 transition-all resize-none"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-orbitron font-black text-slate-500 uppercase tracking-widest">Experience Level</label>
                  <div className="flex gap-4">
                    {['Novice', 'Intermediate', 'Expert'].map(lvl => (
                      <button
                        key={lvl}
                        onClick={() => setExperience(lvl)}
                        className={`flex-1 py-4 rounded-xl border transition-all font-orbitron text-[10px] uppercase tracking-widest ${experience === lvl ? 'bg-amber-600/20 border-amber-500 text-white' : 'bg-white/5 border-white/10 text-slate-500'}`}
                      >
                        {lvl}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Optional Member Map Visibility */}
                <div className={`p-6 rounded-2xl border transition-all space-y-4 ${showOnMap ? 'bg-emerald-600/10 border-emerald-500/40' : 'bg-white/5 border-white/10'}`}>
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <div className="text-xs font-orbitron font-bold text-white uppercase tracking-wide flex items-center gap-2">
                        <i className="fas fa-map-pin text-emerald-400"></i>
                        List on Member Business Map (Optional)
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1">
                        Let nearby members glance and see what home business or service you offer. You can turn this off anytime.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowOnMap(!showOnMap)}
                      className={`w-14 h-7 rounded-full relative transition-all shrink-0 ${showOnMap ? 'bg-emerald-500' : 'bg-slate-700'}`}
                      aria-label="Toggle Member Map visibility"
                    >
                      <div className={`absolute top-1 w-5 h-5 bg-white rounded-full transition-all ${showOnMap ? 'left-8' : 'left-1'}`}></div>
                    </button>
                  </div>

                  {showOnMap && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-white/10">
                      <div className="space-y-1.5">
                        <label className="text-[9px] font-orbitron font-black text-slate-400 uppercase tracking-widest">Service Offered</label>
                        <input
                          type="text"
                          value={serviceOffering}
                          onChange={(e) => setServiceOffering(e.target.value)}
                          placeholder="e.g. Pool maintenance, Welding, Sourdough"
                          className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-xs font-orbitron text-white outline-none focus:border-emerald-500"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-[9px] font-orbitron font-black text-slate-400 uppercase tracking-widest">Approx. Area (Privacy Safe)</label>
                        <input
                          type="text"
                          value={neighborhoodLabel}
                          onChange={(e) => setNeighborhoodLabel(e.target.value)}
                          placeholder={`e.g. North ${region || 'Town'}`}
                          className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-xs font-orbitron text-white outline-none focus:border-emerald-500"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex gap-4">
                <button onClick={() => setStep(2)} className="flex-1 bg-white/5 hover:bg-white/10 py-6 rounded-2xl font-orbitron font-black uppercase tracking-widest transition-all">Back</button>
                <button 
                  disabled={!goals}
                  onClick={() => setStep(isPaidTier ? 4 : 5)} 
                  className="flex-1 bg-amber-600 hover:bg-amber-500 disabled:opacity-50 py-6 rounded-2xl font-orbitron font-black uppercase tracking-widest transition-all"
                >
                  {isPaidTier ? 'Next: Payment' : 'Next: Final Handshake'}
                </button>
              </div>
            </div>
          )}

          {step === 4 && isPaidTier && (
            <div className="space-y-8">
              <div className="space-y-2">
                <h2 className="text-4xl md:text-6xl font-orbitron font-black uppercase tracking-tighter">Secure <span className="text-indigo-500">Payment</span></h2>
                <p className="text-slate-500 font-orbitron text-[10px] uppercase tracking-widest">Initialize your premium node subscription.</p>
              </div>

              <div className="bg-white/5 border border-white/10 rounded-3xl p-10 space-y-8">
                <div className="flex justify-between items-center border-b border-white/10 pb-6">
                  <div>
                    <div className="text-[10px] font-orbitron text-slate-500 uppercase tracking-widest">Selected Tier</div>
                    <div className="text-xl font-orbitron font-black text-white uppercase">{initialTier}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] font-orbitron text-slate-500 uppercase tracking-widest">Monthly Cost</div>
                    <div className="text-xl font-orbitron font-black text-indigo-400">
                      {initialTier === 'professional' ? '$29' : initialTier === 'business' ? '$99' : '$299'}
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="p-6 bg-black/40 border border-white/10 rounded-2xl flex items-center gap-4">
                    <i className="fas fa-credit-card text-indigo-500 text-xl"></i>
                    <div className="flex-grow">
                      <div className="text-[8px] text-slate-500 uppercase font-black">Payment Method</div>
                      <div className="text-xs font-orbitron">Sovereign Card (Mock) •••• 2026</div>
                    </div>
                    <div className="text-[8px] text-emerald-500 font-black uppercase tracking-widest">Ready</div>
                  </div>
                </div>

                <p className="text-[9px] text-slate-500 italic text-center">
                  "Your transaction is secured by regional mesh encryption."
                </p>
              </div>

              <div className="flex gap-4">
                <button onClick={() => setStep(3)} className="flex-1 bg-white/5 hover:bg-white/10 py-6 rounded-2xl font-orbitron font-black uppercase tracking-widest transition-all">Back</button>
                <button 
                  onClick={handleProcessPayment} 
                  disabled={isProcessingPayment}
                  className="flex-1 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 py-6 rounded-2xl font-orbitron font-black uppercase tracking-widest transition-all flex items-center justify-center gap-3"
                >
                  {isProcessingPayment ? <i className="fas fa-sync fa-spin"></i> : <i className="fas fa-lock"></i>}
                  {isProcessingPayment ? 'PROCESSING...' : 'CONFIRM & SYNC'}
                </button>
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-8">
              <div className="space-y-2">
                <h2 className="text-4xl md:text-6xl font-orbitron font-black uppercase tracking-tighter">Final <span className="text-blue-600">Handshake</span></h2>
                <p className="text-slate-500 font-orbitron text-[10px] uppercase tracking-widest">Your sovereign digital territory is ready.</p>
              </div>

              <div className="bg-white/5 border border-white/10 rounded-3xl p-10 space-y-8">
                <div className="space-y-2">
                  <label className="text-[10px] font-orbitron font-black text-slate-500 uppercase tracking-widest">Your Subdomain</label>
                  <div className="text-2xl md:text-3xl font-orbitron font-black text-blue-400 break-all">
                    {subdomain}
                  </div>
                </div>

                <div className="p-6 bg-blue-600/10 border border-blue-500/30 rounded-2xl space-y-2">
                  <label className="text-[10px] font-orbitron font-black text-blue-500 uppercase tracking-widest">Handshake Key (SAVE THIS!)</label>
                  <div className="text-2xl font-orbitron font-black text-white tracking-[0.2em]">
                    {handshakeKey}
                  </div>
                  <p className="text-[8px] text-blue-400 font-bold uppercase tracking-widest">Use this key to re-establish connection to your node.</p>
                </div>

                <div className="grid grid-cols-2 gap-8 pt-8 border-t border-white/10">
                  <div>
                    <div className="text-[8px] text-slate-500 uppercase font-black mb-1">Region</div>
                    <div className="text-sm font-orbitron uppercase">{region}</div>
                  </div>
                  <div>
                    <div className="text-[8px] text-slate-500 uppercase font-black mb-1">Role</div>
                    <div className="text-sm font-orbitron uppercase">{initialTier || 'Hobbyist'}</div>
                  </div>
                </div>
              </div>

              <div className="flex gap-4">
                <button onClick={() => setStep(isPaidTier ? 4 : 3)} className="flex-1 bg-white/5 hover:bg-white/10 py-6 rounded-2xl font-orbitron font-black uppercase tracking-widest transition-all">Back</button>
                <button onClick={handleComplete} className="flex-1 bg-blue-600 hover:bg-blue-500 py-6 rounded-2xl font-orbitron font-black uppercase tracking-widest transition-all shadow-lg shadow-blue-900/40">Launch My Hub</button>
              </div>
            </div>
          )}
        </motion.div>
      </div>
    </div>
  );
};

export default OnboardingView;
