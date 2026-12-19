import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'connectly.sqlite');
export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    bio TEXT NOT NULL DEFAULT '',
    avatar_url TEXT,
    location TEXT NOT NULL DEFAULT '',
    website TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    remember INTEGER NOT NULL DEFAULT 0,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
  CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);

  CREATE TABLE IF NOT EXISTS posts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    image_url TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_posts_user ON posts(user_id);
  CREATE INDEX IF NOT EXISTS idx_posts_created ON posts(created_at DESC);

  CREATE TABLE IF NOT EXISTS likes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    UNIQUE(user_id, post_id)
  );

  CREATE INDEX IF NOT EXISTS idx_likes_post ON likes(post_id);

  CREATE TABLE IF NOT EXISTS comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_comments_post ON comments(post_id, created_at ASC);

  CREATE TABLE IF NOT EXISTS follows (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    follower_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    following_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    UNIQUE(follower_id, following_id),
    CHECK(follower_id != following_id)
  );

  CREATE INDEX IF NOT EXISTS idx_follows_follower ON follows(follower_id);
  CREATE INDEX IF NOT EXISTS idx_follows_following ON follows(following_id);
`);

function hoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
}

function seedCommunityIfEmpty(): void {
  const row = db.prepare('SELECT COUNT(*) AS cnt FROM users').get() as { cnt: number };
  if (row.cnt > 0) {
    return;
  }

  const NON_LOGINABLE_SEED_HASH = '!seeded_community_profile!';

  const insertUser = db.prepare(`
    INSERT INTO users (full_name, username, email, password_hash, bio, avatar_url, location, website, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const mayaId = Number(
    insertUser.run(
      'Maya Lin',
      'mayalin',
      'maya@connectly.example',
      NON_LOGINABLE_SEED_HASH,
      'Editorial designer & ceramicist collecting quiet light, printed books, and morning coffee rituals.',
      '/src/assets/images/avatar_maya_lin_1797693278310.jpg',
      'Portland, OR',
      'https://mayalin.studio',
      hoursAgo(240),
    ).lastInsertRowid,
  );

  const devonId = Number(
    insertUser.run(
      'Devon Brooks',
      'devonbrooks',
      'devon@connectly.example',
      NON_LOGINABLE_SEED_HASH,
      'Architectural & street photographer shooting on 35mm. Always chasing diagonal afternoon shadows.',
      '/src/assets/images/avatar_devon_brooks_1797693277567.jpg',
      'Chicago, IL',
      'https://devonbrooks.photo',
      hoursAgo(210),
    ).lastInsertRowid,
  );

  const sofiaId = Number(
    insertUser.run(
      'Sofia Alvarez',
      'sofia_alvarez',
      'sofia@connectly.example',
      NON_LOGINABLE_SEED_HASH,
      'Coastal filmmaker and notebook keeper. Sharing slow dispatches from the Pacific shoreline.',
      null,
      'Santa Cruz, CA',
      '',
      hoursAgo(180),
    ).lastInsertRowid,
  );

  const kenjiId = Number(
    insertUser.run(
      'Kenji Takahashi',
      'kenjit',
      'kenji@connectly.example',
      NON_LOGINABLE_SEED_HASH,
      'Frontend engineer building thoughtful tools for writers, readers, and small creative teams.',
      null,
      'Seattle, WA',
      '',
      hoursAgo(150),
    ).lastInsertRowid,
  );

  const insertFollow = db.prepare(
    'INSERT OR IGNORE INTO follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
  );
  insertFollow.run(mayaId, devonId, hoursAgo(140));
  insertFollow.run(mayaId, sofiaId, hoursAgo(135));
  insertFollow.run(devonId, mayaId, hoursAgo(130));
  insertFollow.run(devonId, kenjiId, hoursAgo(125));
  insertFollow.run(sofiaId, mayaId, hoursAgo(120));
  insertFollow.run(sofiaId, devonId, hoursAgo(118));
  insertFollow.run(kenjiId, mayaId, hoursAgo(110));
  insertFollow.run(kenjiId, devonId, hoursAgo(108));
  insertFollow.run(kenjiId, sofiaId, hoursAgo(105));

  const insertPost = db.prepare(
    'INSERT INTO posts (user_id, content, image_url, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
  );

  const p1 = Number(
    insertPost.run(
      devonId,
      'Caught the courtyard right around 4:15 PM when the concrete curve splits the light in half. There is something calming about spaces built with only stone, sky, and one olive tree.',
      '/src/assets/images/post_urban_architecture_1797693273961.jpg',
      hoursAgo(3),
      hoursAgo(3),
    ).lastInsertRowid,
  );

  const p2 = Number(
    insertPost.run(
      mayaId,
      'Slow Sunday table before opening the laptop. Testing a new matte stoneware glaze this week and sketching leaf studies for a spring print run.',
      '/src/assets/images/post_artisan_coffee_1797693278311.jpg',
      hoursAgo(7),
      hoursAgo(7),
    ).lastInsertRowid,
  );

  const p3 = Number(
    insertPost.run(
      sofiaId,
      'Low tide turned the whole cove into a quiet mirror at dusk. Stayed twenty minutes after sunset just listening to the swell fade back.',
      '/src/assets/images/post_coastal_sunset_1797693279435.jpg',
      hoursAgo(14),
      hoursAgo(14),
    ).lastInsertRowid,
  );

  const p4 = Number(
    insertPost.run(
      kenjiId,
      'Unpopular opinion: the best personal websites feel like a well-lit bookshelf, not a billboard. What is one small detail that makes a digital space feel welcoming to you?',
      null,
      hoursAgo(22),
      hoursAgo(22),
    ).lastInsertRowid,
  );

  const p5 = Number(
    insertPost.run(
      mayaId,
      'Friday print swap with friends at the corner cafe. Seeing digital photos laid out on heavy cotton paper completely changes how you sequence a story.',
      '/src/assets/images/landing_hero_community_1797693274067.jpg',
      hoursAgo(38),
      hoursAgo(38),
    ).lastInsertRowid,
  );

  const insertLike = db.prepare(
    'INSERT OR IGNORE INTO likes (user_id, post_id, created_at) VALUES (?, ?, ?)',
  );
  insertLike.run(mayaId, p1, hoursAgo(2.5));
  insertLike.run(sofiaId, p1, hoursAgo(2));
  insertLike.run(kenjiId, p1, hoursAgo(1.5));

  insertLike.run(devonId, p2, hoursAgo(6));
  insertLike.run(sofiaId, p2, hoursAgo(5));

  insertLike.run(mayaId, p3, hoursAgo(12));
  insertLike.run(devonId, p3, hoursAgo(11));
  insertLike.run(kenjiId, p3, hoursAgo(10));

  insertLike.run(mayaId, p4, hoursAgo(20));
  insertLike.run(devonId, p4, hoursAgo(19));

  insertLike.run(devonId, p5, hoursAgo(34));
  insertLike.run(sofiaId, p5, hoursAgo(32));

  const insertComment = db.prepare(
    'INSERT INTO comments (user_id, post_id, content, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
  );
  insertComment.run(
    mayaId,
    p1,
    'That shadow line along the archway is perfection. Feels like a painting.',
    hoursAgo(2.2),
    hoursAgo(2.2),
  );
  insertComment.run(
    kenjiId,
    p1,
    'What focal length did you shoot this with? The geometry sits so cleanly.',
    hoursAgo(1.1),
    hoursAgo(1.1),
  );
  insertComment.run(
    devonId,
    p2,
    'The brass fountain pen and ceramic cup together look wonderfully tactile.',
    hoursAgo(5.4),
    hoursAgo(5.4),
  );
  insertComment.run(
    mayaId,
    p3,
    'Those lavender reflections in the tidepool are unreal. Need to visit in autumn.',
    hoursAgo(11.3),
    hoursAgo(11.3),
  );
  insertComment.run(
    sofiaId,
    p4,
    'Generous margins, readable typography, and zero blinking popups every single time.',
    hoursAgo(18.5),
    hoursAgo(18.5),
  );
}

seedCommunityIfEmpty();

export function cleanExpiredSessions(): void {
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(new Date().toISOString());
}
