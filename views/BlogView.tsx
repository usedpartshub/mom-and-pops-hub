import React, { useState, useEffect, useMemo } from 'react';
import { BlogPost, NicheType, NICHES, User } from '../types';
import { gemini } from '../geminiService';

const BLOG_STORAGE_KEY = 'nexus_blog_posts';

const MOCK_BLOGS: BlogPost[] = [
  {
    id: 'b1',
    title: 'How to Save your 7.3 HPOP from Air Contamination',
    slug: 'save-73-hpop',
    content: 'Air in your high-pressure oil system can cause rough starts and poor performance. In the neighborly spirit of Boissevain, we recommend checking the high-pressure oil pump lines before assuming the pump is dead.',
    author: 'Daniel Godin',
    tags: ['7.3 Powerstroke', 'Diesel', 'Maintenance'],
    viewCount: 1240,
    createdAt: '2h ago',
    status: 'published',
    seoScore: 94
  },
  {
    id: 'b2',
    title: 'Ford 75-79 Differential Gear Ratios Explained',
    slug: 'ford-diff-ratios',
    content: 'Choosing the right gear ratio is critical for both towing capacity and fuel economy. Whether you are restoring a 1975 or a 1979 F-150, the neighborhood wisdom says measure twice, buy once.',
    author: 'Pierre Godin',
    tags: ['Classic Ford', 'Drivetrain', 'Technical'],
    viewCount: 856,
    createdAt: '1d ago',
    status: 'published',
    seoScore: 88
  }
];

function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || `silo-${Date.now()}`
  );
}

