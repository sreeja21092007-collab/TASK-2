import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { Request, Response } from 'express';
import {
  attachOptionalUser,
  clearSessionCookie,
  createSession,
  hashPassword,
  requireAuth,
  revokeSession,
  setSessionCookie,
  validatePasswordStrength,
  verifyPassword,
} from './server/auth.ts';
import type { AuthedRequest } from './server/auth.ts';
import { db } from './server/db.ts';
import { removeUploadedFileIfOwned, resolveSafeUploadPath, saveBase64Image } from './server/uploads.ts';

const app = express();
const PORT = Number(process.env.PORT || 3000);
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use(express.json({ limit: '8mb' }));
app.use('/api', attachOptionalUser);

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 160;
}

function isValidUsername(username: string): boolean {
  return /^[a-zA-Z0-9_]{3,24}$/.test(username);
}

function sanitizeWebsiteUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return '';
  }
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

interface RawCommentRow {
  id: number;
  post_id: number;
  user_id: number;
  content: string;
  created_at: string;
  updated_at: string;
  full_name: string;
  username: string;
  avatar_url: string | null;
}

function formatComment(row: RawCommentRow, viewerId?: number) {
  return {
    id: row.id,
    postId: row.post_id,
    content: row.content,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    isOwner: viewerId === row.user_id,
    author: {
      id: row.user_id,
      fullName: row.full_name,
      username: row.username,
      avatarUrl: row.avatar_url,
    },
  };
}

interface RawPostRow {
  id: number;
  user_id: number;
  content: string;
  image_url: string | null;
  created_at: string;
  updated_at: string;
  full_name: string;
  username: string;
  avatar_url: string | null;
  like_count: number;
  comment_count: number;
  liked_by_me: number;
  following_author: number;
}

function hydratePosts(rows: RawPostRow[], viewerId?: number, previewLimit = 2) {
  if (rows.length === 0) {
    return [];
  }
  const stmtComments = db.prepare(`
    SELECT c.id, c.post_id, c.user_id, c.content, c.created_at, c.updated_at,
           u.full_name, u.username, u.avatar_url
    FROM comments c
    JOIN users u ON u.id = c.user_id
    WHERE c.post_id = ?
    ORDER BY c.created_at DESC
    LIMIT ?
  `);

  return rows.map((row) => {
    const latestDesc = stmtComments.all(row.id, previewLimit) as unknown as RawCommentRow[];
    const comments = latestDesc.reverse().map((c) => formatComment(c, viewerId));
    return {
      id: row.id,
      content: row.content,
      imageUrl: row.image_url,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      likeCount: Number(row.like_count),
      commentCount: Number(row.comment_count),
      likedByMe: Boolean(row.liked_by_me),
      isOwner: viewerId === row.user_id,
      author: {
        id: row.user_id,
        fullName: row.full_name,
        username: row.username,
        avatarUrl: row.avatar_url,
        isFollowing: Boolean(row.following_author),
      },
      latestComments: comments,
    };
  });
}

const POST_SELECT_BASE = `
  SELECT p.id, p.user_id, p.content, p.image_url, p.created_at, p.updated_at,
         u.full_name, u.username, u.avatar_url,
         (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id) AS like_count,
         (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) AS comment_count,
         CASE WHEN ? > 0 AND EXISTS (SELECT 1 FROM likes l2 WHERE l2.post_id = p.id AND l2.user_id = ?) THEN 1 ELSE 0 END AS liked_by_me,
         CASE WHEN ? > 0 AND EXISTS (SELECT 1 FROM follows f WHERE f.follower_id = ? AND f.following_id = p.user_id) THEN 1 ELSE 0 END AS following_author
  FROM posts p
  JOIN users u ON u.id = p.user_id
`;

