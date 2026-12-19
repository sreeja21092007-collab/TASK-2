import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Calendar, Camera, Link as LinkIcon, Loader2, MapPin, Pencil, X } from 'lucide-react';
import { ApiError, apiRequest, fileToDataUrl } from '../lib/api';
import { formatJoinDate, isSafeExternalUrl } from '../lib/format';
import type { PostItem, UserProfile, UserSummary } from '../types';
import { Avatar } from './BrandMark';
import { PostCard } from './PostCard';

interface ProfileViewProps {
  username: string;
  currentUser: UserProfile | null;
  onProfileSelfUpdated: (user: UserProfile) => void;
  onOpenProfile: (username: string) => void;
  onOpenPost: (postId: number) => void;
  onRequireAuth: () => void;
  onNotify: (message: string) => void;
}

export function ProfileView({
  username,
  currentUser,
  onProfileSelfUpdated,
  onOpenProfile,
  onOpenPost,
  onRequireAuth,
  onNotify,
}: ProfileViewProps) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [togglingFollow, setTogglingFollow] = useState(false);

  const [listModal, setListModal] = useState<'followers' | 'following' | null>(null);
  const [listUsers, setListUsers] = useState<UserSummary[]>([]);
  const [listLoading, setListLoading] = useState(false);

  const [editing, setEditing] = useState(false);
  const [editFullName, setEditFullName] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editWebsite, setEditWebsite] = useState('');
  const [editAvatarDataUrl, setEditAvatarDataUrl] = useState<string | null>(null);
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setListModal(null);
    setEditing(false);

    apiRequest<{ profile: UserProfile; posts: PostItem[] }>(`/api/users/${encodeURIComponent(username)}`)
      .then((res) => {
        if (!active) return;
        setProfile(res.profile);
        setPosts(res.posts);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : 'Unable to load profile.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [username]);

  async function handleFollowToggle() {
    if (!profile) return;
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setTogglingFollow(true);
    try {
      const res = await apiRequest<{ isFollowing: boolean; followerCount: number }>(
        `/api/users/${encodeURIComponent(profile.username)}/follow`,
        { method: 'POST' },
      );
      setProfile({ ...profile, isFollowing: res.isFollowing, followerCount: res.followerCount });
      onNotify(res.isFollowing ? `Following @${profile.username}` : `Unfollowed @${profile.username}`);
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Could not update follow status.');
    } finally {
      setTogglingFollow(false);
    }
  }

  async function openConnectionList(type: 'followers' | 'following') {
    if (!profile) return;
    setListModal(type);
    setListLoading(true);
    try {
      const res = await apiRequest<{ users: UserSummary[] }>(
        `/api/users/${encodeURIComponent(profile.username)}/${type}`,
      );
      setListUsers(res.users);
    } catch {
      setListUsers([]);
    } finally {
      setListLoading(false);
    }
  }

  async function handleFollowFromList(targetUsername: string) {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    try {
      const res = await apiRequest<{ isFollowing: boolean; followerCount: number }>(
        `/api/users/${encodeURIComponent(targetUsername)}/follow`,
        { method: 'POST' },
      );
      setListUsers((prev) =>
        prev.map((u) => (u.username === targetUsername ? { ...u, isFollowing: res.isFollowing } : u)),
      );
      if (profile && profile.isSelf && listModal === 'following') {
        setProfile({
          ...profile,
          followingCount: profile.followingCount + (res.isFollowing ? 1 : -1),
        });
      }
    } catch {
      onNotify('Unable to update follow status.');
    }
  }

  function startEdit() {
    if (!profile) return;
    setEditFullName(profile.fullName);
    setEditBio(profile.bio);
    setEditLocation(profile.location);
    setEditWebsite(profile.website);
    setEditAvatarDataUrl(null);
    setRemoveAvatar(false);
    setEditError(null);
    setEditing(true);
  }

  async function handleAvatarFile(file: File | null) {
    if (!file) return;
    setEditError(null);
    try {
      const dataUrl = await fileToDataUrl(file);
      setEditAvatarDataUrl(dataUrl);
      setRemoveAvatar(false);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Unable to load image.');
    }
  }

  async function handleSaveProfile(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setEditError(null);
    try {
      const res = await apiRequest<{ user: UserProfile }>('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: editFullName.trim(),
          bio: editBio.trim(),
          location: editLocation.trim(),
          website: editWebsite.trim(),
          avatarDataUrl: editAvatarDataUrl || '',
          removeAvatar,
        }),
      });
      setProfile({ ...res.user, isSelf: true });
      setPosts((prev) =>
        prev.map((p) => ({
          ...p,
          author: {
            ...p.author,
            fullName: res.user.fullName,
            avatarUrl: res.user.avatarUrl,
          },
        })),
      );
      onProfileSelfUpdated(res.user);
      setEditing(false);
      onNotify('Profile updated.');
    } catch (err) {
      setEditError(err instanceof ApiError ? err.message : 'Could not save profile changes.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-3xl border border-[#E8E7F0] bg-white py-20 dark:border-[#2A2940] dark:bg-[#191827]">
        <Loader2 className="h-6 w-6 animate-spin text-[#6C63FF]" />
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="rounded-3xl border border-[#E8E7F0] bg-white p-10 text-center dark:border-[#2A2940] dark:bg-[#191827]">
        <h2 className="font-display text-xl font-bold">Profile not found</h2>
        <p className="mt-2 text-sm text-[#6E6E86] dark:text-[#A0A0BA]">
          {error || 'This account does not exist or may have been removed.'}
        </p>
      </div>
    );
  }

  const safeWebsite = isSafeExternalUrl(profile.website) ? profile.website : null;

  return (
    <div className="space-y-6">
      {/* Profile Header Card */}
      <section className="rounded-3xl border border-[#E8E7F0] bg-white p-6 sm:p-8 dark:border-[#2A2940] dark:bg-[#191827]">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <Avatar
              fullName={profile.fullName}
              username={profile.username}
              avatarUrl={profile.avatarUrl}
              size="xl"
            />
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">{profile.fullName}</h1>
              <p className="text-sm text-[#6E6E86] dark:text-[#A0A0BA]">@{profile.username}</p>
              <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
                <span className="tabular-nums">
                  <strong className="font-semibold text-[#25243A] dark:text-[#F2F2FA]">{profile.postCount}</strong>{' '}
                  <span className="text-[#6E6E86] dark:text-[#A0A0BA]">
                    {profile.postCount === 1 ? 'post' : 'posts'}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => void openConnectionList('followers')}
                  className="cursor-pointer tabular-nums hover:underline"
                >
                  <strong className="font-semibold text-[#25243A] dark:text-[#F2F2FA]">
                    {profile.followerCount}
                  </strong>{' '}
                  <span className="text-[#6E6E86] dark:text-[#A0A0BA]">followers</span>
                </button>
                <button
                  type="button"
                  onClick={() => void openConnectionList('following')}
                  className="cursor-pointer tabular-nums hover:underline"
                >
                  <strong className="font-semibold text-[#25243A] dark:text-[#F2F2FA]">
                    {profile.followingCount}
                  </strong>{' '}
                  <span className="text-[#6E6E86] dark:text-[#A0A0BA]">following</span>
                </button>
              </div>
            </div>
          </div>

          <div className="shrink-0">
            {profile.isSelf ? (
              <button
                type="button"
                onClick={startEdit}
                className="inline-flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-xl border border-[#E8E7F0] bg-[#F7F7FC] px-4 py-2 text-sm font-semibold text-[#25243A] transition-colors hover:bg-[#F0EFF8] dark:border-[#2A2940] dark:bg-[#232236] dark:text-[#F2F2FA] dark:hover:bg-[#2D2C46]"
              >
                <Pencil className="h-4 w-4" />
                Edit profile
              </button>
            ) : (
              <button
                type="button"
                disabled={togglingFollow}
                onClick={() => void handleFollowToggle()}
                className={`cursor-pointer whitespace-nowrap rounded-xl px-5 py-2 text-sm font-semibold transition-all disabled:opacity-60 ${
                  profile.isFollowing
                    ? 'border border-[#E8E7F0] bg-[#F7F7FC] text-[#25243A] hover:border-[#FF719A]/40 hover:text-[#C73161] dark:border-[#2A2940] dark:bg-[#232236] dark:text-[#F2F2FA] dark:hover:text-[#FF95B6]'
                    : 'bg-[#6C63FF] text-white hover:bg-[#5B52F0]'
                }`}
              >
                {profile.isFollowing ? 'Following' : 'Follow'}
              </button>
            )}
          </div>
        </div>

        {profile.bio && (
          <p className="mt-5 max-w-2xl whitespace-pre-wrap text-[15px] leading-relaxed text-[#25243A]/90 dark:text-[#E5E5F2]">
            {profile.bio}
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#6E6E86] dark:text-[#A0A0BA]">
          {profile.location && (
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5" />
              {profile.location}
            </span>
          )}
          {safeWebsite && (
            <a
              href={safeWebsite}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-medium text-[#6C63FF] hover:underline dark:text-[#8E87FF]"
            >
              <LinkIcon className="h-3.5 w-3.5" />
              {safeWebsite.replace(/^https?:\/\//i, '').replace(/\/$/, '')}
            </a>
          )}
          <span className="inline-flex items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5" />
            Joined {formatJoinDate(profile.createdAt)}
          </span>
        </div>
      </section>

      {/* User's Published Posts */}
      <section className="space-y-4">
        <h2 className="px-1 font-display text-lg font-bold tracking-tight">
          {profile.isSelf ? 'Your posts' : `Posts by ${profile.fullName}`}
        </h2>

        {posts.length === 0 ? (
          <div className="rounded-3xl border border-[#E8E7F0] bg-white px-6 py-14 text-center dark:border-[#2A2940] dark:bg-[#191827]">
            <p className="font-display text-lg font-semibold">No posts yet</p>
            <p className="mt-1 text-sm text-[#6E6E86] dark:text-[#A0A0BA]">
              {profile.isSelf
                ? 'Share your first photo or thought to start building your profile.'
                : `${profile.fullName} hasn't published anything yet.`}
            </p>
          </div>
        ) : (
          posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              currentUser={currentUser}
              onOpenProfile={onOpenProfile}
              onOpenPost={onOpenPost}
              onRequireAuth={onRequireAuth}
              onPostUpdated={(updated) => setPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))}
              onPostDeleted={(deletedId) => {
                setPosts((prev) => prev.filter((p) => p.id !== deletedId));
                setProfile((prev) => (prev ? { ...prev, postCount: Math.max(0, prev.postCount - 1) } : prev));
              }}
              onNotify={onNotify}
            />
          ))
        )}
      </section>

      {/* Edit Profile Modal */}
      {editing && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit profile"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#11111C]/60 p-4 backdrop-blur-sm"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-[#E8E7F0] bg-white p-6 sm:p-8 dark:border-[#2A2940] dark:bg-[#191827]">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold">Edit profile</h2>
              <button
                type="button"
                onClick={() => setEditing(false)}
                aria-label="Close modal"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#6E6E86] hover:bg-[#F0EFF8] dark:hover:bg-[#232236]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="mt-6 space-y-4">
              <div className="flex items-center gap-4">
                {editAvatarDataUrl ? (
                  <img
                    src={editAvatarDataUrl}
                    alt="New avatar preview"
                    className="h-16 w-16 rounded-full object-cover"
                  />
                ) : (
                  <Avatar
                    fullName={editFullName || profile.fullName}
                    username={profile.username}
                    avatarUrl={removeAvatar ? null : profile.avatarUrl}
                    size="lg"
                  />
                )}
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#F0EFF8] px-3.5 py-2 font-semibold text-[#6C63FF] hover:bg-[#6C63FF]/15 dark:bg-[#232236] dark:text-[#8E87FF]"
                  >
                    <Camera className="h-4 w-4" />
                    Upload photo
                  </button>
                  {(profile.avatarUrl || editAvatarDataUrl) && !removeAvatar && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditAvatarDataUrl(null);
                        setRemoveAvatar(true);
                      }}
                      className="cursor-pointer rounded-xl px-3 py-2 font-medium text-[#6E6E86] hover:text-[#C73161]"
                    >
                      Remove
                    </button>
                  )}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0] ?? null;
                      void handleAvatarFile(file);
                      e.target.value = '';
                    }}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="edit-fullname" className="mb-1 block text-sm font-medium">
                  Full name
                </label>
                <input
                  id="edit-fullname"
                  type="text"
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  maxLength={80}
                  className="w-full rounded-xl border border-[#E8E7F0] bg-[#F7F7FC] px-4 py-2.5 text-sm outline-none focus:border-[#6C63FF] dark:border-[#2A2940] dark:bg-[#11111C]"
                />
              </div>

              <div>
                <label htmlFor="edit-bio" className="mb-1 block text-sm font-medium">
                  Bio
                </label>
                <textarea
                  id="edit-bio"
                  rows={3}
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  maxLength={280}
                  placeholder="Tell people a little about yourself..."
                  className="w-full resize-none rounded-xl border border-[#E8E7F0] bg-[#F7F7FC] px-4 py-2.5 text-sm outline-none focus:border-[#6C63FF] dark:border-[#2A2940] dark:bg-[#11111C]"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="edit-location" className="mb-1 block text-sm font-medium">
                    Location
                  </label>
                  <input
                    id="edit-location"
                    type="text"
                    value={editLocation}
                    onChange={(e) => setEditLocation(e.target.value)}
                    maxLength={80}
                    placeholder="City, Country"
                    className="w-full rounded-xl border border-[#E8E7F0] bg-[#F7F7FC] px-4 py-2.5 text-sm outline-none focus:border-[#6C63FF] dark:border-[#2A2940] dark:bg-[#11111C]"
                  />
                </div>
                <div>
                  <label htmlFor="edit-website" className="mb-1 block text-sm font-medium">
                    Website
                  </label>
                  <input
                    id="edit-website"
                    type="text"
                    value={editWebsite}
                    onChange={(e) => setEditWebsite(e.target.value)}
                    placeholder="https://yoursite.com"
                    className="w-full rounded-xl border border-[#E8E7F0] bg-[#F7F7FC] px-4 py-2.5 text-sm outline-none focus:border-[#6C63FF] dark:border-[#2A2940] dark:bg-[#11111C]"
                  />
                </div>
              </div>

              {editError && <p className="text-xs font-medium text-[#C73161]">{editError}</p>}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="cursor-pointer rounded-xl px-4 py-2.5 text-sm font-medium text-[#6E6E86] hover:bg-[#F0EFF8] dark:hover:bg-[#232236]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#6C63FF] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#5B52F0] disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  Save profile
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Followers / Following Modal */}
      {listModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={listModal === 'followers' ? 'Followers' : 'Following'}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#11111C]/60 p-4 backdrop-blur-sm"
        >
          <div className="flex max-h-[80vh] w-full max-w-md flex-col rounded-3xl border border-[#E8E7F0] bg-white dark:border-[#2A2940] dark:bg-[#191827]">
            <div className="flex items-center justify-between border-b border-[#E8E7F0] px-6 py-4 dark:border-[#2A2940]">
              <h2 className="font-display text-lg font-bold capitalize">{listModal}</h2>
              <button
                type="button"
                onClick={() => setListModal(null)}
                aria-label="Close list"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#6E6E86] hover:bg-[#F0EFF8] dark:hover:bg-[#232236]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              {listLoading ? (
                <div className="flex justify-center py-10">
                  <Loader2 className="h-5 w-5 animate-spin text-[#6C63FF]" />
                </div>
              ) : listUsers.length === 0 ? (
                <p className="py-10 text-center text-sm text-[#6E6E86] dark:text-[#A0A0BA]">
                  No {listModal} yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {listUsers.map((person) => (
                    <div
                      key={person.id}
                      className="flex items-center justify-between gap-3 rounded-2xl p-2 transition-colors hover:bg-[#F7F7FC] dark:hover:bg-[#11111C]"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setListModal(null);
                          onOpenProfile(person.username);
                        }}
                        className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
                      >
                        <Avatar
                          fullName={person.fullName}
                          username={person.username}
                          avatarUrl={person.avatarUrl}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold">{person.fullName}</p>
                          <p className="truncate text-xs text-[#6E6E86] dark:text-[#A0A0BA]">
                            @{person.username}
                          </p>
                        </div>
                      </button>

                      {currentUser?.username !== person.username && (
                        <button
                          type="button"
                          onClick={() => void handleFollowFromList(person.username)}
                          className={`shrink-0 cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                            person.isFollowing
                              ? 'border border-[#E8E7F0] text-[#25243A] hover:text-[#C73161] dark:border-[#2A2940] dark:text-[#F2F2FA]'
                              : 'bg-[#6C63FF] text-white hover:bg-[#5B52F0]'
                          }`}
                        >
                          {person.isFollowing ? 'Following' : 'Follow'}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
