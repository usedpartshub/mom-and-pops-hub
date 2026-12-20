import React, { useState, useEffect, useMemo } from 'react';
import { User, ForumPost, NicheType, NICHES } from '../types';
import { gemini } from '../geminiService';

const FORUM_POSTS_KEY = 'nexus_forum_posts';
const FORUM_REPLIES_KEY = 'nexus_forum_replies';
const FORUM_UPVOTED_KEY = 'nexus_forum_upvoted';
const SAVED_BLUEPRINTS_KEY = 'nexus_saved_blueprints';
const MACROS_STORAGE_KEY = 'nexus_macros';

interface ForumReply {
  id: string;
  userId: string;
  authorName: string;
  text: string;
  timestamp: string;
}

interface SavedBlueprint {
  id: string;
  postId: string;
  title: string;
  authorName: string;
  category: string;
  content: string;
  mediaUrl?: string;
  savedAt: string;
}

const MOCK_POSTS: ForumPost[] = [
  {
    id: 'p1',
    userId: 'u1',
    authorName: 'DieselDan',
    title: '7.3 Powerstroke HPOP Leak Diagnostic',
    content: 'Check the IPR valve first. Here is a high-rating video demonstration on how to swap the o-rings correctly.',
    category: 'mechanical',
    upvotes: 42,
    timestamp: '2h ago',
    mediaUrl: 'https://www.youtube.com/embed/f_rN6YF0m9w'
  },
  {
    id: 'p2',
    userId: 'u2',
    authorName: 'BoissevainWeld',
    title: '220V Shop Compressor Soft-Start Wiring Checklist',
    content: 'Before replacing an older magnetic starter on a 5HP shop compressor, verify contactor points and unloading valve pressure bleed.',
    category: 'mechanical',
    upvotes: 19,
    timestamp: '1d ago'
  }
];

const INITIAL_REPLIES: Record<string, ForumReply[]> = {
  p1: [
    {
      id: 'r1',
      userId: 'u2',
      authorName: 'Carl Edward Fleury',
      text: 'Checking the non-serviceable plug on the back of the HPOP saved me a full pump swap last winter.',
      timestamp: '1h ago'
    }
  ]
};

