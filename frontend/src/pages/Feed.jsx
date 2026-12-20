import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../api/client.js';
import { useAuth } from '../hooks/useAuth.js';
import { getErrorMessage } from '../utils/errors.js';
import AccountModal from '../components/AccountModal.jsx';
import BottomNav from '../components/BottomNav.jsx';
import CreatePost from '../components/CreatePost.jsx';
import EmptyState from '../components/EmptyState.jsx';
import FilterChips from '../components/FilterChips.jsx';
import Header from '../components/Header.jsx';
import PostCard from '../components/PostCard.jsx';
import { FeedSkeleton, Spinner } from '../components/Loader.jsx';
import { PlusIcon, SparklesIcon } from '../components/icons.jsx';

const PAGE_SIZE = 6;
const SORT_BY_VIEW = {
  latest: 'latest',
  liked: 'liked',
  commented: 'commented',
  mine: 'latest',
};

/** Removes duplicate posts when pages overlap (e.g. a new post arrives mid-scroll). */
function dedupeById(posts) {
  const seen = new Set();
  return posts.filter((post) => {
    if (seen.has(post.id)) return false;
    seen.add(post.id);
    return true;
  });
}

/**
 * Public home feed.
 * - Cursor-based pagination with infinite scroll + a manual "Load more" fallback.
 * - Server-side sorting/search/filter via the filter chips and header search.
 * - Likes and the comment count update optimistically; failed requests roll back.
 */
