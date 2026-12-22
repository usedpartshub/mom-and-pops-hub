import React, { useEffect, useState } from 'react';
import { User, NavigationIntent } from '../types';
import { apiGetThreads, apiGetThreadMessages, apiSendMessage } from '../utils/api';

interface InboxViewProps {
  user: User | null;
  allUsers: User[];
  intent?: NavigationIntent;
  onNavigate: (view: any, intent?: NavigationIntent) => void;
  onSelectMember?: (member: User, offerContext?: string) => void;
}

const InboxView: React.FC<InboxViewProps> = ({
  user,
  allUsers,
  intent,
  onNavigate,
  onSelectMember,
}) => {
  const [threads, setThreads] = useState<any[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [replyBody, setReplyBody] = useState('');
  const [loadingThreads, setLoadingThreads] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const fetchThreads = async () => {
    try {
      setLoadingThreads(true);
      setError(null);
      const res = await apiGetThreads();
      if (res.ok && Array.isArray(res.threads)) {
        setThreads(res.threads);
        if (res.threads.length > 0 && !activeThreadId) {
          setActiveThreadId(res.threads[0].thread_id);
        }
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load message threads.');
    } finally {
      setLoadingThreads(false);
    }
  };

  const fetchMessages = async (threadId: string) => {
    try {
      setLoadingMessages(true);
      setError(null);
      const res = await apiGetThreadMessages(threadId);
      if (res.ok && Array.isArray(res.messages)) {
        setMessages(res.messages);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load messages for thread.');
    } finally {
      setLoadingMessages(false);
    }
  };

  useEffect(() => {
    if (user) {
      fetchThreads();
    }
  }, [user?.id]);

  useEffect(() => {
    if (activeThreadId) {
      fetchMessages(activeThreadId);
    }
  }, [activeThreadId]);

  useEffect(() => {
    if (intent?.inquiryThreadId) {
      setActiveThreadId(intent.inquiryThreadId);
    } else if (intent?.inquiryRecipientId && user) {
      const recipientId = intent.inquiryRecipientId;
      const defaultThread = `thread_${[user.id, recipientId].sort().join('_')}`;
      setActiveThreadId(defaultThread);
    }
  }, [intent?.nonce, intent?.inquiryThreadId, intent?.inquiryRecipientId]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThreadId || !replyBody.trim()) return;

    try {
      setError(null);
      const res = await apiSendMessage({
        threadId: activeThreadId,
        body: replyBody.trim(),
      });
      if (res.ok) {
        setReplyBody('');
        await fetchMessages(activeThreadId);
        await fetchThreads();
        setNotice('Message sent successfully.');
        setTimeout(() => setNotice(null), 3000);
      } else {
        setError(res.error || 'Failed to send message.');
      }
    } catch (err: any) {
      setError(err.message || 'Failed to send message.');
    }
  };

  if (!user) {
    return (
      <div className="p-12 text-center space-y-4 max-w-xl mx-auto my-20 bg-[#0a0a0c] border border-white/10 rounded-[32px]">
        <i className="fas fa-lock text-4xl text-blue-500"></i>
        <h3 className="text-xl font-orbitron font-bold text-white uppercase">Authentication Required</h3>
        <p className="text-xs text-slate-400">Please sign in to access your secure shop messages and neighbor inquiries.</p>
        <button
          type="button"
          onClick={() => onNavigate('login')}
          className="px-6 py-3 rounded-xl bg-blue-600 text-white font-orbitron text-[10px] font-black uppercase tracking-widest"
        >
          Sign In Now
        </button>
      </div>
    );
  }

  return (
    <div className="p-6 md:p-10 max-w-7xl mx-auto space-y-8 pb-24 text-left animate-in fade-in duration-500">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6">
        <div>
          <h2 className="text-4xl font-orbitron font-black text-white uppercase tracking-tighter">
            SHOP <span className="text-blue-500">INBOX</span> & MESSAGES
          </h2>
          <p className="text-slate-400 text-xs mt-2">
            Secure direct messaging with regional merchants and parts sellers through server API.
          </p>
        </div>
      </div>

      {error && (
        <div className="bg-rose-950/40 border border-rose-500/50 text-rose-300 px-5 py-3.5 rounded-2xl text-xs flex items-center justify-between">
          <span><i className="fas fa-triangle-exclamation mr-2"></i>{error}</span>
          <button onClick={() => setError(null)}><i className="fas fa-times"></i></button>
        </div>
      )}

      {notice && (
        <div className="bg-emerald-600/15 border border-emerald-500/40 text-emerald-300 px-5 py-3.5 rounded-2xl text-xs flex items-center justify-between">
          <span><i className="fas fa-check-circle mr-2"></i>{notice}</span>
          <button onClick={() => setNotice(null)}><i className="fas fa-times"></i></button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* THREADS LIST */}
        <div className="bg-[#0a0a0c] border border-white/10 rounded-[28px] p-6 space-y-4 h-[650px] flex flex-col">
          <div className="text-[10px] font-orbitron font-black uppercase tracking-widest text-slate-400">
            Active Threads ({threads.length})
          </div>

          <div className="flex-grow overflow-y-auto space-y-2 pr-1">
            {loadingThreads ? (
              <div className="text-center py-10 text-slate-500 text-xs font-orbitron">Loading threads...</div>
            ) : threads.length === 0 ? (
              <div className="text-center py-12 text-slate-500 text-xs font-orbitron">No message threads yet.</div>
            ) : (
              threads.map((t) => {
                const isActive = t.thread_id === activeThreadId;
                return (
                  <button
                    key={t.thread_id}
                    onClick={() => setActiveThreadId(t.thread_id)}
                    className={`w-full text-left p-4 rounded-2xl border transition-all space-y-1 ${
                      isActive
                        ? 'bg-blue-600/20 border-blue-500 text-white shadow-lg'
                        : 'bg-black/40 border-white/5 text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    <div className="text-xs font-bold font-mono truncate">{t.thread_id}</div>
                    <div className="text-[10px] text-slate-500">Last activity: {new Date(t.last_activity).toLocaleTimeString()}</div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* MESSAGE HISTORY & REPLY */}
        <div className="lg:col-span-2 bg-[#0a0a0c] border border-white/10 rounded-[28px] p-6 space-y-6 h-[650px] flex flex-col justify-between">
          <div className="flex items-center justify-between border-b border-white/5 pb-4">
            <h3 className="text-sm font-orbitron font-bold text-white uppercase truncate">
              Thread: <span className="text-blue-400 font-mono">{activeThreadId || 'Select a thread'}</span>
            </h3>
            <button
              onClick={() => activeThreadId && fetchMessages(activeThreadId)}
              className="text-[10px] font-orbitron uppercase text-slate-400 hover:text-white"
            >
              <i className="fas fa-rotate mr-1"></i> Refresh
            </button>
          </div>

          <div className="flex-grow overflow-y-auto space-y-4 pr-2">
            {!activeThreadId ? (
              <div className="text-center py-24 text-slate-500 text-xs font-orbitron uppercase">Select a thread to view messages</div>
            ) : loadingMessages ? (
              <div className="text-center py-24 text-slate-500 text-xs font-orbitron uppercase">Loading messages...</div>
            ) : messages.length === 0 ? (
              <div className="text-center py-24 text-slate-500 text-xs font-orbitron uppercase">No messages in this thread yet.</div>
            ) : (
              messages.map((m) => {
                const isMe = m.sender_id === user.id;
                return (
                  <div key={m.id} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                    <div className="text-[9px] font-orbitron text-slate-500 mb-1">
                      {isMe ? 'You' : m.sender_id} • {new Date(m.created_at).toLocaleTimeString()}
                    </div>
                    <div
                      className={`max-w-md p-4 rounded-2xl text-xs leading-relaxed border ${
                        isMe
                          ? 'bg-blue-600/30 border-blue-500/40 text-white rounded-br-none'
                          : 'bg-white/5 border-white/10 text-slate-200 rounded-bl-none'
                      }`}
                    >
                      {m.body}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {activeThreadId && (
            <form onSubmit={handleSendMessage} className="flex gap-3 pt-4 border-t border-white/5">
              <input
                type="text"
                required
                value={replyBody}
                onChange={(e) => setReplyBody(e.target.value)}
                placeholder="Type secure message..."
                className="flex-grow bg-black/60 border border-white/10 rounded-xl px-4 py-3 text-xs text-white outline-none focus:border-blue-500"
              />
              <button
                type="submit"
                className="px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-orbitron text-[10px] font-black uppercase tracking-widest transition-all shrink-0"
              >
                Send
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

export default InboxView;