function getUserProfileStats(userId: number, viewerId?: number) {
  const counts = db
    .prepare(
      `SELECT
        (SELECT COUNT(*) FROM posts WHERE user_id = ?) AS post_count,
        (SELECT COUNT(*) FROM follows WHERE following_id = ?) AS follower_count,
        (SELECT COUNT(*) FROM follows WHERE follower_id = ?) AS following_count`,
    )
    .get(userId, userId, userId) as {
    post_count: number;
    follower_count: number;
    following_count: number;
  };

  let isFollowing = false;
  if (viewerId && viewerId !== userId) {
    const rel = db
      .prepare('SELECT 1 AS ok FROM follows WHERE follower_id = ? AND following_id = ?')
      .get(viewerId, userId) as { ok: number } | undefined;
    isFollowing = Boolean(rel?.ok);
  }

  return {
    postCount: Number(counts.post_count),
    followerCount: Number(counts.follower_count),
    followingCount: Number(counts.following_count),
    isFollowing,
  };
}

// Serve uploaded images safely with path confinement
app.get('/uploads/:filename', (req: Request, res: Response) => {
  const safePath = resolveSafeUploadPath(req.params.filename);
  if (!safePath) {
    res.status(404).end();
    return;
  }
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.sendFile(safePath);
});

// Health
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

// Public platform stats for landing page
app.get('/api/stats', (_req: Request, res: Response) => {
  const stats = db
    .prepare(
      `SELECT
        (SELECT COUNT(*) FROM users) AS members,
        (SELECT COUNT(*) FROM posts) AS posts,
        (SELECT COUNT(*) FROM comments) AS comments,
        (SELECT COUNT(*) FROM likes) AS likes`,
    )
    .get() as { members: number; posts: number; comments: number; likes: number };
  res.json({
    members: Number(stats.members),
    posts: Number(stats.posts),
    comments: Number(stats.comments),
    likes: Number(stats.likes),
  });
});

// Auth endpoints
app.get('/api/auth/me', (req: AuthedRequest, res: Response) => {
  if (!req.user) {
    res.json({ user: null });
    return;
  }
  const stats = getUserProfileStats(req.user.id, req.user.id);
  res.json({
    user: {
      ...req.user,
      ...stats,
    },
  });
});

app.post('/api/auth/register', (req: AuthedRequest, res: Response) => {
  const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
  const username = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';
  const avatarDataUrl = typeof req.body?.avatarDataUrl === 'string' ? req.body.avatarDataUrl : '';

  const errors: Record<string, string> = {};

  if (fullName.length < 2 || fullName.length > 80) {
    errors.fullName = 'Full name must be between 2 and 80 characters.';
  }
  if (!isValidUsername(username)) {
    errors.username = 'Username must be 3–24 characters using letters, numbers, or underscores.';
  }
  if (!isValidEmail(email)) {
    errors.email = 'Please enter a valid email address.';
  }
  const passwordErr = validatePasswordStrength(password);
  if (passwordErr) {
    errors.password = passwordErr;
  }
  if (password !== confirmPassword) {
    errors.confirmPassword = 'Passwords do not match.';
  }

  if (Object.keys(errors).length > 0) {
    res.status(400).json({ error: Object.values(errors)[0], fieldErrors: errors });
    return;
  }

  const existingUsername = db.prepare('SELECT 1 AS ok FROM users WHERE username = ?').get(username);
  if (existingUsername) {
    res.status(409).json({
      error: 'That username is already taken.',
      fieldErrors: { username: 'That username is already taken.' },
    });
    return;
  }

  const existingEmail = db.prepare('SELECT 1 AS ok FROM users WHERE email = ?').get(email);
  if (existingEmail) {
    res.status(409).json({
      error: 'An account with this email already exists.',
      fieldErrors: { email: 'An account with this email already exists.' },
    });
    return;
  }

  let avatarUrl: string | null = null;
  if (avatarDataUrl) {
    const saved = saveBase64Image(avatarDataUrl);
    if ('error' in saved) {
      res.status(400).json({ error: saved.error, fieldErrors: { avatar: saved.error } });
      return;
    }
    avatarUrl = saved.url;
  }

  const passwordHash = hashPassword(password);
  const createdAt = new Date().toISOString();

  const result = db
    .prepare(
      `INSERT INTO users (full_name, username, email, password_hash, bio, avatar_url, location, website, created_at)
       VALUES (?, ?, ?, ?, '', ?, '', '', ?)`,
    )
    .run(fullName, username, email, passwordHash, avatarUrl, createdAt);

  const userId = Number(result.lastInsertRowid);
  const { token, maxAgeMs } = createSession(userId, true);
  setSessionCookie(req, res, token, maxAgeMs, true);

  res.status(201).json({
    token,
    user: {
      id: userId,
      fullName,
      username,
      email,
      bio: '',
      avatarUrl,
      location: '',
      website: '',
      createdAt,
      postCount: 0,
      followerCount: 0,
      followingCount: 0,
    },
  });
});