const BlogView: React.FC<{
  niche?: NicheType;
  user?: User | null;
  onNavigate?: (view: any, intent?: any) => void;
}> = ({
  niche = NicheType.MECHANICAL,
  user,
  onNavigate
}) => {
  const config = NICHES[niche];
  const [authPrompt, setAuthPrompt] = useState<string | null>(null);

  const [blogs, setBlogs] = useState<BlogPost[]>(() => {
    try {
      const saved = localStorage.getItem(BLOG_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return MOCK_BLOGS;
  });

  const [activeTab, setActiveTab] = useState<'public' | 'studio'>('public');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState<string>('all');

  const [isCreating, setIsCreating] = useState(false);
  const [draftMode, setDraftMode] = useState<'ai' | 'manual'>('ai');
  const [topic, setTopic] = useState('');
  const [manualTitle, setManualTitle] = useState('');
  const [manualTags, setManualTags] = useState('');
  const [manualContent, setManualContent] = useState('');
  const [createError, setCreateError] = useState('');

  const [editingPost, setEditingPost] = useState<BlogPost | null>(null);
  const [editingTagsText, setEditingTagsText] = useState('');
  const [selectedPost, setSelectedPost] = useState<BlogPost | null>(null);
  const [copiedArticle, setCopiedArticle] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [studioBanner, setStudioBanner] = useState('');
  const [loading, setLoading] = useState(false);
  const [indexingStatus, setIndexingStatus] = useState<{
    active: boolean;
    progress: number;
    step: string;
    targetId?: string;
  }>({ active: false, progress: 0, step: '' });

  useEffect(() => {
    try {
      localStorage.setItem(BLOG_STORAGE_KEY, JSON.stringify(blogs));
    } catch {
      // ignore storage errors
    }
  }, [blogs]);

  const publishedBlogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return blogs.filter(b => {
      if (b.status === 'draft') return false;
      const matchesTag = selectedTag === 'all' || b.tags.includes(selectedTag);
      const matchesQuery =
        !q ||
        b.title.toLowerCase().includes(q) ||
        b.content.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        b.tags.some(t => t.toLowerCase().includes(q));
      return matchesTag && matchesQuery;
    });
  }, [blogs, searchQuery, selectedTag]);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    blogs
      .filter(b => b.status !== 'draft')
      .forEach(b => b.tags.forEach(t => set.add(t)));
    return Array.from(set);
  }, [blogs]);

  const simulateIndexing = async (postId: string) => {
    setIndexingStatus({ active: true, progress: 0, step: 'Initiating Signal...', targetId: postId });
    setBlogs(prev => prev.map(b => (b.id === postId ? { ...b, status: 'indexing' } : b)));

    const steps = [
      { p: 20, s: 'Analyzing Logic Gaps...' },
      { p: 50, s: 'Linking to Neighbor Nodes...' },
      { p: 80, s: 'Pushing to Search Silos...' },
      { p: 100, s: 'Signal Confirmed.' }
    ];

    for (const step of steps) {
      await new Promise(resolve => setTimeout(resolve, 450));
      setIndexingStatus(prev => ({ ...prev, progress: step.p, step: step.s }));
    }

    setBlogs(prev => prev.map(b => (b.id === postId ? { ...b, status: 'published' } : b)));
    setTimeout(() => setIndexingStatus({ active: false, progress: 0, step: '' }), 1500);
  };

  const handleGenerate = async () => {
    if (!topic.trim()) return;
    setLoading(true);
    setCreateError('');

    let result: any = null;
    try {
      result = await gemini.generateBlogPost(topic, niche);
    } catch {
      result = null;
    }

    const fallbackTitle = topic.trim().split('\n')[0].slice(0, 72);
    const title = result?.title && typeof result.title === 'string' ? result.title : fallbackTitle;
    const content =
      result?.content && typeof result.content === 'string'
        ? result.content
        : `Field Guide (${config.label}): ${topic.trim()}. Verify baseline specifications, inspect wear points first, and document parts or torque settings for neighborhood reuse.`;
    const tags: string[] =
      Array.isArray(result?.tags) && result.tags.length > 0
        ? result.tags
        : [config.label.split(' ')[0], 'Field Guide', 'Local Hub'];

    const newId = Date.now().toString();
    const newPost: BlogPost = {
      id: newId,
      title,
      slug: result?.slug || slugify(title),
      content,
      author: user?.businessName || user?.name || 'NEXus Architect',
      tags,
      viewCount: 1,
      createdAt: 'Just now',
      status: 'draft',
      seoScore: Math.floor(Math.random() * 15) + 84
    };

    setBlogs(prev => [newPost, ...prev]);
    setIsCreating(false);
    setTopic('');
    setLoading(false);
    await simulateIndexing(newId);
  };

  const handleCreateManual = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError('');
    if (!manualTitle.trim() || !manualContent.trim()) {
      setCreateError('Please enter both a title and technical article content.');
      return;
    }
    const tags = manualTags
      .split(',')
      .map(t => t.trim())
      .filter(Boolean);
    const newId = Date.now().toString();
    const newPost: BlogPost = {
      id: newId,
      title: manualTitle.trim(),
      slug: slugify(manualTitle),
      content: manualContent.trim(),
      author: user?.businessName || user?.name || 'NEXus Architect',
      tags: tags.length > 0 ? tags : [config.label, 'Guide'],
      viewCount: 1,
      createdAt: 'Just now',
      status: 'draft',
      seoScore: 90
    };
    setBlogs(prev => [newPost, ...prev]);
    setManualTitle('');
    setManualTags('');
    setManualContent('');
    setIsCreating(false);
    await simulateIndexing(newId);
  };

  const openEditModal = (blog: BlogPost) => {
    setEditingPost(blog);
    setEditingTagsText(blog.tags.join(', '));
  };

  const handleUpdate = async () => {
    if (!editingPost) return;
    setLoading(true);
    const updatedTags = editingTagsText
      .split(',')
      .map(t => t.trim())
      .filter(Boolean);
    const updatedPost: BlogPost = {
      ...editingPost,
      slug: slugify(editingPost.title),
      tags: updatedTags.length > 0 ? updatedTags : editingPost.tags,
      status: 'indexing'
    };

    setBlogs(prev => prev.map(b => (b.id === updatedPost.id ? updatedPost : b)));
    const postId = updatedPost.id;
    setEditingPost(null);
    setLoading(false);

    await simulateIndexing(postId);
  };

  const handleRetract = (blog: BlogPost) => {
    const nextStatus = blog.status === 'draft' ? 'published' : 'draft';
    setBlogs(prev => prev.map(b => (b.id === blog.id ? { ...b, status: nextStatus } : b)));
    if (selectedPost?.id === blog.id && nextStatus === 'draft') {
      setSelectedPost(null);
    }
    setStudioBanner(
      nextStatus === 'draft'
        ? `Retracted "${blog.title}" to Author Studio drafts (hidden from Reader View).`
        : `Republished "${blog.title}" to Reader View.`
    );
    setTimeout(() => setStudioBanner(''), 3500);
  };

  const handlePermanentDelete = (id: string) => {
    setBlogs(prev => prev.filter(b => b.id !== id));
    if (selectedPost?.id === id) setSelectedPost(null);
    setConfirmDeleteId(null);
  };

  const trackSiloClick = (blog: BlogPost) => {
    const incremented = { ...blog, viewCount: blog.viewCount + 1 };
    setBlogs(prev => prev.map(b => (b.id === blog.id ? incremented : b)));
    setSelectedPost(incremented);
    setCopiedArticle(false);
  };

  const handleCopyArticle = (post: BlogPost) => {
    const text = `# ${post.title}\nBy ${post.author} (${post.createdAt})\nTags: ${post.tags.join(', ')}\n\n${post.content}`;
    navigator.clipboard.writeText(text).then(() => {
      setCopiedArticle(true);
      setTimeout(() => setCopiedArticle(false), 2000);
    });
  };

  const handleDownloadArticle = (post: BlogPost) => {
    const text = [
      `MOM AND POP'S HUB — ${config.labels.blog}`,
      `==========================================`,
      `TITLE: ${post.title}`,
      `AUTHOR: ${post.author}`,
      `TAGS: ${post.tags.join(', ')}`,
      `SEO SCORE: ${post.seoScore}`,
      ``,
      post.content
    ].join('\n');
    const blob = new Blob([text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${post.slug || 'solution_silo'}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 space-y-8 pb-20">
      {indexingStatus.active && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 w-full max-w-md px-4 pointer-events-none">
          <div className="bg-slate-900/90 backdrop-blur-md border border-blue-500/50 rounded-2xl p-4 shadow-2xl pointer-events-auto animate-in slide-in-from-top-4">
            <div className="flex justify-between items-center mb-2">
              <div className="flex items-center gap-2">
                <i className="fas fa-satellite-dish text-blue-500 animate-pulse"></i>
                <span className="text-[10px] font-orbitron text-white uppercase tracking-widest">NEXus Indexer Active</span>
              </div>
              <span className="text-[9px] text-blue-400 font-mono">{indexingStatus.progress}%</span>
            </div>
            <div className="h-1 bg-slate-800 rounded-full overflow-hidden mb-2">
              <div
                className="h-full bg-blue-500 transition-all duration-500 shadow-[0_0_10px_rgba(59,130,246,0.5)]"
                style={{ width: `${indexingStatus.progress}%` }}
              ></div>
            </div>
            <p className="text-[9px] text-slate-500 font-orbitron uppercase text-center tracking-tighter italic">{indexingStatus.step}</p>
          </div>
        </div>
      )}

      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6">
        <div>
          <h2 className="text-3xl font-orbitron font-bold uppercase tracking-tighter">
            {config.labels.blog.split(' ')[0]}{' '}
            <span className="text-blue-500">{config.labels.blog.split(' ').slice(1).join(' ')}</span>
          </h2>
          <p className="text-slate-400 text-sm italic">"Content that builds the neighborhood, one signal at a time."</p>
        </div>

        <div className="flex items-center gap-4 bg-slate-900/80 p-1.5 rounded-2xl border border-white/5">
          <button
            onClick={() => setActiveTab('public')}
            className={`px-6 py-2 rounded-xl text-[10px] font-orbitron font-bold uppercase tracking-widest transition-all ${
              activeTab === 'public' ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-500 hover:text-white'
            }`}
          >
            Reader View ({publishedBlogs.length})
          </button>
          <button
            onClick={() => {
              if (!user) {
                setAuthPrompt('Sign in to access Author Studio and manage or publish Solution Journal articles.');
                return;
              }
              setActiveTab('studio');
            }}
            className={`px-6 py-2 rounded-xl text-[10px] font-orbitron font-bold uppercase tracking-widest transition-all ${
              activeTab === 'studio' ? 'bg-indigo-600 text-white shadow-lg' : 'text-slate-500 hover:text-white'
            }`}
          >
            Author Studio ({blogs.length})
          </button>
        </div>
      </div>

      {activeTab === 'public' ? (
        <div className="space-y-6">
          <div className="flex flex-col md:flex-row justify-between gap-4 items-stretch md:items-center">
            <div className="flex flex-col sm:flex-row gap-3 flex-grow">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search journals, tags, or authors..."
                className="flex-grow bg-slate-900/60 border border-white/10 rounded-xl px-4 py-3 text-xs text-white outline-none focus:border-blue-500"
              />
              {allTags.length > 0 && (
                <select
                  value={selectedTag}
                  onChange={(e) => setSelectedTag(e.target.value)}
                  className="bg-slate-900 border border-white/10 rounded-xl px-4 py-3 text-xs text-slate-300 outline-none"
                >
                  <option value="all">All Tags</option>
                  {allTags.map(tag => (
                    <option key={tag} value={tag}>{tag}</option>
                  ))}
                </select>
              )}
            </div>
            <button
              onClick={() => {
                if (!user) {
                  setAuthPrompt('Sign in or create a Hub account to draft and publish Journal articles.');
                  return;
                }
                setCreateError('');
                setIsCreating(true);
              }}
              className="bg-blue-600 hover:bg-blue-500 text-white font-orbitron text-xs px-8 py-3.5 rounded-xl font-bold flex items-center justify-center gap-2 shadow-lg shadow-blue-600/30 transition-all active:scale-95 whitespace-nowrap"
            >
              <i className="fas fa-pen-nib"></i> DRAFT NEW SILO
            </button>
          </div>

          {publishedBlogs.length === 0 ? (
            <div className="bg-slate-900/40 border border-white/10 rounded-3xl p-12 text-center space-y-3">
              <p className="text-slate-400 text-sm">No published journal entries match your filter.</p>
              <button
                onClick={() => {
                  setSearchQuery('');
                  setSelectedTag('all');
                }}
                className="text-[10px] font-orbitron uppercase tracking-widest text-blue-400 hover:text-white"
              >
                Clear Filter
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              {publishedBlogs.map(blog => (
                <div
                  key={blog.id}
                  className="bg-slate-900/50 border border-white/10 rounded-3xl overflow-hidden hover:border-blue-500/30 transition-all group relative flex flex-col justify-between"
                >
                  <div
                    className="h-44 bg-gradient-to-br from-slate-800 via-blue-950/50 to-slate-900 relative overflow-hidden cursor-pointer"
                    onClick={() => trackSiloClick(blog)}
                  >
                    <img
                      src="https://images.unsplash.com/photo-1517520287167-4bda64282b54?q=80&w=400&auto=format&fit=crop"
                      alt={blog.title}
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).style.display = 'none';
                      }}
                      className="w-full h-full object-cover mix-blend-overlay opacity-50 grayscale group-hover:grayscale-0 group-hover:scale-105 transition-all duration-700"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-900 via-slate-900/40 to-transparent"></div>
                    <div className="absolute bottom-4 left-4 right-4">
                      <div className="flex flex-wrap gap-1.5 mb-2">
                        {blog.tags.map(tag => (
                          <span
                            key={tag}
                            className="text-[8px] font-orbitron bg-blue-500/20 text-blue-300 px-2 py-0.5 rounded border border-blue-500/30 uppercase tracking-tighter"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                      <h3 className="text-lg font-bold text-white group-hover:text-blue-400 transition-colors leading-tight line-clamp-2">
                        {blog.title}
                      </h3>
                    </div>
                    {blog.status === 'indexing' && (
                      <div className="absolute inset-0 bg-blue-900/40 backdrop-blur-sm flex items-center justify-center">
                        <i className="fas fa-satellite-dish text-white animate-spin text-2xl"></i>
                      </div>
                    )}
                  </div>
                  <div className="p-6 flex flex-col flex-grow justify-between">
                    <p className="text-sm text-slate-400 line-clamp-3 mb-6 leading-relaxed italic">{blog.content}</p>
                    <div className="flex justify-between items-center pt-4 border-t border-white/5">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-xl bg-slate-800 border border-white/5 flex items-center justify-center text-[10px] text-blue-400">
                          <i className="fas fa-user-gear"></i>
                        </div>
                        <div className="flex flex-col">
                          <span className="text-[10px] text-white font-bold uppercase tracking-widest">{blog.author}</span>
                          <span className="text-[9px] text-slate-500 font-orbitron">{blog.createdAt}</span>
                        </div>
                      </div>
                      <div className="flex gap-3">
                        {user && (
                          <button
                            onClick={() => openEditModal(blog)}
                            className="text-slate-500 hover:text-blue-400 transition-colors p-2"
                            title="Edit Silo"
                          >
                            <i className="fas fa-pen-to-square"></i>
                          </button>
                        )}
                        <button
                          onClick={() => trackSiloClick(blog)}
                          className="text-[9px] font-orbitron text-blue-400 hover:text-white transition-colors uppercase tracking-[0.2em] font-bold"
                        >
                          STUDY <i className="fas fa-arrow-right ml-1"></i>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          <div className="bg-slate-900/50 border border-white/10 rounded-3xl overflow-hidden shadow-2xl p-6 md:p-8 space-y-6">
            <div className="flex flex-wrap justify-between items-center gap-4">
              <div>
                <h3 className="text-xs font-orbitron text-blue-400 uppercase tracking-widest font-bold">
                  Author Authority Manifold
                </h3>
                <p className="text-[11px] text-slate-500 mt-1">
                  Modify, retract to drafts, republish, or permanently delete Solution Silos.
                </p>
              </div>
              <button
                onClick={() => {
                  setCreateError('');
                  setIsCreating(true);
                }}
                className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-orbitron font-bold uppercase tracking-widest"
              >
                <i className="fas fa-plus mr-2"></i> New Silo
              </button>
            </div>

            {studioBanner && (
              <div className="bg-indigo-600/15 border border-indigo-500/30 rounded-2xl px-4 py-3 text-xs text-indigo-200 flex items-center gap-2">
                <i className="fas fa-circle-info text-indigo-400"></i>
                <span>{studioBanner}</span>
              </div>
            )}

            <div className="space-y-4">
              {blogs.map(blog => (
                <div
                  key={blog.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 bg-black/20 border border-white/5 rounded-2xl hover:bg-black/40 transition-all"
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <div className={blog.status === 'draft' ? 'text-amber-400' : 'text-blue-500'}>
                      <i className="fas fa-file-lines"></i>
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white truncate">{blog.title}</div>
                      <div className="text-[10px] text-slate-500 uppercase font-orbitron">
                        <span className={blog.status === 'draft' ? 'text-amber-400' : 'text-emerald-400'}>
                          {blog.status === 'draft' ? 'retracted (draft)' : blog.status}
                        </span>
                        {' • '}SEO: {blog.seoScore} • {blog.viewCount} views
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 shrink-0">
                    <button
                      onClick={() => openEditModal(blog)}
                      className="text-[10px] font-orbitron text-blue-400 uppercase tracking-widest hover:text-white transition-all"
                    >
                      Modify
                    </button>
                    <button
                      onClick={() => handleRetract(blog)}
                      className={`text-[10px] font-orbitron uppercase tracking-widest transition-all ${
                        blog.status === 'draft'
                          ? 'text-emerald-400 hover:text-emerald-300'
                          : 'text-amber-400/80 hover:text-amber-300'
                      }`}
                    >
                      {blog.status === 'draft' ? 'Republish' : 'Retract'}
                    </button>
                    {confirmDeleteId === blog.id ? (
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handlePermanentDelete(blog.id)}
                          className="text-[10px] font-orbitron bg-red-600 text-white px-2.5 py-1 rounded-lg uppercase"
                        >
                          Confirm
                        </button>
                        <button
                          onClick={() => setConfirmDeleteId(null)}
                          className="text-[10px] font-orbitron text-slate-400 hover:text-white uppercase"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setConfirmDeleteId(blog.id)}
                        className="text-[10px] font-orbitron text-red-500/60 uppercase tracking-widest hover:text-red-400 transition-all"
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* VIEW MODAL */}
      {selectedPost && (
        <div className="fixed inset-0 z-[100] bg-black/95 backdrop-blur-2xl flex items-center justify-center p-4 md:p-10 overflow-y-auto">
          <div className="bg-[#0a0a0c] border border-blue-500/20 rounded-[50px] w-full max-w-4xl shadow-2xl animate-in zoom-in-95 my-auto flex flex-col overflow-hidden">
            <div className="relative h-64 md:h-80 shrink-0 bg-gradient-to-br from-slate-800 via-blue-950/60 to-[#0a0a0c]">
              <img
                src="https://images.unsplash.com/photo-1517520287167-4bda64282b54?q=80&w=1200&auto=format&fit=crop"
                alt="Header"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                }}
                className="w-full h-full object-cover opacity-40 grayscale"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0a0a0c] via-[#0a0a0c]/40 to-transparent"></div>
              <button
                onClick={() => setSelectedPost(null)}
                className="absolute top-8 right-8 w-12 h-12 rounded-full bg-black/50 border border-white/10 flex items-center justify-center text-white hover:bg-red-500/20 hover:border-red-500/50 transition-all z-10"
              >
                <i className="fas fa-times text-xl"></i>
              </button>
              <div className="absolute bottom-10 left-10 right-10">
                <div className="flex flex-wrap gap-3 mb-4">
                  {selectedPost.tags.map(tag => (
                    <span
                      key={tag}
                      className="text-[10px] font-orbitron bg-blue-500/20 text-blue-400 px-3 py-1 rounded-lg border border-blue-500/30 uppercase tracking-widest"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
                <h3 className="text-3xl md:text-5xl font-orbitron font-black text-white uppercase tracking-tighter leading-none">
                  {selectedPost.title}
                </h3>
              </div>
            </div>

            <div className="p-8 md:p-14 space-y-10 overflow-y-auto custom-scrollbar">
              <div className="flex items-center justify-between border-b border-white/5 pb-8">
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-2xl bg-blue-600/10 flex items-center justify-center text-blue-400 border border-blue-500/20 text-xl">
                    <i className="fas fa-user-gear"></i>
                  </div>
                  <div>
                    <p className="text-[10px] font-orbitron text-slate-500 uppercase tracking-widest mb-1">Architectural Lead</p>
                    <h4 className="text-lg font-bold text-white uppercase tracking-tight">{selectedPost.author}</h4>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-[10px] font-orbitron text-slate-500 uppercase tracking-widest mb-1">Signal Established</p>
                  <p className="text-sm text-blue-400 font-bold">{selectedPost.createdAt}</p>
                </div>
              </div>

              <div className="prose prose-invert max-w-none">
                <p className="text-xl text-slate-300 leading-relaxed italic font-light border-l-4 border-blue-500/30 pl-8 py-2 whitespace-pre-wrap">
                  "{selectedPost.content}"
                </p>

                <div className="mt-10 space-y-4 text-slate-400 leading-relaxed text-sm">
                  <p>
                    This technical entry is stored locally inside the Hub Solution Journal so neighborhood operators can keep repair procedures accessible offline.
                  </p>
                </div>
              </div>

              <div className="pt-8 border-t border-white/5 flex flex-col md:flex-row justify-between items-center gap-6">
                <div className="flex items-center gap-6">
                  <div className="text-center">
                    <p className="text-[9px] font-orbitron text-slate-600 uppercase tracking-widest mb-1">Views</p>
                    <p className="text-white font-bold">{selectedPost.viewCount}</p>
                  </div>
                  <div className="text-center">
                    <p className="text-[9px] font-orbitron text-slate-600 uppercase tracking-widest mb-1">SEO Score</p>
                    <p className="text-emerald-500 font-bold">{selectedPost.seoScore}</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-3">
                  <button
                    onClick={() => handleCopyArticle(selectedPost)}
                    className="bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 px-6 py-4 rounded-2xl font-orbitron font-bold text-xs uppercase tracking-widest transition-all"
                  >
                    <i className={`fas ${copiedArticle ? 'fa-check text-emerald-400' : 'fa-copy'} mr-2`}></i>
                    {copiedArticle ? 'Copied' : 'Copy'}
                  </button>
                  <button
                    onClick={() => handleDownloadArticle(selectedPost)}
                    className="bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 px-6 py-4 rounded-2xl font-orbitron font-bold text-xs uppercase tracking-widest transition-all"
                  >
                    <i className="fas fa-download mr-2"></i> .TXT
                  </button>
                  <button
                    onClick={() => setSelectedPost(null)}
                    className="bg-blue-600 hover:bg-blue-500 text-white px-8 py-4 rounded-2xl font-orbitron font-black text-xs uppercase tracking-widest transition-all shadow-xl"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CREATE MODAL */}
      {isCreating && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-blue-500/30 rounded-3xl w-full max-w-xl p-8 holographic-glow animate-in zoom-in-95 shadow-[0_0_100px_rgba(37,99,235,0.15)] my-auto space-y-6">
            <div className="flex justify-between items-center">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-600/20 flex items-center justify-center text-blue-500 border border-blue-500/30">
                  <i className="fas fa-magic"></i>
                </div>
                <div>
                  <h3 className="font-orbitron font-bold text-white uppercase tracking-tighter">Draft Solution Silo</h3>
                  <p className="text-[10px] text-slate-500 font-orbitron uppercase tracking-widest">
                    AI Assisted or Direct Authoring
                  </p>
                </div>
              </div>
              <button onClick={() => setIsCreating(false)} className="text-slate-500 hover:text-white transition-colors">
                <i className="fas fa-times text-xl"></i>
              </button>
            </div>

            <div className="flex bg-black/40 p-1 rounded-xl border border-white/5">
              <button
                type="button"
                onClick={() => setDraftMode('ai')}
                className={`flex-1 py-2 rounded-lg text-[10px] font-orbitron uppercase tracking-widest font-bold transition-all ${
                  draftMode === 'ai' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                AI Draft
              </button>
              <button
                type="button"
                onClick={() => setDraftMode('manual')}
                className={`flex-1 py-2 rounded-lg text-[10px] font-orbitron uppercase tracking-widest font-bold transition-all ${
                  draftMode === 'manual' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Manual Write
              </button>
            </div>

            {createError && (
              <div className="bg-red-950/40 border border-red-500/40 text-red-300 text-xs px-4 py-2.5 rounded-xl">
                {createError}
              </div>
            )}

            {draftMode === 'ai' ? (
              <div className="space-y-6">
                <textarea
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="What's the diagnostic topic or local guide you want to publish?"
                  className="w-full h-40 bg-slate-800/50 border border-white/10 rounded-2xl p-5 text-white focus:border-blue-500 outline-none transition-all text-sm"
                />
                <button
                  onClick={handleGenerate}
                  disabled={loading || !topic.trim()}
                  className="w-full bg-blue-600 hover:bg-blue-500 text-white py-4 rounded-2xl font-orbitron font-bold text-sm uppercase tracking-widest flex items-center justify-center gap-3 disabled:opacity-50"
                >
                  {loading ? <i className="fas fa-cog animate-spin"></i> : <i className="fas fa-satellite-dish"></i>}
                  {loading ? 'CALCULATING SILO LOGIC...' : 'IGNITE SEARCH SIGNAL'}
                </button>
              </div>
            ) : (
              <form onSubmit={handleCreateManual} className="space-y-4">
                <input
                  type="text"
                  value={manualTitle}
                  onChange={(e) => setManualTitle(e.target.value)}
                  placeholder="Article Title..."
                  className="w-full bg-slate-800/50 border border-white/10 rounded-xl px-4 py-3 text-sm text-white outline-none focus:border-blue-500"
                />
                <input
                  type="text"
                  value={manualTags}
                  onChange={(e) => setManualTags(e.target.value)}
                  placeholder="Tags (comma-separated, e.g. Diesel, Wiring, Winter)"
                  className="w-full bg-slate-800/50 border border-white/10 rounded-xl px-4 py-3 text-xs text-slate-300 outline-none focus:border-blue-500"
                />
                <textarea
                  rows={6}
                  value={manualContent}
                  onChange={(e) => setManualContent(e.target.value)}
                  placeholder="Write your full field guide or technical breakdown..."
                  className="w-full bg-slate-800/50 border border-white/10 rounded-xl p-4 text-sm text-white outline-none focus:border-blue-500"
                />
                <button
                  type="submit"
                  className="w-full bg-emerald-600 hover:bg-emerald-500 text-white py-4 rounded-2xl font-orbitron font-bold text-xs uppercase tracking-widest"
                >
                  Publish Solution Silo
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* EDIT MODAL */}
      {editingPost && (
        <div className="fixed inset-0 z-50 bg-black/95 backdrop-blur-xl flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-[#0a0a0c] border border-blue-500/30 rounded-[40px] w-full max-w-2xl p-8 md:p-12 shadow-2xl animate-in zoom-in-95 my-10">
            <div className="flex justify-between items-center mb-8">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-indigo-600/20 flex items-center justify-center text-indigo-400 border border-indigo-500/30">
                  <i className="fas fa-pen-nib"></i>
                </div>
                <div>
                  <h3 className="text-2xl font-orbitron font-bold text-white uppercase tracking-tighter">Refine Silo</h3>
                  <p className="text-[10px] text-slate-500 font-orbitron uppercase tracking-widest">
                    Updating {editingPost.title}
                  </p>
                </div>
              </div>
              <button onClick={() => setEditingPost(null)} className="text-slate-500 hover:text-white">
                <i className="fas fa-times text-2xl"></i>
              </button>
            </div>
            <div className="space-y-5">
              <div>
                <label className="block text-[9px] font-orbitron text-slate-500 mb-2 uppercase tracking-[0.3em]">Silo Title</label>
                <input
                  type="text"
                  value={editingPost.title}
                  onChange={(e) => setEditingPost({ ...editingPost, title: e.target.value })}
                  className="w-full bg-slate-900 border border-white/5 rounded-xl px-5 py-4 text-white focus:border-blue-500 outline-none font-bold"
                />
              </div>
              <div>
                <label className="block text-[9px] font-orbitron text-slate-500 mb-2 uppercase tracking-[0.3em]">
                  Tags (comma-separated)
                </label>
                <input
                  type="text"
                  value={editingTagsText}
                  onChange={(e) => setEditingTagsText(e.target.value)}
                  className="w-full bg-slate-900 border border-white/5 rounded-xl px-5 py-3 text-xs text-slate-300 focus:border-blue-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-[9px] font-orbitron text-slate-500 mb-2 uppercase tracking-[0.3em]">Technical Content</label>
                <textarea
                  rows={8}
                  value={editingPost.content}
                  onChange={(e) => setEditingPost({ ...editingPost, content: e.target.value })}
                  className="w-full bg-slate-900 border border-white/5 rounded-xl px-5 py-4 text-sm text-slate-300 focus:border-blue-500 outline-none leading-relaxed italic"
                />
              </div>
              <div className="flex gap-4">
                <button
                  onClick={() => setEditingPost(null)}
                  className="flex-grow bg-slate-800 text-slate-400 font-bold py-5 rounded-2xl text-[10px] font-orbitron tracking-widest uppercase hover:text-white transition-all"
                >
                  Abort Changes
                </button>
                <button
                  onClick={handleUpdate}
                  disabled={loading}
                  className="flex-grow bg-blue-600 text-white font-bold py-5 rounded-2xl text-[10px] font-orbitron tracking-widest uppercase shadow-xl shadow-blue-600/30 hover:bg-blue-500 transition-all flex items-center justify-center gap-3"
                >
                  {loading ? <i className="fas fa-sync animate-spin"></i> : <i className="fas fa-cloud-arrow-up"></i>}
                  RE-INDEX SILO
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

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

export default BlogView;
