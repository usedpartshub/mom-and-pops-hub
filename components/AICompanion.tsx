import React, { useState, useEffect, useRef, useCallback } from 'react';
import { User, NEXusEffectMode, UserRole, ForumTier, NicheType, NICHES } from '../types';
import { GoogleGenAI, Modality, LiveServerMessage, Blob } from "@google/genai";
import { gemini, INHOUSE_SECRET } from '../geminiService';

// Manual implementation of encode and decode
function encode(bytes: Uint8Array) {
  let binary = '';
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function decode(base64: string) {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = binaryString.charCodeAt(i);
  return bytes;
}

function createBlob(data: Float32Array): Blob {
  const l = data.length;
  const int16 = new Int16Array(l);
  for (let i = 0; i < l; i++) {
    int16[i] = data[i] * 32768;
  }
  return {
    data: encode(new Uint8Array(int16.buffer)),
    mimeType: 'audio/pcm;rate=16000',
  };
}

async function decodeAudioData(data: Uint8Array, ctx: AudioContext, sampleRate: number, numChannels: number): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer);
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);
  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
  }
  return buffer;
}

const AICompanion: React.FC<{ user: User | null, isDemo: boolean, viewContext: string, dummyMode?: boolean, niche?: NicheType, openTrigger?: number }> = ({ user, isDemo, viewContext, dummyMode = false, niche = NicheType.MECHANICAL, openTrigger = 0 }) => {
  const config = NICHES[niche];
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<any[]>([]);
  const [input, setInput] = useState('');
  const [isLiveActive, setIsLiveActive] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [pendingFile, setPendingFile] = useState<{ name: string, data: string, mimeType: string } | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [hasApiKey, setHasApiKey] = useState(false);
  const [usePaidSignal, setUsePaidSignal] = useState(gemini.isPaidSignalEnabled());
  const [puterConnected, setPuterConnected] = useState(false);
  const [puterUsername, setPuterUsername] = useState<string | null>(null);
  const [isConnectingPuter, setIsConnectingPuter] = useState(false);

  const syncPuterStatus = useCallback(async () => {
    const signedIn = gemini.isPuterSignedIn();
    setPuterConnected(signedIn);
    if (signedIn) {
      const pUser = await gemini.getPuterUser();
      setPuterUsername(pUser?.username || null);
    } else {
      setPuterUsername(null);
    }
  }, []);

  useEffect(() => {
    if (openTrigger > 0) {
      setIsOpen(true);
    }
  }, [openTrigger]);

  useEffect(() => {
    syncPuterStatus();
  }, [isOpen, syncPuterStatus]);

  // Check for API Key on startup
  useEffect(() => {
    const checkKey = async () => {
      if ((window as any).aistudio) {
        const selected = await (window as any).aistudio.hasSelectedApiKey();
        setHasApiKey(selected);
      }
    };
    checkKey();
  }, []);

  const toggleSignalSource = () => {
    const newState = !usePaidSignal;
    setUsePaidSignal(newState);
    gemini.setPaidSignal(newState);
  };

  const handleConnectPuter = async () => {
    if (isConnectingPuter) return;
    setIsConnectingPuter(true);
    const result = await gemini.signInPuter();
    setIsConnectingPuter(false);

    if (result.ok) {
      setPuterConnected(true);
      setPuterUsername(result.username || null);
      setMessages(prev => [
        ...prev,
        {
          id: Date.now(),
          text: `Neighborhood Node linked to Puter${result.username ? ` (@${result.username})` : ''}. You can push signals freely now.`,
          isUser: false,
          timestamp: new Date(),
        },
      ]);
    } else {
      setPuterConnected(false);
      setMessages(prev => [
        ...prev,
        {
          id: Date.now(),
          text:
            result.code === 'auth_canceled'
              ? `Puter sign-in was canceled or blocked (auth_canceled). Allow popups for this site—or if you're inside an embedded preview frame, open the app directly in a browser tab—then click "Connect Puter" again.`
              : `Could not connect Puter (${result.message || result.code || 'unknown error'}).`,
          isUser: false,
          timestamp: new Date(),
          needsPuterAuth: true,
        },
      ]);
    }
  };

  const openKeySelector = async () => {
    if ((window as any).aistudio) {
      await (window as any).aistudio.openSelectKey();
      const selected = await (window as any).aistudio.hasSelectedApiKey();
      setHasApiKey(selected);
      if (selected) {
        setUsePaidSignal(true);
        gemini.setPaidSignal(true);
      }
    }
  };
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const sessionRef = useRef<any>(null);
  const nextStartTimeRef = useRef(0);
  const sourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const wakeLockRef = useRef<any>(null);

  const isAdmin = user?.role === UserRole.SUPERADMIN;

  const [settings] = useState({
    silent: user?.settings?.silentMode ?? false,
    persistent: user?.settings?.persistentOverlay ?? true,
  });

  const requestWakeLock = async () => {
    if ('wakeLock' in navigator) {
      try {
        wakeLockRef.current = await (navigator as any).wakeLock.request('screen');
      } catch (err) {
        console.warn("NEXus: Wake Lock Blocked.", err);
      }
    }
  };

  const releaseWakeLock = () => {
    if (wakeLockRef.current) {
      wakeLockRef.current.release().then(() => {
        wakeLockRef.current = null;
      });
    }
  };

  useEffect(() => {
    // Wake Word / Speech Recognition removed to eliminate browser start/stop sounds.
  }, [isLiveActive]);

  const startLive = async () => {
    if (isLiveActive) {
      setIsLiveActive(false);
      if (sessionRef.current) sessionRef.current.close();
      releaseWakeLock();
      return;
    }

    if (!usePaidSignal) {
      setMessages(prev => [
        ...prev,
        {
          id: Date.now(),
          text: "Hands-Free Link requires 'Paid Signal'. Click the Neighborhood Node / Paid Signal toggle in the header above to switch.",
          isUser: false,
          timestamp: new Date()
        }
      ]);
      return;
    }

    if (!hasApiKey && !isAdmin) {
      setMessages(prev => [
        ...prev,
        {
          id: Date.now(),
          text: "Sovereign API Key required for Hands-Free Link. Opening key selector...",
          isUser: false,
          timestamp: new Date()
        }
      ]);
      await openKeySelector();
      return;
    }

    try {
      await requestWakeLock();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const inputCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
      const outputCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
      if (inputCtx.state === 'suspended') await inputCtx.resume();
      if (outputCtx.state === 'suspended') await outputCtx.resume();
      audioContextRef.current = outputCtx;
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      const sessionPromise = ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-12-2025',
        callbacks: {
          onopen: () => {
            setIsLiveActive(true);
            const source = inputCtx.createMediaStreamSource(stream);
            const scriptProcessor = inputCtx.createScriptProcessor(4096, 1, 1);
            scriptProcessor.onaudioprocess = (audioProcessingEvent) => {
              const inputData = audioProcessingEvent.inputBuffer.getChannelData(0);
              const pcmBlob = createBlob(inputData);
              sessionPromise.then((session) => { session.sendRealtimeInput({ media: pcmBlob }); });
            };
            source.connect(scriptProcessor);
            scriptProcessor.connect(inputCtx.destination);
          },
          onmessage: async (message: LiveServerMessage) => {
            const base64Audio = message.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
            if (base64Audio) {
              nextStartTimeRef.current = Math.max(nextStartTimeRef.current, outputCtx.currentTime);
              const audioBuffer = await decodeAudioData(decode(base64Audio), outputCtx, 24000, 1);
              const source = outputCtx.createBufferSource();
              source.buffer = audioBuffer;
              source.connect(outputCtx.destination);
              source.start(nextStartTimeRef.current);
              nextStartTimeRef.current += audioBuffer.duration;
              sourcesRef.current.add(source);
            }
          },
          onclose: () => { setIsLiveActive(false); releaseWakeLock(); },
          onerror: () => { setIsLiveActive(false); releaseWakeLock(); }
        },
        config: {
          responseModalities: [Modality.AUDIO],
          systemInstruction: `${gemini.getSystemInstruction(niche)}\n\nSOVEREIGN_SESSION_START: User=${JSON.stringify(user)}.`,
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } } }
        }
      });
      sessionRef.current = await sessionPromise;
    } catch (err) { 
      setIsLiveActive(false);
      releaseWakeLock();
    }
  };

  const handleSend = async () => {
    if ((!input.trim() && !pendingFile) || isSending) return;
    const userMsg = input;
    const file = pendingFile;

    // Trigger Puter auth immediately on direct user gesture if not signed in yet
    if (!usePaidSignal && gemini.isPuterAvailable() && !gemini.isPuterSignedIn()) {
      setIsSending(true);
      const authRes = await gemini.signInPuter();
      if (!authRes.ok) {
        setInput('');
        setPendingFile(null);
        setMessages(prev => [
          ...prev,
          { id: Date.now(), text: userMsg || (file ? `Ingesting: ${file.name}` : ''), isUser: true, timestamp: new Date(), fileName: file?.name },
          {
            id: Date.now() + 1,
            text:
              authRes.code === 'auth_canceled'
                ? `Puter sign-in was canceled or blocked (auth_canceled). Allow popups for this site—or open the app directly in its own browser tab if inside an embedded preview—and click "Connect Puter".`
                : `Could not complete Puter sign-in (${authRes.message || authRes.code}).`,
            isUser: false,
            timestamp: new Date(),
            needsPuterAuth: true,
          },
        ]);
        setIsSending(false);
        return;
      }
      setPuterConnected(true);
      setPuterUsername(authRes.username || null);
    }

    setIsSending(true);
    setInput('');
    setPendingFile(null);
    setMessages(prev => [...prev, { id: Date.now(), text: userMsg || (file ? `Ingesting: ${file.name}` : ""), isUser: true, timestamp: new Date(), fileName: file?.name }]);
    const response = await gemini.getResponse(userMsg, user, viewContext, dummyMode, file ? { data: file.data, mimeType: file.mimeType } : undefined, niche);
    const puterErr = gemini.getLastPuterError();
    await syncPuterStatus();
    setMessages(prev => [
      ...prev,
      {
        id: Date.now() + 1,
        text: response,
        isUser: false,
        timestamp: new Date(),
        complete: true,
        needsPuterAuth: !usePaidSignal && puterErr.code === 'auth_canceled',
      },
    ]);
    setIsSending(false);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const base64 = event.target?.result?.toString().split(',')[1];
        if (base64) setPendingFile({ name: file.name, data: base64, mimeType: file.type });
      };
      reader.readAsDataURL(file);
    }
  };

  const copyToClipboard = (text: string, msgId: number) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedId(msgId);
      setTimeout(() => setCopiedId(null), 2000);
    });
  };

  return (
    <div className="fixed bottom-4 left-4 md:bottom-8 md:left-8 z-[5000] flex flex-col items-start gap-4 max-w-[calc(100vw-2rem)]">
      {isOpen && (
        <div className="w-full md:w-[650px] h-[75vh] md:h-[850px] bg-[#0a0a0c] border border-blue-900/50 rounded-[40px] md:rounded-[60px] flex flex-col overflow-hidden animate-in zoom-in-95 duration-500 shadow-2xl relative">
          <div className="relative p-6 md:p-10 border-b border-white/5 bg-black shrink-0">
            <div className="relative z-10 flex justify-between items-center">
              <div className="flex items-center gap-4 md:gap-6">
                <div className={`w-12 h-12 md:w-16 md:h-16 rounded-2xl flex items-center justify-center border-2 transition-all duration-700 ${isLiveActive ? 'border-emerald-500 bg-emerald-950/20 shadow-[0_0_20px_#10b981]' : 'bg-blue-600/10 border-blue-500/20 text-blue-500'}`}>
                  <i className={`fas ${isAdmin ? 'fa-chess-king' : 'fa-brain'} text-xl md:text-3xl ${isLiveActive ? 'text-emerald-400' : ''}`}></i>
                </div>
                <div className="space-y-0.5">
                  <h3 className="text-[10px] md:text-sm font-orbitron font-black text-white uppercase tracking-[0.2em] md:tracking-[0.5em]">NEXus Link</h3>
                  <div className="flex flex-wrap items-center gap-2 md:gap-3">
                    <button 
                      onClick={toggleSignalSource}
                      className={`flex items-center gap-2 px-2 py-0.5 rounded-md border transition-all ${usePaidSignal ? 'bg-blue-600/20 border-blue-500/30 text-blue-400' : 'bg-emerald-600/20 border-emerald-500/30 text-emerald-400'}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${usePaidSignal ? 'bg-blue-400' : 'bg-emerald-500 animate-pulse'}`}></span>
                      <span className="text-[7px] md:text-[8px] font-orbitron uppercase tracking-widest font-black">
                        {usePaidSignal ? 'Paid Signal' : 'Neighborhood Node'}
                      </span>
                    </button>
                    {!usePaidSignal && (
                      <button
                        type="button"
                        onClick={handleConnectPuter}
                        disabled={isConnectingPuter}
                        className={`text-[7px] md:text-[8px] font-orbitron uppercase tracking-widest font-black px-2 py-0.5 rounded-md border transition-all ${
                          puterConnected
                            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                            : 'bg-amber-500/15 border-amber-500/40 text-amber-300 hover:bg-amber-500/25'
                        }`}
                      >
                        {isConnectingPuter
                          ? 'Connecting...'
                          : puterConnected
                          ? `Puter: @${puterUsername || 'Connected'}`
                          : 'Connect Puter'}
                      </button>
                    )}
                    {!hasApiKey && usePaidSignal && (
                      <button 
                        onClick={openKeySelector}
                        className="text-[7px] md:text-[8px] font-orbitron text-amber-500 hover:text-amber-400 uppercase tracking-widest font-black underline decoration-dotted"
                      >
                        Select Key
                      </button>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 md:gap-4">
                 <button onClick={startLive} className={`flex items-center gap-2 px-6 py-3 rounded-full font-orbitron text-[8px] font-black uppercase tracking-widest transition-all ${isLiveActive ? 'bg-red-600 text-white shadow-lg' : 'bg-white/5 text-slate-400 hover:text-white border border-white/10'}`}>
                   <i className={`fas ${isLiveActive ? 'fa-stop-circle' : 'fa-microphone'}`}></i>
                   <span className="hidden md:inline">{isLiveActive ? 'CUT LINK' : 'HANDS-FREE'}</span>
                 </button>
                 <button onClick={() => setIsOpen(false)} className="w-8 h-8 md:w-10 md:h-10 flex items-center justify-center text-slate-600 hover:text-white transition-all"><i className="fas fa-chevron-down text-lg"></i></button>
              </div>
            </div>
          </div>

          <div className="flex-grow overflow-y-auto p-6 md:p-12 space-y-8 bg-black custom-scrollbar select-text">
            {messages.length === 0 && (
              <div className="h-full flex flex-col items-center justify-center text-center space-y-6 opacity-20">
                <i className="fas fa-dragon text-5xl md:text-7xl text-blue-500 animate-pulse"></i>
                <p className="text-[10px] md:text-[11px] font-orbitron uppercase tracking-[0.5em] md:tracking-[1em] select-none">Awaiting Vortex Signal</p>
              </div>
            )}
            {messages.map((m, i) => (
              <div key={m.id || i} className={`flex ${m.isUser ? 'justify-end' : 'justify-start'} animate-in slide-in-from-bottom-2 group`}>
                <div className={`max-w-[90%] md:max-w-[85%] p-5 md:p-8 rounded-[25px] md:rounded-[40px] text-xs md:text-sm border transition-all relative ${m.isUser ? 'bg-blue-600 border-blue-500 text-white shadow-xl' : 'bg-white/5 border-white/5 text-slate-300 italic'}`}>
                  {m.fileName && <div className="mb-3 flex items-center gap-3 bg-black/20 p-2.5 rounded-xl border border-white/10 text-[9px] font-orbitron uppercase tracking-widest"><i className="fas fa-file-invoice text-emerald-400"></i> {m.fileName}</div>}
                  <div className="whitespace-pre-wrap">{m.text}</div>
                  {m.needsPuterAuth && !usePaidSignal && (
                    <div className="mt-3 pt-3 border-t border-white/10 flex flex-wrap items-center gap-2 not-italic">
                      <button
                        type="button"
                        onClick={handleConnectPuter}
                        disabled={isConnectingPuter}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-orbitron text-[9px] font-black uppercase tracking-widest transition-all"
                      >
                        {isConnectingPuter ? 'Connecting...' : 'Connect Puter'}
                      </button>
                    </div>
                  )}
                  
                  {/* SOVEREIGN COPY TOOL */}
                  <button 
                    onClick={() => copyToClipboard(m.text, m.id || i)}
                    className={`absolute -top-3 -right-3 w-8 h-8 rounded-full border flex items-center justify-center transition-all opacity-0 group-hover:opacity-100 shadow-2xl ${copiedId === (m.id || i) ? 'bg-emerald-500 border-emerald-400 text-white scale-110' : 'bg-slate-800 border-white/10 text-slate-400 hover:text-white hover:border-blue-500'}`}
                    title="Capture Signal to Clipboard"
                  >
                    <i className={`fas ${copiedId === (m.id || i) ? 'fa-check' : 'fa-clipboard'} text-[10px]`}></i>
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="p-6 md:p-10 border-t border-white/10 bg-black space-y-4 shrink-0">
            <div className="relative">
               <textarea value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); } }} placeholder="Push keyword blueprint..." rows={2} className="w-full bg-white/5 border border-white/5 rounded-[25px] md:rounded-[35px] px-6 md:px-10 py-4 md:py-6 text-white text-xs md:text-base outline-none focus:border-blue-500/50 transition-all placeholder:text-slate-800 italic resize-none custom-scrollbar" />
               <div className="absolute right-6 bottom-4 flex items-center gap-2">
                  {pendingFile && (
                    <div className="bg-emerald-500/10 border border-emerald-500/20 px-3 py-1 rounded-full flex items-center gap-2 animate-in zoom-in shadow-lg">
                       <span className="text-[8px] md:text-[10px] font-orbitron text-emerald-400 uppercase font-black tracking-widest truncate max-w-[80px] md:max-w-[120px]">{pendingFile.name}</span>
                       <button onClick={() => setPendingFile(null)} className="text-emerald-400 hover:text-white"><i className="fas fa-times"></i></button>
                    </div>
                  )}
               </div>
            </div>
            <div className="flex items-center gap-3">
               <input type="file" ref={fileInputRef} className="hidden" onChange={handleFileUpload} />
               <button onClick={() => fileInputRef.current?.click()} className={`w-14 h-14 md:w-20 md:h-20 rounded-[15px] md:rounded-[30px] flex items-center justify-center transition-all border shadow-lg ${pendingFile ? 'bg-emerald-600 border-emerald-400 text-white' : 'bg-white/5 border-white/10 text-slate-500 hover:text-white'}`}><i className={`fas ${pendingFile ? 'fa-check-double' : 'fa-paperclip'} text-lg md:text-2xl`}></i></button>
               <button onClick={handleSend} disabled={isSending || (!input.trim() && !pendingFile)} className={`flex-grow h-14 md:h-20 rounded-[15px] md:rounded-[30px] flex items-center justify-center gap-3 md:gap-6 transition-all shadow-2xl font-orbitron font-black uppercase tracking-[0.3em] md:tracking-[0.6em] text-[10px] md:text-sm ${(!input.trim() && !pendingFile) ? 'bg-slate-900 text-slate-700' : 'bg-blue-600 text-white hover:bg-blue-500 active:scale-95'}`}>
                 {isSending ? <i className="fas fa-sync fa-spin"></i> : <i className="fas fa-paper-plane"></i>}
                 <span>{isSending ? 'Injecting...' : 'Push Signal'}</span>
               </button>
            </div>
          </div>
        </div>
      )}

      <div className="relative group flex items-center gap-4 select-none">
        <button onClick={() => setIsOpen(!isOpen)} className={`relative transition-all duration-700 flex items-center justify-center z-20 shadow-2xl ${isLiveActive ? 'w-24 h-24 md:w-32 md:h-32 rounded-full border-4 border-emerald-500 shadow-[0_0_30px_#10b981]' : 'w-16 h-16 md:w-24 md:h-24 rounded-[20px] md:rounded-[40px] bg-white border-2 border-blue-500'}`}>
          <div className="relative">
             <i className={`fas ${isAdmin ? 'fa-chess-king text-blue-600' : isLiveActive ? 'fa-dragon text-emerald-500' : 'fa-dragon text-blue-600'} text-2xl md:text-4xl transition-all`}></i>
          </div>
        </button>
        {!isOpen && (
          <div className="flex flex-col gap-2">
             <div className={`hidden md:flex items-center gap-4 bg-black px-6 py-3 rounded-full border border-white/10 opacity-0 group-hover:opacity-100 transition-all duration-700 whitespace-nowrap shadow-2xl`}>
                <div className={`w-2.5 h-2.5 rounded-full ${isAdmin ? 'bg-blue-400' : 'bg-emerald-500 shadow-[0_0_10px_#10b981]'}`}></div>
                <span className="text-[10px] font-orbitron font-black text-white uppercase tracking-[0.3em]">{isAdmin ? 'ARCHITECT BYPASS' : isLiveActive ? 'Vortex Live' : 'Signal Active'}</span>
             </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default AICompanion;