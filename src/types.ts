export interface UserSummary {
  id: number;
  fullName: string;
  username: string;
  bio?: string;
  avatarUrl: string | null;
  followerCount?: number;
  isFollowing?: boolean;
}

export interface UserProfile extends UserSummary {
  email?: string;
  bio: string;
  location: string;
  website: string;
  createdAt: string;
  isSelf?: boolean;
  postCount: number;
  followerCount: number;
  followingCount: number;
  isFollowing: boolean;
}

export interface CommentItem {
  id: number;
  postId: number;
  content: string;
  createdAt: string;
  updatedAt: string;
  isOwner: boolean;
  author: UserSummary;
}

export interface PostItem {
  id: number;
  content: string;
  imageUrl: string | null;
  createdAt: string;
  updatedAt: string;
  likeCount: number;
  commentCount: number;
  likedByMe: boolean;
  isOwner: boolean;
  author: UserSummary & { isFollowing: boolean };
  latestComments: CommentItem[];
  comments?: CommentItem[];
}

export interface PlatformStats {
  members: number;
  posts: number;
  comments: number;
  likes: number;
}

export type AppRoute =
  | { page: 'landing' }
  | { page: 'login' }
  | { page: 'register' }
  | { page: 'feed'; tab: 'following' | 'explore' }
  | { page: 'explore' }
  | { page: 'create' }
  | { page: 'profile'; username: string }
  | { page: 'post'; id: number };
