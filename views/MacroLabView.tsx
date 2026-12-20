
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { SovereignMacro, MiniContract, User, ISORequest, NicheType, NICHES } from '../types';
import { motion } from 'motion/react';
import { gemini } from '../geminiService';

const MACROS_STORAGE_KEY = 'nexus_macros';
const CONTRACTS_STORAGE_KEY = 'nexus_mini_contracts';
const MESH_OUTBOX_KEY = 'nexus_mesh_outbox';
const ISO_STORAGE_KEY = 'nexus_iso_requests';
const MACRO_RUNS_KEY = 'nexus_macro_runs';

const DEFAULT_MACROS: SovereignMacro[] = [
  {
    id: 'm1',
    name: 'ISO Job Poster',
    description: 'Standard template for neighborhood labor and repair requests.',
    template: 'I am looking for {labor_type} in {region}. Task involves {details}. Offering {budget} with target timing {deadline}.',
    fields: ['labor_type', 'region', 'details', 'budget', 'deadline'],
    category: 'marketing'
  },
  {
    id: 'm2',
    name: 'Mini Service Contract',
    description: 'Simple written agreement for local service or repair exchange.',
    template: 'AGREEMENT: {provider} will provide {service} to {client} by {deadline}. Payment/Barter: {value}. Scope notes: {terms_notes}.',
    fields: ['provider', 'client', 'service', 'deadline', 'value', 'terms_notes'],
    category: 'contract'
  },
  {
    id: 'm3',
    name: 'Mesh Broadcast',
    description: 'Low-bandwidth signal for grid-down status and resource alerts.',
    template: 'SIGNAL: {status} at {location}. Resources needed: {needs}. Contact window: {window}.',
    fields: ['status', 'location', 'needs', 'window'],
    category: 'mesh'
  },
  {
    id: 'm4',
    name: 'Barter Swap Agreement',
    description: 'Non-monetary exchange contract between two local neighbors.',
    template: 'BARTER SWAP: {party_a} trades {offer_a} to {party_b} in exchange for {offer_b}. Handoff date: {handoff_date} at {location}.',
    fields: ['party_a', 'offer_a', 'party_b', 'offer_b', 'handoff_date', 'location'],
    category: 'contract'
  },
  {
    id: 'm5',
    name: 'Parts Pickup & Core Hold',
    description: 'Track salvaged part pickups, core deposits, and return deadlines.',
    template: 'PARTS HOLD: {part_name} reserved for {buyer_name} at {pickup_location}. Total price {price}, core deposit {core_deposit} due back by {return_date}.',
    fields: ['part_name', 'buyer_name', 'pickup_location', 'price', 'core_deposit', 'return_date'],
    category: 'logistics'
  },
  {
    id: 'm6',
    name: 'Equipment Intake Check',
    description: 'Shop-floor intake summary for diagnostics, drop-offs, and quotes.',
    template: 'INTAKE: {owner_name} dropped off {equipment} on {date}. Reported symptoms: {symptoms}. Approved diagnostic cap: {cap}.',
    fields: ['owner_name', 'equipment', 'date', 'symptoms', 'cap'],
    category: 'logistics'
  },
  {
    id: 'm7',
    name: 'Tool & Gear Loan Slip',
    description: 'Neighborly tool-sharing slip with condition and return expectations.',
    template: 'TOOL LOAN: {lender} lends {tool_name} in {condition} condition to {borrower}. Must be returned by {return_date} or replaced at {replacement_value}.',
    fields: ['lender', 'tool_name', 'condition', 'borrower', 'return_date', 'replacement_value'],
    category: 'contract'
  }
];

const DEFAULT_CONTRACTS: MiniContract[] = [
  {
    id: 'mc-8821',
    isoId: 'iso-2',
    providerId: 'John D.',
    clientId: 'Robert K.',
    terms: 'AGREEMENT: John D. will build a 10x12 garden shed on existing concrete pad for Robert K. Materials provided on site. Payment/Barter: $1,200 upon completion.',
    value: '$1,200',
    status: 'signed',
    signedAt: '2026-03-14T15:30:00.000Z',
    hash: '0x8f4a91c07d2e1'
  }
];

interface MacroRunLog {
  id: string;
  macroName: string;
  channel: 'ISO Feed' | 'Mini Contract' | 'Mesh Outbox' | 'Clipboard';
  summary: string;
  timestamp: string;
}

interface MeshOutboxPacket {
  id: string;
  macroName: string;
  text: string;
  morse: string;
  createdAt: string;
}

const MORSE_TABLE: Record<string, string> = {
  A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.',
  G: '--.', H: '....', I: '..', J: '.---', K: '-.-', L: '.-..',
  M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.',
  S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-',
  Y: '-.--', Z: '--..',
  '0': '-----', '1': '.----', '2': '..---', '3': '...--', '4': '....-',
  '5': '.....', '6': '-....', '7': '--...', '8': '---..', '9': '----.'
};

function toMorse(text: string): string {
  return text
    .toUpperCase()
    .split('')
    .map(ch => (ch === ' ' ? '/' : MORSE_TABLE[ch] || ''))
    .filter(Boolean)
    .join(' ');
}