app.post('/api/auth/login', (req: AuthedRequest, res: Response) => {
  const identifier = typeof req.body?.identifier === 'string' ? req.body.identifier.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const remember = Boolean(req.body?.remember);

  if (!identifier || !password) {
    res.status(400).json({ error: 'Please enter both your username or email and password.' });
    return;
  }

  const row = db
    .prepare(
      `SELECT id, full_name, username, email, password_hash, bio, avatar_url, location, website, created_at
       FROM users
       WHERE username = ? OR email = ?`,
    )
    .get(identifier, identifier) as
    | {
        id: number;
        full_name: string;
        username: string;
        email: string;
        password_hash: string;
        bio: string;
        avatar_url: string | null;
        location: string;
        website: string;
        created_at: string;
      }
    | undefined;

  if (!row || !verifyPassword(password, row.password_hash)) {
    res.status(401).json({ error: 'Invalid username/email or password.' });
    return;
  }

  const { token, maxAgeMs } = createSession(row.id, remember);
  setSessionCookie(req, res, token, maxAgeMs, remember);

  const stats = getUserProfileStats(row.id, row.id);
  res.json({
    token,
    user: {
      id: row.id,
      fullName: row.full_name,
      username: row.username,
      email: row.email,
      bio: row.bio,
      avatarUrl: row.avatar_url,
      location: row.location,
      website: row.website,
      createdAt: row.created_at,
      ...stats,
    },
  });
});

