import React, { useState, useEffect, useMemo } from 'react';
import { FaqItem, NicheType, NICHES } from '../types';

const FAQ_STORAGE_KEY = 'nexus_faqs';

const MOCK_FAQS: FaqItem[] = [
  {
    id: 'f1',
    intent: 'diagnostic',
    question: "How do I fix a high pressure oil leak on a 7.3 Powerstroke?",
    answer: "Start by checking the IPR valve o-rings and the HPOP lines. If you see oil in the valley of the engine, it's likely the pump o-rings or the discharge lines. Use a logic-based diagnostic: clean the valley, dry it, and run the engine to spot the fresh leak.",
    keywords: ['7.3 Powerstroke', 'HPOP leak', 'IPR valve', 'diesel repair']
  },
  {
    id: 'f2',
    intent: 'how-to',
    question: "Where can I find free mechanic service manuals for old Fords?",
    answer: "Our Wisdom Vault contains community-preserved manuals for 1975-1979 Fords. You can also use our Wayback Engine tool to fetch archived PDFs from defunct manufacturer sites. We believe technical knowledge should be free for the neighborhood.",
    keywords: ['free service manuals', 'Ford 75-79', 'mechanic resources', 'Wayback machine']
  },
  {
    id: 'f3',
    intent: 'location',
    question: "Who are the best used diesel part sellers in Boissevain Manitoba?",
    answer: "The Boissevain Hub Node is our primary lighthouse for local goods and services. By searching the neighborhood network on Mom and Pop's Hub, you connect directly with local shop owners, avoiding corporate markups and middleman shipping delays.",
    keywords: ['Boissevain MB', 'diesel parts Manitoba', 'local mechanics', 'neighbor nodes']
  }
];

