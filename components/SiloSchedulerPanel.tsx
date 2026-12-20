import React, { useEffect, useMemo, useState } from 'react';
import { NicheType, NICHES, User } from '../types';
import { gemini } from '../geminiService';
import {
  buildFaqSchemaJsonLd,
  buildSiloBlueprintLocal,
  DEFAULT_SILO_RULES,
  getStoredSiloBlueprints,
  publishScheduledPostToHub,
  saveSiloBlueprints,
  ScheduledSiloPost,
  sendCityPageToRentalSlot,
  SiloBlueprint,
  SiloRuleSet,
} from '../utils/seoSiloEngine';

interface SiloSchedulerPanelProps {
  user: User | null;
  niche?: NicheType;
  onNavigate?: (view: any, intent?: any) => void;
  onSyncSilos?: (posts: ScheduledSiloPost[]) => void;
}

const RULE_DESCRIPTIONS: { key: keyof SiloRuleSet; title: string; desc: string }[] = [
  {
    key: 'plainGatewayButtonRule',
    title: 'Plain Niche Doorway + Keyword Button',
    desc: 'Main niche page stays clean & plain with one CTA button named strictly after the head keyword (e.g. "Best Diet").',
  },
  {
    key: 'keywordAnchorFunnelRule',
    title: 'All Links Go Through Keyword',
    desc: 'Internal buttons and links strictly use the exact target keyword as their anchor/button text.',
  },
  {
    key: 'reverseSiloUpwardRule',
    title: 'Long-Tail → Medium → Hard Pyramid',
    desc: 'Long-tail posts publish first and point UP to medium city pages, which point UP to the head keyword page.',
  },
  {
    key: 'voiceFaqPairingRule',
    title: 'Google Voice-Search FAQ Injection',
    desc: 'Pairs city & long-tail pages with spoken Q&As ("Who is the best hair dresser in Boissevain, MB?") + FAQPage JSON-LD.',
  },
  {
    key: 'cityRentalHookRule',
    title: 'Tap Any City for Rental',
    desc: 'Every generated city page includes a 1-click hook into Rentals & Overlay Hub for CPC/monthly monetization.',
  },
];