app.post('/api/auth/logout', (req: AuthedRequest, res: Response) => {
  if (req.sessionTokenHash) {
    revokeSession(req.sessionTokenHash);
  }
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

// Feed & Posts
app.get('/api/feed', (req: AuthedRequest, res: Response) => {
  const viewerId = req.user?.id ?? 0;
  const tab = req.query.tab === 'following' ? 'following' : 'explore';
  const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';

  if (tab === 'following' && !req.user) {
    res.status(401).json({ error: 'Sign in to view posts from people you follow.' });
    return;
  }

  let sql = `${POST_SELECT_BASE}`;
  const params: (string | number)[] = [viewerId, viewerId, viewerId, viewerId];
  const conditions: string[] = [];

  if (tab === 'following') {
    conditions.push(
      '(p.user_id = ? OR EXISTS (SELECT 1 FROM follows f2 WHERE f2.follower_id = ? AND f2.following_id = p.user_id))',
    );
    params.push(viewerId, viewerId);
  }

  if (query) {
    conditions.push('(p.content LIKE ? OR u.username LIKE ? OR u.full_name LIKE ?)');
    const likeTerm = `%${query}%`;
    params.push(likeTerm, likeTerm, likeTerm);
  }

  if (conditions.length > 0) {
    sql += ` WHERE ${conditions.join(' AND ')}`;
  }

  sql += ' ORDER BY p.created_at DESC LIMIT 60';
  const rows = db.prepare(sql).all(...params) as unknown as RawPostRow[];
  res.json({ posts: hydratePosts(rows, req.user?.id, 2) });
});

app.get('/api/posts/:id', (req: AuthedRequest, res: Response) => {
  const postId = Number(req.params.id);
  if (!Number.isInteger(postId) || postId <= 0) {
    res.status(400).json({ error: 'Invalid post id.' });
    return;
  }

  const viewerId = req.user?.id ?? 0;
  const row = db
    .prepare(`${POST_SELECT_BASE} WHERE p.id = ?`)
    .get(viewerId, viewerId, viewerId, viewerId, postId) as unknown as RawPostRow | undefined;

  if (!row) {
    res.status(404).json({ error: 'Post not found.' });
    return;
  }

  const commentRows = db
    .prepare(
      `SELECT c.id, c.post_id, c.user_id, c.content, c.created_at, c.updated_at,
              u.full_name, u.username, u.avatar_url
       FROM comments c
       JOIN users u ON u.id = c.user_id
       WHERE c.post_id = ?
       ORDER BY c.created_at ASC`,
    )
    .all(postId) as unknown as RawCommentRow[];

  const [post] = hydratePosts([row], req.user?.id, 0);
  res.json({
    post: {
      ...post,
      comments: commentRows.map((c) => formatComment(c, req.user?.id)),
    },
  });
});

app.post('/api/posts', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.user!.id;
  const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
  const imageDataUrl = typeof req.body?.imageDataUrl === 'string' ? req.body.imageDataUrl : '';

  if (!content && !imageDataUrl) {
    res.status(400).json({ error: 'Please write something or attach an image to publish.' });
    return;
  }
  if (content.length > 2000) {
    res.status(400).json({ error: 'Post text must be under 2,000 characters.' });
    return;
  }

  let imageUrl: string | null = null;
  if (imageDataUrl) {
    const saved = saveBase64Image(imageDataUrl);
    if ('error' in saved) {
      res.status(400).json({ error: saved.error });
      return;
    }
    imageUrl = saved.url;
  }

  const now = new Date().toISOString();
  const result = db
    .prepare('INSERT INTO posts (user_id, content, image_url, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
    .run(userId, content, imageUrl, now, now);

  const postId = Number(result.lastInsertRowid);
  const row = db
    .prepare(`${POST_SELECT_BASE} WHERE p.id = ?`)
    .get(userId, userId, userId, userId, postId) as unknown as RawPostRow;

  const [post] = hydratePosts([row], userId, 2);
  res.status(201).json({ post });
});

app.patch('/api/posts/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const postId = Number(req.params.id);
  if (!Number.isInteger(postId) || postId <= 0) {
    res.status(400).json({ error: 'Invalid post id.' });
    return;
  }

  const existing = db
    .prepare('SELECT id, user_id, image_url FROM posts WHERE id = ?')
    .get(postId) as { id: number; user_id: number; image_url: string | null } | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Post not found.' });
    return;
  }
  if (existing.user_id !== req.user!.id) {
    res.status(403).json({ error: 'You can only edit your own posts.' });
    return;
  }

  const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
  const removeImage = Boolean(req.body?.removeImage);
  if (!content && (removeImage || !existing.image_url)) {
    res.status(400).json({ error: 'Post cannot be empty.' });
    return;
  }
  if (content.length > 2000) {
    res.status(400).json({ error: 'Post text must be under 2,000 characters.' });
    return;
  }

  let nextImageUrl = existing.image_url;
  if (removeImage) {
    removeUploadedFileIfOwned(existing.image_url);
    nextImageUrl = null;
  }

  const now = new Date().toISOString();
  db.prepare('UPDATE posts SET content = ?, image_url = ?, updated_at = ? WHERE id = ?').run(
    content,
    nextImageUrl,
    now,
    postId,
  );

  const row = db
    .prepare(`${POST_SELECT_BASE} WHERE p.id = ?`)
    .get(req.user!.id, req.user!.id, req.user!.id, req.user!.id, postId) as unknown as RawPostRow;
  const [post] = hydratePosts([row], req.user!.id, 2);
  res.json({ post });
});

app.delete('/api/posts/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const postId = Number(req.params.id);
  if (!Number.isInteger(postId) || postId <= 0) {
    res.status(400).json({ error: 'Invalid post id.' });
    return;
  }

  const existing = db
    .prepare('SELECT id, user_id, image_url FROM posts WHERE id = ?')
    .get(postId) as { id: number; user_id: number; image_url: string | null } | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Post not found.' });
    return;
  }
  if (existing.user_id !== req.user!.id) {
    res.status(403).json({ error: 'You can only delete your own posts.' });
    return;
  }

  removeUploadedFileIfOwned(existing.image_url);
  db.prepare('DELETE FROM posts WHERE id = ?').run(postId);
  res.json({ ok: true });
});

