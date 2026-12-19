import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

interface AllowedImageType {
  mime: string;
  ext: string;
  matches: (buf: Buffer) => boolean;
}

const ALLOWED_TYPES: AllowedImageType[] = [
  {
    mime: 'image/jpeg',
    ext: '.jpg',
    matches: (buf) => buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff,
  },
  {
    mime: 'image/png',
    ext: '.png',
    matches: (buf) =>
      buf.length >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a,
  },
  {
    mime: 'image/gif',
    ext: '.gif',
    matches: (buf) =>
      buf.length >= 6 &&
      buf[0] === 0x47 &&
      buf[1] === 0x49 &&
      buf[2] === 0x46 &&
      buf[3] === 0x38 &&
      (buf[4] === 0x37 || buf[4] === 0x39) &&
      buf[5] === 0x61,
  },
  {
    mime: 'image/webp',
    ext: '.webp',
    matches: (buf) =>
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP',
  },
];

export function saveBase64Image(dataUrl: string): { url: string } | { error: string } {
  if (typeof dataUrl !== 'string') {
    return { error: 'Invalid image payload.' };
  }
  const match = /^data:(image\/(?:jpeg|jpg|png|gif|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
  if (!match) {
    return { error: 'Only JPEG, PNG, WebP, and GIF images are supported.' };
  }

  const declaredMime = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
  const base64Payload = match[2];
  const buffer = Buffer.from(base64Payload, 'base64');

  if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
    return { error: 'Image must be smaller than 5 MB.' };
  }

  const typeInfo = ALLOWED_TYPES.find((t) => t.mime === declaredMime && t.matches(buffer));
  if (!typeInfo) {
    return { error: 'The uploaded file does not appear to be a valid image.' };
  }

  const filename = `${crypto.randomUUID()}${typeInfo.ext}`;
  const resolved = path.resolve(UPLOADS_DIR, filename);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
    return { error: 'Invalid file destination.' };
  }

  fs.writeFileSync(resolved, buffer);
  return { url: `/uploads/${filename}` };
}

export function resolveSafeUploadPath(filename: string): string | null {
  if (!/^[0-9a-f-]{36}\.(?:jpg|png|gif|webp)$/i.test(filename)) {
    return null;
  }
  const resolved = path.resolve(UPLOADS_DIR, filename);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
    return null;
  }
  return fs.existsSync(resolved) ? resolved : null;
}

export function removeUploadedFileIfOwned(imageUrl: string | null | undefined): void {
  if (!imageUrl || !imageUrl.startsWith('/uploads/')) {
    return;
  }
  const filename = imageUrl.slice('/uploads/'.length);
  const safePath = resolveSafeUploadPath(filename);
  if (safePath) {
    try {
      fs.unlinkSync(safePath);
    } catch {
      // Ignore cleanup errors for missing files
    }
  }
}
