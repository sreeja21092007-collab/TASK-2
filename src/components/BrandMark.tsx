import { useState } from 'react';
import { ImageOff } from 'lucide-react';
import { getAvatarTone, getInitials, isSafeImageSrc } from '../lib/format';

export function ConnectlyLogo({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="32" height="32" rx="10" fill="#6C63FF" />
      <circle cx="13" cy="16" r="5.5" stroke="#FFFFFF" strokeWidth="2.5" />
      <circle cx="19" cy="16" r="5.5" stroke="#FF719A" strokeWidth="2.5" />
    </svg>
  );
}

interface AvatarProps {
  fullName: string;
  username?: string;
  avatarUrl?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'h-7 w-7 text-[11px]',
  sm: 'h-9 w-9 text-xs',
  md: 'h-11 w-11 text-sm',
  lg: 'h-16 w-16 text-lg',
  xl: 'h-24 w-24 text-2xl sm:h-28 sm:w-28 sm:text-3xl',
};

export function Avatar({ fullName, username = '', avatarUrl, size = 'md', className = '' }: AvatarProps) {
  const [failed, setFailed] = useState(false);
  const safeSrc = isSafeImageSrc(avatarUrl) && !failed ? avatarUrl! : null;
  const tone = getAvatarTone(username || fullName);

  if (safeSrc) {
    return (
      <img
        src={safeSrc}
        alt={`${fullName}'s profile picture`}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${SIZE_CLASSES[size]} shrink-0 rounded-full object-cover ring-1 ring-black/5 dark:ring-white/10 ${className}`}
      />
    );
  }

  return (
    <div
      aria-label={`${fullName}'s initials avatar`}
      className={`${SIZE_CLASSES[size]} ${tone} flex shrink-0 items-center justify-center rounded-full font-display font-semibold tracking-tight select-none ${className}`}
    >
      {getInitials(fullName)}
    </div>
  );
}

interface ResilientImageProps {
  src: string;
  alt: string;
  className?: string;
  onClick?: () => void;
}

export function ResilientImage({ src, alt, className = '', onClick }: ResilientImageProps) {
  const [failed, setFailed] = useState(false);

  if (!isSafeImageSrc(src) || failed) {
    return (
      <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 rounded-xl bg-[#F0EFF8] text-[#6E6E86] dark:bg-[#232236] dark:text-[#A0A0BA]">
        <ImageOff className="h-6 w-6 opacity-70" />
        <span className="text-xs font-medium">{alt || 'Image unavailable'}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      onClick={onClick}
      className={className}
    />
  );
}