// Likes
app.post('/api/posts/:id/like', requireAuth, (req: AuthedRequest, res: Response) => {
  const postId = Number(req.params.id);
  if (!Number.isInteger(postId) || postId <= 0) {
    res.status(400).json({ error: 'Invalid post id.' });
    return;
  }

  const postExists = db.prepare('SELECT 1 AS ok FROM posts WHERE id = ?').get(postId);
  if (!postExists) {
    res.status(404).json({ error: 'Post not found.' });
    return;
  }

  const userId = req.user!.id;
  const existingLike = db
    .prepare('SELECT id FROM likes WHERE user_id = ? AND post_id = ?')
    .get(userId, postId) as { id: number } | undefined;

  let liked = false;
  if (existingLike) {
    db.prepare('DELETE FROM likes WHERE user_id = ? AND post_id = ?').run(userId, postId);
    liked = false;
  } else {
    db.prepare('INSERT OR IGNORE INTO likes (user_id, post_id, created_at) VALUES (?, ?, ?)').run(
      userId,
      postId,
      new Date().toISOString(),
    );
    liked = true;
  }

  const countRow = db
    .prepare('SELECT COUNT(*) AS cnt FROM likes WHERE post_id = ?')
    .get(postId) as { cnt: number };

  res.json({ liked, likeCount: Number(countRow.cnt) });
});

// Comments
app.get('/api/posts/:id/comments', (req: AuthedRequest, res: Response) => {
  const postId = Number(req.params.id);
  if (!Number.isInteger(postId) || postId <= 0) {
    res.status(400).json({ error: 'Invalid post id.' });
    return;
  }

  const rows = db
    .prepare(
      `SELECT c.id, c.post_id, c.user_id, c.content, c.created_at, c.updated_at,
              u.full_name, u.username, u.avatar_url
       FROM comments c
       JOIN users u ON u.id = c.user_id
       WHERE c.post_id = ?
       ORDER BY c.created_at ASC`,
    )
    .all(postId) as unknown as RawCommentRow[];

  res.json({ comments: rows.map((r) => formatComment(r, req.user?.id)) });
});

app.post('/api/posts/:id/comments', requireAuth, (req: AuthedRequest, res: Response) => {
  const postId = Number(req.params.id);
  if (!Number.isInteger(postId) || postId <= 0) {
    res.status(400).json({ error: 'Invalid post id.' });
    return;
  }

  const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
  if (!content) {
    res.status(400).json({ error: 'Comment cannot be empty.' });
    return;
  }
  if (content.length > 1000) {
    res.status(400).json({ error: 'Comment must be under 1,000 characters.' });
    return;
  }

  const postExists = db.prepare('SELECT 1 AS ok FROM posts WHERE id = ?').get(postId);
  if (!postExists) {
    res.status(404).json({ error: 'Post not found.' });
    return;
  }

  const now = new Date().toISOString();
  const result = db
    .prepare('INSERT INTO comments (user_id, post_id, content, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
    .run(req.user!.id, postId, content, now, now);

  const commentId = Number(result.lastInsertRowid);
  const row = db
    .prepare(
      `SELECT c.id, c.post_id, c.user_id, c.content, c.created_at, c.updated_at,
              u.full_name, u.username, u.avatar_url
       FROM comments c
       JOIN users u ON u.id = c.user_id
       WHERE c.id = ?`,
    )
    .get(commentId) as unknown as RawCommentRow;

  const countRow = db
    .prepare('SELECT COUNT(*) AS cnt FROM comments WHERE post_id = ?')
    .get(postId) as { cnt: number };

  res.status(201).json({
    comment: formatComment(row, req.user!.id),
    commentCount: Number(countRow.cnt),
  });
});

app.patch('/api/comments/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const commentId = Number(req.params.id);
  if (!Number.isInteger(commentId) || commentId <= 0) {
    res.status(400).json({ error: 'Invalid comment id.' });
    return;
  }

  const existing = db
    .prepare('SELECT id, user_id, post_id FROM comments WHERE id = ?')
    .get(commentId) as { id: number; user_id: number; post_id: number } | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Comment not found.' });
    return;
  }
  if (existing.user_id !== req.user!.id) {
    res.status(403).json({ error: 'You can only edit your own comments.' });
    return;
  }

  const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
  if (!content) {
    res.status(400).json({ error: 'Comment cannot be empty.' });
    return;
  }
  if (content.length > 1000) {
    res.status(400).json({ error: 'Comment must be under 1,000 characters.' });
    return;
  }

  db.prepare('UPDATE comments SET content = ?, updated_at = ? WHERE id = ?').run(
    content,
    new Date().toISOString(),
    commentId,
  );

  const row = db
    .prepare(
      `SELECT c.id, c.post_id, c.user_id, c.content, c.created_at, c.updated_at,
              u.full_name, u.username, u.avatar_url
       FROM comments c
       JOIN users u ON u.id = c.user_id
       WHERE c.id = ?`,
    )
    .get(commentId) as unknown as RawCommentRow;

  res.json({ comment: formatComment(row, req.user!.id) });
});

