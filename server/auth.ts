import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { cleanExpiredSessions, db } from './db.ts';

export const SESSION_COOKIE_NAME = 'connectly_session';

export interface PublicUser {
  id: number;
  fullName: string;
  username: string;
  email?: string;
  bio: string;
  avatarUrl: string | null;
  location: string;
  website: string;
  createdAt: string;
}

export interface AuthedRequest extends Request {
  user?: {
    id: number;
    fullName: string;
    username: string;
    email: string;
    bio: string;
    avatarUrl: string | null;
    location: string;
    website: string;
    createdAt: string;
  };
  sessionTokenHash?: string;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.includes(':')) {
    return false;
  }
  const parts = storedHash.split(':');
  if (parts.length !== 2) {
    return false;
  }
  const [salt, keyHex] = parts;
  if (!salt || !keyHex || keyHex.length !== 128) {
    return false;
  }
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(derived, storedBuf);
}

export function validatePasswordStrength(password: string): string | null {
  if (typeof password !== 'string' || password.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (password.length > 128) {
    return 'Password must be fewer than 128 characters.';
  }
  if (!/[A-Z]/.test(password)) {
    return 'Password must include at least one uppercase letter.';
  }
  if (!/[a-z]/.test(password)) {
    return 'Password must include at least one lowercase letter.';
  }
  if (!/[0-9]/.test(password)) {
    return 'Password must include at least one number.';
  }
  return null;
}

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function createSession(userId: number, remember: boolean): { token: string; expiresAt: string; maxAgeMs: number } {
  cleanExpiredSessions();
  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashSessionToken(token);
  const maxAgeMs = remember ? 30 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
  const now = new Date();
  const expiresAt = new Date(now.getTime() + maxAgeMs).toISOString();

  db.prepare(
    'INSERT INTO sessions (token_hash, user_id, remember, expires_at, created_at) VALUES (?, ?, ?, ?, ?)',
  ).run(tokenHash, userId, remember ? 1 : 0, expiresAt, now.toISOString());

  return { token, expiresAt, maxAgeMs };
}

export function revokeSession(tokenHash: string): void {
  db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
}

function isSecureRequest(req: Request): boolean {
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string' && proto.split(',')[0].trim() === 'https') {
    return true;
  }
  return req.secure;
}

export function setSessionCookie(req: Request, res: Response, token: string, maxAgeMs: number, remember: boolean): void {
  const secure = isSecureRequest(req);
  const segments = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    secure ? 'SameSite=None' : 'SameSite=Strict',
  ];
  if (secure) {
    segments.push('Secure', 'Partitioned');
  }
  if (remember) {
    segments.push(`Max-Age=${Math.floor(maxAgeMs / 1000)}`);
  }
  res.append('Set-Cookie', segments.join('; '));
}

export function clearSessionCookie(req: Request, res: Response): void {
  const secure = isSecureRequest(req);
  const segments = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
    secure ? 'SameSite=None' : 'SameSite=Strict',
  ];
  if (secure) {
    segments.push('Secure', 'Partitioned');
  }
  res.append('Set-Cookie', segments.join('; '));
}

function parseCookieHeader(header: string | undefined, name: string): string | null {
  if (!header) {
    return null;
  }
  const parts = header.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      const value = part.slice(idx + 1).trim();
      try {
        return decodeURIComponent(value);
      } catch {
        return null;
      }
    }
  }
  return null;
}

function extractRawToken(req: Request): { token: string | null; fromCookie: boolean } {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer.length >= 20) {
      return { token: bearer, fromCookie: false };
    }
  }
  const cookieToken = parseCookieHeader(req.headers.cookie, SESSION_COOKIE_NAME);
  if (cookieToken && cookieToken.length >= 20) {
    return { token: cookieToken, fromCookie: true };
  }
  return { token: null, fromCookie: false };
}

function verifyCsrfIfCookieMutating(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return true;
  }
  if (req.headers['x-requested-with'] === 'Connectly') {
    return true;
  }
  const origin = req.headers.origin;
  const forwardedHost = req.headers['x-forwarded-host'];
  const host = typeof forwardedHost === 'string' ? forwardedHost.split(',')[0].trim() : req.headers.host;
  if (typeof origin === 'string' && typeof host === 'string') {
    try {
      const parsed = new URL(origin);
      return parsed.host === host;
    } catch {
      return false;
    }
  }
  return false;
}

export function attachOptionalUser(req: AuthedRequest, res: Response, next: NextFunction): void {
  const { token, fromCookie } = extractRawToken(req);
  if (!token) {
    next();
    return;
  }

  if (fromCookie && !verifyCsrfIfCookieMutating(req)) {
    res.status(403).json({ error: 'Invalid request origin.' });
    return;
  }

  const tokenHash = hashSessionToken(token);
  const row = db
    .prepare(
      `SELECT u.id, u.full_name, u.username, u.email, u.bio, u.avatar_url, u.location, u.website, u.created_at, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`,
    )
    .get(tokenHash) as
    | {
        id: number;
        full_name: string;
        username: string;
        email: string;
        bio: string;
        avatar_url: string | null;
        location: string;
        website: string;
        created_at: string;
        expires_at: string;
      }
    | undefined;

  if (!row) {
    next();
    return;
  }

  if (row.expires_at <= new Date().toISOString()) {
    revokeSession(tokenHash);
    next();
    return;
  }

  req.user = {
    id: row.id,
    fullName: row.full_name,
    username: row.username,
    email: row.email,
    bio: row.bio,
    avatarUrl: row.avatar_url,
    location: row.location,
    website: row.website,
    createdAt: row.created_at,
  };
  req.sessionTokenHash = tokenHash;
  next();
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Please sign in to continue.' });
    return;
  }
  next();
}