function extractPlaceholders(template: string): string[] {
  const matches = template.match(/\{([a-zA-Z0-9_]+)\}/g) || [];
  const unique: string[] = [];
  matches.forEach(token => {
    const clean = token.slice(1, -1);
    if (!unique.includes(clean)) unique.push(clean);
  });
  return unique;
}

function buildHash(seed: string): string {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `0x${(h >>> 0).toString(16).padStart(8, '0')}${Date.now().toString(16).slice(-4)}`;
}

const MacroLabView: React.FC<{
  user: User | null;
  niche?: NicheType;
  onNavigate?: (view: any) => void;
}> = ({ user, niche = NicheType.MECHANICAL, onNavigate }) => {
  const [macros, setMacros] = useState<SovereignMacro[]>(() => {
    try {
      const saved = localStorage.getItem(MACROS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_MACROS;
  });

  const [contracts, setContracts] = useState<MiniContract[]>(() => {
    try {
      const saved = localStorage.getItem(CONTRACTS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_CONTRACTS;
  });

  const [meshOutbox, setMeshOutbox] = useState<MeshOutboxPacket[]>(() => {
    try {
      const saved = localStorage.getItem(MESH_OUTBOX_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [runHistory, setRunHistory] = useState<MacroRunLog[]>(() => {
    try {
      const saved = localStorage.getItem(MACRO_RUNS_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [categoryFilter, setCategoryFilter] = useState<'all' | SovereignMacro['category']>('all');
  const [macroSearch, setMacroSearch] = useState('');
  const [selectedMacro, setSelectedMacro] = useState<SovereignMacro | null>(macros[0] || null);
  const [formData, setFormData] = useState<Record<string, string>>({});
  const [generatedOutput, setGeneratedOutput] = useState('');
  const [copiedOutput, setCopiedOutput] = useState(false);
  const [actionBanner, setActionBanner] = useState<{ text: string; targetView?: string; targetLabel?: string } | null>(null);

  // Create New Modal State
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState<SovereignMacro['category']>('marketing');
  const [newDesc, setNewDesc] = useState('');
  const [newTemplate, setNewTemplate] = useState('');
  const [aiMacroPrompt, setAiMacroPrompt] = useState('');
  const [isDraftingMacro, setIsDraftingMacro] = useState(false);
  const [createError, setCreateError] = useState('');

  // Import Modal State
  const [showImportModal, setShowImportModal] = useState(false);
  const [importPayload, setImportPayload] = useState('');
  const [importError, setImportError] = useState('');
  const importFileRef = useRef<HTMLInputElement>(null);

  // Contracts State
  const [contractFilter, setContractFilter] = useState<'all' | MiniContract['status']>('all');
  const [selectedContract, setSelectedContract] = useState<MiniContract | null>(null);
  const [contractCopied, setContractCopied] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(MACROS_STORAGE_KEY, JSON.stringify(macros));
    } catch {
      // ignore storage errors
    }
  }, [macros]);

  useEffect(() => {
    try {
      localStorage.setItem(CONTRACTS_STORAGE_KEY, JSON.stringify(contracts));
    } catch {
      // ignore storage errors
    }
  }, [contracts]);

  useEffect(() => {
    try {
      localStorage.setItem(MESH_OUTBOX_KEY, JSON.stringify(meshOutbox));
    } catch {
      // ignore storage errors
    }
  }, [meshOutbox]);

  useEffect(() => {
    try {
      localStorage.setItem(MACRO_RUNS_KEY, JSON.stringify(runHistory));
    } catch {
      // ignore storage errors
    }
  }, [runHistory]);

  const detectedCreateFields = useMemo(() => extractPlaceholders(newTemplate), [newTemplate]);

  const filteredMacros = useMemo(() => {
    const q = macroSearch.trim().toLowerCase();
    return macros.filter(m => {
      const catMatch = categoryFilter === 'all' || m.category === categoryFilter;
      const textMatch =
        !q ||
        m.name.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        m.template.toLowerCase().includes(q);
      return catMatch && textMatch;
    });
  }, [macros, categoryFilter, macroSearch]);

  const filteredContracts = useMemo(() => {
    return contracts.filter(c => contractFilter === 'all' || c.status === contractFilter);
  }, [contracts, contractFilter]);

  const selectMacroWithDefaults = (macro: SovereignMacro) => {
    setSelectedMacro(macro);
    setGeneratedOutput('');
    setActionBanner(null);
    const defaults: Record<string, string> = {};
    macro.fields.forEach(f => {
      if (f === 'provider' || f === 'party_a' || f === 'lender') {
        defaults[f] = user?.businessName || user?.name || '';
      } else if (f === 'region' || f === 'location' || f === 'pickup_location') {
        defaults[f] = user?.region || 'Boissevain';
      } else if (f === 'date') {
        defaults[f] = new Date().toLocaleDateString();
      }
    });
    setFormData(defaults);
  };

  const handleFieldChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const generate = () => {
    if (!selectedMacro) return;
    let result = selectedMacro.template;
    selectedMacro.fields.forEach(field => {
      const val = formData[field]?.trim() || `[${field}]`;
      result = result.split(`{${field}}`).join(val);
    });
    setGeneratedOutput(result);
    setActionBanner(null);
  };

  const logRun = (channel: MacroRunLog['channel'], summary: string) => {
    if (!selectedMacro) return;
    const entry: MacroRunLog = {
      id: `run-${Date.now()}`,
      macroName: selectedMacro.name,
      channel,
      summary,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
    setRunHistory(prev => [entry, ...prev].slice(0, 15));
  };

  const handleCopyOutput = () => {
    if (!generatedOutput) return;
    navigator.clipboard.writeText(generatedOutput).then(() => {
      setCopiedOutput(true);
      logRun('Clipboard', generatedOutput);
      setTimeout(() => setCopiedOutput(false), 2000);
    });
  };

  const handlePrimaryBroadcast = () => {
    if (!selectedMacro || !generatedOutput) return;

    if (selectedMacro.category === 'contract') {
      const provider = formData.provider || formData.party_a || formData.lender || user?.businessName || user?.name || 'Local Provider';
      const client = formData.client || formData.party_b || formData.borrower || 'Neighborhood Member';
      const value = formData.value || formData.offer_b || formData.replacement_value || 'Agreed Exchange';
      const newContract: MiniContract = {
        id: `mc-${Date.now().toString().slice(-4)}`,
        isoId: 'macro-lab',
        providerId: provider,
        clientId: client,
        terms: generatedOutput,
        value,
        status: 'signed',
        signedAt: new Date().toISOString(),
        hash: buildHash(generatedOutput)
      };
      setContracts(prev => [newContract, ...prev]);
      logRun('Mini Contract', `${provider} ↔ ${client} (${value})`);
      setActionBanner({ text: `Mini Contract #${newContract.id.replace('mc-', '')} signed and added below.` });
      return;
    }

    // Post to ISO Feed in localStorage
    const newIso: ISORequest = {
      id: `iso-${Date.now()}`,
      userId: user?.id || `macro-${Date.now()}`,
      userName: user?.name || 'Macro Node',
      title: formData.labor_type || formData.part_name || formData.equipment || selectedMacro.name,
      description: generatedOutput,
      budget: formData.budget || formData.price || formData.cap || 'Open Offer',
      deadline: formData.deadline || formData.return_date || 'Flexible',
      niche: user?.niche || niche,
      region: formData.region || formData.location || user?.region || 'Boissevain',
      status: 'open',
      bids: 0,
      isSurvival: selectedMacro.category === 'mesh' || generatedOutput.toLowerCase().includes('barter')
    };

    try {
      const existing = JSON.parse(localStorage.getItem(ISO_STORAGE_KEY) || '[]');
      const next = Array.isArray(existing) ? [newIso, ...existing] : [newIso];
      localStorage.setItem(ISO_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }

    logRun('ISO Feed', newIso.title);
    setActionBanner({
      text: `Posted "${newIso.title}" directly to the In Search Of board.`,
      targetView: 'iso',
      targetLabel: 'Open ISO Board'
    });
  };

  const handleExportToMesh = () => {
    if (!selectedMacro || !generatedOutput) return;
    const packet: MeshOutboxPacket = {
      id: `mesh-${Date.now()}`,
      macroName: selectedMacro.name,
      text: generatedOutput,
      morse: toMorse(generatedOutput),
      createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
    setMeshOutbox(prev => [packet, ...prev].slice(0, 12));
    logRun('Mesh Outbox', generatedOutput);
    setActionBanner({
      text: 'Encoded to low-band Mesh & Morse queue below.',
      targetView: 'mesh',
      targetLabel: 'Open Mesh Survival'
    });
  };

  const handleDownloadOutput = () => {
    if (!generatedOutput || !selectedMacro) return;
    const blob = new Blob(
      [`${selectedMacro.name.toUpperCase()}\nGenerated: ${new Date().toLocaleString()}\n\n${generatedOutput}\n`],
      { type: 'text/plain' }
    );
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${selectedMacro.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleDraftMacroWithAI = async () => {
    if (!aiMacroPrompt.trim()) return;
    setIsDraftingMacro(true);
    setCreateError('');
    try {
      const prompt = `Create a concise single-paragraph fill-in-the-blank template with curly-brace {field_name} placeholders (snake_case) for: "${aiMacroPrompt}". Return ONLY the template sentence with 3 to 6 {placeholders}.`;
      const res = await gemini.getResponse(prompt, user, 'macrolab', false, undefined, niche);
      const cleaned = res.trim().replace(/^["']|["']$/g, '');
      setNewTemplate(cleaned);
      if (!newName.trim()) {
        setNewName(aiMacroPrompt.trim().slice(0, 32));
      }
      if (!newDesc.trim()) {
        setNewDesc(`Offline template for ${aiMacroPrompt.trim()}`);
      }
    } catch {
      setCreateError('Unable to draft template via AI. You can still write your template directly below.');
    } finally {
      setIsDraftingMacro(false);
    }
  };

  const handleCreateMacro = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newTemplate.trim()) {
      setCreateError('Please enter a macro name and template.');
      return;
    }
    const fields = extractPlaceholders(newTemplate);
    if (fields.length === 0) {
      setCreateError('Include at least one {placeholder} field inside your template text (for example: {client} or {price}).');
      return;
    }
    const created: SovereignMacro = {
      id: `custom-${Date.now()}`,
      name: newName.trim(),
      description: newDesc.trim() || 'Custom neighborhood automation macro.',
      template: newTemplate.trim(),
      fields,
      category: newCategory
    };
    setMacros(prev => [created, ...prev]);
    setShowCreateModal(false);
    setNewName('');
    setNewDesc('');
    setNewTemplate('');
    setAiMacroPrompt('');
    setCreateError('');
    selectMacroWithDefaults(created);
  };

  const handleDeleteCustomMacro = (id: string) => {
    setMacros(prev => {
      const next = prev.filter(m => m.id !== id);
      if (selectedMacro?.id === id) {
        setSelectedMacro(next[0] || null);
        setGeneratedOutput('');
      }
      return next;
    });
  };

  const handleExportAllMacros = () => {
    const blob = new Blob([JSON.stringify(macros, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `hub_macros_backup_${Date.now()}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleImportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setImportError('');
    const raw = importPayload.trim();
    if (!raw) {
      setImportError('Paste JSON macro data or raw {placeholder} template text first.');
      return;
    }

    try {
      const parsed = JSON.parse(raw);
      const list = Array.isArray(parsed) ? parsed : [parsed];
      const valid: SovereignMacro[] = list
        .filter((item: any) => item && typeof item.template === 'string')
        .map((item: any, idx: number) => ({
          id: `imp-${Date.now()}-${idx}`,
          name: item.name || `Imported Macro ${idx + 1}`,
          description: item.description || 'Imported offline automation template.',
          template: item.template,
          fields: Array.isArray(item.fields) && item.fields.length > 0 ? item.fields : extractPlaceholders(item.template),
          category: ['marketing', 'logistics', 'contract', 'mesh'].includes(item.category) ? item.category : 'marketing'
        }));

      if (valid.length === 0) {
        setImportError('JSON did not contain a valid "template" field.');
        return;
      }

      setMacros(prev => [...valid, ...prev]);
      selectMacroWithDefaults(valid[0]);
      setImportPayload('');
      setShowImportModal(false);
    } catch {
      // Fallback: treat plain text containing {fields} as a quick imported template
      const fields = extractPlaceholders(raw);
      if (fields.length === 0) {
        setImportError('Input must be valid JSON or contain at least one {field_name} placeholder.');
        return;
      }
      const quickMacro: SovereignMacro = {
        id: `imp-${Date.now()}`,
        name: 'Quick Imported Macro',
        description: 'Imported directly from plain text template.',
        template: raw,
        fields,
        category: 'marketing'
      };
      setMacros(prev => [quickMacro, ...prev]);
      selectMacroWithDefaults(quickMacro);
      setImportPayload('');
      setShowImportModal(false);
    }
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImportPayload(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const handleUpdateContractStatus = (contractId: string, status: MiniContract['status']) => {
    setContracts(prev => prev.map(c => (c.id === contractId ? { ...c, status } : c)));
    if (selectedContract?.id === contractId) {
      setSelectedContract(prev => (prev ? { ...prev, status } : null));
    }
  };

  const handleDownloadContract = (contract: MiniContract) => {
    const body = [
      `MOM AND POP'S HUB — MINI CONTRACT RECORD`,
      `==========================================`,
      `CONTRACT ID: ${contract.id.toUpperCase()}`,
      `STATUS: ${contract.status.toUpperCase()}`,
      `PROVIDER: ${contract.providerId}`,
      `CLIENT: ${contract.clientId}`,
      `VALUE / BARTER: ${contract.value}`,
      `SIGNED AT: ${contract.signedAt || 'Pending'}`,
      `VERIFICATION HASH: ${contract.hash}`,
      ``,
      `AGREED TERMS`,
      `${contract.terms}`,
      ``
    ].join('\n');
    const blob = new Blob([body], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${contract.id}_terms.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="p-6 space-y-10 max-w-7xl mx-auto pb-24">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
        <div>
          <h2 className="text-4xl font-orbitron font-black text-white uppercase tracking-tighter">
            MACRO <span className="text-blue-600">LAB</span>
          </h2>
          <p className="text-slate-500 font-orbitron text-[10px] uppercase tracking-widest mt-2">
            Offline-first automation. Custom templates, ISO publishing, Mesh Morse encoding & mini contracts.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            onClick={handleExportAllMacros}
            className="bg-white/5 hover:bg-white/10 text-slate-300 px-5 py-4 rounded-2xl font-orbitron font-black text-xs uppercase tracking-widest transition-all border border-white/10 whitespace-nowrap"
            title="Backup all macros to JSON"
          >
            <i className="fas fa-download mr-2"></i> Export All
          </button>
          <button
            onClick={() => {
              setImportError('');
              setShowImportModal(true);
            }}
            className="bg-white/5 hover:bg-white/10 text-white px-7 py-4 rounded-2xl font-orbitron font-black text-xs uppercase tracking-widest transition-all border border-white/10 whitespace-nowrap"
          >
            Import Macro
          </button>
          <button
            onClick={() => {
              setCreateError('');
              setShowCreateModal(true);
            }}
            className="bg-blue-600 hover:bg-blue-500 text-white px-7 py-4 rounded-2xl font-orbitron font-black text-xs uppercase tracking-widest transition-all shadow-lg shadow-blue-900/20 whitespace-nowrap"
          >
            Create New
          </button>
        </div>
      </div>

      {/* Main Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Macro Library */}
        <div className="space-y-4">
          <div className="flex items-center justify-between px-2">
            <h3 className="text-xs font-orbitron font-black text-slate-500 uppercase tracking-widest">
              Available Macros ({filteredMacros.length})
            </h3>
          </div>

          <input
            type="text"
            value={macroSearch}
            onChange={(e) => setMacroSearch(e.target.value)}
            placeholder="Filter macros..."
            className="w-full bg-white/5 border border-white/10 rounded-2xl px-4 py-3 text-xs text-white outline-none focus:border-blue-500"
          />

          <div className="flex flex-wrap gap-1.5">
            {(['all', 'marketing', 'contract', 'logistics', 'mesh'] as const).map(cat => (
              <button
                key={cat}
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1.5 rounded-xl text-[9px] font-orbitron uppercase tracking-widest border transition-all ${
                  categoryFilter === cat
                    ? 'bg-blue-600 border-blue-500 text-white'
                    : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="space-y-3 max-h-[620px] overflow-y-auto custom-scrollbar pr-1">
            {filteredMacros.map(macro => {
              const isCustom = !DEFAULT_MACROS.some(d => d.id === macro.id);
              return (
                <div
                  key={macro.id}
                  onClick={() => selectMacroWithDefaults(macro)}
                  className={`w-full text-left p-5 rounded-[28px] border transition-all cursor-pointer group ${
                    selectedMacro?.id === macro.id
                      ? 'bg-blue-600/10 border-blue-500/50'
                      : 'bg-[#0a0a0c] border-white/5 hover:border-white/15'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs shrink-0 ${
                        macro.category === 'contract'
                          ? 'bg-emerald-600/20 text-emerald-400'
                          : macro.category === 'mesh'
                            ? 'bg-amber-600/20 text-amber-400'
                            : macro.category === 'logistics'
                              ? 'bg-indigo-600/20 text-indigo-400'
                              : 'bg-blue-600/20 text-blue-400'
                      }`}>
                        <i className={`fas ${
                          macro.category === 'contract'
                            ? 'fa-file-contract'
                            : macro.category === 'mesh'
                              ? 'fa-tower-broadcast'
                              : macro.category === 'logistics'
                                ? 'fa-boxes-stacked'
                                : 'fa-bolt'
                        }`}></i>
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-orbitron font-black text-white uppercase tracking-tight truncate">{macro.name}</div>
                        <div className="text-[9px] font-mono text-slate-500 uppercase">{macro.category} · {macro.fields.length} fields</div>
                      </div>
                    </div>
                    {isCustom && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteCustomMacro(macro.id);
                        }}
                        title="Delete custom macro"
                        className="text-slate-600 hover:text-red-400 p-1 transition-colors shrink-0"
                      >
                        <i className="fas fa-trash text-xs"></i>
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">{macro.description}</p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Editor */}
        <div className="lg:col-span-2 space-y-8">
          {selectedMacro ? (
            <motion.div
              key={selectedMacro.id}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              className="bg-[#0a0a0c] border border-white/10 rounded-[40px] p-8 md:p-10 space-y-8"
            >
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-2xl font-orbitron font-black text-white uppercase tracking-tight">{selectedMacro.name}</h3>
                  <span className="text-[10px] font-orbitron uppercase tracking-widest text-blue-400 font-bold">
                    {selectedMacro.category} template
                  </span>
                </div>
                <div className="bg-white/5 p-4 rounded-2xl border border-white/5 font-mono text-xs text-blue-300 leading-relaxed">
                  {selectedMacro.template}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {selectedMacro.fields.map(field => (
                  <div key={field} className="space-y-2">
                    <label className="text-[10px] font-orbitron font-black text-slate-400 uppercase tracking-widest px-1">
                      {field.replace(/_/g, ' ')}
                    </label>
                    <input
                      type="text"
                      value={formData[field] || ''}
                      onChange={(e) => handleFieldChange(field, e.target.value)}
                      placeholder={`Enter ${field.replace(/_/g, ' ')}...`}
                      className="w-full bg-white/5 border border-white/10 rounded-2xl px-5 py-4 text-sm text-white outline-none focus:border-blue-500 transition-all"
                    />
                  </div>
                ))}
              </div>

              <div className="pt-6 border-t border-white/10 space-y-6">
                <div className="flex flex-wrap gap-3">
                  <button
                    onClick={generate}
                    className="flex-grow bg-blue-600 hover:bg-blue-500 text-white py-5 px-8 rounded-2xl font-orbitron font-black uppercase tracking-[0.25em] text-xs transition-all shadow-xl shadow-blue-900/20"
                  >
                    Generate Output
                  </button>
                  <button
                    onClick={() => {
                      setFormData({});
                      setGeneratedOutput('');
                      setActionBanner(null);
                    }}
                    className="bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 px-6 py-5 rounded-2xl font-orbitron font-black text-xs uppercase tracking-widest transition-all"
                  >
                    Clear
                  </button>
                </div>

                {generatedOutput && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="space-y-4"
                  >
                    <div className="bg-black/70 border border-emerald-500/30 rounded-3xl p-7 font-mono text-emerald-300 text-sm leading-relaxed relative pr-24">
                      <div className="absolute top-4 right-4 flex items-center gap-2">
                        <button
                          onClick={handleCopyOutput}
                          title="Copy to clipboard"
                          className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white text-xs transition-colors"
                        >
                          <i className={`fas ${copiedOutput ? 'fa-check text-emerald-400' : 'fa-copy'}`}></i>
                        </button>
                        <button
                          onClick={handleDownloadOutput}
                          title="Download text file"
                          className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white text-xs transition-colors"
                        >
                          <i className="fas fa-download"></i>
                        </button>
                      </div>
                      {generatedOutput}
                    </div>

                    <div className="flex flex-wrap gap-3">
                      <button
                        onClick={handlePrimaryBroadcast}
                        className="flex-grow bg-emerald-600 hover:bg-emerald-500 text-white py-4 px-6 rounded-2xl font-orbitron font-black text-[10px] uppercase tracking-widest transition-all"
                      >
                        {selectedMacro.category === 'contract' ? 'Sign & Broadcast Contract' : 'Post to ISO Feed'}
                      </button>
                      <button
                        onClick={handleExportToMesh}
                        className="bg-white/5 hover:bg-white/10 text-white px-7 py-4 rounded-2xl font-orbitron font-black text-[10px] uppercase tracking-widest transition-all border border-white/10"
                      >
                        Export to Mesh
                      </button>
                    </div>

                    {actionBanner && (
                      <div className="bg-emerald-600/15 border border-emerald-500/30 rounded-2xl px-5 py-4 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 text-xs text-emerald-300 font-medium">
                          <i className="fas fa-circle-check text-emerald-400"></i>
                          <span>{actionBanner.text}</span>
                        </div>
                        {actionBanner.targetView && onNavigate && (
                          <button
                            onClick={() => onNavigate(actionBanner.targetView)}
                            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-orbitron text-[9px] font-black uppercase tracking-widest"
                          >
                            {actionBanner.targetLabel}
                          </button>
                        )}
                      </div>
                    )}
                  </motion.div>
                )}
              </div>
            </motion.div>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-center space-y-6 opacity-30 py-20">
              <i className="fas fa-microchip text-8xl"></i>
              <div className="space-y-2">
                <h3 className="text-2xl font-orbitron font-black uppercase">Select a Macro</h3>
                <p className="text-sm font-orbitron uppercase tracking-widest">To begin offline-first task automation</p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Mini Contracts Section */}
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 px-2">
          <h3 className="text-xl font-orbitron font-black text-white uppercase tracking-tight">
            Active <span className="text-emerald-500">Mini Contracts</span> ({contracts.length})
          </h3>
          <div className="flex flex-wrap gap-2">
            {(['all', 'signed', 'completed', 'disputed'] as const).map(st => (
              <button
                key={st}
                onClick={() => setContractFilter(st)}
                className={`px-4 py-1.5 rounded-xl text-[9px] font-orbitron uppercase tracking-widest border transition-all ${
                  contractFilter === st
                    ? 'bg-emerald-600 border-emerald-400 text-white'
                    : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredContracts.map(contract => (
            <div
              key={contract.id}
              className="bg-[#0a0a0c] border border-emerald-500/20 rounded-[32px] p-8 pt-10 space-y-6 relative overflow-hidden flex flex-col justify-between"
            >
              <div className={`absolute top-0 right-0 text-[8px] font-orbitron font-black px-4 py-2 rounded-bl-2xl uppercase tracking-widest border-l border-b ${
                contract.status === 'completed'
                  ? 'bg-blue-600/20 text-blue-400 border-blue-500/20'
                  : contract.status === 'disputed'
                    ? 'bg-red-600/20 text-red-400 border-red-500/20'
                    : 'bg-emerald-600/20 text-emerald-500 border-emerald-500/20'
              }`}>
                {contract.status}
              </div>
              <div className="space-y-2">
                <div className="text-[10px] font-orbitron font-black text-slate-500 uppercase tracking-widest">
                  Contract #{contract.id.replace('mc-', '')}
                </div>
                <h4 className="text-base font-orbitron font-black text-white uppercase line-clamp-2">
                  {contract.providerId} ↔ {contract.clientId}
                </h4>
              </div>
              <div className="space-y-2.5">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">Provider:</span>
                  <span className="text-white font-bold">{contract.providerId}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">Value:</span>
                  <span className="text-emerald-400 font-bold">{contract.value}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">Mesh Hash:</span>
                  <span className="text-slate-400 font-mono">{contract.hash.slice(0, 12)}</span>
                </div>
              </div>
              <button
                onClick={() => {
                  setSelectedContract(contract);
                  setContractCopied(false);
                }}
                className="w-full bg-white/5 hover:bg-white/10 border border-white/10 text-white py-4 rounded-2xl text-[10px] font-orbitron font-black uppercase tracking-widest transition-all"
              >
                View Full Terms
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Mesh Queue & Execution Log */}
      {(meshOutbox.length > 0 || runHistory.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {meshOutbox.length > 0 && (
            <div className="bg-[#0a0a0c] border border-amber-500/20 rounded-[32px] p-8 space-y-5">
              <div className="flex items-center justify-between gap-4">
                <h4 className="text-sm font-orbitron font-black text-amber-400 uppercase tracking-widest">
                  Mesh & Morse Outbox ({meshOutbox.length})
                </h4>
                <button
                  onClick={() => setMeshOutbox([])}
                  className="text-xs text-slate-500 hover:text-white"
                >
                  Clear Queue
                </button>
              </div>
              <div className="space-y-3 max-h-64 overflow-y-auto custom-scrollbar pr-1">
                {meshOutbox.map(packet => (
                  <div key={packet.id} className="bg-black/60 border border-white/10 rounded-2xl p-4 space-y-2">
                    <div className="flex justify-between text-[10px] text-slate-400 font-orbitron">
                      <span>{packet.macroName}</span>
                      <span>{packet.createdAt}</span>
                    </div>
                    <div className="text-xs text-white">{packet.text}</div>
                    <div className="text-[11px] font-mono text-emerald-400 break-all">{packet.morse}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {runHistory.length > 0 && (
            <div className="bg-[#0a0a0c] border border-white/10 rounded-[32px] p-8 space-y-5">
              <div className="flex items-center justify-between gap-4">
                <h4 className="text-sm font-orbitron font-black text-blue-400 uppercase tracking-widest">
                  Recent Macro Runs ({runHistory.length})
                </h4>
                <button
                  onClick={() => setRunHistory([])}
                  className="text-xs text-slate-500 hover:text-white"
                >
                  Clear Log
                </button>
              </div>
              <div className="space-y-3 max-h-64 overflow-y-auto custom-scrollbar pr-1">
                {runHistory.map(run => (
                  <div key={run.id} className="bg-white/5 border border-white/10 rounded-2xl p-4 flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="text-xs font-bold text-white truncate">{run.macroName} · {run.channel}</div>
                      <p className="text-xs text-slate-400 line-clamp-2">{run.summary}</p>
                    </div>
                    <span className="text-[10px] font-mono text-slate-500 shrink-0">{run.timestamp}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Create New Macro Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-[2000] bg-black/90 backdrop-blur-xl flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-[#0a0a0c] border border-blue-500/30 rounded-[36px] w-full max-w-2xl p-8 md:p-10 space-y-6 my-auto shadow-2xl animate-in zoom-in-95">
            <div className="flex justify-between items-start gap-4">
              <div>
                <h3 className="text-2xl font-orbitron font-black text-white uppercase tracking-tight">
                  Create New <span className="text-blue-500">Macro</span>
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Use curly braces like {'{client}'} or {'{budget}'} to create automatic input fields.
                </p>
              </div>
              <button
                onClick={() => setShowCreateModal(false)}
                className="w-11 h-11 rounded-full bg-white/5 border border-white/10 text-slate-400 hover:text-white flex items-center justify-center"
              >
                <i className="fas fa-times"></i>
              </button>
            </div>

            {createError && (
              <div className="bg-red-950/40 border border-red-500/40 text-red-300 text-xs px-4 py-3 rounded-xl">
                {createError}
              </div>
            )}

            <div className="bg-indigo-600/10 border border-indigo-500/20 rounded-2xl p-4 space-y-3">
              <div className="text-[10px] font-orbitron uppercase tracking-widest text-indigo-300 font-bold">
                Optional AI Template Assistant
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={aiMacroPrompt}
                  onChange={(e) => setAiMacroPrompt(e.target.value)}
                  placeholder="Describe workflow, e.g. Snow plow seasonal driveway agreement"
                  className="flex-grow bg-black/40 border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white outline-none focus:border-indigo-400"
                />
                <button
                  type="button"
                  onClick={handleDraftMacroWithAI}
                  disabled={isDraftingMacro || !aiMacroPrompt.trim()}
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-orbitron text-[10px] font-black uppercase tracking-widest disabled:opacity-50 whitespace-nowrap"
                >
                  {isDraftingMacro ? <i className="fas fa-sync fa-spin"></i> : 'Generate Template'}
                </button>
              </div>
            </div>

            <form onSubmit={handleCreateMacro} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400 font-bold">Macro Name</label>
                  <input
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. Roadside Rescue Slip"
                    className="w-full bg-white/5 border border-white/10 rounded-2xl px-4 py-3 text-sm text-white outline-none focus:border-blue-500"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400 font-bold">Category</label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as SovereignMacro['category'])}
                    className="w-full bg-slate-900 border border-white/10 rounded-2xl px-4 py-3 text-sm text-white outline-none"
                  >
                    <option value="marketing">Marketing / ISO</option>
                    <option value="contract">Mini Contract</option>
                    <option value="logistics">Logistics / Intake</option>
                    <option value="mesh">Mesh Broadcast</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400 font-bold">Description</label>
                <input
                  type="text"
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Short description of when to use this macro"
                  className="w-full bg-white/5 border border-white/10 rounded-2xl px-4 py-3 text-sm text-white outline-none focus:border-blue-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-orbitron uppercase tracking-widest text-slate-400 font-bold">Template Text</label>
                <textarea
                  rows={4}
                  value={newTemplate}
                  onChange={(e) => setNewTemplate(e.target.value)}
                  placeholder="RESCUE: {driver} assisting {vehicle} near {location}. Quoted rate: {rate}."
                  className="w-full bg-white/5 border border-white/10 rounded-2xl px-4 py-3 font-mono text-xs text-blue-300 outline-none focus:border-blue-500 resize-none"
                />
                <div className="text-[10px] text-slate-400 font-mono">
                  Detected fields: {detectedCreateFields.length > 0 ? detectedCreateFields.join(', ') : 'none yet'}
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-6 py-3.5 rounded-xl bg-white/5 text-slate-300 font-orbitron text-[10px] font-black uppercase"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-7 py-3.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-orbitron text-[10px] font-black uppercase shadow-lg shadow-blue-900/30"
                >
                  Save Macro
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Import Macro Modal */}
      {showImportModal && (
        <div className="fixed inset-0 z-[2000] bg-black/90 backdrop-blur-xl flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-[#0a0a0c] border border-white/10 rounded-[36px] w-full max-w-xl p-8 space-y-5 shadow-2xl animate-in zoom-in-95">
            <div className="flex justify-between items-start gap-4">
              <div>
                <h3 className="text-xl font-orbitron font-black text-white uppercase">Import Macro</h3>
                <p className="text-xs text-slate-400 mt-1">
                  Load a backed-up JSON file or paste raw {'{field}'} template text.
                </p>
              </div>
              <button onClick={() => setShowImportModal(false)} className="text-slate-400 hover:text-white">
                <i className="fas fa-times"></i>
              </button>
            </div>

            {importError && (
              <div className="bg-red-950/40 border border-red-500/40 text-red-300 text-xs px-4 py-3 rounded-xl">
                {importError}
              </div>
            )}

            <form onSubmit={handleImportSubmit} className="space-y-4">
              <div>
                <input
                  ref={importFileRef}
                  type="file"
                  accept=".json,.txt"
                  onChange={handleImportFile}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => importFileRef.current?.click()}
                  className="w-full py-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-orbitron uppercase tracking-widest text-slate-300"
                >
                  <i className="fas fa-file-import mr-2"></i> Load from JSON / TXT File
                </button>
              </div>

              <textarea
                rows={7}
                value={importPayload}
                onChange={(e) => setImportPayload(e.target.value)}
                placeholder='Paste JSON macro or text like: "SWAP: {item_a} for {item_b} in {town}."'
                className="w-full bg-white/5 border border-white/10 rounded-2xl p-4 font-mono text-xs text-white outline-none focus:border-blue-500 resize-none"
              />

              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowImportModal(false)}
                  className="px-5 py-3 rounded-xl bg-white/5 text-slate-300 font-orbitron text-[10px] font-black uppercase"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-7 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-orbitron text-[10px] font-black uppercase"
                >
                  Import & Open
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Full Contract Terms Modal */}
      {selectedContract && (
        <div className="fixed inset-0 z-[2000] bg-black/95 backdrop-blur-2xl flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-[#0a0a0c] border border-emerald-500/30 rounded-[36px] w-full max-w-2xl p-8 md:p-10 space-y-6 my-auto shadow-2xl animate-in zoom-in-95">
            <div className="flex justify-between items-start gap-4">
              <div>
                <div className="text-[10px] font-orbitron text-emerald-400 uppercase tracking-widest font-black">
                  Contract #{selectedContract.id.replace('mc-', '')} · {selectedContract.status.toUpperCase()}
                </div>
                <h3 className="text-2xl font-orbitron font-black text-white uppercase mt-1">
                  {selectedContract.providerId} ↔ {selectedContract.clientId}
                </h3>
              </div>
              <button
                onClick={() => setSelectedContract(null)}
                className="w-11 h-11 rounded-full bg-white/5 border border-white/10 text-slate-400 hover:text-white flex items-center justify-center"
              >
                <i className="fas fa-times"></i>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div className="bg-white/5 rounded-2xl p-4 border border-white/10">
                <div className="text-slate-500 uppercase text-[9px] font-orbitron">Agreed Value</div>
                <div className="text-emerald-400 font-bold text-base mt-1">{selectedContract.value}</div>
              </div>
              <div className="bg-white/5 rounded-2xl p-4 border border-white/10">
                <div className="text-slate-500 uppercase text-[9px] font-orbitron">Signed Date</div>
                <div className="text-white font-medium mt-1">
                  {selectedContract.signedAt ? new Date(selectedContract.signedAt).toLocaleDateString() : 'Draft'}
                </div>
              </div>
              <div className="bg-white/5 rounded-2xl p-4 border border-white/10">
                <div className="text-slate-500 uppercase text-[9px] font-orbitron">Verification Hash</div>
                <div className="text-slate-300 font-mono truncate mt-1">{selectedContract.hash}</div>
              </div>
            </div>

            <div className="bg-black/60 border border-white/10 rounded-3xl p-6 text-sm text-slate-200 leading-relaxed whitespace-pre-wrap font-mono">
              {selectedContract.terms}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
              <div className="flex flex-wrap gap-2">
                {(['signed', 'completed', 'disputed'] as const).map(st => (
                  <button
                    key={st}
                    onClick={() => handleUpdateContractStatus(selectedContract.id, st)}
                    className={`px-4 py-2 rounded-xl font-orbitron text-[9px] font-black uppercase tracking-widest border transition-all ${
                      selectedContract.status === st
                        ? 'bg-emerald-600 border-emerald-400 text-white'
                        : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(selectedContract.terms);
                    setContractCopied(true);
                    setTimeout(() => setContractCopied(false), 2000);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 font-orbitron text-[10px] font-black uppercase"
                >
                  {contractCopied ? 'Copied' : 'Copy'}
                </button>
                <button
                  onClick={() => handleDownloadContract(selectedContract)}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-orbitron text-[10px] font-black uppercase"
                >
                  Download (.txt)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MacroLabView;
