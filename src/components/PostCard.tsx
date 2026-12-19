import { useState } from 'react';
import type { FormEvent } from 'react';
import {
  Check,
  Heart,
  Loader2,
  MessageCircle,
  Pencil,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { ApiError, apiRequest } from '../lib/api';
import { formatRelativeTime } from '../lib/format';
import type { CommentItem, PostItem, UserProfile } from '../types';
import { Avatar, ResilientImage } from './BrandMark';

interface PostCardProps {
  post: PostItem;
  currentUser: UserProfile | null;
  onOpenProfile: (username: string) => void;
  onOpenPost: (postId: number) => void;
  onRequireAuth: () => void;
  onPostUpdated: (updated: PostItem) => void;
  onPostDeleted: (postId: number) => void;
  onNotify: (message: string) => void;
  showAllComments?: boolean;
  allComments?: CommentItem[];
  onCommentAdded?: (comment: CommentItem, commentCount: number) => void;
  onCommentUpdated?: (comment: CommentItem) => void;
  onCommentDeleted?: (commentId: number, commentCount: number) => void;
}

export function PostCard({
  post,
  currentUser,
  onOpenProfile,
  onOpenPost,
  onRequireAuth,
  onPostUpdated,
  onPostDeleted,
  onNotify,
  showAllComments = false,
  allComments,
  onCommentAdded,
  onCommentUpdated,
  onCommentDeleted,
}: PostCardProps) {
  const [likeAnimating, setLikeAnimating] = useState(false);
  const [liking, setLiking] = useState(false);

  const [editingPost, setEditingPost] = useState(false);
  const [editPostText, setEditPostText] = useState(post.content);
  const [removePostImage, setRemovePostImage] = useState(false);
  const [savingPost, setSavingPost] = useState(false);
  const [confirmDeletePost, setConfirmDeletePost] = useState(false);
  const [deletingPost, setDeletingPost] = useState(false);

  const [commentInput, setCommentInput] = useState('');
  const [showComposer, setShowComposer] = useState(showAllComments);
  const [submittingComment, setSubmittingComment] = useState(false);
  const [editingCommentId, setEditingCommentId] = useState<number | null>(null);
  const [editCommentText, setEditCommentText] = useState('');
  const [confirmDeleteCommentId, setConfirmDeleteCommentId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const displayedComments = showAllComments ? allComments ?? post.latestComments : post.latestComments;
  const hiddenCommentCount = !showAllComments ? Math.max(0, post.commentCount - post.latestComments.length) : 0;

  async function handleToggleLike() {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (liking) return;
    setLiking(true);
    setActionError(null);
    setLikeAnimating(true);
    window.setTimeout(() => setLikeAnimating(false), 300);

    try {
      const res = await apiRequest<{ liked: boolean; likeCount: number }>(`/api/posts/${post.id}/like`, {
        method: 'POST',
      });
      onPostUpdated({
        ...post,
        likedByMe: res.liked,
        likeCount: res.likeCount,
      });
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Unable to update like.');
    } finally {
      setLiking(false);
    }
  }

  async function handleSavePostEdit(event: FormEvent) {
    event.preventDefault();
    setSavingPost(true);
    setActionError(null);
    try {
      const res = await apiRequest<{ post: PostItem }>(`/api/posts/${post.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ content: editPostText.trim(), removeImage: removePostImage }),
      });
      onPostUpdated(res.post);
      setEditingPost(false);
      setRemovePostImage(false);
      onNotify('Post updated.');
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Could not update post.');
    } finally {
      setSavingPost(false);
    }
  }

  async function handleDeletePost() {
    setDeletingPost(true);
    setActionError(null);
    try {
      await apiRequest<{ ok: boolean }>(`/api/posts/${post.id}`, { method: 'DELETE' });
      onPostDeleted(post.id);
      onNotify('Post deleted.');
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Could not delete post.');
      setDeletingPost(false);
    }
  }

  async function handleAddComment(event: FormEvent) {
    event.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const text = commentInput.trim();
    if (!text) return;
    setSubmittingComment(true);
    setActionError(null);
    try {
      const res = await apiRequest<{ comment: CommentItem; commentCount: number }>(
        `/api/posts/${post.id}/comments`,
        {
          method: 'POST',
          body: JSON.stringify({ content: text }),
        },
      );
      setCommentInput('');
      if (onCommentAdded) {
        onCommentAdded(res.comment, res.commentCount);
      } else {
        onPostUpdated({
          ...post,
          commentCount: res.commentCount,
          latestComments: [...post.latestComments.slice(-1), res.comment],
        });
      }
      onNotify('Comment posted.');
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Could not add comment.');
    } finally {
      setSubmittingComment(false);
    }
  }

  async function handleSaveCommentEdit(commentId: number) {
    const text = editCommentText.trim();
    if (!text) return;
    setActionError(null);
    try {
      const res = await apiRequest<{ comment: CommentItem }>(`/api/comments/${commentId}`, {
        method: 'PATCH',
        body: JSON.stringify({ content: text }),
      });
      setEditingCommentId(null);
      if (onCommentUpdated) {
        onCommentUpdated(res.comment);
      } else {
        onPostUpdated({
          ...post,
          latestComments: post.latestComments.map((c) => (c.id === commentId ? res.comment : c)),
        });
      }
      onNotify('Comment updated.');
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Could not update comment.');
    }
  }

  async function handleDeleteComment(commentId: number) {
    setActionError(null);
    try {
      const res = await apiRequest<{ ok: boolean; commentCount: number }>(`/api/comments/${commentId}`, {
        method: 'DELETE',
      });
      setConfirmDeleteCommentId(null);
      if (onCommentDeleted) {
        onCommentDeleted(commentId, res.commentCount);
      } else {
        onPostUpdated({
          ...post,
          commentCount: res.commentCount,
          latestComments: post.latestComments.filter((c) => c.id !== commentId),
        });
      }
      onNotify('Comment removed.');
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Could not delete comment.');
    }
  }

  return (
    <article className="animate-fade-up rounded-3xl border border-[#E8E7F0] bg-white p-5 transition-colors sm:p-6 dark:border-[#2A2940] dark:bg-[#191827]">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={() => onOpenProfile(post.author.username)}
            className="shrink-0 cursor-pointer rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6C63FF]"
          >
            <Avatar
              fullName={post.author.fullName}
              username={post.author.username}
              avatarUrl={post.author.avatarUrl}
              size="md"
            />
          </button>
          <div className="min-w-0">
            <button
              type="button"
              onClick={() => onOpenProfile(post.author.username)}
              className="block max-w-full cursor-pointer truncate text-left text-sm font-semibold text-[#25243A] hover:text-[#6C63FF] dark:text-[#F2F2FA] dark:hover:text-[#8E87FF]"
            >
              {post.author.fullName}
            </button>
            <div className="flex flex-wrap items-center gap-x-1.5 text-xs text-[#6E6E86] dark:text-[#A0A0BA]">
              <span>@{post.author.username}</span>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => onOpenPost(post.id)}
                className="cursor-pointer hover:underline"
              >
                {formatRelativeTime(post.createdAt)}
              </button>
              {post.updatedAt !== post.createdAt && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Edited</span>
                </>
              )}
            </div>
          </div>
        </div>

        {post.isOwner && !editingPost && (
          <div className="flex shrink-0 items-center gap-1">
            {confirmDeletePost ? (
              <div className="flex items-center gap-1.5 text-xs">
                <button
                  type="button"
                  disabled={deletingPost}
                  onClick={() => void handleDeletePost()}
                  className="cursor-pointer rounded-lg bg-[#C73161] px-2.5 py-1 font-semibold text-white hover:opacity-90 disabled:opacity-60"
                >
                  {deletingPost ? 'Deleting…' : 'Confirm'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeletePost(false)}
                  className="cursor-pointer rounded-lg px-2 py-1 font-medium text-[#6E6E86] hover:bg-[#F0EFF8] dark:text-[#A0A0BA] dark:hover:bg-[#232236]"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setEditPostText(post.content);
                    setRemovePostImage(false);
                    setEditingPost(true);
                  }}
                  aria-label="Edit post"
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#6E6E86] transition-colors hover:bg-[#F0EFF8] hover:text-[#25243A] dark:text-[#A0A0BA] dark:hover:bg-[#232236] dark:hover:text-[#F2F2FA]"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeletePost(true)}
                  aria-label="Delete post"
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#6E6E86] transition-colors hover:bg-[#FF719A]/15 hover:text-[#C73161] dark:text-[#A0A0BA] dark:hover:text-[#FF95B6]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* Content or Edit Form */}
      {editingPost ? (
        <form onSubmit={handleSavePostEdit} className="mt-4 space-y-3">
          <textarea
            value={editPostText}
            onChange={(e) => setEditPostText(e.target.value)}
            rows={4}
            maxLength={2000}
            className="w-full rounded-2xl border border-[#E8E7F0] bg-[#F7F7FC] p-3.5 text-sm leading-relaxed text-[#25243A] outline-none focus:border-[#6C63FF] dark:border-[#2A2940] dark:bg-[#11111C] dark:text-[#F2F2FA]"
          />
          {post.imageUrl && !removePostImage && (
            <div className="relative inline-block overflow-hidden rounded-xl border border-[#E8E7F0] dark:border-[#2A2940]">
              <ResilientImage src={post.imageUrl} alt="Current post photo" className="max-h-40 w-auto object-cover" />
              <button
                type="button"
                onClick={() => setRemovePostImage(true)}
                className="absolute right-2 top-2 inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#25243A]/85 px-2 py-1 text-xs font-medium text-white hover:bg-[#C73161]"
              >
                <X className="h-3 w-3" /> Remove photo
              </button>
            </div>
          )}
          {removePostImage && (
            <p className="text-xs text-[#6E6E86] dark:text-[#A0A0BA]">
              Photo will be removed when saved.{' '}
              <button
                type="button"
                onClick={() => setRemovePostImage(false)}
                className="cursor-pointer font-medium text-[#6C63FF] hover:underline"
              >
                Keep photo
              </button>
            </p>
          )}
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setEditingPost(false);
                setRemovePostImage(false);
              }}
              className="cursor-pointer rounded-xl px-4 py-2 text-sm font-medium text-[#6E6E86] hover:bg-[#F0EFF8] dark:text-[#A0A0BA] dark:hover:bg-[#232236]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingPost}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#6C63FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#5B52F0] disabled:opacity-60"
            >
              {savingPost && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Save changes
            </button>
          </div>
        </form>
      ) : (
        <>
          {post.content && (
            <p className="mt-4 whitespace-pre-wrap text-[15px] leading-relaxed text-[#25243A] dark:text-[#ECECF7]">
              {post.content}
            </p>
          )}

          {post.imageUrl && (
            <div className="mt-4 overflow-hidden rounded-2xl border border-[#E8E7F0] bg-[#F0EFF8] dark:border-[#2A2940] dark:bg-[#11111C]">
              <ResilientImage
                src={post.imageUrl}
                alt={`Image shared by ${post.author.fullName}`}
                onClick={() => onOpenPost(post.id)}
                className={`w-full object-cover ${
                  showAllComments ? 'max-h-[600px]' : 'max-h-[460px] cursor-pointer transition-transform duration-300 hover:scale-[1.01]'
                }`}
              />
            </div>
          )}
        </>
      )}

      {actionError && (
        <p role="alert" className="mt-3 text-xs font-medium text-[#C73161] dark:text-[#FF95B6]">
          {actionError}
        </p>
      )}

      {/* Actions */}
      <div className="mt-4 flex items-center gap-5 border-t border-[#E8E7F0] pt-3.5 dark:border-[#2A2940]">
        <button
          type="button"
          onClick={() => void handleToggleLike()}
          aria-pressed={post.likedByMe}
          aria-label={post.likedByMe ? 'Unlike post' : 'Like post'}
          className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-2.5 py-1.5 text-sm font-medium transition-colors ${
            post.likedByMe
              ? 'text-[#E14A7B] hover:bg-[#FF719A]/10 dark:text-[#FF7AA1]'
              : 'text-[#6E6E86] hover:bg-[#F0EFF8] hover:text-[#25243A] dark:text-[#A0A0BA] dark:hover:bg-[#232236] dark:hover:text-[#F2F2FA]'
          }`}
        >
          <Heart
            className={`h-[18px] w-[18px] transition-transform ${post.likedByMe ? 'fill-current' : ''} ${
              likeAnimating ? 'animate-like-pop' : ''
            }`}
          />
          <span className="tabular-nums">{post.likeCount}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (!showAllComments) {
              setShowComposer((prev) => !prev);
            }
          }}
          className="inline-flex cursor-pointer items-center gap-2 rounded-xl px-2.5 py-1.5 text-sm font-medium text-[#6E6E86] transition-colors hover:bg-[#F0EFF8] hover:text-[#25243A] dark:text-[#A0A0BA] dark:hover:bg-[#232236] dark:hover:text-[#F2F2FA]"
        >
          <MessageCircle className="h-[18px] w-[18px]" />
          <span className="tabular-nums">{post.commentCount}</span>
        </button>

        {!showAllComments && post.commentCount > 0 && (
          <button
            type="button"
            onClick={() => onOpenPost(post.id)}
            className="ml-auto cursor-pointer text-xs font-medium text-[#6E6E86] transition-colors hover:text-[#6C63FF] dark:text-[#A0A0BA] dark:hover:text-[#8E87FF]"
          >
            {hiddenCommentCount > 0 ? `View all ${post.commentCount} comments` : 'Open thread'}
          </button>
        )}
      </div>

      {/* Comments List */}
      {(displayedComments.length > 0 || showComposer) && (
        <div className="mt-3 space-y-3 border-t border-[#E8E7F0]/70 pt-3.5 dark:border-[#2A2940]/70">
          {displayedComments.map((comment) => (
            <div key={comment.id} className="flex items-start gap-2.5">
              <button
                type="button"
                onClick={() => onOpenProfile(comment.author.username)}
                className="mt-0.5 shrink-0 cursor-pointer rounded-full"
              >
                <Avatar
                  fullName={comment.author.fullName}
                  username={comment.author.username}
                  avatarUrl={comment.author.avatarUrl}
                  size="xs"
                />
              </button>
              <div className="min-w-0 flex-1 rounded-2xl bg-[#F7F7FC] px-3.5 py-2.5 dark:bg-[#11111C]">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 truncate text-xs">
                    <button
                      type="button"
                      onClick={() => onOpenProfile(comment.author.username)}
                      className="cursor-pointer font-semibold text-[#25243A] hover:text-[#6C63FF] dark:text-[#F2F2FA] dark:hover:text-[#8E87FF]"
                    >
                      {comment.author.fullName}
                    </button>
                    <span className="mx-1.5 text-[#85859A]" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-[#6E6E86] dark:text-[#A0A0BA]">
                      {formatRelativeTime(comment.createdAt)}
                    </span>
                  </div>

                  {comment.isOwner && editingCommentId !== comment.id && (
                    <div className="flex shrink-0 items-center gap-1">
                      {confirmDeleteCommentId === comment.id ? (
                        <div className="flex items-center gap-1 text-[11px]">
                          <button
                            type="button"
                            onClick={() => void handleDeleteComment(comment.id)}
                            className="cursor-pointer font-semibold text-[#C73161] hover:underline dark:text-[#FF95B6]"
                          >
                            Delete
                          </button>
                          <span className="text-[#85859A]">/</span>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCommentId(null)}
                            className="cursor-pointer text-[#6E6E86] hover:underline"
                          >
                            Keep
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCommentId(comment.id);
                              setEditCommentText(comment.content);
                            }}
                            aria-label="Edit comment"
                            className="cursor-pointer p-1 text-[#85859A] hover:text-[#25243A] dark:hover:text-[#F2F2FA]"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCommentId(comment.id)}
                            aria-label="Delete comment"
                            className="cursor-pointer p-1 text-[#85859A] hover:text-[#C73161] dark:hover:text-[#FF95B6]"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>

                {editingCommentId === comment.id ? (
                  <div className="mt-2 flex items-center gap-2">
                    <input
                      type="text"
                      value={editCommentText}
                      onChange={(e) => setEditCommentText(e.target.value)}
                      maxLength={1000}
                      className="min-w-0 flex-1 rounded-lg border border-[#E8E7F0] bg-white px-2.5 py-1.5 text-sm outline-none focus:border-[#6C63FF] dark:border-[#2A2940] dark:bg-[#191827]"
                    />
                    <button
                      type="button"
                      onClick={() => void handleSaveCommentEdit(comment.id)}
                      aria-label="Save comment"
                      className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg bg-[#6C63FF] text-white"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingCommentId(null)}
                      aria-label="Cancel edit"
                      className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-[#6E6E86] hover:bg-[#E8E7F0] dark:hover:bg-[#2A2940]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-[#25243A]/90 dark:text-[#E5E5F2]">
                    {comment.content}
                  </p>
                )}
              </div>
            </div>
          ))}

          {/* Add Comment Input */}
          {showComposer && (
            <form onSubmit={handleAddComment} className="flex items-center gap-2.5 pt-1">
              {currentUser && (
                <Avatar
                  fullName={currentUser.fullName}
                  username={currentUser.username}
                  avatarUrl={currentUser.avatarUrl}
                  size="xs"
                />
              )}
              <input
                type="text"
                value={commentInput}
                onChange={(e) => setCommentInput(e.target.value)}
                maxLength={1000}
                placeholder={currentUser ? 'Write a thoughtful comment...' : 'Sign in to add a comment'}
                onFocus={() => {
                  if (!currentUser) onRequireAuth();
                }}
                className="min-w-0 flex-1 rounded-xl border border-[#E8E7F0] bg-[#F7F7FC] px-3.5 py-2 text-sm text-[#25243A] outline-none transition-colors placeholder:text-[#85859A] focus:border-[#6C63FF] focus:bg-white dark:border-[#2A2940] dark:bg-[#11111C] dark:text-[#F2F2FA]"
              />
              <button
                type="submit"
                disabled={submittingComment || !commentInput.trim()}
                aria-label="Send comment"
                className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-[#6C63FF] text-white transition-colors hover:bg-[#5B52F0] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {submittingComment ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              </button>
            </form>
          )}
        </div>
      )}
    </article>
  );
}
