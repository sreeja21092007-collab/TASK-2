import { useEffect, useState } from 'react';
import { ArrowRight, Heart, MessageCircle, Moon, Sun, UserPlus } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatRelativeTime } from '../lib/format';
import type { AppRoute, PlatformStats, PostItem } from '../types';
import { Avatar, ConnectlyLogo, ResilientImage } from './BrandMark';

interface LandingPageProps {
  isDark: boolean;
  onToggleTheme: () => void;
  onNavigate: (route: AppRoute) => void;
}

export function LandingPage({ isDark, onToggleTheme, onNavigate }: LandingPageProps) {
  const [stats, setStats] = useState<PlatformStats>({ members: 4, posts: 5, comments: 5, likes: 12 });
  const [previewPosts, setPreviewPosts] = useState<PostItem[]>([]);

  useEffect(() => {
    let active = true;
    apiRequest<PlatformStats>('/api/stats')
      .then((res) => {
        if (active) setStats(res);
      })
      .catch(() => {});

    apiRequest<{ posts: PostItem[] }>('/api/feed?tab=explore')
      .then((res) => {
        if (active) {
          setPreviewPosts(res.posts.filter((p) => Boolean(p.imageUrl)).slice(0, 3));
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="min-h-screen bg-[#F7F7FC] text-[#25243A] transition-colors dark:bg-[#11111C] dark:text-[#F2F2FA]">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-[#E8E7F0] bg-[#F7F7FC]/90 backdrop-blur-md dark:border-[#2A2940] dark:bg-[#11111C]/90">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-6">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#6C63FF]"
          >
            <ConnectlyLogo size={26} />
            <span className="font-display text-lg font-bold tracking-tight text-[#25243A] dark:text-[#F2F2FA]">
              Connectly
            </span>
          </button>

          <nav
            aria-label="Primary"
            className="hidden items-center gap-7 text-sm font-medium text-[#6E6E86] md:flex dark:text-[#A0A0BA]"
          >
            <a
              href="#features"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#25243A] dark:hover:text-[#F2F2FA]"
            >
              Features
            </a>
            <button
              type="button"
              onClick={() => onNavigate({ page: 'explore' })}
              className="whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[#25243A] dark:hover:text-[#F2F2FA]"
            >
              Discover
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ page: 'login' })}
              className="whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[#25243A] dark:hover:text-[#F2F2FA]"
            >
              Login
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ page: 'register' })}
              className="whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[#25243A] dark:hover:text-[#F2F2FA]"
            >
              Register
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate({ page: 'register' })}
              className="whitespace-nowrap shrink-0 cursor-pointer rounded-xl bg-[#6C63FF] px-5 py-2.5 text-sm font-semibold text-white transition-all hover:bg-[#5B52F0] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6C63FF]"
            >
              Join Connectly
            </button>
          </div>
        </div>
      </header>

      <main>
        {/* Hero Split */}
        <section className="mx-auto max-w-6xl px-6 pb-16 pt-12 md:pt-20 lg:pb-20">
          <div className="grid items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="flex flex-col justify-center lg:col-span-6">
              <p className="mb-4 text-sm font-semibold tracking-wide text-[#6C63FF] dark:text-[#8E87FF]">
                Connect. Share. Discover.
              </p>
              <h1 className="font-display text-[clamp(2.4rem,4.5vw,3.9rem)] font-bold leading-[1.06] tracking-tight text-[#25243A] [text-wrap:balance] dark:text-[#F2F2FA]">
                A calmer space to share everyday moments and real ideas.
              </h1>
              <p className="mt-6 max-w-xl text-base leading-relaxed text-[#6E6E86] sm:text-lg dark:text-[#A0A0BA]">
                Publish stories and photography, follow people whose perspective inspires you, and trade thoughtful
                comments without noisy algorithms getting in the way.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'register' })}
                  className="inline-flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-xl bg-[#6C63FF] px-6 py-3 text-sm font-semibold text-white transition-all hover:bg-[#5B52F0] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6C63FF]"
                >
                  Join Connectly
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'login' })}
                  className="inline-flex cursor-pointer items-center whitespace-nowrap rounded-xl border border-[#E8E7F0] bg-white px-6 py-3 text-sm font-semibold text-[#25243A] transition-colors hover:border-[#6C63FF]/40 hover:bg-[#F0EFF8] dark:border-[#2A2940] dark:bg-[#191827] dark:text-[#F2F2FA] dark:hover:bg-[#232236]"
                >
                  Sign in
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'explore' })}
                  className="cursor-pointer whitespace-nowrap px-2 py-2 text-sm font-medium text-[#6E6E86] underline-offset-4 transition-colors hover:text-[#25243A] hover:underline dark:text-[#A0A0BA] dark:hover:text-[#F2F2FA]"
                >
                  Browse public feed
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full overflow-hidden rounded-3xl border border-[#E8E7F0] bg-white dark:border-[#2A2940] dark:bg-[#191827]">
                <ResilientImage
                  src="/src/assets/images/landing_hero_community_1797693274067.jpg"
                  alt="Creators gathered at a sunlit table sharing printed photographs and notebooks"
                  className="h-full min-h-[300px] w-full object-cover lg:min-h-[420px]"
                />
              </div>
            </div>
          </div>

          {/* Full-width stats strip below hero split */}
          <div className="mt-12 grid grid-cols-2 gap-6 border-t border-[#E8E7F0] pt-8 sm:grid-cols-4 dark:border-[#2A2940]">
            <div>
              <p className="font-display text-3xl font-bold tabular-nums text-[#25243A] dark:text-[#F2F2FA]">
                {stats.members}
              </p>
              <p className="mt-1 text-sm text-[#6E6E86] dark:text-[#A0A0BA]">Community members</p>
            </div>
            <div>
              <p className="font-display text-3xl font-bold tabular-nums text-[#25243A] dark:text-[#F2F2FA]">
                {stats.posts}
              </p>
              <p className="mt-1 text-sm text-[#6E6E86] dark:text-[#A0A0BA]">Published posts</p>
            </div>
            <div>
              <p className="font-display text-3xl font-bold tabular-nums text-[#25243A] dark:text-[#F2F2FA]">
                {stats.comments}
              </p>
              <p className="mt-1 text-sm text-[#6E6E86] dark:text-[#A0A0BA]">Shared comments</p>
            </div>
            <div>
              <p className="font-display text-3xl font-bold tabular-nums text-[#25243A] dark:text-[#F2F2FA]">
                {stats.likes}
              </p>
              <p className="mt-1 text-sm text-[#6E6E86] dark:text-[#A0A0BA]">Appreciations given</p>
            </div>
          </div>
        </section>

        {/* Live Feed Preview Grid */}
        {previewPosts.length > 0 && (
          <section className="border-y border-[#E8E7F0] bg-white py-16 dark:border-[#2A2940] dark:bg-[#191827]">
            <div className="mx-auto max-w-6xl px-6">
              <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h2 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
                    Recent moments from the feed
                  </h2>
                  <p className="mt-2 text-sm text-[#6E6E86] sm:text-base dark:text-[#A0A0BA]">
                    A glimpse of what people are photographing, sketching, and talking about right now.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'explore' })}
                  className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap text-sm font-semibold text-[#6C63FF] hover:text-[#5B52F0] dark:text-[#8E87FF]"
                >
                  Open full feed
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>

              <div className="grid gap-6 md:grid-cols-3">
                {previewPosts.map((post) => (
                  <article
                    key={post.id}
                    onClick={() => onNavigate({ page: 'post', id: post.id })}
                    className="group flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-[#E8E7F0] bg-[#F7F7FC] transition-transform duration-200 hover:-translate-y-0.5 dark:border-[#2A2940] dark:bg-[#11111C]"
                  >
                    {post.imageUrl && (
                      <div className="aspect-[4/3] overflow-hidden">
                        <ResilientImage
                          src={post.imageUrl}
                          alt={`Photo posted by ${post.author.fullName}`}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      </div>
                    )}
                    <div className="flex flex-1 flex-col p-5">
                      <div className="flex items-center gap-2.5">
                        <Avatar
                          fullName={post.author.fullName}
                          username={post.author.username}
                          avatarUrl={post.author.avatarUrl}
                          size="xs"
                        />
                        <div className="min-w-0 text-xs">
                          <span className="font-semibold text-[#25243A] dark:text-[#F2F2FA]">
                            {post.author.fullName}
                          </span>
                          <span className="mx-1.5 text-[#85859A]" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-[#6E6E86] dark:text-[#A0A0BA]">
                            {formatRelativeTime(post.createdAt)}
                          </span>
                        </div>
                      </div>
                      <p className="mt-3 line-clamp-3 flex-1 text-sm leading-relaxed text-[#25243A]/90 dark:text-[#E5E5F2]">
                        {post.content}
                      </p>
                      <div className="mt-4 flex items-center gap-4 text-xs text-[#6E6E86] tabular-nums dark:text-[#A0A0BA]">
                        <span className="inline-flex items-center gap-1">
                          <Heart className="h-3.5 w-3.5 text-[#FF719A]" />
                          {post.likeCount}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MessageCircle className="h-3.5 w-3.5" />
                          {post.commentCount}
                        </span>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Asymmetric Bento Features */}
        <section id="features" className="mx-auto max-w-6xl px-6 py-20">
          <div className="max-w-2xl">
            <h2 className="font-display text-3xl font-bold tracking-tight [text-wrap:balance] sm:text-4xl">
              Built for real conversations, not endless scrolling.
            </h2>
            <p className="mt-3 text-base leading-relaxed text-[#6E6E86] dark:text-[#A0A0BA]">
              Every feature on Connectly focuses on expression, ownership, and genuine connection.
            </p>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-12">
            <div className="flex flex-col justify-between rounded-3xl border border-[#E8E7F0] bg-white p-8 md:col-span-7 dark:border-[#2A2940] dark:bg-[#191827]">
              <div>
                <p className="text-xs font-semibold text-[#6C63FF] dark:text-[#8E87FF]">01. Expressive Publishing</p>
                <h3 className="mt-3 font-display text-2xl font-bold tracking-tight">
                  Share photography or quick thoughts with live image preview.
                </h3>
                <p className="mt-3 max-w-lg text-sm leading-relaxed text-[#6E6E86] dark:text-[#A0A0BA]">
                  Publish text-only notes or attach crisp photography straight from your device. Edit or remove your
                  posts whenever you choose, backed by persistent storage.
                </p>
              </div>
              <div className="mt-6 flex items-center gap-2 text-xs text-[#6E6E86] dark:text-[#A0A0BA]">
                <span>Text &amp; image posts</span>
                <span aria-hidden="true">·</span>
                <span>Edit &amp; delete anytime</span>
                <span aria-hidden="true">·</span>
                <span>Instant preview</span>
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-3xl border border-[#E8E7F0] bg-[#25243A] p-8 text-white md:col-span-5 dark:border-[#34324E] dark:bg-[#1E1C31]">
              <div>
                <p className="text-xs font-semibold text-[#FF719A]">02. Personal Profiles</p>
                <h3 className="mt-3 font-display text-2xl font-bold tracking-tight">
                  Your own corner of the web.
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-white/75">
                  Customize your portrait, bio, location, and link. Follow friends and track your followers and
                  following lists cleanly.
                </p>
              </div>
              <div className="mt-6">
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'register' })}
                  className="inline-flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-[#25243A] transition-colors hover:bg-[#F0EFF8]"
                >
                  <UserPlus className="h-4 w-4" />
                  Create profile
                </button>
              </div>
            </div>

            <div className="rounded-3xl border border-[#E8E7F0] bg-white p-8 md:col-span-5 dark:border-[#2A2940] dark:bg-[#191827]">
              <p className="text-xs font-semibold text-[#35B87F]">03. Thoughtful Interaction</p>
              <h3 className="mt-3 font-display text-xl font-bold tracking-tight">
                Duplicate-safe likes and editable comment threads.
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-[#6E6E86] dark:text-[#A0A0BA]">
                Every interaction updates instantly and stays persisted per account. Reply in full threads, refine your
                comments, or keep things quiet.
              </p>
            </div>

            <div className="flex flex-col justify-between rounded-3xl border border-[#E8E7F0] bg-white p-8 md:col-span-7 md:flex-row md:items-center md:gap-8 dark:border-[#2A2940] dark:bg-[#191827]">
              <div>
                <p className="text-xs font-semibold text-[#6C63FF] dark:text-[#8E87FF]">04. Comfort Day or Night</p>
                <h3 className="mt-3 font-display text-xl font-bold tracking-tight">
                  Designed for light and dark reading with equal care.
                </h3>
                <p className="mt-2 max-w-md text-sm leading-relaxed text-[#6E6E86] dark:text-[#A0A0BA]">
                  Switch palettes seamlessly with high-contrast typography across every feed card, composer, and profile
                  page.
                </p>
              </div>
              <button
                type="button"
                onClick={onToggleTheme}
                className="mt-6 inline-flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-xl border border-[#E8E7F0] bg-[#F7F7FC] px-4 py-2.5 text-sm font-medium text-[#25243A] transition-colors hover:bg-[#F0EFF8] md:mt-0 dark:border-[#2A2940] dark:bg-[#232236] dark:text-[#F2F2FA] dark:hover:bg-[#2D2C46]"
              >
                {isDark ? <Sun className="h-4 w-4 text-[#FF719A]" /> : <Moon className="h-4 w-4 text-[#6C63FF]" />}
                {isDark ? 'Light mode' : 'Dark mode'}
              </button>
            </div>
          </div>
        </section>

        {/* Bottom CTA */}
        <section className="mx-auto max-w-6xl px-6 pb-20">
          <div className="rounded-3xl bg-[#6C63FF] px-8 py-14 text-center text-white sm:px-12">
            <h2 className="font-display text-3xl font-bold tracking-tight [text-wrap:balance] sm:text-4xl">
              Ready to share your perspective?
            </h2>
            <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-white/85 sm:text-base">
              Join Connectly in under a minute, set up your profile, and start posting with the community.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-4">
              <button
                type="button"
                onClick={() => onNavigate({ page: 'register' })}
                className="cursor-pointer whitespace-nowrap rounded-xl bg-white px-6 py-3 text-sm font-semibold text-[#25243A] transition-colors hover:bg-[#F0EFF8]"
              >
                Join Connectly
              </button>
              <button
                type="button"
                onClick={() => onNavigate({ page: 'login' })}
                className="cursor-pointer whitespace-nowrap rounded-xl border border-white/30 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/10"
              >
                Already have an account? Login
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-[#E8E7F0] bg-white py-10 dark:border-[#2A2940] dark:bg-[#191827]">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-6 px-6 sm:flex-row">
          <div className="flex items-center gap-2.5">
            <ConnectlyLogo size={22} />
            <span className="font-display text-base font-bold text-[#25243A] dark:text-[#F2F2FA]">Connectly</span>
            <span className="text-sm text-[#6E6E86] dark:text-[#A0A0BA]">· Connect. Share. Discover.</span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-6 text-sm text-[#6E6E86] dark:text-[#A0A0BA]">
            <button
              type="button"
              onClick={() => onNavigate({ page: 'explore' })}
              className="cursor-pointer hover:text-[#25243A] dark:hover:text-[#F2F2FA]"
            >
              Discover
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ page: 'login' })}
              className="cursor-pointer hover:text-[#25243A] dark:hover:text-[#F2F2FA]"
            >
              Login
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ page: 'register' })}
              className="cursor-pointer hover:text-[#25243A] dark:hover:text-[#F2F2FA]"
            >
              Register
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex cursor-pointer items-center gap-1.5 hover:text-[#25243A] dark:hover:text-[#F2F2FA]"
            >
              {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              {isDark ? 'Light' : 'Dark'}
            </button>
            <span className="text-xs text-[#85859A]">© {new Date().getFullYear()} Connectly</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
