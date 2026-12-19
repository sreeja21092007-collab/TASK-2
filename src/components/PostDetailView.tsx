import { useEffect, useState } from 'react';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { ApiError, apiRequest } from '../lib/api';
import type { CommentItem, PostItem, UserProfile } from '../types';
import { PostCard } from './PostCard';

interface PostDetailViewProps {
  postId: number;
  currentUser: UserProfile | null;
  onBack: () => void;
  onOpenProfile: (username: string) => void;
  onRequireAuth: () => void;
  onPostDeleted: (postId: number) => void;
  onNotify: (message: string) => void;
}

export function PostDetailView({
  postId,
  currentUser,
  onBack,
  onOpenProfile,
  onRequireAuth,
  onPostDeleted,
  onNotify,
}: PostDetailViewProps) {
  const [post, setPost] = useState<PostItem | null>(null);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    apiRequest<{ post: PostItem & { comments: CommentItem[] } }>(`/api/posts/${postId}`)
      .then((res) => {
        if (!active) return;
        setPost(res.post);
        setComments(res.post.comments || []);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : 'Unable to load this post.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [postId]);

  return (
    <div className="space-y-5">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-[#6E6E86] transition-colors hover:text-[#25243A] dark:text-[#A0A0BA] dark:hover:text-[#F2F2FA]"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to feed
      </button>

      {loading && (
        <div className="flex items-center justify-center rounded-3xl border border-[#E8E7F0] bg-white py-20 dark:border-[#2A2940] dark:bg-[#191827]">
          <Loader2 className="h-6 w-6 animate-spin text-[#6C63FF]" />
        </div>
      )}

      {!loading && error && (
        <div className="rounded-3xl border border-[#E8E7F0] bg-white p-10 text-center dark:border-[#2A2940] dark:bg-[#191827]">
          <p className="font-display text-lg font-bold">Post unavailable</p>
          <p className="mt-1 text-sm text-[#6E6E86] dark:text-[#A0A0BA]">{error}</p>
        </div>
      )}

      {!loading && post && (
        <PostCard
          post={post}
          currentUser={currentUser}
          onOpenProfile={onOpenProfile}
          onOpenPost={() => {}}
          onRequireAuth={onRequireAuth}
          onPostUpdated={(updated) => setPost(updated)}
          onPostDeleted={(deletedId) => {
            onPostDeleted(deletedId);
            onBack();
          }}
          onNotify={onNotify}
          showAllComments
          allComments={comments}
          onCommentAdded={(newComment, count) => {
            setComments((prev) => [...prev, newComment]);
            setPost((prev) => (prev ? { ...prev, commentCount: count } : prev));
          }}
          onCommentUpdated={(updatedComment) => {
            setComments((prev) => prev.map((c) => (c.id === updatedComment.id ? updatedComment : c)));
          }}
          onCommentDeleted={(commentId, count) => {
            setComments((prev) => prev.filter((c) => c.id !== commentId));
            setPost((prev) => (prev ? { ...prev, commentCount: count } : prev));
          }}
        />
      )}
    </div>
  );
}
