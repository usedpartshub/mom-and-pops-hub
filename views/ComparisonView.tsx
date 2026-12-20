
import React, { useState } from 'react';
import { NicheType, NICHES } from '../types';

interface ComparisonViewProps {
  onSelectTier?: (tier: string, niche: NicheType) => void;
  onAdminHandshake?: (key: string) => void;
}

const ComparisonView: React.FC<ComparisonViewProps> = ({ onSelectTier, onAdminHandshake }) => {
  const [showHandshake, setShowHandshake] = useState(false);
  const [handshakeKey, setHandshakeKey] = useState('');
  const [handshakeNote, setHandshakeNote] = useState('');
  const [step, setStep] = useState<'niche' | 'tier'>('niche');
  const [selectedNiche, setSelectedNiche] = useState<NicheType>(NicheType.MECHANICAL);

  const submitHandshake = () => {
    onAdminHandshake?.(handshakeKey);
    setHandshakeKey('');
    setHandshakeNote('');
    setShowHandshake(false);
  };

  const handleNicheSelect = (niche: NicheType) => {
    setSelectedNiche(niche);
    setStep('tier');
  };

  return (
    <div className="view-transition space-y-16 pb-24 pt-4">
      <div className="text-center space-y-6 px-4">
        <h2 className="text-3xl md:text-5xl font-orbitron font-bold tracking-tighter uppercase leading-tight text-white">
          THE <span className="text-blue-500">{step === 'niche' ? 'SOVEREIGN' : 'RESILIENCE'}</span> {step === 'niche' ? 'NICHES' : 'DECK'}
        </h2>
        <p className="text-slate-400 max-w-2xl mx-auto text-sm md:text-base italic leading-relaxed">
          {step === 'niche' 
            ? "Select your neighborhood vertical. Every niche opens a specialized authority manifold."
            : `Initializing ${NICHES[selectedNiche].label} manifold. Choose your node level.`}
        </p>
        <div className="flex justify-center pt-4">
           <button 
            onClick={() => {
              setHandshakeNote('');
              setShowHandshake(true);
            }}
            className="bg-slate-900 border border-white/10 hover:border-blue-500 text-slate-500 hover:text-white px-10 py-4 rounded-2xl font-orbitron text-[10px] uppercase tracking-widest transition-all shadow-xl"
           >
             <i className="fas fa-fingerprint mr-2 text-blue-500"></i> HANDSHAKE AUTH
           </button>
        </div>
      </div>

      {step === 'niche' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 max-w-7xl mx-auto px-4">
          {(Object.values(NICHES)).map((niche) => (
            <div 
              key={niche.id}
              onClick={() => handleNicheSelect(niche.id)}
              className="bg-slate-900 border border-white/5 rounded-[40px] p-10 flex flex-col items-center text-center cursor-pointer hover:border-blue-500 transition-all group shadow-2xl"
            >
              <div className="w-20 h-20 rounded-3xl bg-blue-600/10 flex items-center justify-center mb-6 border border-blue-500/20 group-hover:scale-110 transition-transform">
                <i className={`${niche.icon} text-3xl text-blue-500`}></i>
              </div>
              <h4 className="text-xl font-orbitron font-bold text-white uppercase tracking-tighter mb-2">{niche.label}</h4>
              <p className="text-xs text-slate-500 italic mb-8 leading-relaxed">"{niche.description}"</p>
              <div className="flex flex-wrap justify-center gap-2">
                {niche.categories.slice(0, 4).map(cat => (
                  <span key={cat} className="text-[8px] font-orbitron bg-white/5 text-slate-400 px-3 py-1 rounded-full uppercase tracking-widest">{cat}</span>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 max-w-7xl mx-auto px-4">
          <TierCard 
            name="THE HOBBYIST" price="FREE" 
            desc="Weekend signal management. Manual vault access."
            features={['Manual Vault', 'Regional Signal', 'Knowledge Base']}
            onSelect={() => onSelectTier?.('hobbyist', selectedNiche)}
          />
          <TierCard 
            name="PROFESSIONAL" price="$29" recommended
            desc="The niche authority. SEO Silo tools included."
            features={['Silo Creator', 'Ad Studio', 'NEXus Priority']}
            onSelect={() => onSelectTier?.('professional', selectedNiche)}
          />
          <TierCard 
            name="HUB OWNER" price="$99" 
            desc="Managing teams and regional authority."
            features={['Team Hub', 'Financial Manifold', 'Vortex Control']}
            onSelect={() => onSelectTier?.('business', selectedNiche)}
          />
          <TierCard 
            name="ENTERPRISE" price="CUSTOM"
            desc="Mass ingestion for corporate node takeover."
            features={['Bulk API', 'Signal Cloaking', 'Integrity Audit']}
            onSelect={() => {
              setHandshakeNote('Enterprise access requires Architect verification. Enter your Handshake Key below.');
              setShowHandshake(true);
            }}
            accent="indigo"
          />
        </div>
      )}

      {showHandshake && (
        <div className="fixed inset-0 z-[5000] bg-black/95 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-blue-500/30 p-10 rounded-[40px] w-full max-w-md text-center space-y-8 shadow-2xl animate-in zoom-in-95">
             <div className="w-20 h-20 bg-blue-600/10 rounded-3xl flex items-center justify-center mx-auto border border-blue-500/20">
                <i className="fas fa-key text-blue-500 text-3xl"></i>
             </div>
             <div>
                <h3 className="text-xl font-orbitron font-bold text-white uppercase tracking-tighter mb-2">IDENTIFICATION</h3>
                <p className="text-[10px] text-slate-500 font-orbitron uppercase tracking-widest">
                  {handshakeNote || 'Verify Signal for Mastermind Access'}
                </p>
             </div>
             <input 
                type="password" placeholder="SIGNAL KEY..."
                className="w-full bg-black border border-white/10 rounded-2xl px-6 py-5 text-center text-sm font-orbitron tracking-[0.4em] outline-none focus:border-blue-500 text-blue-400 placeholder:text-slate-800 shadow-inner uppercase"
                value={handshakeKey}
                onChange={(e) => setHandshakeKey(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && submitHandshake()}
                autoFocus
             />
             <div className="flex gap-4">
               <button onClick={() => setShowHandshake(false)} className="flex-grow text-slate-600 font-bold py-5 text-[9px] uppercase font-orbitron tracking-widest hover:text-white transition-all">ABORT</button>
               <button onClick={submitHandshake} className="flex-grow bg-blue-600 text-white font-bold py-5 rounded-2xl text-[9px] uppercase font-orbitron tracking-widest shadow-xl hover:bg-blue-500 transition-all">VERIFY</button>
             </div>
          </div>
        </div>
      )}
    </div>
  );
};

const TierCard = ({ name, price, desc, features, recommended, onSelect, accent = "blue" }: any) => (
  <div 
    onClick={onSelect} 
    className={`bg-slate-900 border-2 ${recommended ? `border-blue-600` : 'border-white/5'} rounded-[40px] p-10 flex flex-col h-full cursor-pointer hover:border-blue-500 transition-all relative overflow-hidden group shadow-2xl`}
  >
    {recommended && (
      <div className="absolute top-0 right-0 bg-blue-600 text-white text-[8px] font-orbitron font-bold px-6 py-2 uppercase tracking-widest rounded-bl-2xl">
        RECOMMENDED
      </div>
    )}
    <h4 className="text-[10px] font-orbitron text-slate-500 mb-2 uppercase tracking-widest font-black">{name}</h4>
    <div className="flex items-baseline gap-1 mb-6">
      <span className="text-4xl font-black font-orbitron text-white">{price}</span>
      <span className="text-[10px] text-slate-500 font-orbitron">/ NODE</span>
    </div>
    <p className="text-xs text-slate-400 italic mb-10 leading-relaxed">"{desc}"</p>
    <ul className="space-y-4 flex-grow mb-12">
      {features.map((f: string, i: number) => (
        <li key={i} className="flex items-start gap-3 text-xs text-slate-300">
          <i className="fas fa-check-circle mt-0.5 text-blue-500"></i> 
          <span>{f}</span>
        </li>
      ))}
    </ul>
    <button className={`w-full py-5 rounded-2xl font-orbitron font-bold text-[10px] uppercase tracking-widest transition-all ${recommended ? `bg-blue-600 text-white` : 'bg-slate-800 text-slate-400 hover:text-white'}`}>
      INITIALIZE
    </button>
  </div>
);

export default ComparisonView;