function toYouTubeEmbedUrl(rawUrl: string): string | undefined {
  const trimmed = rawUrl.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'youtu.be') {
      const id = parsed.pathname.slice(1).split('/')[0];
      return id ? `https://www.youtube.com/embed/${id}` : undefined;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      if (parsed.pathname.startsWith('/embed/')) {
        return `https://www.youtube.com${parsed.pathname}`;
      }
      if (parsed.pathname.startsWith('/shorts/')) {
        const id = parsed.pathname.split('/shorts/')[1]?.split('/')[0];
        return id ? `https://www.youtube.com/embed/${id}` : undefined;
      }
      const v = parsed.searchParams.get('v');
      return v ? `https://www.youtube.com/embed/${v}` : undefined;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

const ForumView: React.FC<{
  user?: User | null;
  niche?: NicheType;
  allUsers?: User[];
  onSelectMember?: (member: User, offerContext?: string) => void;
  onNavigate?: (view: any, intent?: any) => void;
}> = ({ user = null, niche = NicheType.MECHANICAL, allUsers = [], onSelectMember, onNavigate }) => {
  const config = NICHES[niche];
  const [authPrompt, setAuthPrompt] = useState<string | null>(null);

  const [posts, setPosts] = useState<ForumPost[]>(() => {
    try {
      const saved = localStorage.getItem(FORUM_POSTS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return MOCK_POSTS;
  });

  const [repliesByPost, setRepliesByPost] = useState<Record<string, ForumReply[]>>(() => {
    try {
      const saved = localStorage.getItem(FORUM_REPLIES_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore storage errors
    }
    return INITIAL_REPLIES;
  });

  const [upvotedIds, setUpvotedIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(FORUM_UPVOTED_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [savedBlueprints, setSavedBlueprints] = useState<SavedBlueprint[]>(() => {
    try {
      const saved = localStorage.getItem(SAVED_BLUEPRINTS_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [activeTab, setActiveTab] = useState<'feed' | 'blueprints'>('feed');
  const [filterText, setFilterText] = useState('');
  const [nicheOnly, setNicheOnly] = useState(false);

  // Thread composer state
  const [showComposer, setShowComposer] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [newVideoUrl, setNewVideoUrl] = useState('');
  const [composerError, setComposerError] = useState('');

  // Inline reply state
  const [openReplyPostId, setOpenReplyPostId] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  // Media Manifold search + manual embed
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<{ title: string; embedUrl: string }[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchStatusMsg, setSearchStatusMsg] = useState('');
  const [directVideoTitle, setDirectVideoTitle] = useState('');
  const [directVideoUrl, setDirectVideoUrl] = useState('');
  const [directVideoError, setDirectVideoError] = useState('');
  const [blueprintNotice, setBlueprintNotice] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(FORUM_POSTS_KEY, JSON.stringify(posts));
    } catch {
      // ignore storage errors
    }
  }, [posts]);

  useEffect(() => {
    try {
      localStorage.setItem(FORUM_REPLIES_KEY, JSON.stringify(repliesByPost));
    } catch {
      // ignore storage errors
    }
  }, [repliesByPost]);

  useEffect(() => {
    try {
      localStorage.setItem(FORUM_UPVOTED_KEY, JSON.stringify(upvotedIds));
    } catch {
      // ignore storage errors
    }
  }, [upvotedIds]);

  useEffect(() => {
    try {
      localStorage.setItem(SAVED_BLUEPRINTS_KEY, JSON.stringify(savedBlueprints));
    } catch {
      // ignore storage errors
    }
  }, [savedBlueprints]);

  const filteredPosts = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    return posts.filter(p => {
      const matchNiche = !nicheOnly || p.category === niche;
      const matchText =
        !q ||
        p.title.toLowerCase().includes(q) ||
        p.content.toLowerCase().includes(q) ||
        p.authorName.toLowerCase().includes(q);
      return matchNiche && matchText;
    });
  }, [posts, filterText, nicheOnly, niche]);

  const handleCreateThread = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setShowComposer(false);
      setAuthPrompt('Sign in or join the Hub to start a new discussion thread.');
      return;
    }
    setComposerError('');
    if (!newTitle.trim() || !newContent.trim()) {
      setComposerError('Please enter both a thread title and diagnostic details.');
      return;
    }
    let embedUrl: string | undefined;
    if (newVideoUrl.trim()) {
      embedUrl = toYouTubeEmbedUrl(newVideoUrl);
      if (!embedUrl) {
        setComposerError('Please enter a valid YouTube video URL (youtube.com or youtu.be) or leave it blank.');
        return;
      }
    }

    const newPost: ForumPost = {
      id: `p${Date.now()}`,
      userId: user.id,
      authorName: user.shopName || user.businessName || user.name,
      title: newTitle.trim(),
      content: newContent.trim(),
      category: niche,
      upvotes: 1,
      timestamp: 'Just now',
      mediaUrl: embedUrl
    };
    setPosts(prev => [newPost, ...prev]);
    setNewTitle('');
    setNewContent('');
    setNewVideoUrl('');
    setShowComposer(false);
    setActiveTab('feed');
  };

  const handleToggleUpvote = (postId: string) => {
    if (!user) {
      setAuthPrompt('Sign in to upvote helpful neighbor diagnostics and shop tips.');
      return;
    }
    const alreadyUpvoted = upvotedIds.includes(postId);
    setUpvotedIds(prev => (alreadyUpvoted ? prev.filter(id => id !== postId) : [...prev, postId]));
    setPosts(prev =>
      prev.map(p =>
        p.id === postId
          ? { ...p, upvotes: Math.max(0, p.upvotes + (alreadyUpvoted ? -1 : 1)) }
          : p
      )
    );
  };

  const handleSubmitReply = (postId: string) => {
    if (!user) {
      setAuthPrompt('Sign in to post a reply in this shop discussion.');
      return;
    }
    const text = (replyDrafts[postId] || '').trim();
    if (!text) return;
    const reply: ForumReply = {
      id: `rep-${Date.now()}`,
      userId: user.id,
      authorName: user.shopName || user.businessName || user.name,
      text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
    setRepliesByPost(prev => ({
      ...prev,
      [postId]: [...(prev[postId] || []), reply]
    }));
    setReplyDrafts(prev => ({ ...prev, [postId]: '' }));
  };

  const handleSaveBlueprint = (post: ForumPost) => {
    const exists = savedBlueprints.some(b => b.postId === post.id);
    if (exists) {
      setSavedBlueprints(prev => prev.filter(b => b.postId !== post.id));
      setBlueprintNotice(`Removed "${post.title}" from Saved Blueprints.`);
    } else {
      const bp: SavedBlueprint = {
        id: `bp-${Date.now()}`,
        postId: post.id,
        title: post.title,
        authorName: post.authorName,
        category: post.category,
        content: post.content,
        mediaUrl: post.mediaUrl,
        savedAt: new Date().toLocaleDateString()
      };
      setSavedBlueprints(prev => [bp, ...prev]);
      setBlueprintNotice(`Saved "${post.title}" to your offline Blueprints.`);
    }
    setTimeout(() => setBlueprintNotice(''), 3000);
  };

  const handleDownloadBlueprint = (bp: SavedBlueprint) => {
    const text = [
      `MOM AND POP'S HUB — SAVED BLUEPRINT`,
      `TITLE: ${bp.title}`,
      `AUTHOR: ${bp.authorName}`,
      `CATEGORY: ${bp.category}`,
      `SAVED: ${bp.savedAt}`,
      bp.mediaUrl ? `VIDEO EMBED: ${bp.mediaUrl}` : '',
      ``,
      bp.content
    ]
      .filter(Boolean)
      .join('\n');
    const blob = new Blob([text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${bp.title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_blueprint.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleExportBlueprintToMacro = (bp: SavedBlueprint) => {
    try {
      const existing = JSON.parse(localStorage.getItem(MACROS_STORAGE_KEY) || '[]');
      const macro = {
        id: `bp-macro-${Date.now()}`,
        name: bp.title.slice(0, 36),
        description: `Blueprint from ${bp.authorName}`,
        template: `${bp.title}: {vehicle_or_unit} at {location}. Notes: ${bp.content} Assigned tech: {provider}.`,
        fields: ['vehicle_or_unit', 'location', 'provider'],
        category: 'logistics'
      };
      const next = Array.isArray(existing) ? [macro, ...existing] : [macro];
      localStorage.setItem(MACROS_STORAGE_KEY, JSON.stringify(next));
      setBlueprintNotice(`Exported "${bp.title}" as a reusable Macro Lab template.`);
      setTimeout(() => setBlueprintNotice(''), 3000);
    } catch {
      // ignore storage errors
    }
  };

  const handleDeletePost = (postId: string) => {
    setPosts(prev => prev.filter(p => p.id !== postId));
  };

  const handleSearch = async () => {
    if (!searchQuery.trim()) return;
    setIsSearching(true);
    setSearchStatusMsg('');
    const results = await gemini.searchVideos(searchQuery, niche);
    setSearchResults(results);
    if (results.length === 0) {
      setSearchStatusMsg(
        gemini.isPaidSignalEnabled()
          ? 'No matching YouTube embeds returned. Try pasting a direct YouTube link below.'
          : 'Live YouTube search requires Paid Signal (API Key in Profile). You can paste any YouTube URL directly below.'
      );
    }
    setIsSearching(false);
  };

  const addVideoToFeed = (video: { title: string; embedUrl: string }) => {
    if (!user) {
      setAuthPrompt('Sign in to share video signals into the Forum feed.');
      return;
    }
    const newPost: ForumPost = {
      id: `p${Date.now()}`,
      userId: user.id,
      authorName: user.shopName || user.businessName || user.name,
      title: video.title,
      content: `Shared video signal from Media Manifold: ${video.title}`,
      category: niche,
      upvotes: 1,
      timestamp: 'Just now',
      mediaUrl: video.embedUrl
    };
    setPosts(prev => [newPost, ...prev]);
    setSearchResults([]);
    setSearchQuery('');
    setSearchStatusMsg('');
    setActiveTab('feed');
  };

  const handleDirectVideoInject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setAuthPrompt('Sign in to embed videos directly into the Shop Talk forum.');
      return;
    }
    setDirectVideoError('');
    const embedUrl = toYouTubeEmbedUrl(directVideoUrl);
    if (!embedUrl) {
      setDirectVideoError('Enter a valid YouTube link (youtube.com/watch?v=... or youtu.be/...).');
      return;
    }
    addVideoToFeed({
      title: directVideoTitle.trim() || `${config.label} Video Reference`,
      embedUrl
    });
    setDirectVideoTitle('');
    setDirectVideoUrl('');
  };

  const handleOpenAuthor = (post: ForumPost) => {
    if (!onSelectMember) return;
    const match = allUsers.find(u => u.id === post.userId || u.name === post.authorName);
    if (match) {
      onSelectMember(match, `Forum Thread: ${post.title}`);
    }
  };

  return (
    <div className="animate-in fade-in duration-500 space-y-8 pb-20">
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
        {/* Main Column */}
        <div className="lg:col-span-3 space-y-6">
          <div className="bg-slate-900/50 border border-white/10 rounded-[40px] p-6 md:p-8 space-y-6">
            {/* Header & Controls */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div>
                <h2 className="text-2xl font-orbitron font-bold uppercase tracking-tighter text-white">
                  {config.labels.forum}
                </h2>
                <p className="text-[10px] font-orbitron text-slate-500 uppercase tracking-widest mt-1">
                  Neighbor diagnostics, shop tips, and offline-saved blueprints
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => setActiveTab('feed')}
                  className={`px-4 py-2.5 rounded-xl text-[10px] font-orbitron font-bold uppercase tracking-widest transition-all ${
                    activeTab === 'feed'
                      ? 'bg-blue-600 text-white'
                      : 'bg-white/5 text-slate-400 hover:text-white'
                  }`}
                >
                  Threads ({posts.length})
                </button>
                <button
                  onClick={() => setActiveTab('blueprints')}
                  className={`px-4 py-2.5 rounded-xl text-[10px] font-orbitron font-bold uppercase tracking-widest transition-all ${
                    activeTab === 'blueprints'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-white/5 text-slate-400 hover:text-white'
                  }`}
                >
                  Saved Blueprints ({savedBlueprints.length})
                </button>
                <button
                  onClick={() => {
                    if (!user) {
                      setAuthPrompt('Sign in or create a Hub account to publish a new Forum thread.');
                      return;
                    }
                    setComposerError('');
                    setShowComposer(!showComposer);
                  }}
                  className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-orbitron font-black uppercase tracking-widest shadow-lg"
                >
                  <i className={`fas ${showComposer ? 'fa-times' : 'fa-plus'} mr-2`}></i>
                  {showComposer ? 'Close' : 'New Thread'}
                </button>
              </div>
            </div>

            {blueprintNotice && (
              <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl px-4 py-3 text-xs text-emerald-300 flex items-center gap-2">
                <i className="fas fa-circle-check text-emerald-400"></i>
                <span>{blueprintNotice}</span>
              </div>
            )}

            {/* New Thread Composer */}
            {showComposer && (
              <form onSubmit={handleCreateThread} className="bg-black/40 border border-blue-500/30 rounded-3xl p-6 space-y-4">
                <div className="text-xs font-orbitron font-black text-blue-400 uppercase tracking-widest">
                  Start Neighbor Discussion ({config.label})
                </div>
                {composerError && (
                  <div className="bg-red-950/40 border border-red-500/40 text-red-300 text-xs px-4 py-2.5 rounded-xl">
                    {composerError}
                  </div>
                )}
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Thread title (e.g. Best cold-weather hydraulic fluid for tractor loader)"
                  className="w-full bg-slate-900 border border-white/10 rounded-xl px-4 py-3 text-sm text-white outline-none focus:border-blue-500"
                />
                <textarea
                  rows={3}
                  value={newContent}
                  onChange={(e) => setNewContent(e.target.value)}
                  placeholder="Share symptoms, what you already tested, or a shop tip..."
                  className="w-full bg-slate-900 border border-white/10 rounded-xl px-4 py-3 text-sm text-white outline-none focus:border-blue-500"
                />
                <input
                  type="text"
                  value={newVideoUrl}
                  onChange={(e) => setNewVideoUrl(e.target.value)}
                  placeholder="Optional YouTube link (e.g. https://www.youtube.com/watch?v=...)"
                  className="w-full bg-slate-900 border border-white/10 rounded-xl px-4 py-3 text-xs text-slate-300 outline-none focus:border-blue-500 font-mono"
                />
                <div className="flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setShowComposer(false)}
                    className="px-5 py-2.5 rounded-xl bg-white/5 text-slate-400 hover:text-white text-[10px] font-orbitron uppercase tracking-widest"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-orbitron font-black uppercase tracking-widest"
                  >
                    Publish Thread
                  </button>
                </div>
              </form>
            )}

            {activeTab === 'feed' ? (
              <>
                {/* Search / Category Filter */}
                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="text"
                    value={filterText}
                    onChange={(e) => setFilterText(e.target.value)}
                    placeholder="Search threads, diagnostics, or authors..."
                    className="flex-grow bg-black/30 border border-white/10 rounded-2xl px-4 py-3 text-xs text-white outline-none focus:border-blue-500"
                  />
                  <button
                    onClick={() => setNicheOnly(!nicheOnly)}
                    className={`px-4 py-3 rounded-2xl text-[10px] font-orbitron uppercase tracking-widest border transition-all whitespace-nowrap ${
                      nicheOnly
                        ? 'bg-blue-600/20 border-blue-500/40 text-blue-300'
                        : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                    }`}
                  >
                    {nicheOnly ? `${config.label} Only` : 'All Verticals'}
                  </button>
                </div>

                {/* Posts List */}
                <div className="space-y-6">
                  {filteredPosts.length === 0 ? (
                    <div className="text-center py-12 bg-black/20 rounded-3xl border border-white/5 space-y-3">
                      <p className="text-slate-400 text-sm">No matching threads in this filter.</p>
                      <button
                        onClick={() => {
                          setFilterText('');
                          setNicheOnly(false);
                        }}
                        className="text-[10px] font-orbitron uppercase tracking-widest text-blue-400 hover:text-white"
                      >
                        Reset Filters
                      </button>
                    </div>
                  ) : (
                    filteredPosts.map(post => {
                      const postReplies = repliesByPost[post.id] || [];
                      const isUpvoted = upvotedIds.includes(post.id);
                      const isSaved = savedBlueprints.some(b => b.postId === post.id);
                      const isReplyOpen = openReplyPostId === post.id;
                      const isOwner = Boolean(user?.id && post.userId === user.id);
                      const memberExists = allUsers.some(u => u.id === post.userId || u.name === post.authorName);

                      return (
                        <div
                          key={post.id}
                          className="bg-black/20 border border-white/5 rounded-[30px] p-6 md:p-8 group hover:border-blue-500/30 transition-all"
                        >
                          <div className="flex justify-between items-start gap-4 mb-4">
                            <div className="flex items-center gap-4 min-w-0">
                              <div className="w-10 h-10 rounded-xl bg-slate-800 flex items-center justify-center shrink-0">
                                <i className="fas fa-user text-slate-500"></i>
                              </div>
                              <div className="min-w-0">
                                <h4 className="text-white font-bold">{post.title}</h4>
                                <p className="text-[10px] text-slate-500 font-orbitron uppercase flex flex-wrap items-center gap-2">
                                  {memberExists && onSelectMember ? (
                                    <button
                                      onClick={() => handleOpenAuthor(post)}
                                      className="text-blue-400 hover:underline uppercase"
                                    >
                                      {post.authorName}
                                    </button>
                                  ) : (
                                    <span>{post.authorName}</span>
                                  )}
                                  <span>• {post.timestamp}</span>
                                  <span>• {post.category}</span>
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                onClick={() => handleToggleUpvote(post.id)}
                                className={`px-3 py-1.5 rounded-xl font-bold text-xs border transition-all ${
                                  isUpvoted
                                    ? 'bg-blue-600/20 border-blue-500 text-blue-300'
                                    : 'bg-white/5 border-white/10 text-blue-400 hover:border-blue-500/40'
                                }`}
                                title="Upvote diagnostic signal"
                              >
                                <i className="fas fa-arrow-up mr-1.5 text-[10px]"></i>+{post.upvotes}
                              </button>
                              {isOwner && (
                                <button
                                  onClick={() => handleDeletePost(post.id)}
                                  title="Delete thread"
                                  className="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-red-500/20 text-slate-500 hover:text-red-400 text-xs transition-colors"
                                >
                                  <i className="fas fa-trash"></i>
                                </button>
                              )}
                            </div>
                          </div>

                          <p className="text-slate-300 text-sm mb-6 leading-relaxed">{post.content}</p>

                          {post.mediaUrl && (
                            <div className="rounded-2xl overflow-hidden border border-white/10 aspect-video mb-6 bg-black">
                              <iframe
                                className="w-full h-full"
                                src={post.mediaUrl}
                                title={post.title}
                                frameBorder="0"
                                allowFullScreen
                              ></iframe>
                            </div>
                          )}

                          <div className="flex flex-wrap gap-5 items-center">
                            <button
                              onClick={() => setOpenReplyPostId(isReplyOpen ? null : post.id)}
                              className={`text-[10px] font-orbitron uppercase tracking-wider transition-colors ${
                                isReplyOpen ? 'text-blue-400' : 'text-slate-400 hover:text-white'
                              }`}
                            >
                              <i className="fas fa-comment mr-2"></i>
                              Reply ({postReplies.length})
                            </button>
                            <button
                              onClick={() => handleSaveBlueprint(post)}
                              className={`text-[10px] font-orbitron uppercase tracking-wider transition-colors ${
                                isSaved ? 'text-emerald-400' : 'text-slate-400 hover:text-white'
                              }`}
                            >
                              <i className={`fas ${isSaved ? 'fa-bookmark' : 'fa-file-export'} mr-2`}></i>
                              {isSaved ? 'Saved in Blueprints' : 'Save Blueprint'}
                            </button>
                          </div>

                          {/* Replies Drawer */}
                          {isReplyOpen && (
                            <div className="mt-5 pt-5 border-t border-white/10 space-y-4">
                              {postReplies.length > 0 ? (
                                <div className="space-y-3">
                                  {postReplies.map(reply => (
                                    <div key={reply.id} className="bg-white/5 border border-white/5 rounded-2xl p-4 space-y-1">
                                      <div className="flex justify-between text-[10px] font-orbitron uppercase text-slate-400">
                                        <span className="text-blue-400 font-bold">{reply.authorName}</span>
                                        <span>{reply.timestamp}</span>
                                      </div>
                                      <p className="text-xs text-slate-200 leading-relaxed">{reply.text}</p>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <p className="text-xs text-slate-500 italic">No replies yet. Be the first neighbor to chime in.</p>
                              )}

                              <div className="flex gap-2">
                                <input
                                  type="text"
                                  value={replyDrafts[post.id] || ''}
                                  onChange={(e) => setReplyDrafts(prev => ({ ...prev, [post.id]: e.target.value }))}
                                  onKeyDown={(e) => e.key === 'Enter' && handleSubmitReply(post.id)}
                                  placeholder="Write a reply..."
                                  className="flex-grow bg-slate-900 border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white outline-none focus:border-blue-500"
                                />
                                <button
                                  onClick={() => handleSubmitReply(post.id)}
                                  disabled={!(replyDrafts[post.id] || '').trim()}
                                  className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-orbitron text-[10px] font-bold uppercase tracking-widest disabled:opacity-50"
                                >
                                  Send
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            ) : (
              /* Saved Blueprints Tab */
              <div className="space-y-4">
                {savedBlueprints.length === 0 ? (
                  <div className="text-center py-12 bg-black/20 rounded-3xl border border-white/5 space-y-2">
                    <p className="text-slate-400 text-sm">No saved blueprints yet.</p>
                    <p className="text-xs text-slate-500">Click "Save Blueprint" on any forum thread to store it for offline reference or export to Macro Lab.</p>
                  </div>
                ) : (
                  savedBlueprints.map(bp => (
                    <div key={bp.id} className="bg-black/30 border border-emerald-500/20 rounded-3xl p-6 space-y-4">
                      <div className="flex flex-wrap justify-between items-start gap-3">
                        <div>
                          <h4 className="text-base font-bold text-white">{bp.title}</h4>
                          <p className="text-[10px] font-orbitron uppercase text-slate-500">
                            By {bp.authorName} · Saved {bp.savedAt}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            onClick={() => handleDownloadBlueprint(bp)}
                            className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-[10px] font-orbitron uppercase tracking-widest"
                          >
                            <i className="fas fa-download mr-1.5"></i> .TXT
                          </button>
                          <button
                            onClick={() => handleExportBlueprintToMacro(bp)}
                            className="px-3.5 py-2 rounded-xl bg-blue-600/20 hover:bg-blue-600 border border-blue-500/30 text-blue-300 hover:text-white text-[10px] font-orbitron uppercase tracking-widest transition-all"
                          >
                            <i className="fas fa-microchip mr-1.5"></i> Send to Macro Lab
                          </button>
                          <button
                            onClick={() => setSavedBlueprints(prev => prev.filter(item => item.id !== bp.id))}
                            className="px-3 py-2 rounded-xl bg-white/5 hover:bg-red-500/20 text-slate-400 hover:text-red-400 text-xs"
                            title="Remove blueprint"
                          >
                            <i className="fas fa-trash"></i>
                          </button>
                        </div>
                      </div>
                      <p className="text-sm text-slate-300 leading-relaxed">{bp.content}</p>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>

        {/* Media Manifold Sidebar */}
        <div className="lg:col-span-1 space-y-6">
          <div className="bg-slate-900/80 border border-blue-500/20 rounded-3xl p-6 text-center space-y-5">
            <div>
              <i className="fas fa-film text-3xl text-blue-500 mb-3"></i>
              <h3 className="text-xs font-orbitron font-bold text-white uppercase mb-2">Media Manifold</h3>
              <p className="text-[10px] text-slate-500 leading-relaxed">
                Search via Paid Signal or paste any YouTube URL below to embed directly into the feed.
              </p>
            </div>

            <div className="space-y-3">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                placeholder={`Search ${config.label.toLowerCase()}...`}
                className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-[10px] text-white outline-none focus:border-blue-500 transition-all font-mono"
              />
              <button
                onClick={handleSearch}
                disabled={isSearching || !searchQuery.trim()}
                className="w-full bg-blue-600 hover:bg-blue-500 text-white font-orbitron font-bold py-3 rounded-xl text-[10px] uppercase tracking-widest disabled:opacity-50"
              >
                {isSearching ? <i className="fas fa-sync fa-spin"></i> : 'Search Signal'}
              </button>
            </div>

            {searchStatusMsg && (
              <div className="text-[10px] text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-xl p-3 text-left leading-relaxed">
                {searchStatusMsg}
              </div>
            )}

            {searchResults.length > 0 && (
              <div className="pt-4 border-t border-white/5 space-y-3 max-h-[340px] overflow-y-auto pr-1">
                {searchResults.map((video, idx) => (
                  <div key={idx} className="bg-black/40 border border-white/5 p-4 rounded-2xl text-left hover:border-blue-500/30 transition-all">
                    <p className="text-[10px] text-white font-bold mb-3 line-clamp-2">{video.title}</p>
                    <button
                      onClick={() => addVideoToFeed(video)}
                      className="w-full bg-white/5 hover:bg-blue-600 text-slate-300 hover:text-white text-[9px] font-orbitron uppercase py-2 rounded-lg transition-all"
                    >
                      Ingest Signal
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Direct YouTube Link Embed (Works offline/free tier) */}
            <form onSubmit={handleDirectVideoInject} className="pt-5 border-t border-white/10 space-y-2.5 text-left">
              <div className="text-[9px] font-orbitron font-bold text-slate-400 uppercase tracking-widest">
                Direct YouTube Embed
              </div>
              {directVideoError && (
                <div className="text-[10px] text-red-300">{directVideoError}</div>
              )}
              <input
                type="text"
                value={directVideoTitle}
                onChange={(e) => setDirectVideoTitle(e.target.value)}
                placeholder="Video title..."
                className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 py-2.5 text-[10px] text-white outline-none focus:border-blue-500"
              />
              <input
                type="text"
                value={directVideoUrl}
                onChange={(e) => setDirectVideoUrl(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=..."
                className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 py-2.5 text-[10px] text-white outline-none focus:border-blue-500 font-mono"
              />
              <button
                type="submit"
                disabled={!directVideoUrl.trim()}
                className="w-full bg-white/5 hover:bg-emerald-600 border border-white/10 text-slate-300 hover:text-white font-orbitron font-bold py-2.5 rounded-xl text-[9px] uppercase tracking-widest transition-all disabled:opacity-50"
              >
                Embed Video to Feed
              </button>
            </form>
          </div>
        </div>
      </div>

      {authPrompt && (
        <div className="fixed inset-0 z-[2100] bg-black/90 backdrop-blur-xl flex items-center justify-center p-4">
          <div className="bg-[#0a0a0c] border border-blue-500/30 rounded-[32px] max-w-md w-full p-8 text-center space-y-5 shadow-2xl">
            <div className="w-14 h-14 rounded-2xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400 text-2xl mx-auto">
              <i className="fas fa-lock"></i>
            </div>
            <h3 className="text-xl font-orbitron font-black text-white uppercase">Member Sign-In Required</h3>
            <p className="text-xs text-slate-400 leading-relaxed">{authPrompt}</p>
            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setAuthPrompt(null);
                  onNavigate?.('login');
                }}
                className="flex-1 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-orbitron text-[10px] font-black uppercase tracking-widest"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthPrompt(null);
                  onNavigate?.('onboarding');
                }}
                className="flex-1 py-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white font-orbitron text-[10px] font-black uppercase tracking-widest"
              >
                Join Hub
              </button>
            </div>
            <button
              type="button"
              onClick={() => setAuthPrompt(null)}
              className="text-[10px] font-orbitron uppercase tracking-widest text-slate-500 hover:text-white"
            >
              Keep Reading
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default ForumView;