app.delete('/api/comments/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const commentId = Number(req.params.id);
  if (!Number.isInteger(commentId) || commentId <= 0) {
    res.status(400).json({ error: 'Invalid comment id.' });
    return;
  }

  const existing = db
    .prepare('SELECT id, user_id, post_id FROM comments WHERE id = ?')
    .get(commentId) as { id: number; user_id: number; post_id: number } | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Comment not found.' });
    return;
  }
  if (existing.user_id !== req.user!.id) {
    res.status(403).json({ error: 'You can only delete your own comments.' });
    return;
  }

  db.prepare('DELETE FROM comments WHERE id = ?').run(commentId);
  const countRow = db
    .prepare('SELECT COUNT(*) AS cnt FROM comments WHERE post_id = ?')
    .get(existing.post_id) as { cnt: number };
  res.json({ ok: true, commentCount: Number(countRow.cnt) });
});

// Users & Profiles
app.get('/api/users/suggestions', (req: AuthedRequest, res: Response) => {
  const viewerId = req.user?.id ?? 0;
  const rows = db
    .prepare(
      `SELECT u.id, u.full_name, u.username, u.bio, u.avatar_url,
              (SELECT COUNT(*) FROM follows f WHERE f.following_id = u.id) AS follower_count,
              CASE WHEN ? > 0 AND EXISTS (SELECT 1 FROM follows f2 WHERE f2.follower_id = ? AND f2.following_id = u.id) THEN 1 ELSE 0 END AS is_following
       FROM users u
       WHERE u.id != ?
       ORDER BY is_following ASC, follower_count DESC, u.created_at DESC
       LIMIT 6`,
    )
    .all(viewerId, viewerId, viewerId) as unknown as Array<{
    id: number;
    full_name: string;
    username: string;
    bio: string;
    avatar_url: string | null;
    follower_count: number;
    is_following: number;
  }>;

  res.json({
    users: rows.map((u) => ({
      id: u.id,
      fullName: u.full_name,
      username: u.username,
      bio: u.bio,
      avatarUrl: u.avatar_url,
      followerCount: Number(u.follower_count),
      isFollowing: Boolean(u.is_following),
    })),
  });
});

