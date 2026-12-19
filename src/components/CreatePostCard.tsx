import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ImagePlus, Loader2, X } from 'lucide-react';
import { ApiError, apiRequest, fileToDataUrl } from '../lib/api';
import type { PostItem, UserProfile } from '../types';
import { Avatar } from './BrandMark';

interface CreatePostCardProps {
  currentUser: UserProfile;
  onPostCreated: (post: PostItem) => void;
  expanded?: boolean;
  onNotify: (message: string) => void;
}

export function CreatePostCard({
  currentUser,
  onPostCreated,
  expanded = false,
  onNotify,
}: CreatePostCardProps) {
  const [content, setContent] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [imageName, setImageName] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const maxChars = 2000;
  const remaining = maxChars - content.length;

  async function handleImagePick(file: File | null) {
    if (!file) return;
    setError(null);
    try {
      const dataUrl = await fileToDataUrl(file);
      setImageDataUrl(dataUrl);
      setImageName(file.name);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to attach image.');
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    if (!content.trim() && !imageDataUrl) {
      setError('Write a few words or attach an image before publishing.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{ post: PostItem }>('/api/posts', {
        method: 'POST',
        body: JSON.stringify({
          content: content.trim(),
          imageDataUrl: imageDataUrl || '',
        }),
      });
      setContent('');
      setImageDataUrl(null);
      setImageName('');
      onPostCreated(res.post);
      onNotify('Your post is live.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not publish your post.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className={`rounded-3xl border border-[#E8E7F0] bg-white transition-colors dark:border-[#2A2940] dark:bg-[#191827] ${
        expanded ? 'p-6 sm:p-8' : 'p-5'
      }`}
    >
      <div className="flex gap-3.5">
        <Avatar
          fullName={currentUser.fullName}
          username={currentUser.username}
          avatarUrl={currentUser.avatarUrl}
          size="md"
        />
        <div className="min-w-0 flex-1">
          <div className="mb-1 flex items-center gap-2 text-sm">
            <span className="font-semibold text-[#25243A] dark:text-[#F2F2FA]">{currentUser.fullName}</span>
            <span className="text-xs text-[#6E6E86] dark:text-[#A0A0BA]">@{currentUser.username}</span>
          </div>
          <textarea
            value={content}
            onChange={(e) => {
              setContent(e.target.value);
              if (error) setError(null);
            }}
            rows={expanded ? 5 : 3}
            maxLength={maxChars}
            placeholder="Share a moment, photo, or thought..."
            className="w-full resize-none bg-transparent text-[15px] leading-relaxed text-[#25243A] outline-none placeholder:text-[#85859A] dark:text-[#F2F2FA]"
          />

          {imageDataUrl && (
            <div className="relative mt-3 overflow-hidden rounded-2xl border border-[#E8E7F0] dark:border-[#2A2940]">
              <img
                src={imageDataUrl}
                alt="Selected post image preview"
                className="max-h-96 w-full object-cover"
              />
              <button
                type="button"
                onClick={() => {
                  setImageDataUrl(null);
                  setImageName('');
                }}
                aria-label="Remove attached image"
                className="absolute right-3 top-3 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-[#25243A]/85 text-white backdrop-blur transition-colors hover:bg-[#FF719A]"
              >
                <X className="h-4 w-4" />
              </button>
              {imageName && (
                <div className="border-t border-[#E8E7F0] bg-[#F7F7FC] px-3 py-1.5 text-xs text-[#6E6E86] dark:border-[#2A2940] dark:bg-[#11111C] dark:text-[#A0A0BA]">
                  {imageName}
                </div>
              )}
            </div>
          )}

          {error && (
            <p role="alert" className="mt-2.5 text-xs font-medium text-[#C73161] dark:text-[#FF95B6]">
              {error}
            </p>
          )}

          <div className="mt-3 flex items-center justify-between gap-3 border-t border-[#E8E7F0] pt-3 dark:border-[#2A2940]">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl px-3 py-1.5 text-sm font-medium text-[#6C63FF] transition-colors hover:bg-[#F0EFF8] dark:text-[#8E87FF] dark:hover:bg-[#232236]"
              >
                <ImagePlus className="h-4 w-4" />
                <span>{imageDataUrl ? 'Replace photo' : 'Add photo'}</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null;
                  void handleImagePick(file);
                  e.target.value = '';
                }}
              />
              {content.length > 0 && (
                <span
                  className={`text-xs tabular-nums ${
                    remaining < 100 ? 'text-[#C73161] dark:text-[#FF95B6]' : 'text-[#85859A]'
                  }`}
                >
                  {remaining} left
                </span>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting || (!content.trim() && !imageDataUrl)}
              className="inline-flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-xl bg-[#6C63FF] px-5 py-2 text-sm font-semibold text-white transition-all hover:bg-[#5B52F0] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Publish post
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}
