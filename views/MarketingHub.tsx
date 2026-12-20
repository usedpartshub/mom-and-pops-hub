
import React, { useState, useEffect } from 'react';
import { User, PrintableTemplate, FloodedSilo, NicheType, NICHES } from '../types';
import { gemini } from '../geminiService';
import AdStudio from '../components/AdStudio';
import SiloSchedulerPanel from '../components/SiloSchedulerPanel';

const PRINTABLES_KEY = 'nexus_marketing_printables';
const EMAILS_KEY = 'nexus_marketing_emails';

const MOCK_PRINTABLES: PrintableTemplate[] = [
  { id: 'p1', type: 'flyer', title: 'Boissevain Shop Grand Opening', dimensions: '8.5 x 11', lastUsed: '2 days ago', content: 'Huge event for the neighborhood! Come see the new shop at 510 Cherry Street.' },
  { id: 'p2', type: 'business_card', title: 'Daniel\'s Master Tech Card', dimensions: '3.5 x 2', lastUsed: 'Just now', content: 'Expert 7.3 Diesel repair. Local & Reliable.' }
];

interface EmailDraft {
  id: string;
  audience: string;
  subject: string;
  body: string;
  updatedAt: string;
}

const EMAIL_PRESETS = [
  {
    id: 'grand-opening',
    label: 'Neighborhood Launch',
    audience: 'Local Neighbors',
    subject: 'Now Open Nearby — Reliable Local Service & Parts',
    body: 'Hi neighbor,\n\nWe have opened up shop right here in the area and are ready to help with fast diagnostics, honest quotes, and neighbor-first service.\n\nReply directly or stop by our Hub profile anytime if you need a hand.\n\nWarm regards,'
  },
  {
    id: 'seasonal',
    label: 'Seasonal Checkup',
    audience: 'Returning Clients',
    subject: 'Quick Seasonal Inspection Before Busy Weather Hits',
    body: 'Hello,\n\nSeasonal shifts always catch equipment off guard. We are booking quick inspection slots this week so you avoid downtime later.\n\nLet us know what day works best for you.'
  },
  {
    id: 'barter',
    label: 'Barter & Trade Callout',
    audience: 'Barter Network',
    subject: 'Open to Local Barter & Skill Swaps This Month',
    body: 'Hey neighbors,\n\nAlong with standard rates, we have space open for fair local trades—farm goods, shop supplies, or reciprocal labor.\n\nMessage us through the Hub with what you have in mind!'
  }
];

