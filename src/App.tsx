import { useCallback, useEffect, useState } from 'react';
import { Loader2, Sparkles } from 'lucide-react';
import { AppShell } from './components/AppShell';
import { AuthView } from './components/AuthView';
import { CreatePostCard } from './components/CreatePostCard';
import { LandingPage } from './components/LandingPage';
import { PostCard } from './components/PostCard';
import { PostDetailView } from './components/PostDetailView';
import { ProfileView } from './components/ProfileView';
import { apiRequest, setAuthToken } from './lib/api';
import type { AppRoute, PostItem, UserProfile } from './types';

function routeToHash(route: AppRoute): string {
  switch (route.page) {
    case 'landing':
      return '#/';
    case 'login':
      return '#/login';
    case 'register':
      return '#/register';
    case 'feed':
      return route.tab === 'explore' ? '#/feed/explore' : '#/feed';
    case 'explore':
      return '#/explore';
    case 'create':
      return '#/create';
    case 'profile':
      return `#/u/${encodeURIComponent(route.username)}`;
    case 'post':
      return `#/post/${route.id}`;
  }
}

function parseHashToRoute(): AppRoute {
  const hash = window.location.hash || '#/';
  if (hash === '#/login') return { page: 'login' };
  if (hash === '#/register') return { page: 'register' };
  if (hash === '#/feed') return { page: 'feed', tab: 'following' };
  if (hash === '#/feed/explore') return { page: 'feed', tab: 'explore' };
  if (hash === '#/explore') return { page: 'explore' };
  if (hash === '#/create') return { page: 'create' };
  if (hash.startsWith('#/u/')) {
    const username = decodeURIComponent(hash.slice(4));
    if (username) return { page: 'profile', username };
  }
  if (hash.startsWith('#/post/')) {
    const id = Number(hash.slice(7));
    if (Number.isInteger(id) && id > 0) return { page: 'post', id };
  }
  return { page: 'landing' };
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() => parseHashToRoute());
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem('connectly_theme') === 'dark';
    } catch {
      return false;
    }
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [feedLoading, setFeedLoading] = useState(false);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [suggestionsVersion, setSuggestionsVersion] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  const notify = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('connectly_theme', isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
  }, [isDark]);

  const navigate = useCallback((next: AppRoute) => {
    setRoute(next);
    const nextHash = routeToHash(next);
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const handleHashChange = () => {
      setRoute(parseHashToRoute());
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // Restore existing authenticated session on boot
  useEffect(() => {
    let active = true;
    apiRequest<{ user: UserProfile | null }>('/api/auth/me')
      .then((res) => {
        if (!active) return;
        setCurrentUser(res.user);
      })
      .catch(() => {
        if (active) setCurrentUser(null);
      })
      .finally(() => {
        if (active) setAuthReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  // Protect user-specific routes after auth check finishes
  useEffect(() => {
    if (!authReady) return;
    if (!currentUser && (route.page === 'create' || (route.page === 'feed' && route.tab === 'following'))) {
      navigate({ page: 'login' });
    }
  }, [authReady, currentUser, route, navigate]);

  const activeFeedTab =
    route.page === 'feed' ? route.tab : route.page === 'explore' ? 'explore' : null;

  const loadFeed = useCallback(async () => {
    if (!activeFeedTab) return;
    if (activeFeedTab === 'following' && !currentUser) return;

    setFeedLoading(true);
    setFeedError(null);
    const params = new URLSearchParams({ tab: activeFeedTab });
    if (searchQuery.trim()) {
      params.set('q', searchQuery.trim());
    }

    try {
      const res = await apiRequest<{ posts: PostItem[] }>(`/api/feed?${params.toString()}`);
      setPosts(res.posts);
    } catch (err) {
      setFeedError(err instanceof Error ? err.message : 'Unable to load the feed.');
    } finally {
      setFeedLoading(false);
    }
  }, [activeFeedTab, currentUser, searchQuery]);

  useEffect(() => {
    if (!authReady || !activeFeedTab) return;
    const timer = window.setTimeout(() => {
      void loadFeed();
    }, searchQuery ? 200 : 0);
    return () => window.clearTimeout(timer);
  }, [authReady, activeFeedTab, loadFeed, searchQuery]);

  async function handleLogout() {
    try {
      await apiRequest<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
    } catch {
      // Clear local session regardless
    }
    setAuthToken(null);
    setCurrentUser(null);
    setSearchQuery('');
    navigate({ page: 'landing' });
    notify('You have been logged out.');
  }

  function handleAuthenticated(user: UserProfile) {
    setCurrentUser(user);
    setSuggestionsVersion((v) => v + 1);
    navigate({ page: 'feed', tab: 'following' });
    notify(`Welcome to Connectly, ${user.fullName}!`);
  }

  function handlePostCreated(newPost: PostItem) {
    setPosts((prev) => [newPost, ...prev]);
    setCurrentUser((prev) => (prev ? { ...prev, postCount: prev.postCount + 1 } : prev));
    if (route.page === 'create') {
      navigate({ page: 'feed', tab: 'following' });
    }
  }

  function handleFollowChanged() {
    setSuggestionsVersion((v) => v + 1);
    if (route.page === 'feed' && route.tab === 'following') {
      void loadFeed();
    }
  }

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F7FC] dark:bg-[#11111C]">
        <Loader2 className="h-7 w-7 animate-spin text-[#6C63FF]" />
      </div>
    );
  }

  return (
    <>
      {route.page === 'landing' && (
        <LandingPage
          isDark={isDark}
          onToggleTheme={() => setIsDark((prev) => !prev)}
          onNavigate={navigate}
        />
      )}

      {(route.page === 'login' || route.page === 'register') && (
        <AuthView
          mode={route.page}
          onSwitchMode={(nextMode) => navigate({ page: nextMode })}
          onAuthenticated={handleAuthenticated}
          onNavigate={navigate}
        />
      )}

      {route.page !== 'landing' && route.page !== 'login' && route.page !== 'register' && (
        <AppShell
          route={route}
          currentUser={currentUser}
          isDark={isDark}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onToggleTheme={() => setIsDark((prev) => !prev)}
          onNavigate={navigate}
          onLogout={() => void handleLogout()}
          onRequireAuth={() => {
            notify('Sign in to continue.');
            navigate({ page: 'login' });
          }}
          onFollowChanged={handleFollowChanged}
          onNotify={notify}
          suggestionsVersion={suggestionsVersion}
        >
          {(route.page === 'feed' || route.page === 'explore') && (
            <div className="space-y-5">
              {/* Feed Tabs */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="font-display text-2xl font-bold tracking-tight">
                  {route.page === 'explore' ? 'Discover' : 'Home Feed'}
                </h1>

                {currentUser && (
                  <div className="flex items-center gap-1 rounded-xl bg-[#F0EFF8] p-1 dark:bg-[#191827]">
                    <button
                      type="button"
                      onClick={() => navigate({ page: 'feed', tab: 'following' })}
                      className={`cursor-pointer whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all ${
                        route.page === 'feed' && route.tab === 'following'
                          ? 'bg-white text-[#25243A] shadow-sm dark:bg-[#2A2940] dark:text-[#F2F2FA]'
                          : 'text-[#6E6E86] hover:text-[#25243A] dark:text-[#A0A0BA] dark:hover:text-[#F2F2FA]'
                      }`}
                    >
                      Following
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate({ page: 'feed', tab: 'explore' })}
                      className={`cursor-pointer whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all ${
                        route.page === 'explore' || (route.page === 'feed' && route.tab === 'explore')
                          ? 'bg-white text-[#25243A] shadow-sm dark:bg-[#2A2940] dark:text-[#F2F2FA]'
                          : 'text-[#6E6E86] hover:text-[#25243A] dark:text-[#A0A0BA] dark:hover:text-[#F2F2FA]'
                      }`}
                    >
                      Recent &amp; All
                    </button>
                  </div>
                )}
              </div>

              {/* Inline composer on Home Feed when signed in */}
              {currentUser && route.page === 'feed' && !searchQuery.trim() && (
                <CreatePostCard
                  currentUser={currentUser}
                  onPostCreated={handlePostCreated}
                  onNotify={notify}
                />
              )}

              {/* Feed Stream */}
              {feedLoading && (
                <div className="flex items-center justify-center rounded-3xl border border-[#E8E7F0] bg-white py-20 dark:border-[#2A2940] dark:bg-[#191827]">
                  <Loader2 className="h-6 w-6 animate-spin text-[#6C63FF]" />
                </div>
              )}

              {!feedLoading && feedError && (
                <div className="rounded-3xl border border-[#FF719A]/40 bg-white p-8 text-center dark:bg-[#191827]">
                  <p className="text-sm font-medium text-[#C73161] dark:text-[#FF95B6]">{feedError}</p>
                </div>
              )}

              {!feedLoading && !feedError && posts.length === 0 && (
                <div className="rounded-3xl border border-[#E8E7F0] bg-white px-6 py-16 text-center dark:border-[#2A2940] dark:bg-[#191827]">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F0EFF8] text-[#6C63FF] dark:bg-[#232236] dark:text-[#8E87FF]">
                    <Sparkles className="h-6 w-6" />
                  </div>
                  <h2 className="mt-4 font-display text-xl font-bold">
                    {searchQuery.trim()
                      ? 'No posts match your search'
                      : route.page === 'feed' && route.tab === 'following'
                        ? 'Your following feed is quiet'
                        : 'No posts yet'}
                  </h2>
                  <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-[#6E6E86] dark:text-[#A0A0BA]">
                    {searchQuery.trim()
                      ? 'Try another keyword or clear your search to see recent posts.'
                      : route.page === 'feed' && route.tab === 'following'
                        ? 'Follow a few creators from the right panel or switch to Recent & All to discover community posts.'
                        : 'Publish the first post to kick off the conversation.'}
                  </p>
                  <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                    {searchQuery.trim() ? (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        className="cursor-pointer rounded-xl bg-[#6C63FF] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#5B52F0]"
                      >
                        Clear search
                      </button>
                    ) : route.page === 'feed' && route.tab === 'following' ? (
                      <button
                        type="button"
                        onClick={() => navigate({ page: 'feed', tab: 'explore' })}
                        className="cursor-pointer rounded-xl bg-[#6C63FF] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#5B52F0]"
                      >
                        Browse Recent &amp; All
                      </button>
                    ) : null}
                  </div>
                </div>
              )}

              {!feedLoading && !feedError && posts.length > 0 && (
                <div className="space-y-5">
                  {posts.map((post) => (
                    <PostCard
                      key={post.id}
                      post={post}
                      currentUser={currentUser}
                      onOpenProfile={(u) => navigate({ page: 'profile', username: u })}
                      onOpenPost={(id) => navigate({ page: 'post', id })}
                      onRequireAuth={() => {
                        notify('Sign in to interact with posts.');
                        navigate({ page: 'login' });
                      }}
                      onPostUpdated={(updated) =>
                        setPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
                      }
                      onPostDeleted={(deletedId) => {
                        setPosts((prev) => prev.filter((p) => p.id !== deletedId));
                        setCurrentUser((prev) =>
                          prev ? { ...prev, postCount: Math.max(0, prev.postCount - 1) } : prev,
                        );
                      }}
                      onNotify={notify}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {route.page === 'create' && currentUser && (
            <div className="space-y-5">
              <div>
                <h1 className="font-display text-2xl font-bold tracking-tight">Create Post</h1>
                <p className="mt-1 text-sm text-[#6E6E86] dark:text-[#A0A0BA]">
                  Share a photo, an update, or a quick note with your followers.
                </p>
              </div>
              <CreatePostCard
                currentUser={currentUser}
                expanded
                onPostCreated={handlePostCreated}
                onNotify={notify}
              />
            </div>
          )}

          {route.page === 'profile' && (
            <ProfileView
              username={route.username}
              currentUser={currentUser}
              onProfileSelfUpdated={(updatedUser) => setCurrentUser(updatedUser)}
              onOpenProfile={(u) => navigate({ page: 'profile', username: u })}
              onOpenPost={(id) => navigate({ page: 'post', id })}
              onRequireAuth={() => {
                notify('Sign in to follow profiles or interact.');
                navigate({ page: 'login' });
              }}
              onNotify={notify}
            />
          )}

          {route.page === 'post' && (
            <PostDetailView
              postId={route.id}
              currentUser={currentUser}
              onBack={() => navigate(currentUser ? { page: 'feed', tab: 'following' } : { page: 'explore' })}
              onOpenProfile={(u) => navigate({ page: 'profile', username: u })}
              onRequireAuth={() => {
                notify('Sign in to interact with posts.');
                navigate({ page: 'login' });
              }}
              onPostDeleted={(deletedId) => setPosts((prev) => prev.filter((p) => p.id !== deletedId))}
              onNotify={notify}
            />
          )}
        </AppShell>
      )}

      {/* Subtle Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 whitespace-nowrap rounded-2xl bg-[#25243A] px-5 py-2.5 text-sm font-medium text-white shadow-lg md:bottom-6 dark:bg-[#F2F2FA] dark:text-[#11111C]"
        >
          {toast}
        </div>
      )}
    </>
  );
}