export const SiloSchedulerPanel: React.FC<SiloSchedulerPanelProps> = ({
  user,
  niche = NicheType.MECHANICAL,
  onNavigate,
  onSyncSilos,
}) => {
  const [selectedNiche, setSelectedNiche] = useState<NicheType>(niche);
  const [headKeyword, setHeadKeyword] = useState(() =>
    niche === NicheType.BEAUTY ? 'Best Hair Dresser' : niche === NicheType.HEALTH ? 'Best Diet' : `Best ${NICHES[niche].label}`
  );
  const [citiesInput, setCitiesInput] = useState(user?.region ? `${user.region}, Brandon, MB` : 'Boissevain, MB, Brandon, MB');
  const [targetCpc, setTargetCpc] = useState(4.5);
  const [cadenceDays, setCadenceDays] = useState(2);
  const [startDate, setStartDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [rules, setRules] = useState<SiloRuleSet>(DEFAULT_SILO_RULES);

  const [blueprints, setBlueprints] = useState<SiloBlueprint[]>(() => getStoredSiloBlueprints());
  const [activeBlueprintId, setActiveBlueprintId] = useState<string | null>(() => {
    const existing = getStoredSiloBlueprints();
    return existing[0]?.id || null;
  });

  const [isGenerating, setIsGenerating] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [showGatewayPreview, setShowGatewayPreview] = useState(false);
  const [gatewayPreviewStep, setGatewayPreviewStep] = useState<'plain' | 'post'>('plain');
  const [previewPost, setPreviewPost] = useState<ScheduledSiloPost | null>(null);
  const [copiedSchema, setCopiedSchema] = useState(false);

  useEffect(() => {
    saveSiloBlueprints(blueprints);
  }, [blueprints]);

  const activeBlueprint = useMemo(
    () => blueprints.find(b => b.id === activeBlueprintId) || blueprints[0] || null,
    [blueprints, activeBlueprintId]
  );

  const authorName = user?.businessName || user?.name || "Mom & Pop's Hub SEO Agent";

  const handleGenerateSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!headKeyword.trim()) return;

    setIsGenerating(true);
    setStatusBanner(null);

    const cities = citiesInput
      .split(/[,\n]+/)
      .map(s => s.trim())
      .filter(Boolean);

    // Group city + province pairs when user enters e.g. "Boissevain, MB, Brandon, MB"
    const pairedCities: string[] = [];
    for (let i = 0; i < cities.length; i++) {
      const curr = cities[i];
      const next = cities[i + 1];
      if (next && /^[A-Za-z]{2}$/.test(next)) {
        pairedCities.push(`${curr}, ${next.toUpperCase()}`);
        i++;
      } else {
        pairedCities.push(curr);
      }
    }

    const finalCities = pairedCities.length > 0 ? pairedCities : ['Boissevain, MB'];

    try {
      const aiEntries = await gemini.generateSiloPlan(headKeyword.trim(), finalCities, selectedNiche);
      const created = buildSiloBlueprintLocal({
        niche: selectedNiche,
        headKeyword: headKeyword.trim(),
        cities: finalCities,
        targetCpc,
        cadenceDays,
        startDate,
        rules,
        aiEntries: aiEntries || undefined,
      });

      setBlueprints(prev => [created, ...prev]);
      setActiveBlueprintId(created.id);
      onSyncSilos?.(created.posts);
      setStatusBanner(
        `Scheduled ${created.posts.length} Reverse-Silo posts for "${created.headKeyword}" across ${finalCities.length} city target(s).`
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handlePublishSinglePost = (blueprint: SiloBlueprint, post: ScheduledSiloPost) => {
    const { blogPost } = publishScheduledPostToHub(post, blueprint, authorName);
    setBlueprints(prev =>
      prev.map(bp =>
        bp.id !== blueprint.id
          ? bp
          : {
              ...bp,
              posts: bp.posts.map(p =>
                p.id === post.id
                  ? { ...p, status: p.linkedSlotId ? 'rented' : 'published', publishedBlogId: blogPost.id }
                  : p
              ),
            }
      )
    );
    setStatusBanner(`Published "${post.title}" to Solution Journal & Voice Signals FAQ.`);
  };

  const handleAutoPublishDue = (blueprint: SiloBlueprint) => {
    const today = new Date().toISOString().split('T')[0];
    let publishedCount = 0;

    const updatedPosts = blueprint.posts.map(post => {
      if (post.status === 'scheduled' && post.scheduledFor <= today) {
        const { blogPost } = publishScheduledPostToHub(post, blueprint, authorName);
        publishedCount++;
        return {
          ...post,
          status: (post.linkedSlotId ? 'rented' : 'published') as ScheduledSiloPost['status'],
          publishedBlogId: blogPost.id,
        };
      }
      return post;
    });

    if (publishedCount === 0) {
      setStatusBanner(`No scheduled posts due on or before ${today}. Click "Publish Now" on any upcoming post to push it early.`);
      return;
    }

    setBlueprints(prev => prev.map(bp => (bp.id === blueprint.id ? { ...bp, posts: updatedPosts } : bp)));
    setStatusBanner(`Auto-published ${publishedCount} due post(s) to Solution Journal and Voice Signals.`);
  };

  const handleTapForRental = (blueprint: SiloBlueprint, post: ScheduledSiloPost, goToRentals: boolean = false) => {
    const { slotId, slug, created } = sendCityPageToRentalSlot(post);
    setBlueprints(prev =>
      prev.map(bp =>
        bp.id !== blueprint.id
          ? bp
          : {
              ...bp,
              posts: bp.posts.map(p => (p.id === post.id ? { ...p, status: 'rented', linkedSlotId: slotId } : p)),
            }
      )
    );
    setStatusBanner(
      created
        ? `Tapped /${slug} for rental in Rentals & Overlay Hub (House Default until assigned, $${post.estimatedMonthlyRent}/mo est.).`
        : `/${slug} is already linked to Rental Slot ${slotId}.`
    );
    if (goToRentals && onNavigate) {
      onNavigate('authority');
    }
  };

  const handleDeleteBlueprint = (id: string) => {
    const remaining = blueprints.filter(b => b.id !== id);
    setBlueprints(remaining);
    if (activeBlueprintId === id) {
      setActiveBlueprintId(remaining[0]?.id || null);
    }
  };

  const openPlainDoorwaySimulator = (blueprint: SiloBlueprint) => {
    const headPost = blueprint.posts.find(p => p.tier === 'head_hard') || blueprint.posts[0] || null;
    setPreviewPost(headPost);
    setGatewayPreviewStep('plain');
    setShowGatewayPreview(true);
  };

  const faqSchemaText = useMemo(() => {
    if (!activeBlueprint) return '';
    return buildFaqSchemaJsonLd(activeBlueprint.posts);
  }, [activeBlueprint]);

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      {statusBanner && (
        <div className="bg-emerald-600/15 border border-emerald-500/35 rounded-2xl px-5 py-3.5 flex items-center justify-between gap-4 text-xs text-emerald-200">
          <div className="flex items-center gap-2.5">
            <i className="fas fa-circle-check text-emerald-400"></i>
            <span>{statusBanner}</span>
          </div>
          <button type="button" onClick={() => setStatusBanner(null)} className="text-slate-400 hover:text-white">
            <i className="fas fa-times"></i>
          </button>
        </div>
      )}

      {/* TOP BUILDER + RULES */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleGenerateSchedule}
          className="lg:col-span-7 bg-[#0a0a0c] border border-blue-500/20 rounded-3xl p-6 md:p-8 space-y-5 shadow-xl"
        >
          <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
            <div>
              <span className="text-[9px] font-orbitron uppercase tracking-[0.3em] text-blue-400 font-black">
                Agent Silo Scheduler
              </span>
              <h3 className="text-xl md:text-2xl font-orbitron font-black text-white uppercase tracking-tight mt-1">
                Reverse-Silo &amp; City Rental Planner
              </h3>
            </div>
            <span className="px-3 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-[9px] font-orbitron text-emerald-400 uppercase font-black">
              {gemini.isPaidSignalEnabled() ? 'Paid Signal' : 'Puter / Local Engine'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block text-[9px] font-orbitron uppercase tracking-widest text-slate-400 mb-1.5">
                Target Niche
              </label>
              <select
                value={selectedNiche}
                onChange={(e) => {
                  const next = e.target.value as NicheType;
                  setSelectedNiche(next);
                  if (next === NicheType.BEAUTY) setHeadKeyword('Best Hair Dresser');
                  else if (next === NicheType.HEALTH) setHeadKeyword('Best Diet');
                  else setHeadKeyword(`Best ${NICHES[next].label}`);
                }}
                className="w-full bg-black border border-white/10 rounded-xl px-3.5 py-2.5 text-white outline-none focus:border-blue-500"
              >
                {Object.values(NicheType).map(n => (
                  <option key={n} value={n}>
                    {NICHES[n].label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[9px] font-orbitron uppercase tracking-widest text-slate-400 mb-1.5">
                Head / Hard Keyword (Plain Button Name)
              </label>
              <input
                type="text"
                required
                value={headKeyword}
                onChange={(e) => setHeadKeyword(e.target.value)}
                placeholder="e.g. Best Diet or Best Hair Dresser"
                className="w-full bg-black border border-white/10 rounded-xl px-3.5 py-2.5 text-white outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="text-xs">
            <label className="block text-[9px] font-orbitron uppercase tracking-widest text-slate-400 mb-1.5">
              Target Cities to Tap for Rental (Comma-Separated)
            </label>
            <input
              type="text"
              required
              value={citiesInput}
              onChange={(e) => setCitiesInput(e.target.value)}
              placeholder="e.g. Boissevain, MB, Brandon, MB, Winnipeg, MB"
              className="w-full bg-black border border-white/10 rounded-xl px-3.5 py-2.5 text-white outline-none focus:border-blue-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block text-[9px] font-orbitron uppercase tracking-widest text-slate-400 mb-1.5">
                Start Date
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full bg-black border border-white/10 rounded-xl px-3.5 py-2.5 text-white outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-[9px] font-orbitron uppercase tracking-widest text-slate-400 mb-1.5">
                Schedule Cadence
              </label>
              <select
                value={cadenceDays}
                onChange={(e) => setCadenceDays(Number(e.target.value))}
                className="w-full bg-black border border-white/10 rounded-xl px-3.5 py-2.5 text-white outline-none focus:border-blue-500"
              >
                <option value={1}>Daily (Every 1 day)</option>
                <option value={2}>Every 2 days</option>
                <option value={3}>Every 3 days</option>
                <option value={7}>Weekly (Every 7 days)</option>
              </select>
            </div>
            <div>
              <label className="block text-[9px] font-orbitron uppercase tracking-widest text-slate-400 mb-1.5">
                CPC Benchmark ($)
              </label>
              <input
                type="number"
                step="0.25"
                min="0.5"
                value={targetCpc}
                onChange={(e) => setTargetCpc(Number(e.target.value))}
                className="w-full bg-black border border-white/10 rounded-xl px-3.5 py-2.5 text-white outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
            <p className="text-[10px] text-slate-400">
              Builds Long-Tail → Medium City → <strong className="text-white">"{headKeyword || 'Keyword'}"</strong> + Voice FAQs.
            </p>
            <button
              type="submit"
              disabled={isGenerating || !headKeyword.trim()}
              className="px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-orbitron text-[10px] font-black uppercase tracking-widest shadow-lg flex items-center gap-2 disabled:opacity-50"
            >
              {isGenerating ? <i className="fas fa-sync fa-spin"></i> : <i className="fas fa-calendar-plus"></i>}
              {isGenerating ? 'Scheduling Silo...' : 'Agent: Schedule Silo'}
            </button>
          </div>
        </form>

        {/* SILO RULES PANEL */}
        <div className="lg:col-span-5 bg-[#0a0a0c] border border-white/10 rounded-3xl p-6 space-y-4">
          <div>
            <span className="text-[9px] font-orbitron uppercase tracking-[0.3em] text-amber-400 font-black">
              Standing SEO Playbook
            </span>
            <h4 className="text-base font-orbitron font-black text-white uppercase mt-1">
              Active Silo Rules
            </h4>
          </div>

          <div className="space-y-2.5">
            {RULE_DESCRIPTIONS.map(rule => (
              <label
                key={rule.key}
                className={`flex items-start gap-3 p-3 rounded-2xl border cursor-pointer transition-all ${
                  rules[rule.key]
                    ? 'bg-blue-600/10 border-blue-500/35 text-white'
                    : 'bg-black/40 border-white/5 text-slate-500'
                }`}
              >
                <input
                  type="checkbox"
                  checked={rules[rule.key]}
                  onChange={() => setRules(prev => ({ ...prev, [rule.key]: !prev[rule.key] }))}
                  className="mt-0.5 accent-blue-500"
                />
                <div className="space-y-0.5">
                  <div className="text-[11px] font-bold uppercase tracking-tight">{rule.title}</div>
                  <div className="text-[10px] text-slate-400 leading-snug">{rule.desc}</div>
                </div>
              </label>
            ))}
          </div>
        </div>
      </div>

      {/* SAVED SILO BLUEPRINTS & SCHEDULED QUEUE */}
      {blueprints.length > 0 && activeBlueprint && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div className="flex flex-wrap items-center gap-2">
              {blueprints.map(bp => (
                <button
                  key={bp.id}
                  type="button"
                  onClick={() => setActiveBlueprintId(bp.id)}
                  className={`px-3.5 py-2 rounded-xl border font-orbitron text-[10px] font-black uppercase tracking-wider transition-all ${
                    activeBlueprint.id === bp.id
                      ? 'bg-blue-600/20 border-blue-500 text-white'
                      : 'bg-black/40 border-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  {bp.headKeyword} ({bp.posts.length})
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openPlainDoorwaySimulator(activeBlueprint)}
                className="px-4 py-2 rounded-xl bg-amber-600/20 hover:bg-amber-600 border border-amber-500/40 text-amber-200 hover:text-white font-orbitron text-[10px] font-black uppercase tracking-widest transition-all"
              >
                <i className="fas fa-door-open mr-1.5"></i> Preview Plain "{activeBlueprint.gatewayButtonLabel}" Page
              </button>
              <button
                type="button"
                onClick={() => handleAutoPublishDue(activeBlueprint)}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-orbitron text-[10px] font-black uppercase tracking-widest transition-all"
              >
                <i className="fas fa-paper-plane mr-1.5"></i> Auto-Publish Due
              </button>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(faqSchemaText).then(() => {
                    setCopiedSchema(true);
                    setTimeout(() => setCopiedSchema(false), 2000);
                  });
                }}
                className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 font-orbitron text-[10px] font-black uppercase tracking-widest transition-all"
              >
                <i className={`fas ${copiedSchema ? 'fa-check text-emerald-400' : 'fa-code'} mr-1.5`}></i>
                {copiedSchema ? 'Copied Voice JSON-LD' : 'Copy Voice FAQ Schema'}
              </button>
              <button
                type="button"
                onClick={() => handleDeleteBlueprint(activeBlueprint.id)}
                className="px-3 py-2 rounded-xl bg-red-600/10 hover:bg-red-600/25 border border-red-500/20 text-red-400 text-xs"
                title="Remove silo schedule"
              >
                <i className="fas fa-trash"></i>
              </button>
            </div>
          </div>

          {/* REVERSE SILO TIMELINE CARDS */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {activeBlueprint.posts.map(post => {
              const tierMeta =
                post.tier === 'long_tail'
                  ? { label: 'Tier 3 · Long-Tail', badge: 'bg-cyan-500/15 border-cyan-500/30 text-cyan-300' }
                  : post.tier === 'medium_city'
                  ? { label: 'Tier 2 · City Rental', badge: 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300' }
                  : { label: 'Tier 1 · Head Keyword', badge: 'bg-amber-500/15 border-amber-500/30 text-amber-300' };

              return (
                <div
                  key={post.id}
                  className="bg-[#0a0a0c] border border-white/10 rounded-2xl p-5 flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`px-2.5 py-0.5 rounded-md border text-[9px] font-orbitron font-black uppercase ${tierMeta.badge}`}>
                        {tierMeta.label}
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">
                        <i className="fas fa-calendar-day mr-1 text-blue-400"></i>
                        {post.scheduledFor}
                      </span>
                    </div>

                    <div>
                      <h4 className="text-sm font-bold text-white leading-snug">{post.title}</h4>
                      <div className="text-[10px] font-mono text-blue-400 mt-0.5 truncate">/{post.slug}</div>
                    </div>

                    {post.pointsToKeyword ? (
                      <div className="p-2.5 rounded-xl bg-black/60 border border-white/5 text-[10px] text-slate-300">
                        <span className="text-slate-500 uppercase font-orbitron text-[8px] block mb-0.5">
                          Points Up Via Keyword Button
                        </span>
                        <span className="text-emerald-300 font-bold">[{post.buttonLabel}]</span> →{' '}
                        <span className="text-slate-400">/{post.pointsToSlug}</span>
                      </div>
                    ) : (
                      <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[10px] text-amber-200">
                        <span className="text-amber-400 uppercase font-orbitron text-[8px] block mb-0.5">
                          Plain Niche Entry Button
                        </span>
                        Doorway Button: <strong>[{activeBlueprint.gatewayButtonLabel}]</strong>
                      </div>
                    )}

                    {activeBlueprint.rules.voiceFaqPairingRule && post.voiceFaqQuestion && (
                      <div className="p-2.5 rounded-xl bg-white/5 border border-white/5 text-[10px] space-y-1">
                        <div className="text-[8px] font-orbitron uppercase text-cyan-400">
                          <i className="fas fa-microphone mr-1"></i> Voice Search FAQ
                        </div>
                        <div className="text-white font-semibold line-clamp-1">{post.voiceFaqQuestion}</div>
                        <div className="text-slate-400 line-clamp-2">{post.voiceFaqAnswer}</div>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-white/5">
                    <button
                      type="button"
                      onClick={() => handlePublishSinglePost(activeBlueprint, post)}
                      className={`flex-1 py-2 px-3 rounded-xl font-orbitron text-[9px] font-black uppercase tracking-wider transition-all ${
                        post.status === 'scheduled'
                          ? 'bg-blue-600 hover:bg-blue-500 text-white'
                          : 'bg-white/5 border border-white/10 text-emerald-300 hover:bg-white/10'
                      }`}
                    >
                      {post.status === 'scheduled' ? 'Publish Now' : 'Republish'}
                    </button>

                    {(post.tier === 'medium_city' || post.tier === 'head_hard') && (
                      <button
                        type="button"
                        onClick={() => handleTapForRental(activeBlueprint, post, true)}
                        className="flex-1 py-2 px-3 rounded-xl bg-emerald-600/20 hover:bg-emerald-600 border border-emerald-500/40 text-emerald-200 hover:text-white font-orbitron text-[9px] font-black uppercase tracking-wider transition-all"
                      >
                        {post.linkedSlotId ? 'Open Rental Slot' : `Rent (${post.city.split(',')[0]})`}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* PLAIN DOORWAY + KEYWORD FUNNEL SIMULATOR MODAL */}
      {showGatewayPreview && activeBlueprint && (
        <div className="fixed inset-0 z-[5000] bg-black/90 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-[#0a0a0c] border border-white/15 rounded-3xl max-w-2xl w-full p-6 md:p-8 space-y-6 shadow-2xl my-auto">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div>
                <div className="text-[9px] font-orbitron uppercase tracking-widest text-amber-400">
                  Keyword Funnel Rule Simulator
                </div>
                <h3 className="text-lg font-orbitron font-black text-white uppercase">
                  {gatewayPreviewStep === 'plain'
                    ? `Main Niche Page: ${NICHES[activeBlueprint.niche].label}`
                    : `Keyword Page: /${previewPost?.slug || ''}`}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGatewayPreview(false)}
                className="text-slate-400 hover:text-white"
              >
                <i className="fas fa-times text-lg"></i>
              </button>
            </div>

            {gatewayPreviewStep === 'plain' ? (
              <div className="bg-white text-slate-900 rounded-2xl p-10 md:p-14 text-center space-y-6">
                <div className="text-xs uppercase tracking-widest text-slate-500 font-semibold">
                  {NICHES[activeBlueprint.niche].label}
                </div>
                <p className="text-sm text-slate-600 max-w-md mx-auto">
                  Intentionally plain, fast-loading niche entry page. Visitors must click through the exact keyword button below.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    const headPost = activeBlueprint.posts.find(p => p.tier === 'head_hard') || activeBlueprint.posts[0] || null;
                    setPreviewPost(headPost);
                    setGatewayPreviewStep('post');
                  }}
                  className="px-8 py-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-lg shadow-lg transition-all"
                >
                  {activeBlueprint.gatewayButtonLabel}
                </button>
              </div>
            ) : (
              previewPost && (
                <div className="space-y-4 text-xs">
                  <div className="bg-slate-900/70 border border-white/10 rounded-2xl p-6 space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-orbitron uppercase text-blue-400">
                        /{previewPost.slug}
                      </span>
                      <button
                        type="button"
                        onClick={() => setGatewayPreviewStep('plain')}
                        className="text-[10px] text-slate-400 hover:text-white underline"
                      >
                        ← Back to Plain "{activeBlueprint.gatewayButtonLabel}" Page
                      </button>
                    </div>
                    <h4 className="text-xl font-bold text-white">{previewPost.title}</h4>
                    <p className="text-slate-300 whitespace-pre-wrap leading-relaxed">{previewPost.content}</p>

                    {previewPost.voiceFaqQuestion && (
                      <div className="p-4 rounded-xl bg-black/50 border border-cyan-500/20 space-y-1">
                        <div className="text-[9px] font-orbitron uppercase text-cyan-400">Google Voice Answer</div>
                        <div className="font-bold text-white">{previewPost.voiceFaqQuestion}</div>
                        <div className="text-slate-300">{previewPost.voiceFaqAnswer}</div>
                      </div>
                    )}

                    {previewPost.pointsToPostId && (
                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={() => {
                            const next = activeBlueprint.posts.find(p => p.id === previewPost.pointsToPostId);
                            if (next) setPreviewPost(next);
                          }}
                          className="px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
                        >
                          {previewPost.buttonLabel}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Quick switcher across tiers inside simulator */}
                  <div className="flex flex-wrap gap-2">
                    {activeBlueprint.posts.map(p => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setPreviewPost(p)}
                        className={`px-3 py-1.5 rounded-lg border text-[10px] ${
                          previewPost.id === p.id
                            ? 'bg-blue-600/25 border-blue-500 text-white'
                            : 'bg-black/40 border-white/10 text-slate-400 hover:text-white'
                        }`}
                      >
                        {p.targetKeyword}
                      </button>
                    ))}
                  </div>
                </div>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default SiloSchedulerPanel;