const MarketingHub: React.FC<{
  user: User | null;
  onMassIngest: (floods: FloodedSilo[]) => void;
  niche?: NicheType;
  onNavigate?: (view: any, intent?: any) => void;
}> = ({ user, onMassIngest, niche = NicheType.MECHANICAL, onNavigate }) => {
  const config = NICHES[niche];
  const [activeTab, setActiveTab] = useState<'press' | 'silos' | 'flood' | 'emails' | 'ads'>('press');

  // Press Room State
  const [printables, setPrintables] = useState<PrintableTemplate[]>(() => {
    try {
      const saved = localStorage.getItem(PRINTABLES_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return MOCK_PRINTABLES;
  });
  const [activePrintable, setActivePrintable] = useState<PrintableTemplate | null>(null);
  const [pressBusinessName, setPressBusinessName] = useState(user?.businessName || user?.name || "Mom & Pop's Hub Member");
  const [pressContactLine, setPressContactLine] = useState(user?.subdomain || user?.email || 'Boissevain, MB');
  const [pressCopied, setPressCopied] = useState(false);

  const [showNewPrintable, setShowNewPrintable] = useState(false);
  const [newPrintTitle, setNewPrintTitle] = useState('');
  const [newPrintType, setNewPrintType] = useState<'flyer' | 'business_card'>('flyer');
  const [newPrintContent, setNewPrintContent] = useState('');

  // NEXus Flood State
  const [rootKeyword, setRootKeyword] = useState(() => {
    if (user?.region && user?.niche) {
      return `${user.region} ${NICHES[user.niche].label}`;
    }
    return '';
  });
  const [isFlooding, setIsFlooding] = useState(false);
  const [floodedSilos, setFloodedSilos] = useState<FloodedSilo[]>([]);
  const [isCompiling, setIsCompiling] = useState(false);
  const [compileProgress, setCompileProgress] = useState(0);
  const [blastSuccessCount, setBlastSuccessCount] = useState<number | null>(null);

  // Emails Studio State
  const [emailAudience, setEmailAudience] = useState('Local Neighbors');
  const [emailTopic, setEmailTopic] = useState('');
  const [emailSubject, setEmailSubject] = useState(EMAIL_PRESETS[0].subject);
  const [emailBody, setEmailBody] = useState(EMAIL_PRESETS[0].body);
  const [isDraftingEmail, setIsDraftingEmail] = useState(false);
  const [emailCopied, setEmailCopied] = useState(false);
  const [emailSavedNotice, setEmailSavedNotice] = useState(false);
  const [savedEmails, setSavedEmails] = useState<EmailDraft[]>(() => {
    try {
      const saved = localStorage.getItem(EMAILS_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(PRINTABLES_KEY, JSON.stringify(printables));
    } catch {
      // ignore storage errors
    }
  }, [printables]);

  useEffect(() => {
    try {
      localStorage.setItem(EMAILS_KEY, JSON.stringify(savedEmails));
    } catch {
      // ignore storage errors
    }
  }, [savedEmails]);

  const openPressStudio = (template: PrintableTemplate) => {
    setActivePrintable({ ...template });
    setPressCopied(false);
  };

  const handleSavePrintable = () => {
    if (!activePrintable) return;
    const updated: PrintableTemplate = { ...activePrintable, lastUsed: 'Just now' };
    setPrintables(prev => prev.map(p => (p.id === updated.id ? updated : p)));
    setActivePrintable(null);
  };

  const handleCreatePrintable = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPrintTitle.trim() || !newPrintContent.trim()) return;
    const created: PrintableTemplate = {
      id: `print-${Date.now()}`,
      type: newPrintType,
      title: newPrintTitle.trim(),
      dimensions: newPrintType === 'flyer' ? '8.5 x 11' : '3.5 x 2',
      lastUsed: 'Just now',
      content: newPrintContent.trim()
    };
    setPrintables(prev => [created, ...prev]);
    setNewPrintTitle('');
    setNewPrintContent('');
    setShowNewPrintable(false);
    openPressStudio(created);
  };

  const handleCopyPressText = () => {
    if (!activePrintable) return;
    const text = `${pressBusinessName}\n${activePrintable.title}\n\n${activePrintable.content}\n\nContact: ${pressContactLine}`;
    navigator.clipboard.writeText(text).then(() => {
      setPressCopied(true);
      setTimeout(() => setPressCopied(false), 2500);
    });
  };

  const handleDownloadPressSheet = () => {
    if (!activePrintable) return;
    const esc = (val: string) =>
      val
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${esc(activePrintable.title)}</title>
<style>
  body { font-family: system-ui, sans-serif; padding: 48px; max-width: 720px; margin: 0 auto; color: #0f172a; }
  .card { border: 3px solid #0f172a; border-radius: 16px; padding: 36px; }
  .kicker { font-size: 12px; text-transform: uppercase; letter-spacing: 0.2em; color: #2563eb; font-weight: 700; }
  h1 { font-size: 32px; margin: 12px 0 8px; }
  .biz { font-size: 16px; font-weight: 700; color: #334155; margin-bottom: 20px; }
  p { font-size: 18px; line-height: 1.6; margin-bottom: 28px; }
  .footer { border-top: 1px solid #cbd5e1; padding-top: 16px; font-weight: 700; }
</style>
</head>
<body>
  <div class="card">
    <div class="kicker">${esc(config.label)} · ${esc(activePrintable.dimensions)} Print Sheet</div>
    <h1>${esc(activePrintable.title)}</h1>
    <div class="biz">${esc(pressBusinessName)}</div>
    <p>${esc(activePrintable.content)}</p>
    <div class="footer">Contact / Hub: ${esc(pressContactLine)}</div>
  </div>
</body>
</html>`;

    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${activePrintable.title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_print_sheet.html`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleFlood = async () => {
    if (!rootKeyword.trim()) return;
    setIsFlooding(true);
    setFloodedSilos([]);
    setBlastSuccessCount(null);
    try {
      const result = await gemini.generateFloodedSilos(rootKeyword, niche);
      if (result && result.silos) {
        const floods: FloodedSilo[] = result.silos.map((s: any) => ({
          id: `flood_${Math.random().toString(36).substr(2, 9)}`,
          keyword: s.keyword,
          title: s.title,
          slug: s.slug,
          action: s.action,
          pageCount: s.pageCount,
          timestamp: new Date().toISOString(),
          status: 'pending',
          deploymentStatus: 'pending'
        }));
        setFloodedSilos(floods);
      }
    } finally {
      setIsFlooding(false);
    }
  };

  const initializeMassIngest = () => {
    if (floodedSilos.length === 0) return;
    const count = floodedSilos.length;
    setIsCompiling(true);
    setCompileProgress(0);
    
    const interval = setInterval(() => {
      setCompileProgress(prev => {
        if (prev >= 100) {
          clearInterval(interval);
          onMassIngest(floodedSilos);
          setTimeout(() => {
            setIsCompiling(false);
            setFloodedSilos([]);
            setRootKeyword('');
            setBlastSuccessCount(count);
          }, 800);
          return 100;
        }
        return prev + 4;
      });
    }, 80);
  };

  const handleDraftEmailWithAI = async () => {
    const topic = emailTopic.trim() || `${config.label} services in ${user?.region || 'the neighborhood'}`;
    setIsDraftingEmail(true);
    try {
      const prompt = `Write a friendly, concise local outreach email for "${topic}" aimed at "${emailAudience}". Return plain text with the first line starting with "Subject: " followed by a blank line and the email body.`;
      const reply = await gemini.getResponse(prompt, user, 'marketing-emails', false, undefined, niche);
      const lines = reply.split('\n');
      const subjectLine = lines.find(l => l.toLowerCase().startsWith('subject:'));
      if (subjectLine) {
        setEmailSubject(subjectLine.replace(/^subject:\s*/i, '').trim());
        const bodyStart = lines.indexOf(subjectLine) + 1;
        setEmailBody(lines.slice(bodyStart).join('\n').trim());
      } else {
        setEmailSubject(`Local ${config.label}: ${topic}`);
        setEmailBody(reply.trim());
      }
    } finally {
      setIsDraftingEmail(false);
    }
  };

  const handleCopyEmail = () => {
    navigator.clipboard.writeText(`Subject: ${emailSubject}\n\n${emailBody}`).then(() => {
      setEmailCopied(true);
      setTimeout(() => setEmailCopied(false), 2500);
    });
  };

  const handleSaveEmailDraft = () => {
    if (!emailSubject.trim() || !emailBody.trim()) return;
    const draft: EmailDraft = {
      id: `email-${Date.now()}`,
      audience: emailAudience,
      subject: emailSubject.trim(),
      body: emailBody.trim(),
      updatedAt: new Date().toLocaleDateString()
    };
    setSavedEmails(prev => [draft, ...prev].slice(0, 20));
    setEmailSavedNotice(true);
    setTimeout(() => setEmailSavedNotice(false), 2500);
  };

  const handleDownloadEmail = () => {
    const content = `Audience: ${emailAudience}\nSubject: ${emailSubject}\n\n${emailBody}\n`;
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `hub_outreach_email_${Date.now()}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="p-6 max-w-7xl mx-auto animate-in fade-in slide-in-from-bottom-4 duration-500 relative min-h-[600px] pb-20">
      
      {isCompiling && (
        <div className="fixed inset-0 z-[600] bg-black/95 backdrop-blur-2xl flex flex-col items-center justify-center p-8">
           <div className="relative mb-12">
              <div className="w-48 h-48 border-4 border-blue-500/10 rounded-full flex items-center justify-center">
                 <div className="w-36 h-36 border-b-4 border-blue-500 rounded-full animate-spin"></div>
              </div>
              <div className="absolute inset-0 flex items-center justify-center">
                 <i className="fas fa-water text-blue-500 text-4xl animate-pulse"></i>
              </div>
           </div>
           <div className="text-center space-y-4">
              <h3 className="text-2xl font-orbitron font-bold text-white uppercase tracking-[0.5em]">CONTENT ENGINE: BLAST ACTIVE</h3>
              <p className="text-slate-500 text-xs font-orbitron uppercase tracking-widest">Injecting {floodedSilos.length} Silos into the regional index...</p>
           </div>
           <div className="w-full max-w-lg h-3 bg-slate-900 rounded-full overflow-hidden mt-8 border border-white/5 p-0.5">
              <div className="h-full bg-gradient-to-r from-blue-600 to-indigo-500 shadow-[0_0_25px_#3b82f6] transition-all duration-300 rounded-full" style={{ width: `${compileProgress}%` }}></div>
           </div>
        </div>
      )}

      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4 mb-8">
        <div>
          <h2 className="text-3xl md:text-4xl font-orbitron font-bold mb-2 uppercase tracking-tighter">Signal <span className="text-blue-500">Hub</span></h2>
          <p className="text-slate-400 text-sm italic">"Neighborly presence at scale. Mass ingestion and tactical projection."</p>
        </div>
        {activeTab === 'press' && (
          <button
            onClick={() => setShowNewPrintable(true)}
            className="bg-blue-600 hover:bg-blue-500 text-white px-6 py-3.5 rounded-2xl font-orbitron font-black text-[10px] uppercase tracking-widest shadow-lg shadow-blue-900/20 whitespace-nowrap"
          >
            <i className="fas fa-plus mr-2"></i> New Printable
          </button>
        )}
      </div>

      <div className="flex gap-8 border-b border-white/10 mb-10 overflow-x-auto whitespace-nowrap scrollbar-hide">
        {[
          { id: 'press', label: 'Press Room' },
          { id: 'silos', label: 'Silo Scheduler' },
          { id: 'flood', label: 'NEXus Flood' },
          { id: 'emails', label: 'Emails' },
          { id: 'ads', label: 'Ad Studio' }
        ].map((tab) => (
          <button 
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={`pb-4 text-[10px] font-orbitron uppercase tracking-widest border-b-2 transition-all whitespace-nowrap shrink-0 ${activeTab === tab.id ? 'border-blue-500 text-blue-400' : 'border-transparent text-slate-500 hover:text-white'}`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'silos' && (
        <SiloSchedulerPanel
          user={user}
          niche={niche}
          onNavigate={onNavigate}
          onSyncSilos={(posts) => {
            onMassIngest(
              posts.map((p) => ({
                id: p.id,
                keyword: p.targetKeyword,
                title: p.title,
                slug: p.slug,
                action: p.buttonLabel,
                pageCount: p.tier === 'head_hard' ? 12 : p.tier === 'medium_city' ? 6 : 3,
                timestamp: new Date().toISOString(),
                status: p.status === 'scheduled' ? 'pending' : 'deployed',
                deploymentStatus: p.status === 'scheduled' ? 'pending' : 'complete',
              }))
            );
          }}
        />
      )}

      {activeTab === 'flood' && (
        <div className="space-y-10 animate-in zoom-in-95 duration-700">
           {blastSuccessCount !== null && (
             <div className="bg-emerald-600/15 border border-emerald-500/30 rounded-3xl p-6 flex items-center justify-between gap-4">
               <div className="flex items-center gap-3 text-emerald-300 text-sm font-medium">
                 <i className="fas fa-circle-check text-emerald-400"></i>
                 <span>Mass blast complete — {blastSuccessCount} SEO silos added to your Hub index.</span>
               </div>
               <button onClick={() => setBlastSuccessCount(null)} className="text-xs text-slate-400 hover:text-white">Dismiss</button>
             </div>
           )}
           <div className="bg-[#0a0a0c] border border-blue-500/20 rounded-[40px] p-10 md:p-16 shadow-2xl relative overflow-hidden">
              <div className="absolute top-0 right-0 w-64 h-64 bg-blue-600/10 rounded-full blur-[80px] -z-10"></div>
              <div className="max-w-4xl mx-auto space-y-12">
                 <div className="text-center space-y-4">
                    <h3 className="text-3xl font-orbitron font-black text-white uppercase tracking-tighter">Automated Silo Flooding</h3>
                    <p className="text-slate-400 text-lg italic">"Input a niche target. NEXus will generate 15 hyper-specific long-tail silos for mass-page ingestion."</p>
                 </div>
                 <div className="flex flex-col md:flex-row gap-4 bg-black/40 p-3 rounded-[35px] border border-white/10 shadow-inner">
                    <input 
                      type="text" 
                      value={rootKeyword} 
                      onChange={(e) => setRootKeyword(e.target.value)} 
                      placeholder={`e.g. ${config.label} ${config.categories[0]} Boissevain...`} 
                      className="flex-grow bg-transparent px-8 py-5 text-white text-lg outline-none placeholder:text-slate-800 italic font-orbitron" 
                    />
                    <button 
                      onClick={handleFlood} 
                      disabled={isFlooding || !rootKeyword.trim()} 
                      className="bg-blue-600 hover:bg-blue-500 text-white px-12 py-5 rounded-[25px] font-orbitron font-black text-xs uppercase tracking-[0.4em] shadow-2xl transition-all active:scale-95 disabled:opacity-50 flex items-center gap-3 whitespace-nowrap"
                    >
                      {isFlooding ? <i className="fas fa-sync fa-spin"></i> : <i className="fas fa-water"></i>}
                      {isFlooding ? "ANALYZING..." : "INITIATE FLOOD"}
                    </button>
                 </div>
                 {floodedSilos.length > 0 && (
                    <div className="space-y-8 animate-in slide-in-from-bottom-8">
                       <div className="bg-black/60 border border-white/5 rounded-[40px] p-10">
                          <h4 className="text-[10px] font-orbitron text-blue-400 uppercase tracking-widest font-black mb-8 flex items-center gap-2">
                             <i className="fas fa-list-check"></i> Signal Targets Identified ({floodedSilos.length})
                          </h4>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                             {floodedSilos.map((silo, idx) => (
                               <div key={idx} className="bg-white/5 border border-white/5 p-4 rounded-2xl flex justify-between items-center group hover:border-blue-500/30 transition-all">
                                  <div className="min-w-0">
                                     <div className="text-xs font-bold text-white truncate">{silo.title}</div>
                                     <div className="text-[8px] font-orbitron text-slate-500 uppercase truncate">Volume Estimate: {silo.pageCount * 12} Nodes</div>
                                  </div>
                                  <div className="flex items-center gap-3">
                                     <span className="text-[7px] font-orbitron text-emerald-500/60 uppercase font-black">Ready</span>
                                     <i className="fas fa-circle-check text-emerald-500/40 group-hover:text-emerald-500"></i>
                                  </div>
                               </div>
                             ))}
                          </div>
                       </div>
                       <div className="flex justify-center">
                          <button 
                            onClick={initializeMassIngest} 
                            className="bg-emerald-600 hover:bg-emerald-500 text-white px-16 py-6 rounded-[30px] font-orbitron font-black text-xs uppercase tracking-[0.5em] shadow-[0_20px_50px_rgba(16,185,129,0.3)] transition-all active:scale-95 flex items-center gap-4 group"
                          >
                             <i className="fas fa-water group-hover:scale-125 transition-transform"></i> INITIATE MASS BLAST
                          </button>
                       </div>
                    </div>
                 )}
              </div>
           </div>
        </div>
      )}

      {activeTab === 'press' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 animate-in slide-in-from-bottom-4">
          {printables.map(template => (
            <div key={template.id} className="bg-[#0f0f12] border border-white/5 p-8 rounded-[40px] group hover:border-blue-500/30 transition-all relative overflow-hidden flex flex-col h-full shadow-2xl">
               <div className="flex justify-between items-start mb-8">
                  <div className="w-16 h-16 bg-blue-600/10 rounded-3xl flex items-center justify-center text-blue-400 border border-blue-500/20 shadow-inner group-hover:scale-110 transition-transform"><i className={`fas ${template.type === 'flyer' ? 'fa-file-lines' : 'fa-address-card'} text-2xl`}></i></div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-orbitron text-slate-500 uppercase tracking-widest font-bold">{template.dimensions}</span>
                    {!template.id.startsWith('p') && (
                      <button
                        onClick={() => setPrintables(prev => prev.filter(p => p.id !== template.id))}
                        title="Delete printable"
                        className="text-slate-600 hover:text-red-400 transition-colors"
                      >
                        <i className="fas fa-trash text-xs"></i>
                      </button>
                    )}
                  </div>
               </div>
               <h4 className="font-bold text-white font-orbitron text-base uppercase mb-2 group-hover:text-blue-400 transition-colors leading-tight">{template.title}</h4>
               <p className="text-[9px] text-slate-600 font-orbitron uppercase mb-8">Last activity: {template.lastUsed}</p>
               <p className="text-xs text-slate-400 italic mb-10 line-clamp-3 leading-relaxed pl-2 flex-grow">"{template.content}"</p>
               <button
                 onClick={() => openPressStudio(template)}
                 className="w-full bg-blue-600 hover:bg-blue-500 text-white py-4 rounded-2xl text-[10px] font-bold font-orbitron uppercase tracking-widest shadow-xl shadow-blue-600/20 transition-all"
               >
                 INITIALIZE PRESS
               </button>
            </div>
          ))}
        </div>
      )}

      {activeTab === 'emails' && (
        <div className="space-y-10 animate-in fade-in duration-500">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-7 bg-[#0a0a0c] border border-white/10 rounded-[36px] p-8 md:p-10 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="text-xl font-orbitron font-black text-white uppercase tracking-tight">Outreach Email Composer</h3>
                  <p className="text-xs text-slate-400 mt-1">Draft customer follow-ups, seasonal alerts, or barter invites.</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {EMAIL_PRESETS.map(preset => (
                    <button
                      key={preset.id}
                      onClick={() => {
                        setEmailAudience(preset.audience);
                        setEmailSubject(preset.subject);
                        setEmailBody(preset.body);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-orbitron uppercase tracking-wider text-slate-300"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400 font-bold">Audience</label>
                  <select
                    value={emailAudience}
                    onChange={(e) => setEmailAudience(e.target.value)}
                    className="w-full bg-slate-900 border border-white/10 rounded-2xl px-4 py-3 text-sm text-white outline-none focus:border-blue-500"
                  >
                    <option value="Local Neighbors">Local Neighbors</option>
                    <option value="Returning Clients">Returning Clients</option>
                    <option value="Barter Network">Barter Network</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400 font-bold">AI Topic Prompt (Optional)</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={emailTopic}
                      onChange={(e) => setEmailTopic(e.target.value)}
                      placeholder={`e.g. Spring ${config.categories[0]} promo`}
                      className="flex-grow bg-white/5 border border-white/10 rounded-2xl px-4 py-3 text-sm text-white outline-none focus:border-blue-500"
                    />
                    <button
                      type="button"
                      onClick={handleDraftEmailWithAI}
                      disabled={isDraftingEmail}
                      className="px-4 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-orbitron font-black uppercase tracking-widest whitespace-nowrap disabled:opacity-50"
                    >
                      {isDraftingEmail ? <i className="fas fa-sync fa-spin"></i> : 'AI Draft'}
                    </button>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400 font-bold">Subject Line</label>
                <input
                  type="text"
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 rounded-2xl px-5 py-3.5 text-sm text-white outline-none focus:border-blue-500"
                />
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400 font-bold">Message Body</label>
                <textarea
                  rows={8}
                  value={emailBody}
                  onChange={(e) => setEmailBody(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 rounded-2xl px-5 py-4 text-sm text-white outline-none focus:border-blue-500 resize-y leading-relaxed"
                />
              </div>

              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  onClick={handleCopyEmail}
                  className="px-6 py-3.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-orbitron text-[10px] font-black uppercase tracking-widest"
                >
                  <i className={`fas ${emailCopied ? 'fa-check' : 'fa-copy'} mr-2`}></i>
                  {emailCopied ? 'Copied' : 'Copy Email'}
                </button>
                <button
                  onClick={handleSaveEmailDraft}
                  className="px-6 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-orbitron text-[10px] font-black uppercase tracking-widest"
                >
                  <i className={`fas ${emailSavedNotice ? 'fa-check' : 'fa-bookmark'} mr-2`}></i>
                  {emailSavedNotice ? 'Saved' : 'Save Draft'}
                </button>
                <button
                  onClick={handleDownloadEmail}
                  className="px-6 py-3.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 font-orbitron text-[10px] font-black uppercase tracking-widest"
                >
                  <i className="fas fa-download mr-2"></i> Export (.txt)
                </button>
              </div>
            </div>

            <div className="lg:col-span-5 space-y-6">
              <div className="bg-slate-900/60 border border-white/10 rounded-[36px] p-8 space-y-5">
                <div className="text-[10px] font-orbitron uppercase tracking-widest text-blue-400 font-black">Live Reader Preview</div>
                <div className="bg-white text-slate-900 rounded-2xl p-6 space-y-4 shadow-xl">
                  <div className="border-b border-slate-200 pb-3 space-y-1">
                    <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">To: {emailAudience}</div>
                    <div className="text-base font-bold text-slate-900">{emailSubject || '(No subject)'}</div>
                  </div>
                  <div className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed min-h-[160px]">
                    {emailBody}
                  </div>
                  <div className="pt-3 border-t border-slate-100 text-xs text-slate-500">
                    {pressBusinessName} · {pressContactLine}
                  </div>
                </div>
              </div>

              <div className="bg-[#0a0a0c] border border-white/10 rounded-[36px] p-8 space-y-4">
                <h4 className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400 font-black">
                  Saved Drafts ({savedEmails.length})
                </h4>
                {savedEmails.length === 0 ? (
                  <p className="text-xs text-slate-500">No saved drafts yet. Click Save Draft to keep templates handy.</p>
                ) : (
                  <div className="space-y-3 max-h-60 overflow-y-auto custom-scrollbar pr-1">
                    {savedEmails.map(draft => (
                      <div
                        key={draft.id}
                        onClick={() => {
                          setEmailAudience(draft.audience);
                          setEmailSubject(draft.subject);
                          setEmailBody(draft.body);
                        }}
                        className="p-4 rounded-2xl bg-white/5 border border-white/10 hover:border-blue-500/40 cursor-pointer flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">{draft.subject}</div>
                          <div className="text-[10px] text-slate-500">{draft.audience} · {draft.updatedAt}</div>
                        </div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setSavedEmails(prev => prev.filter(item => item.id !== draft.id));
                          }}
                          className="text-slate-600 hover:text-red-400 shrink-0"
                          title="Delete draft"
                        >
                          <i className="fas fa-trash text-xs"></i>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'ads' && (
        <div className="animate-in fade-in duration-500">
          <AdStudio niche={niche} />
        </div>
      )}

      {/* Press Room Sheet Editor Modal */}
      {activePrintable && (
        <div className="fixed inset-0 z-[2000] bg-black/90 backdrop-blur-xl flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-[#0a0a0c] border border-blue-500/30 rounded-[36px] w-full max-w-4xl p-8 md:p-10 space-y-6 my-auto shadow-2xl animate-in zoom-in-95">
            <div className="flex justify-between items-start gap-4">
              <div>
                <h3 className="text-2xl font-orbitron font-black text-white uppercase tracking-tight">
                  Press Room <span className="text-blue-500">Customizer</span>
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Format size: {activePrintable.dimensions} ({activePrintable.type === 'flyer' ? 'Flyer' : 'Business Card'})
                </p>
              </div>
              <button
                onClick={() => setActivePrintable(null)}
                className="w-11 h-11 rounded-full bg-white/5 border border-white/10 text-slate-400 hover:text-white flex items-center justify-center"
              >
                <i className="fas fa-times"></i>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400 font-bold">Headline</label>
                  <input
                    type="text"
                    value={activePrintable.title}
                    onChange={(e) => setActivePrintable({ ...activePrintable, title: e.target.value })}
                    className="w-full bg-white/5 border border-white/10 rounded-2xl px-4 py-3 text-sm text-white outline-none focus:border-blue-500"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400 font-bold">Business / Shop Name</label>
                  <input
                    type="text"
                    value={pressBusinessName}
                    onChange={(e) => setPressBusinessName(e.target.value)}
                    className="w-full bg-white/5 border border-white/10 rounded-2xl px-4 py-3 text-sm text-white outline-none focus:border-blue-500"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400 font-bold">Contact / Hub Link</label>
                  <input
                    type="text"
                    value={pressContactLine}
                    onChange={(e) => setPressContactLine(e.target.value)}
                    className="w-full bg-white/5 border border-white/10 rounded-2xl px-4 py-3 text-sm text-white outline-none focus:border-blue-500"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400 font-bold">Message Body</label>
                  <textarea
                    rows={4}
                    value={activePrintable.content}
                    onChange={(e) => setActivePrintable({ ...activePrintable, content: e.target.value })}
                    className="w-full bg-white/5 border border-white/10 rounded-2xl px-4 py-3 text-sm text-white outline-none focus:border-blue-500 resize-none"
                  />
                </div>
              </div>

              <div className="bg-white text-slate-900 rounded-3xl p-8 border-4 border-slate-900 shadow-2xl space-y-5">
                <div className="text-[10px] font-orbitron font-black uppercase tracking-widest text-blue-600">
                  {config.label} · {activePrintable.dimensions} Print Preview
                </div>
                <h4 className="text-2xl font-black uppercase tracking-tight leading-tight text-slate-900">
                  {activePrintable.title}
                </h4>
                <div className="text-sm font-bold text-slate-600">{pressBusinessName}</div>
                <p className="text-sm text-slate-800 leading-relaxed min-h-[80px]">{activePrintable.content}</p>
                <div className="pt-4 border-t border-slate-200 text-xs font-bold text-slate-700">
                  {pressContactLine}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap justify-between gap-3 pt-2 border-t border-white/10">
              <div className="flex flex-wrap gap-3">
                <button
                  onClick={handleCopyPressText}
                  className="px-5 py-3.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 font-orbitron text-[10px] font-black uppercase tracking-widest"
                >
                  <i className={`fas ${pressCopied ? 'fa-check' : 'fa-copy'} mr-2`}></i>
                  {pressCopied ? 'Copied' : 'Copy Text'}
                </button>
                <button
                  onClick={handleDownloadPressSheet}
                  className="px-5 py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-orbitron text-[10px] font-black uppercase tracking-widest"
                >
                  <i className="fas fa-download mr-2"></i> Download Print Sheet
                </button>
              </div>
              <button
                onClick={handleSavePrintable}
                className="px-7 py-3.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-orbitron text-[10px] font-black uppercase tracking-widest"
              >
                Save & Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* New Printable Modal */}
      {showNewPrintable && (
        <div className="fixed inset-0 z-[2000] bg-black/90 backdrop-blur-xl flex items-center justify-center p-4">
          <div className="bg-[#0a0a0c] border border-white/10 rounded-[36px] w-full max-w-lg p-8 space-y-5 shadow-2xl animate-in zoom-in-95">
            <div className="flex justify-between items-center">
              <h3 className="text-xl font-orbitron font-black text-white uppercase">Create Printable</h3>
              <button onClick={() => setShowNewPrintable(false)} className="text-slate-400 hover:text-white">
                <i className="fas fa-times"></i>
              </button>
            </div>
            <form onSubmit={handleCreatePrintable} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400 font-bold">Format</label>
                <select
                  value={newPrintType}
                  onChange={(e) => setNewPrintType(e.target.value as 'flyer' | 'business_card')}
                  className="w-full bg-slate-900 border border-white/10 rounded-2xl px-4 py-3 text-sm text-white outline-none"
                >
                  <option value="flyer">Shop Flyer (8.5 x 11)</option>
                  <option value="business_card">Business Card (3.5 x 2)</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400 font-bold">Title</label>
                <input
                  type="text"
                  required
                  value={newPrintTitle}
                  onChange={(e) => setNewPrintTitle(e.target.value)}
                  placeholder="e.g. Weekend Diagnostic Special"
                  className="w-full bg-white/5 border border-white/10 rounded-2xl px-4 py-3 text-sm text-white outline-none focus:border-blue-500"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400 font-bold">Copy</label>
                <textarea
                  rows={4}
                  required
                  value={newPrintContent}
                  onChange={(e) => setNewPrintContent(e.target.value)}
                  placeholder="Write your flyer or card offer..."
                  className="w-full bg-white/5 border border-white/10 rounded-2xl px-4 py-3 text-sm text-white outline-none focus:border-blue-500 resize-none"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setShowNewPrintable(false)} className="px-5 py-3 rounded-xl bg-white/5 text-slate-300 font-orbitron text-[10px] font-black uppercase">Cancel</button>
                <button type="submit" className="px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-orbitron text-[10px] font-black uppercase">Create & Open</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default MarketingHub;