const FaqView: React.FC<{ niche?: NicheType; onOpenCompanion?: () => void }> = ({
  niche = NicheType.MECHANICAL,
  onOpenCompanion
}) => {
  const config = NICHES[niche];

  const [faqs, setFaqs] = useState<FaqItem[]>(() => {
    try {
      const saved = localStorage.getItem(FAQ_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return MOCK_FAQS;
  });

  const [activeFaq, setActiveFaq] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [newQuestion, setNewQuestion] = useState('');
  const [newAnswer, setNewAnswer] = useState('');
  const [newKeywords, setNewKeywords] = useState('');
  const [copiedSchema, setCopiedSchema] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(FAQ_STORAGE_KEY, JSON.stringify(faqs));
    } catch {
      // ignore storage errors
    }
  }, [faqs]);

  useEffect(() => {
    const reloadFaqs = () => {
      try {
        const saved = localStorage.getItem(FAQ_STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) setFaqs(parsed);
        }
      } catch {
        // ignore storage errors
      }
    };
    window.addEventListener('nexus:faqs-updated', reloadFaqs);
    window.addEventListener('nexus:sync-hydrated', reloadFaqs);
    return () => {
      window.removeEventListener('nexus:faqs-updated', reloadFaqs);
      window.removeEventListener('nexus:sync-hydrated', reloadFaqs);
    };
  }, []);

  const filteredFaqs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return faqs;
    return faqs.filter(
      f =>
        f.question.toLowerCase().includes(q) ||
        f.answer.toLowerCase().includes(q) ||
        f.keywords.some(kw => kw.toLowerCase().includes(q))
    );
  }, [faqs, searchQuery]);

  const handleAddFaq = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newQuestion.trim() || !newAnswer.trim()) return;
    const item: FaqItem = {
      id: `f-${Date.now()}`,
      intent: 'community',
      question: newQuestion.trim(),
      answer: newAnswer.trim(),
      keywords: newKeywords
        .split(',')
        .map(k => k.trim())
        .filter(Boolean)
    };
    setFaqs(prev => [item, ...prev]);
    setActiveFaq(item.id);
    setNewQuestion('');
    setNewAnswer('');
    setNewKeywords('');
    setShowAddForm(false);
  };

  return (
    <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 max-w-4xl mx-auto py-12 px-4">
      <div className="text-center mb-12 space-y-4">
        <h2 className="text-4xl md:text-6xl font-orbitron font-bold tracking-tighter uppercase leading-none">
          VOICE <span className="text-blue-500">SIGNALS</span>
        </h2>
        <p className="text-slate-500 font-orbitron text-[10px] uppercase tracking-[0.4em]">
          Optimized for {config.label} Intelligence & Voice Search
        </p>
        <div className="h-1 w-24 bg-blue-600 mx-auto rounded-full mt-8 shadow-[0_0_15px_rgba(59,130,246,0.5)]"></div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 mb-8">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Filter neighborhood Q&A..."
          className="flex-grow bg-slate-900/70 border border-white/10 rounded-2xl px-5 py-3.5 text-sm text-white outline-none focus:border-blue-500"
        />
        <button
          type="button"
          onClick={() => {
            const schema = JSON.stringify(
              {
                '@context': 'https://schema.org',
                '@type': 'FAQPage',
                mainEntity: filteredFaqs.map((f) => ({
                  '@type': 'Question',
                  name: f.question,
                  acceptedAnswer: { '@type': 'Answer', text: f.answer },
                })),
              },
              null,
              2
            );
            navigator.clipboard.writeText(schema).then(() => {
              setCopiedSchema(true);
              setTimeout(() => setCopiedSchema(false), 2000);
            });
          }}
          className="px-5 py-3.5 rounded-2xl bg-blue-600/15 hover:bg-blue-600/25 border border-blue-500/30 text-blue-300 font-orbitron text-[10px] font-bold uppercase tracking-widest whitespace-nowrap"
        >
          <i className={`fas ${copiedSchema ? 'fa-check text-emerald-400' : 'fa-code'} mr-2`}></i>
          {copiedSchema ? 'Copied Schema' : 'Copy Voice JSON-LD'}
        </button>
        <button
          onClick={() => setShowAddForm(!showAddForm)}
          className="px-6 py-3.5 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 text-white font-orbitron text-[10px] font-bold uppercase tracking-widest whitespace-nowrap"
        >
          <i className={`fas ${showAddForm ? 'fa-times' : 'fa-plus'} mr-2`}></i>
          {showAddForm ? 'Cancel' : 'Add Neighbor FAQ'}
        </button>
      </div>

      {showAddForm && (
        <form onSubmit={handleAddFaq} className="bg-slate-900/80 border border-blue-500/30 rounded-3xl p-6 mb-8 space-y-4">
          <input
            type="text"
            value={newQuestion}
            onChange={(e) => setNewQuestion(e.target.value)}
            placeholder="Question (e.g. Where can I get hydraulic hoses crimped after hours?)"
            className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-sm text-white outline-none focus:border-blue-500"
          />
          <textarea
            rows={3}
            value={newAnswer}
            onChange={(e) => setNewAnswer(e.target.value)}
            placeholder="Verified neighborhood answer..."
            className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-sm text-white outline-none focus:border-blue-500"
          />
          <input
            type="text"
            value={newKeywords}
            onChange={(e) => setNewKeywords(e.target.value)}
            placeholder="Keywords (comma-separated, optional)"
            className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-xs text-slate-300 outline-none focus:border-blue-500"
          />
          <div className="flex justify-end">
            <button
              type="submit"
              className="px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-orbitron text-[10px] font-bold uppercase tracking-widest"
            >
              Save to Voice Signals
            </button>
          </div>
        </form>
      )}

      <div className="space-y-6">
        {filteredFaqs.map((faq) => (
          <div
            key={faq.id}
            className={`bg-slate-900/50 border rounded-[30px] p-8 transition-all cursor-pointer group hover:border-blue-500/30 ${
              activeFaq === faq.id ? 'border-blue-500 ring-1 ring-blue-500/20' : 'border-white/5'
            }`}
            onClick={() => setActiveFaq(activeFaq === faq.id ? null : faq.id)}
          >
            <div className="flex justify-between items-center gap-4">
              <h3 className="text-lg md:text-xl font-bold text-white group-hover:text-blue-400 transition-colors leading-tight">
                {faq.question}
              </h3>
              <div
                className={`w-10 h-10 rounded-full border border-white/10 flex items-center justify-center transition-transform duration-500 shrink-0 ${
                  activeFaq === faq.id ? 'rotate-180 bg-blue-600 border-blue-400' : 'bg-slate-800'
                }`}
              >
                <i className={`fas ${activeFaq === faq.id ? 'fa-minus' : 'fa-plus'} text-[10px]`}></i>
              </div>
            </div>

            {activeFaq === faq.id && (
              <div className="mt-8 animate-in slide-in-from-top-4 duration-300">
                <p className="text-slate-400 text-base leading-relaxed italic border-l-2 border-blue-500/50 pl-6 mb-8">
                  "{faq.answer}"
                </p>
                <div className="flex flex-wrap gap-2">
                  {faq.keywords.map(kw => (
                    <span
                      key={kw}
                      className="text-[9px] font-orbitron text-blue-500/60 bg-blue-500/5 px-3 py-1 rounded-full border border-blue-500/10 uppercase tracking-widest"
                    >
                      #{kw.replace(/\s+/g, '')}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="mt-20 p-10 bg-blue-900/10 border border-blue-500/20 rounded-[40px] text-center relative overflow-hidden">
        <div className="absolute top-0 left-0 w-full h-full bg-[radial-gradient(circle_at_center,rgba(59,130,246,0.1)_0,transparent_100%)] pointer-events-none"></div>
        <h4 className="text-sm font-orbitron text-white mb-4 uppercase tracking-[0.2em]">Have a Greasy-Hand Question?</h4>
        <p className="text-slate-400 text-xs mb-8 max-w-lg mx-auto leading-relaxed">
          NEXus is listening. Our Voice Search silo is built on neighborly questions, not corporate keywords.
        </p>
        <button
          onClick={() => onOpenCompanion?.()}
          className="relative z-10 bg-blue-600 hover:bg-blue-500 text-white font-orbitron text-[10px] font-bold px-10 py-4 rounded-2xl tracking-[0.2em] shadow-xl shadow-blue-600/20 transition-all active:scale-95"
        >
          <i className="fas fa-microphone mr-2"></i> ASK NEXUS NOW
        </button>
      </div>
    </div>
  );
};

export default FaqView;