app.get('/api/users/search', (req: AuthedRequest, res: Response) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const viewerId = req.user?.id ?? 0;
  const like = `%${q}%`;
  const rows = db
    .prepare(
      `SELECT u.id, u.full_name, u.username, u.bio, u.avatar_url,
              (SELECT COUNT(*) FROM follows f WHERE f.following_id = u.id) AS follower_count,
              CASE WHEN ? > 0 AND EXISTS (SELECT 1 FROM follows f2 WHERE f2.follower_id = ? AND f2.following_id = u.id) THEN 1 ELSE 0 END AS is_following
       FROM users u
       WHERE (? = '' OR u.username LIKE ? OR u.full_name LIKE ? OR u.bio LIKE ?)
       ORDER BY follower_count DESC, u.full_name ASC
       LIMIT 24`,
    )
    .all(viewerId, viewerId, q, like, like, like) as unknown as Array<{
    id: number;
    full_name: string;
    username: string;
    bio: string;
    avatar_url: string | null;
    follower_count: number;
    is_following: number;
  }>;

  res.json({
    users: rows.map((u) => ({
      id: u.id,
      fullName: u.full_name,
      username: u.username,
      bio: u.bio,
      avatarUrl: u.avatar_url,
      followerCount: Number(u.follower_count),
      isFollowing: Boolean(u.is_following),
    })),
  });
});

app.get('/api/users/:username', (req: AuthedRequest, res: Response) => {
  const username = req.params.username.trim().toLowerCase();
  const userRow = db
    .prepare(
      `SELECT id, full_name, username, bio, avatar_url, location, website, created_at
       FROM users
       WHERE username = ?`,
    )
    .get(username) as
    | {
        id: number;
        full_name: string;
        username: string;
        bio: string;
        avatar_url: string | null;
        location: string;
        website: string;
        created_at: string;
      }
    | undefined;

  if (!userRow) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  const viewerId = req.user?.id ?? 0;
  const stats = getUserProfileStats(userRow.id, req.user?.id);
  const postRows = db
    .prepare(`${POST_SELECT_BASE} WHERE p.user_id = ? ORDER BY p.created_at DESC`)
    .all(viewerId, viewerId, viewerId, viewerId, userRow.id) as unknown as RawPostRow[];

  res.json({
    profile: {
      id: userRow.id,
      fullName: userRow.full_name,
      username: userRow.username,
      bio: userRow.bio,
      avatarUrl: userRow.avatar_url,
      location: userRow.location,
      website: userRow.website,
      createdAt: userRow.created_at,
      isSelf: req.user?.id === userRow.id,
      ...stats,
    },
    posts: hydratePosts(postRows, req.user?.id, 2),
  });
});

app.patch('/api/profile', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.user!.id;
  const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : req.user!.fullName;
  const bio = typeof req.body?.bio === 'string' ? req.body.bio.trim() : req.user!.bio;
  const location = typeof req.body?.location === 'string' ? req.body.location.trim() : req.user!.location;
  const websiteRaw = typeof req.body?.website === 'string' ? req.body.website : req.user!.website;
  const avatarDataUrl = typeof req.body?.avatarDataUrl === 'string' ? req.body.avatarDataUrl : '';
  const removeAvatar = Boolean(req.body?.removeAvatar);

  if (fullName.length < 2 || fullName.length > 80) {
    res.status(400).json({ error: 'Full name must be between 2 and 80 characters.' });
    return;
  }
  if (bio.length > 280) {
    res.status(400).json({ error: 'Bio must be 280 characters or fewer.' });
    return;
  }
  if (location.length > 80) {
    res.status(400).json({ error: 'Location must be 80 characters or fewer.' });
    return;
  }
  const website = sanitizeWebsiteUrl(websiteRaw);
  if (website === null) {
    res.status(400).json({ error: 'Website must be a valid http(s) URL.' });
    return;
  }

  let nextAvatarUrl = req.user!.avatarUrl;
  if (removeAvatar) {
    removeUploadedFileIfOwned(req.user!.avatarUrl);
    nextAvatarUrl = null;
  } else if (avatarDataUrl) {
    const saved = saveBase64Image(avatarDataUrl);
    if ('error' in saved) {
      res.status(400).json({ error: saved.error });
      return;
    }
    removeUploadedFileIfOwned(req.user!.avatarUrl);
    nextAvatarUrl = saved.url;
  }

  db.prepare(
    'UPDATE users SET full_name = ?, bio = ?, location = ?, website = ?, avatar_url = ? WHERE id = ?',
  ).run(fullName, bio, location, website, nextAvatarUrl, userId);

  const stats = getUserProfileStats(userId, userId);
  res.json({
    user: {
      ...req.user!,
      fullName,
      bio,
      location,
      website,
      avatarUrl: nextAvatarUrl,
      ...stats,
    },
  });
});