export default function Feed() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [posts, setPosts] = useState([]);
  const [view, setView] = useState('latest');
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [cursor, setCursor] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [accountOpen, setAccountOpen] = useState(false);

  const requestIdRef = useRef(0);
  const sentinelRef = useRef(null);
  const composerRef = useRef(null);
  const composerTextRef = useRef(null);

  // Debounce search input so typing does not fire a request per keystroke.
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), 350);
    return () => clearTimeout(timer);
  }, [query]);

  const loadPosts = useCallback(
    async ({ reset = false, cursorOverride = null } = {}) => {
      const requestId = requestIdRef.current + 1;
      requestIdRef.current = requestId;

      if (reset) {
        setLoading(true);
        setError('');
        setPosts([]);
        setCursor(null);
        setHasMore(false);
      } else {
        setLoadingMore(true);
        setError('');
      }

      const params = { limit: PAGE_SIZE, sort: SORT_BY_VIEW[view] };
      if (view === 'mine') params.author = 'me';
      if (debouncedQuery) params.q = debouncedQuery;
      if (!reset && cursorOverride) params.cursor = cursorOverride;

      try {
        const { data } = await api.get('/posts', { params });
        if (requestId !== requestIdRef.current) return;

        setPosts((previous) => (reset ? data.posts : dedupeById([...previous, ...data.posts])));
        setCursor(data.nextCursor || null);
        setHasMore(Boolean(data.hasMore));
        setError('');
      } catch (err) {
        if (requestId !== requestIdRef.current) return;
        setError(getErrorMessage(err));
      } finally {
        if (requestId === requestIdRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [view, debouncedQuery],
  );

  // Reload the first page when the view, search, user or manual retry changes.
  useEffect(() => {
    if (view === 'mine' && !user) return;
    loadPosts({ reset: true });
  }, [loadPosts, user, reloadKey, view]);

  // Infinite scroll: fetch the next cursor page as the sentinel approaches.
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasMore || loading || loadingMore || error) return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadPosts({ reset: false, cursorOverride: cursor });
        }
      },
      { rootMargin: '320px 0px' },
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, loading, loadingMore, error, cursor, loadPosts]);

  const closeAccount = useCallback(() => setAccountOpen(false), []);
  const openAccount = useCallback(() => setAccountOpen(true), []);

  function handleViewChange(nextView) {
    if (nextView === view) return;
    if (nextView === 'mine' && !user) {
      toast('Log in to see your posts');
      navigate('/login');
      return;
    }
    setView(nextView);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleRequireAuth(action) {
    toast(`Log in to ${action}`);
    navigate('/login');
  }

  function focusComposer() {
    if (!user) {
      handleRequireAuth('create a post');
      return;
    }
    composerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => composerTextRef.current?.focus({ preventScroll: true }), 300);
  }

  async function handleToggleLike(postId) {
    if (!user) return;

    // Optimistic update: flip the heart, count and liked-by list immediately.
    setPosts((current) =>
      current.map((post) => {
        if (post.id !== postId) return post;
        const nextLiked = !post.isLiked;
        const likedBy = nextLiked
          ? [...post.likedBy, user.username]
          : post.likedBy.filter((name) => name !== user.username);
        return {
          ...post,
          isLiked: nextLiked,
          likesCount: Math.max(0, post.likesCount + (nextLiked ? 1 : -1)),
          likedBy,
        };
      }),
    );

    try {
      const { data } = await api.post(`/posts/${postId}/like`);
      setPosts((current) =>
        current.map((post) =>
          post.id === postId
            ? { ...post, isLiked: data.liked, likesCount: data.likesCount, likedBy: data.likedBy }
            : post,
        ),
      );
    } catch (err) {
      toast.error(getErrorMessage(err));
      // Roll back the optimistic toggle if the request failed.
      setPosts((current) =>
        current.map((post) => {
          if (post.id !== postId) return post;
          const reverted = !post.isLiked;
          const likedBy = reverted
            ? [...post.likedBy, user.username]
            : post.likedBy.filter((name) => name !== user.username);
          return {
            ...post,
            isLiked: reverted,
            likesCount: Math.max(0, post.likesCount + (reverted ? 1 : -1)),
            likedBy,
          };
        }),
      );
    }
  }

  function handleCommentAdded(postId, comment, commentsCount) {
    setPosts((current) =>
      current.map((post) => {
        if (post.id !== postId) return post;
        const existing = post.comments || [];
        const merged = existing.some((item) => item.id === comment.id)
          ? existing
          : [...existing, comment];
        return { ...post, commentsCount, comments: merged.slice(-2) };
      }),
    );
  }

  function handleCreated(post) {
    toast.success('Post published');

    if (!debouncedQuery && (view === 'latest' || view === 'mine')) {
      // The new post matches the current view, so put it straight at the top.
      setPosts((current) => dedupeById([post, ...current]));
    } else {
      // Likes/comments/search views need a server-side re-sort.
      setView('latest');
      setQuery('');
      setDebouncedQuery('');
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleLogout() {
    logout();
    setView('latest');
    setQuery('');
    setDebouncedQuery('');
    toast.success('Logged out');
  }

  function clearSearch() {
    setQuery('');
    setDebouncedQuery('');
  }

  function retry() {
    setReloadKey((key) => key + 1);
  }

  const showSkeleton = loading && posts.length === 0;
  const isSearching = Boolean(debouncedQuery);

  return (
    <div className="app-shell">
      <Header
        user={user}
        query={query}
        onQueryChange={setQuery}
        onOpenAccount={openAccount}
      />

      <main className="app-container feed-main">
        {!user ? (
          <section className="welcome-card" aria-label="Welcome">
            <span className="welcome-icon" aria-hidden="true">
              <SparklesIcon size={22} />
            </span>
            <div className="welcome-copy">
              <h2>Welcome to the community feed</h2>
              <p>Create an account to post, like and comment on what others share.</p>
            </div>
            <div className="welcome-actions">
              <Link to="/signup" className="btn btn--primary btn--sm">
                Join TaskNet
              </Link>
              <Link to="/login" className="btn btn--outline btn--sm">
                Log in
              </Link>
            </div>
          </section>
        ) : null}

        {user ? (
          <div ref={composerRef}>
            <CreatePost user={user} onCreated={handleCreated} focusRef={composerTextRef} />
          </div>
        ) : null}

        <FilterChips value={view} onChange={handleViewChange} />

        {showSkeleton ? (
          <FeedSkeleton />
        ) : (
          <section className="feed-list" aria-label="Feed" aria-live="polite">
            {error && posts.length === 0 ? (
              <div className="feed-error" role="alert">
                <p>{error}</p>
                <button type="button" className="btn btn--outline btn--sm" onClick={retry}>
                  Try again
                </button>
              </div>
            ) : null}

            {error && posts.length > 0 ? (
              <div className="feed-error feed-error--inline" role="alert">
                <span>{error}</span>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => loadPosts({ reset: false, cursorOverride: cursor })}
                >
                  Retry
                </button>
              </div>
            ) : null}

            {!loading && !error && posts.length === 0 ? (
              isSearching ? (
                <EmptyState
                  title="No posts found"
                  text={`Nothing matches "${debouncedQuery}". Try a different name or keyword.`}
                  action={
                    <button type="button" className="btn btn--outline btn--sm" onClick={clearSearch}>
                      Clear search
                    </button>
                  }
                />
              ) : view === 'mine' ? (
                <EmptyState
                  title="You haven't posted yet"
                  text="Share your first thought or photo with the community."
                  action={
                    <button type="button" className="btn btn--primary btn--sm" onClick={focusComposer}>
                      Create your first post
                    </button>
                  }
                />
              ) : (
                <EmptyState
                  title="No posts yet"
                  text="Be the first to share something with the community."
                  action={
                    <button type="button" className="btn btn--primary btn--sm" onClick={focusComposer}>
                      {user ? 'Create a post' : 'Log in to post'}
                    </button>
                  }
                />
              )
            ) : null}

            {posts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                currentUser={user}
                onToggleLike={handleToggleLike}
                onRequireAuth={handleRequireAuth}
                onCommentAdded={handleCommentAdded}
              />
            ))}

            {loadingMore ? (
              <div className="feed-status">
                <Spinner size={22} label="Loading more posts" />
              </div>
            ) : null}

            {hasMore && !loading && !loadingMore && !error ? (
              <div className="load-more">
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => loadPosts({ reset: false, cursorOverride: cursor })}
                >
                  Load more posts
                </button>
              </div>
            ) : null}

            <div ref={sentinelRef} className="feed-sentinel" aria-hidden="true" />

            {!hasMore && !loading && !loadingMore && posts.length > 0 && !error ? (
              <p className="feed-end">You&apos;re all caught up</p>
            ) : null}
          </section>
        )}
      </main>

      <button type="button" className="fab" onClick={focusComposer} aria-label="Create a new post">
        <PlusIcon size={24} />
      </button>

      <BottomNav active="feed" onCompose={focusComposer} onOpenAccount={openAccount} />

      <AccountModal open={accountOpen} user={user} onClose={closeAccount} onLogout={handleLogout} />
    </div>
  );
}
