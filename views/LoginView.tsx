
import React, { useState } from 'react';
import { motion } from 'motion/react';

interface LoginViewProps {
  onLogin: (subdomain: string) => void;
  onBack: () => void;
}

const LoginView: React.FC<LoginViewProps> = ({ onLogin, onBack }) => {
  const [subdomain, setSubdomain] = useState('');
  const [handshakeKey, setHandshakeKey] = useState('');
  const [error, setError] = useState('');
  const [loginMode, setLoginMode] = useState<'subdomain' | 'handshake'>('subdomain');

  const handleLogin = () => {
    if (loginMode === 'subdomain') {
      if (!subdomain) {
        setError('PLEASE ENTER YOUR SUBDOMAIN TO SYNC.');
        return;
      }
      onLogin(subdomain);
    } else {
      if (!handshakeKey) {
        setError('PLEASE ENTER YOUR HANDSHAKE KEY.');
        return;
      }
      onLogin(handshakeKey);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-[#050505] text-white">
      <div className="max-w-md w-full space-y-12">
        <div className="text-center space-y-4">
          <div className="inline-block bg-blue-600/20 border border-blue-500/30 p-4 rounded-3xl mb-4">
            <i className="fas fa-satellite-dish text-4xl text-blue-500"></i>
          </div>
          <h2 className="text-4xl md:text-5xl font-orbitron font-black uppercase tracking-tighter">Node <span className="text-blue-600">Sync</span></h2>
          <p className="text-slate-500 font-orbitron text-[10px] uppercase tracking-widest">Re-establish handshake with your regional hub.</p>
        </div>

        <div className="bg-white/5 border border-white/10 rounded-[40px] p-10 space-y-8 shadow-2xl">
          <div className="flex gap-2 p-1 bg-black/40 rounded-xl border border-white/10">
            <button 
              onClick={() => setLoginMode('subdomain')}
              className={`flex-1 py-3 rounded-lg text-[10px] font-orbitron uppercase font-black transition-all ${loginMode === 'subdomain' ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-500 hover:text-white'}`}
            >
              Subdomain
            </button>
            <button 
              onClick={() => setLoginMode('handshake')}
              className={`flex-1 py-3 rounded-lg text-[10px] font-orbitron uppercase font-black transition-all ${loginMode === 'handshake' ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-500 hover:text-white'}`}
            >
              Handshake Key
            </button>
          </div>

          <div className="space-y-2">
            <label className="text-[10px] font-orbitron font-black text-slate-500 uppercase tracking-widest ml-4">
              {loginMode === 'subdomain' ? 'Subdomain / Hub ID' : 'Handshake Key'}
            </label>
            <input 
              type="text" 
              value={loginMode === 'subdomain' ? subdomain : handshakeKey}
              onChange={(e) => { 
                if (loginMode === 'subdomain') setSubdomain(e.target.value);
                else setHandshakeKey(e.target.value.toUpperCase());
                setError(''); 
              }}
              placeholder={loginMode === 'subdomain' ? "e.g. boissevain-parts.momandpopshub.com" : "HUB-XXXX-XXXX"}
              className="w-full bg-black/40 border border-white/10 rounded-2xl p-6 text-lg font-orbitron outline-none focus:border-blue-500 transition-all text-blue-400"
              onKeyDown={(e) => e.key === 'Enter' && handleLogin()}
            />
            {error && <p className="text-red-500 text-[8px] font-orbitron font-black uppercase tracking-widest mt-2 ml-4">{error}</p>}
          </div>

          <button 
            onClick={handleLogin}
            className="w-full bg-blue-600 hover:bg-blue-500 py-6 rounded-2xl font-orbitron font-black uppercase tracking-widest transition-all shadow-lg shadow-blue-900/40 active:scale-95"
          >
            Access Node
          </button>
        </div>

        <button 
          onClick={onBack}
          className="text-slate-500 hover:text-white transition-colors font-orbitron text-[10px] uppercase tracking-widest font-black"
        >
          <i className="fas fa-arrow-left mr-2"></i> Return to Perimeter
        </button>
      </div>
    </div>
  );
};

export default LoginView;