app.post('/api/users/:username/follow', requireAuth, (req: AuthedRequest, res: Response) => {
  const username = req.params.username.trim().toLowerCase();
  const target = db
    .prepare('SELECT id FROM users WHERE username = ?')
    .get(username) as { id: number } | undefined;

  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  if (target.id === req.user!.id) {
    res.status(400).json({ error: 'You cannot follow yourself.' });
    return;
  }

  const existing = db
    .prepare('SELECT id FROM follows WHERE follower_id = ? AND following_id = ?')
    .get(req.user!.id, target.id) as { id: number } | undefined;

  let isFollowing = false;
  if (existing) {
    db.prepare('DELETE FROM follows WHERE follower_id = ? AND following_id = ?').run(req.user!.id, target.id);
    isFollowing = false;
  } else {
    db.prepare('INSERT OR IGNORE INTO follows (follower_id, following_id, created_at) VALUES (?, ?, ?)').run(
      req.user!.id,
      target.id,
      new Date().toISOString(),
    );
    isFollowing = true;
  }

  const followerCount = Number(
    (db.prepare('SELECT COUNT(*) AS cnt FROM follows WHERE following_id = ?').get(target.id) as { cnt: number }).cnt,
  );
  res.json({ isFollowing, followerCount });
});

app.get('/api/users/:username/followers', (req: AuthedRequest, res: Response) => {
  const username = req.params.username.trim().toLowerCase();
  const target = db.prepare('SELECT id FROM users WHERE username = ?').get(username) as { id: number } | undefined;
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  const viewerId = req.user?.id ?? 0;
  const rows = db
    .prepare(
      `SELECT u.id, u.full_name, u.username, u.bio, u.avatar_url,
              CASE WHEN ? > 0 AND EXISTS (SELECT 1 FROM follows f2 WHERE f2.follower_id = ? AND f2.following_id = u.id) THEN 1 ELSE 0 END AS is_following
       FROM follows f
       JOIN users u ON u.id = f.follower_id
       WHERE f.following_id = ?
       ORDER BY f.created_at DESC`,
    )
    .all(viewerId, viewerId, target.id) as unknown as Array<{
    id: number;
    full_name: string;
    username: string;
    bio: string;
    avatar_url: string | null;
    is_following: number;
  }>;

  res.json({
    users: rows.map((u) => ({
      id: u.id,
      fullName: u.full_name,
      username: u.username,
      bio: u.bio,
      avatarUrl: u.avatar_url,
      isFollowing: Boolean(u.is_following),
    })),
  });
});

app.get('/api/users/:username/following', (req: AuthedRequest, res: Response) => {
  const username = req.params.username.trim().toLowerCase();
  const target = db.prepare('SELECT id FROM users WHERE username = ?').get(username) as { id: number } | undefined;
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  const viewerId = req.user?.id ?? 0;
  const rows = db
    .prepare(
      `SELECT u.id, u.full_name, u.username, u.bio, u.avatar_url,
              CASE WHEN ? > 0 AND EXISTS (SELECT 1 FROM follows f2 WHERE f2.follower_id = ? AND f2.following_id = u.id) THEN 1 ELSE 0 END AS is_following
       FROM follows f
       JOIN users u ON u.id = f.following_id
       WHERE f.follower_id = ?
       ORDER BY f.created_at DESC`,
    )
    .all(viewerId, viewerId, target.id) as unknown as Array<{
    id: number;
    full_name: string;
    username: string;
    bio: string;
    avatar_url: string | null;
    is_following: number;
  }>;

  res.json({
    users: rows.map((u) => ({
      id: u.id,
      fullName: u.full_name,
      username: u.username,
      bio: u.bio,
      avatarUrl: u.avatar_url,
      isFollowing: Boolean(u.is_following),
    })),
  });
});

// Unknown API routes return JSON 404
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'Endpoint not found.' });
});

async function startServer() {
  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(503).send('Application build not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Connectly server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
