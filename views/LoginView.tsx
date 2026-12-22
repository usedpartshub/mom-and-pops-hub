import React, { useState } from 'react';
import { apiLogin, apiRegister } from '../utils/api';
import { User } from '../types';

interface LoginViewProps {
  onLogin: (user: User) => void;
  onBack: () => void;
}

const LoginView: React.FC<LoginViewProps> = ({ onLogin, onBack }) => {
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    setError('');
    const cleanEmail = email.trim().toLowerCase();
    const cleanPassword = password;

    if (!cleanEmail) {
      setError('PLEASE ENTER YOUR EMAIL ADDRESS.');
      return;
    }
    if (!cleanPassword) {
      setError('PLEASE ENTER YOUR PASSWORD.');
      return;
    }
    if (cleanPassword.length < 10) {
      setError('PASSWORD MUST BE AT LEAST 10 CHARACTERS LONG.');
      return;
    }

    setLoading(true);
    try {
      if (isRegister) {
        const res = await apiRegister({
          email: cleanEmail,
          password: cleanPassword,
          displayName: displayName.trim() || cleanEmail.split('@')[0],
        });
        if (res.ok && res.user) {
          onLogin(res.user);
        } else {
          setError(res.error || 'Registration failed.');
        }
      } else {
        const res = await apiLogin({
          email: cleanEmail,
          password: cleanPassword,
        });
        if (res.ok && res.user) {
          onLogin(res.user);
        } else {
          setError(res.error || 'Login failed.');
        }
      }
    } catch (err: any) {
      setError(err.message || 'An error occurred during authentication.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-[#050505] text-white">
      <div className="max-w-md w-full space-y-12">
        <div className="text-center space-y-4">
          <div className="inline-block bg-blue-600/20 border border-blue-500/30 p-4 rounded-3xl mb-4">
            <i className="fas fa-shield-halved text-4xl text-blue-500"></i>
          </div>
          <h2 className="text-4xl md:text-5xl font-orbitron font-black uppercase tracking-tighter">
            {isRegister ? 'Create' : 'Node'} <span className="text-blue-600">{isRegister ? 'Account' : 'Login'}</span>
          </h2>
          <p className="text-slate-500 font-orbitron text-[10px] uppercase tracking-widest">
            {isRegister ? 'Establish secure credentials for regional hub access.' : 'Access your secure node session.'}
          </p>
        </div>

        <div className="bg-white/5 border border-white/10 rounded-[40px] p-10 space-y-8 shadow-2xl">
          <div className="flex gap-2 p-1 bg-black/40 rounded-xl border border-white/10">
            <button 
              type="button"
              onClick={() => { setIsRegister(false); setError(''); }}
              className={`flex-1 py-3 rounded-lg text-[10px] font-orbitron uppercase font-black transition-all ${!isRegister ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-500 hover:text-white'}`}
            >
              Sign In
            </button>
            <button 
              type="button"
              onClick={() => { setIsRegister(true); setError(''); }}
              className={`flex-1 py-3 rounded-lg text-[10px] font-orbitron uppercase font-black transition-all ${isRegister ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-500 hover:text-white'}`}
            >
              Create Account
            </button>
          </div>

          <div className="space-y-4">
            {isRegister && (
              <div className="space-y-2">
                <label className="text-[10px] font-orbitron font-black text-slate-500 uppercase tracking-widest ml-4">
                  Display Name
                </label>
                <input 
                  type="text" 
                  value={displayName}
                  onChange={(e) => { setDisplayName(e.target.value); setError(''); }}
                  placeholder="e.g. Alice's Garage"
                  className="w-full bg-black/40 border border-white/10 rounded-2xl p-5 text-base font-orbitron outline-none focus:border-blue-500 transition-all text-blue-400"
                />
              </div>
            )}

            <div className="space-y-2">
              <label className="text-[10px] font-orbitron font-black text-slate-500 uppercase tracking-widest ml-4">
                Email Address
              </label>
              <input 
                type="email" 
                value={email}
                onChange={(e) => { setEmail(e.target.value); setError(''); }}
                placeholder="you@example.com"
                className="w-full bg-black/40 border border-white/10 rounded-2xl p-5 text-base font-orbitron outline-none focus:border-blue-500 transition-all text-blue-400"
              />
            </div>

            <div className="space-y-2">
              <label className="text-[10px] font-orbitron font-black text-slate-500 uppercase tracking-widest ml-4">
                Password (min 10 chars)
              </label>
              <input 
                type="password" 
                value={password}
                onChange={(e) => { setPassword(e.target.value); setError(''); }}
                placeholder="••••••••••••"
                className="w-full bg-black/40 border border-white/10 rounded-2xl p-5 text-base font-orbitron outline-none focus:border-blue-500 transition-all text-blue-400"
                onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
              />
            </div>

            {error && <p className="text-red-500 text-[9px] font-orbitron font-black uppercase tracking-widest mt-2 ml-4">{error}</p>}
          </div>

          <button 
            type="button"
            disabled={loading}
            onClick={handleSubmit}
            className="w-full bg-blue-600 hover:bg-blue-500 py-6 rounded-2xl font-orbitron font-black uppercase tracking-widest transition-all shadow-lg shadow-blue-900/40 active:scale-95 disabled:opacity-50"
          >
            {loading ? 'Processing...' : isRegister ? 'Create Account' : 'Sign In'}
          </button>
        </div>

        <button 
          type="button"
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
