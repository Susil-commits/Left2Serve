'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { ArrowLeft, MessageSquare, Plus, Send, Trash2, Users } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

interface ForumCategory {
  id: number;
  name: string;
  description?: string;
  read_roles: string[];
  write_roles: string[];
}

interface ForumPost {
  id: number;
  category_id: number;
  user_id: number;
  title: string;
  content: string;
  created_at: string;
  author_name?: string;
  author_role?: string;
  reply_count: number;
}

interface ForumReply {
  id: number;
  post_id: number;
  user_id: number;
  content: string;
  created_at: string;
  author_name?: string;
  author_role?: string;
}

export default function ForumPage() {
  const { user, token, loading: authLoading } = useAuth();
  const [categories, setCategories] = useState<ForumCategory[]>([]);
  const [selectedCatId, setSelectedCatId] = useState<number | null>(null);
  const [posts, setPosts] = useState<ForumPost[]>([]);
  const [selectedPost, setSelectedPost] = useState<ForumPost | null>(null);
  const [replies, setReplies] = useState<ForumReply[]>([]);
  const [loading, setLoading] = useState(true);
  const [postsLoading, setPostsLoading] = useState(false);
  const [error, setError] = useState('');

  const [showComposer, setShowComposer] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [replyContent, setReplyContent] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const apiBase = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000';

  const loadPosts = useCallback(async (categoryId: number) => {
    if (!token) return;
    setPostsLoading(true);
    try {
      const res = await fetch(`${apiBase}/api/forum/categories/${categoryId}/posts`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || 'Failed to load discussions');
      }
      const data = await res.json();
      setPosts(data.posts || []);
      setError('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load posts');
    } finally {
      setPostsLoading(false);
    }
  }, [apiBase, token]);

  const loadCategories = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${apiBase}/api/forum/categories`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Failed to load forum categories');
      const data: ForumCategory[] = await res.json();
      setCategories(data);
      if (data.length > 0) {
        const initialId = data[0].id;
        setSelectedCatId(initialId);
        await loadPosts(initialId);
      }
      setError('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load forum');
    } finally {
      setLoading(false);
    }
  }, [apiBase, token, loadPosts]);

  useEffect(() => {
    let active = true;
    const init = async () => {
      if (authLoading) return;
      if (token && user) {
        await loadCategories();
      } else if (active) {
        setLoading(false);
      }
    };
    void init();
    return () => {
      active = false;
    };
  }, [authLoading, token, user, loadCategories]);

  const openPost = async (postId: number) => {
    if (!token) return;
    setPostsLoading(true);
    try {
      const res = await fetch(`${apiBase}/api/forum/posts/${postId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Unable to open thread');
      const data = await res.json();
      setSelectedPost(data.post);
      setReplies(data.replies || []);
      setError('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load thread');
    } finally {
      setPostsLoading(false);
    }
  };

  const handleSelectCategory = (categoryId: number) => {
    setSelectedCatId(categoryId);
    setSelectedPost(null);
    setShowComposer(false);
    void loadPosts(categoryId);
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !selectedCatId || !newTitle.trim() || !newContent.trim()) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch(`${apiBase}/api/forum/categories/${selectedCatId}/posts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ title: newTitle.trim(), content: newContent.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not publish thread');
      setNewTitle('');
      setNewContent('');
      setShowComposer(false);
      await loadPosts(selectedCatId);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Post creation failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !selectedPost || !replyContent.trim()) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch(`${apiBase}/api/forum/posts/${selectedPost.id}/replies`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ content: replyContent.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not post reply');
      setReplyContent('');
      await openPost(selectedPost.id);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Reply failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeletePost = async (postId: number) => {
    if (!token || !selectedCatId) return;
    try {
      const res = await fetch(`${apiBase}/api/forum/posts/${postId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Delete failed');
      setSelectedPost(null);
      await loadPosts(selectedCatId);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to delete post');
    }
  };

  const handleDeleteReply = async (replyId: number) => {
    if (!token || !selectedPost) return;
    try {
      const res = await fetch(`${apiBase}/api/forum/replies/${replyId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Delete failed');
      await openPost(selectedPost.id);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to delete reply');
    }
  };

  const selectedCategory = categories.find((c) => c.id === selectedCatId) || null;
  const canWrite = Boolean(
    selectedCategory && user && Array.isArray(selectedCategory.write_roles) && selectedCategory.write_roles.includes(user.role)
  );

  if (authLoading || loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-16 text-center text-sm text-slate-500">
        Loading community channels...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-lg mx-auto px-4 py-20 text-center">
        <Users className="w-10 h-10 text-slate-300 mx-auto" />
        <h1 className="mt-4 text-xl font-bold text-slate-900">Sign in to join the Community Forum</h1>
        <p className="mt-2 text-sm text-slate-500">
          Coordinate route schedules, cold-chain logistics, and kitchen partner guidelines with verified participants.
        </p>
        <Link
          href="/login?redirect=/forum"
          className="mt-6 inline-flex items-center px-5 py-2.5 rounded-xl bg-rose-600 text-white text-sm font-semibold hover:bg-rose-700"
        >
          Sign In
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-rose-600">Network Coordination</div>
          <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight mt-1">Community Forum</h1>
          <p className="text-sm text-slate-500 mt-1">
            Role-aware discussion channels for donors, NGOs, volunteers, and operations staff.
          </p>
        </div>

        {canWrite && !selectedPost && (
          <button
            type="button"
            onClick={() => setShowComposer((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{showComposer ? 'Close Composer' : 'New Thread'}</span>
          </button>
        )}
      </div>

      {error && (
        <div className="mb-6 p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <aside className="lg:col-span-4 space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1 mb-2">
            Channels ({categories.length})
          </div>
          {categories.map((cat) => {
            const active = cat.id === selectedCatId;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => handleSelectCategory(cat.id)}
                className={`w-full text-left p-4 rounded-2xl border transition-all ${
                  active
                    ? 'bg-white border-rose-200 ring-1 ring-rose-500/20 shadow-xs'
                    : 'bg-white border-stone-200 hover:bg-stone-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-sm font-bold ${active ? 'text-rose-700' : 'text-slate-900'}`}>
                    {cat.name}
                  </span>
                </div>
                {cat.description && <p className="text-xs text-slate-500 mt-1 leading-relaxed">{cat.description}</p>}
              </button>
            );
          })}
        </aside>

        <section className="lg:col-span-8 space-y-5">
          {showComposer && canWrite && (
            <form onSubmit={handleCreatePost} className="bg-white rounded-2xl border border-stone-200 p-6 space-y-4">
              <h2 className="text-sm font-bold text-slate-900">
                Start a thread in {selectedCategory?.name}
              </h2>
              <input
                type="text"
                required
                minLength={2}
                maxLength={200}
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Thread subject (e.g. Evening refrigerated van route near Koramangala)"
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/20"
              />
              <textarea
                rows={4}
                required
                minLength={2}
                maxLength={5000}
                value={newContent}
                onChange={(e) => setNewContent(e.target.value)}
                placeholder="Share details, schedule windows, or logistics questions..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/20"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowComposer(false)}
                  className="px-4 py-2 rounded-xl border border-stone-200 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-50"
                >
                  {submitting ? 'Publishing...' : 'Publish Thread'}
                </button>
              </div>
            </form>
          )}

          {selectedPost ? (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => setSelectedPost(null)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to {selectedCategory?.name || 'threads'}</span>
              </button>

              <article className="bg-white rounded-2xl border border-stone-200 p-6">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="text-xl font-bold text-slate-900">{selectedPost.title}</h2>
                    <div className="flex items-center gap-2 mt-1.5 text-xs text-slate-500">
                      <span className="font-semibold text-slate-800">
                        {selectedPost.author_name || `User #${selectedPost.user_id}`}
                      </span>
                      {selectedPost.author_role && (
                        <span className="px-1.5 py-0.5 rounded bg-stone-100 text-[10px] font-semibold uppercase">
                          {selectedPost.author_role}
                        </span>
                      )}
                      <span className="font-mono">{new Date(selectedPost.created_at).toLocaleString()}</span>
                    </div>
                  </div>
                  {(user.id === selectedPost.user_id || user.role === 'admin') && (
                    <button
                      type="button"
                      onClick={() => handleDeletePost(selectedPost.id)}
                      className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                      aria-label="Delete thread"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <p className="mt-4 text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
                  {selectedPost.content}
                </p>
              </article>

              <div className="space-y-3">
                <div className="text-xs font-bold text-slate-700">Replies ({replies.length})</div>
                {replies.map((reply) => (
                  <div key={reply.id} className="bg-white rounded-2xl border border-stone-200 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <span className="font-bold text-slate-900">
                          {reply.author_name || `User #${reply.user_id}`}
                        </span>
                        {reply.author_role && (
                          <span className="px-1.5 py-0.5 rounded bg-stone-100 text-[10px] font-semibold uppercase">
                            {reply.author_role}
                          </span>
                        )}
                        <span className="font-mono">{new Date(reply.created_at).toLocaleString()}</span>
                      </div>
                      {(user.id === reply.user_id || user.role === 'admin') && (
                        <button
                          type="button"
                          onClick={() => handleDeleteReply(reply.id)}
                          className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                          aria-label="Delete reply"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <p className="mt-2 text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
                      {reply.content}
                    </p>
                  </div>
                ))}

                {canWrite && (
                  <form onSubmit={handleCreateReply} className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-col sm:flex-row gap-3">
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={3000}
                      value={replyContent}
                      onChange={(e) => setReplyContent(e.target.value)}
                      placeholder="Write a helpful reply..."
                      className="flex-1 px-3.5 py-2 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/20"
                    />
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shrink-0 disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Reply</span>
                    </button>
                  </form>
                )}
              </div>
            </div>
          ) : postsLoading ? (
            <div className="bg-white rounded-2xl border border-stone-200 p-12 text-center text-xs text-slate-400">
              Loading threads...
            </div>
          ) : posts.length === 0 ? (
            <div className="bg-white rounded-2xl border border-stone-200 p-12 text-center">
              <MessageSquare className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="mt-3 text-sm font-semibold text-slate-800">No threads in this channel yet</p>
              <p className="text-xs text-slate-500 mt-1">Start a conversation to align local pickup teams.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {posts.map((post) => (
                <button
                  key={post.id}
                  type="button"
                  onClick={() => void openPost(post.id)}
                  className="w-full text-left bg-white rounded-2xl border border-stone-200 p-5 hover:border-rose-200 hover:shadow-xs transition-all"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <h3 className="text-base font-bold text-slate-900 truncate">{post.title}</h3>
                      <p className="text-xs text-slate-600 mt-1.5 line-clamp-2 leading-relaxed">{post.content}</p>
                      <div className="flex flex-wrap items-center gap-2.5 mt-3 text-[11px] text-slate-500">
                        <span className="font-semibold text-slate-700">
                          {post.author_name || `User #${post.user_id}`}
                        </span>
                        {post.author_role && (
                          <span className="px-1.5 py-0.5 rounded bg-stone-100 text-[10px] font-semibold uppercase">
                            {post.author_role}
                          </span>
                        )}
                        <span className="font-mono">{new Date(post.created_at).toLocaleDateString()}</span>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-stone-100 text-slate-700 text-xs font-mono font-semibold shrink-0">
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>{post.reply_count}</span>
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
