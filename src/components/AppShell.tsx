import { useEffect, useState } from 'react';
import {
  Compass,
  Home,
  LogIn,
  LogOut,
  Moon,
  PenSquare,
  Search,
  Sun,
  User as UserIcon,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { AppRoute, UserProfile, UserSummary } from '../types';
import { Avatar, ConnectlyLogo } from './BrandMark';

interface AppShellProps {
  route: AppRoute;
  currentUser: UserProfile | null;
  isDark: boolean;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onToggleTheme: () => void;
  onNavigate: (route: AppRoute) => void;
  onLogout: () => void;
  onRequireAuth: () => void;
  onFollowChanged: (username: string, isFollowing: boolean) => void;
  onNotify: (message: string) => void;
  suggestionsVersion: number;
  children: React.ReactNode;
}

export function AppShell({
  route,
  currentUser,
  isDark,
  searchQuery,
  onSearchChange,
  onToggleTheme,
  onNavigate,
  onLogout,
  onRequireAuth,
  onFollowChanged,
  onNotify,
  suggestionsVersion,
  children,
}: AppShellProps) {
  const [suggestions, setSuggestions] = useState<UserSummary[]>([]);
  const [searchUsers, setSearchUsers] = useState<UserSummary[]>([]);

  useEffect(() => {
    let active = true;
    apiRequest<{ users: UserSummary[] }>('/api/users/suggestions')
      .then((res) => {
        if (active) setSuggestions(res.users);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [currentUser?.id, suggestionsVersion]);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchUsers([]);
      return;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      apiRequest<{ users: UserSummary[] }>(`/api/users/search?q=${encodeURIComponent(trimmed)}`)
        .then((res) => {
          if (active) setSearchUsers(res.users);
        })
        .catch(() => {});
    }, 200);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [searchQuery]);

  async function handleFollow(username: string) {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    try {
      const res = await apiRequest<{ isFollowing: boolean; followerCount: number }>(
        `/api/users/${encodeURIComponent(username)}/follow`,
        { method: 'POST' },
      );
      setSuggestions((prev) =>
        prev.map((u) => (u.username === username ? { ...u, isFollowing: res.isFollowing, followerCount: res.followerCount } : u)),
      );
      setSearchUsers((prev) =>
        prev.map((u) => (u.username === username ? { ...u, isFollowing: res.isFollowing, followerCount: res.followerCount } : u)),
      );
      onFollowChanged(username, res.isFollowing);
      onNotify(res.isFollowing ? `Following @${username}` : `Unfollowed @${username}`);
    } catch {
      onNotify('Could not update follow status.');
    }
  }

  const navItems: Array<{
    key: string;
    label: string;
    icon: typeof Home;
    active: boolean;
    onClick: () => void;
  }> = [
    {
      key: 'home',
      label: 'Home',
      icon: Home,
      active: route.page === 'feed',
      onClick: () => {
        if (currentUser) {
          onNavigate({ page: 'feed', tab: 'following' });
        } else {
          onNavigate({ page: 'explore' });
        }
      },
    },
    {
      key: 'explore',
      label: 'Explore',
      icon: Compass,
      active: route.page === 'explore',
      onClick: () => onNavigate({ page: 'explore' }),
    },
    {
      key: 'create',
      label: 'Create',
      icon: PenSquare,
      active: route.page === 'create',
      onClick: () => {
        if (currentUser) {
          onNavigate({ page: 'create' });
        } else {
          onRequireAuth();
        }
      },
    },
    {
      key: 'profile',
      label: 'Profile',
      icon: UserIcon,
      active: route.page === 'profile' && currentUser?.username === route.username,
      onClick: () => {
        if (currentUser) {
          onNavigate({ page: 'profile', username: currentUser.username });
        } else {
          onRequireAuth();
        }
      },
    },
  ];

  const peopleList = searchQuery.trim() ? searchUsers : suggestions;

  return (
    <div className="min-h-screen bg-[#F7F7FC] text-[#25243A] transition-colors dark:bg-[#11111C] dark:text-[#F2F2FA]">
      {/* Mobile Compact Header (keeps combined mobile sticky height <= 15% viewport) */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[#E8E7F0] bg-[#F7F7FC]/95 px-4 backdrop-blur-md md:hidden dark:border-[#2A2940] dark:bg-[#11111C]/95">
        <button
          type="button"
          onClick={() => onNavigate(currentUser ? { page: 'feed', tab: 'following' } : { page: 'landing' })}
          className="flex cursor-pointer items-center gap-2 whitespace-nowrap shrink-0"
        >
          <ConnectlyLogo size={24} />
          <span className="font-display text-base font-bold tracking-tight">Connectly</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-[#6E6E86] hover:bg-[#F0EFF8] dark:text-[#A0A0BA] dark:hover:bg-[#232236]"
          >
            {isDark ? <Sun className="h-4 w-4 text-[#FF719A]" /> : <Moon className="h-4 w-4 text-[#6C63FF]" />}
          </button>
          {currentUser ? (
            <button
              type="button"
              onClick={onLogout}
              aria-label="Log out"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-[#6E6E86] hover:bg-[#F0EFF8] dark:text-[#A0A0BA] dark:hover:bg-[#232236]"
            >
              <LogOut className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate({ page: 'login' })}
              className="cursor-pointer whitespace-nowrap rounded-lg bg-[#6C63FF] px-3 py-1.5 text-xs font-semibold text-white"
            >
              Sign in
            </button>
          )}
        </div>
      </header>

      <div className="mx-auto flex max-w-[1280px] gap-6 px-4 pb-20 pt-5 md:px-6 md:pb-12 md:pt-7 lg:gap-8">
        {/* Desktop Left Sidebar */}
        <aside className="hidden md:flex md:w-56 md:shrink-0 md:flex-col lg:w-60">
          <div className="sticky top-7 flex min-h-[calc(100vh-3.5rem)] flex-col justify-between">
            <div>
              <button
                type="button"
                onClick={() => onNavigate(currentUser ? { page: 'feed', tab: 'following' } : { page: 'landing' })}
                className="flex cursor-pointer items-center gap-2.5 px-3 py-2 text-left whitespace-nowrap shrink-0"
              >
                <ConnectlyLogo size={28} />
                <span className="font-display text-xl font-bold tracking-tight">Connectly</span>
              </button>

              <nav aria-label="Main navigation" className="mt-7 space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={item.onClick}
                      className={`flex w-full cursor-pointer items-center gap-3.5 rounded-2xl px-3.5 py-2.5 text-left text-[15px] font-medium transition-colors ${
                        item.active
                          ? 'bg-[#6C63FF]/10 font-semibold text-[#6C63FF] dark:bg-[#7D75FF]/15 dark:text-[#A59FFF]'
                          : 'text-[#6E6E86] hover:bg-[#F0EFF8] hover:text-[#25243A] dark:text-[#A0A0BA] dark:hover:bg-[#191827] dark:hover:text-[#F2F2FA]'
                      }`}
                    >
                      <Icon className="h-5 w-5 shrink-0" />
                      <span className="whitespace-nowrap">{item.label}</span>
                    </button>
                  );
                })}
              </nav>

              <button
                type="button"
                onClick={() => (currentUser ? onNavigate({ page: 'create' }) : onRequireAuth())}
                className="mt-6 flex w-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-[#6C63FF] px-4 py-3 text-sm font-semibold text-white transition-all hover:bg-[#5B52F0] active:scale-[0.98]"
              >
                <PenSquare className="h-4 w-4" />
                New post
              </button>
            </div>

            <div className="space-y-2 border-t border-[#E8E7F0] pt-4 dark:border-[#2A2940]">
              <button
                type="button"
                onClick={onToggleTheme}
                className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-[#6E6E86] transition-colors hover:bg-[#F0EFF8] hover:text-[#25243A] dark:text-[#A0A0BA] dark:hover:bg-[#191827] dark:hover:text-[#F2F2FA]"
              >
                {isDark ? <Sun className="h-4 w-4 text-[#FF719A]" /> : <Moon className="h-4 w-4 text-[#6C63FF]" />}
                <span>{isDark ? 'Light mode' : 'Dark mode'}</span>
              </button>

              {currentUser ? (
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => onNavigate({ page: 'profile', username: currentUser.username })}
                    className="flex w-full cursor-pointer items-center gap-2.5 rounded-2xl p-2 text-left transition-colors hover:bg-[#F0EFF8] dark:hover:bg-[#191827]"
                  >
                    <Avatar
                      fullName={currentUser.fullName}
                      username={currentUser.username}
                      avatarUrl={currentUser.avatarUrl}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{currentUser.fullName}</p>
                      <p className="truncate text-xs text-[#6E6E86] dark:text-[#A0A0BA]">@{currentUser.username}</p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={onLogout}
                    className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-[#6E6E86] transition-colors hover:bg-[#FF719A]/10 hover:text-[#C73161] dark:text-[#A0A0BA] dark:hover:text-[#FF95B6]"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Log out</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'login' })}
                  className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold text-[#6C63FF] transition-colors hover:bg-[#6C63FF]/10 dark:text-[#8E87FF]"
                >
                  <LogIn className="h-4 w-4" />
                  <span>Sign in or register</span>
                </button>
              )}
            </div>
          </div>
        </aside>

        {/* Main Center Feed Column */}
        <main className="mx-auto w-full min-w-0 max-w-[660px] flex-1">
          {/* Mobile Search Bar on feed/explore */}
          {(route.page === 'feed' || route.page === 'explore') && (
            <div className="relative mb-4 lg:hidden">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#85859A]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search posts and people..."
                className="w-full rounded-2xl border border-[#E8E7F0] bg-white py-2.5 pl-10 pr-9 text-sm outline-none focus:border-[#6C63FF] dark:border-[#2A2940] dark:bg-[#191827]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label="Clear search"
                  className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer text-[#85859A]"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          )}

          {children}
        </main>

        {/* Desktop Right Sidebar */}
        <aside className="hidden lg:block lg:w-72 lg:shrink-0 xl:w-80">
          <div className="sticky top-7 space-y-5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#85859A]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search posts and people..."
                className="w-full rounded-2xl border border-[#E8E7F0] bg-white py-2.5 pl-10 pr-9 text-sm outline-none transition-colors placeholder:text-[#85859A] focus:border-[#6C63FF] dark:border-[#2A2940] dark:bg-[#191827]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label="Clear search"
                  className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer text-[#85859A] hover:text-[#25243A] dark:hover:text-[#F2F2FA]"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {!currentUser && (
              <div className="rounded-3xl border border-[#E8E7F0] bg-white p-5 dark:border-[#2A2940] dark:bg-[#191827]">
                <h2 className="font-display text-lg font-bold tracking-tight">Join Connectly</h2>
                <p className="mt-1.5 text-sm leading-relaxed text-[#6E6E86] dark:text-[#A0A0BA]">
                  Create an account to publish your own posts, like content, comment, and follow creators.
                </p>
                <div className="mt-4 flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate({ page: 'register' })}
                    className="w-full cursor-pointer rounded-xl bg-[#6C63FF] py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#5B52F0]"
                  >
                    Create account
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate({ page: 'login' })}
                    className="w-full cursor-pointer rounded-xl border border-[#E8E7F0] py-2.5 text-sm font-semibold text-[#25243A] transition-colors hover:bg-[#F7F7FC] dark:border-[#2A2940] dark:text-[#F2F2FA] dark:hover:bg-[#232236]"
                  >
                    Sign in
                  </button>
                </div>
              </div>
            )}

            <div className="rounded-3xl border border-[#E8E7F0] bg-white p-5 dark:border-[#2A2940] dark:bg-[#191827]">
              <h2 className="font-display text-base font-bold tracking-tight">
                {searchQuery.trim() ? 'Matching people' : 'Who to follow'}
              </h2>
              <div className="mt-4 space-y-3.5">
                {peopleList.length === 0 ? (
                  <p className="text-xs text-[#6E6E86] dark:text-[#A0A0BA]">
                    {searchQuery.trim() ? 'No users match your search.' : 'You are connected with everyone here.'}
                  </p>
                ) : (
                  peopleList.map((person) => (
                    <div key={person.id} className="flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => onNavigate({ page: 'profile', username: person.username })}
                        className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left"
                      >
                        <Avatar
                          fullName={person.fullName}
                          username={person.username}
                          avatarUrl={person.avatarUrl}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold hover:text-[#6C63FF] dark:hover:text-[#8E87FF]">
                            {person.fullName}
                          </p>
                          <p className="truncate text-xs text-[#6E6E86] dark:text-[#A0A0BA]">@{person.username}</p>
                        </div>
                      </button>
                      {currentUser?.username !== person.username && (
                        <button
                          type="button"
                          onClick={() => void handleFollow(person.username)}
                          className={`shrink-0 cursor-pointer rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                            person.isFollowing
                              ? 'border border-[#E8E7F0] text-[#25243A] hover:border-[#FF719A]/40 hover:text-[#C73161] dark:border-[#2A2940] dark:text-[#F2F2FA] dark:hover:text-[#FF95B6]'
                              : 'bg-[#6C63FF]/10 text-[#6C63FF] hover:bg-[#6C63FF] hover:text-white dark:bg-[#7D75FF]/15 dark:text-[#A59FFF] dark:hover:bg-[#7D75FF] dark:hover:text-white'
                          }`}
                        >
                          {person.isFollowing ? 'Following' : 'Follow'}
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>

            <p className="px-2 text-xs text-[#85859A]">
              Connectly · Connect. Share. Discover.
            </p>
          </div>
        </aside>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-30 flex h-14 items-center justify-around border-t border-[#E8E7F0] bg-[#FFFFFF]/95 backdrop-blur-md md:hidden dark:border-[#2A2940] dark:bg-[#191827]/95"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.key}
              type="button"
              onClick={item.onClick}
              aria-label={item.label}
              className={`flex h-11 w-14 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-medium transition-colors ${
                item.active ? 'text-[#6C63FF] dark:text-[#8E87FF]' : 'text-[#6E6E86] dark:text-[#A0A0BA]'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
