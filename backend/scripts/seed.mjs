/**
 * Seeds demo users, posts, likes and comments through the HTTP API.
 *
 * Usage:
 *   npm run seed                         # against http://127.0.0.1:5000
 *   API_URL=https://api.example.com/api npm run seed
 *
 * The target API must be running. Seeding is skipped if Maya already has posts.
 * Every demo account uses the password "secret123".
 */
import zlib from 'node:zlib';

const BASE = process.env.API_URL || 'http://127.0.0.1:5000/api';
const PASSWORD = 'secret123';

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buffer) {
  let crc = -1;
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ -1) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

/** Builds a small abstract gradient PNG without any image dependency. */
function gradientPng(width, height) {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  let offset = 0;
  for (let y = 0; y < height; y += 1) {
    raw[offset] = 0;
    offset += 1;
    for (let x = 0; x < width; x += 1) {
      const t = (x / width + y / height) / 2;
      let r = Math.round(9 + (47 - 9) * t);
      let g = Math.round(17 + (128 - 17) * t);
      let b = Math.round(36 + (237 - 36) * t);
      const dx = x / width - 0.72;
      const dy = y / height - 0.28;
      const glow = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy) / 0.38) ** 2;
      r = Math.min(255, Math.round(r + glow * 90));
      g = Math.min(255, Math.round(g + glow * 120));
      b = Math.min(255, Math.round(b + glow * 140));
      raw[offset] = r;
      raw[offset + 1] = g;
      raw[offset + 2] = b;
      offset += 3;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

async function request(path, { method = 'GET', body, token, allowError = false } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  if (!response.ok && !allowError) {
    throw new Error(`${method} ${path} -> ${response.status}: ${text}`);
  }
  return { status: response.status, data };
}

const people = [
  { name: 'Maya Chen', username: 'maya_c', email: 'maya@example.com' },
  { name: 'Arjun Patel', username: 'arjun_p', email: 'arjun@example.com' },
  { name: 'Alice Walker', username: 'alice_w', email: 'alice@example.com' },
  { name: 'Bob Builder', username: 'bob_b', email: 'bob@example.com' },
  { name: 'Sofia Reyes', username: 'sofia_r', email: 'sofia@example.com' },
  { name: 'Demo User', username: 'demo_user', email: 'demo@example.com' },
];

const users = {};
for (const person of people) {
  const signup = await request('/auth/signup', {
    method: 'POST',
    body: { ...person, password: PASSWORD },
    allowError: true,
  });
  if (signup.status === 201) {
    users[person.username] = signup.data;
    continue;
  }
  const login = await request('/auth/login', {
    method: 'POST',
    body: { email: person.email, password: PASSWORD },
  });
  users[person.username] = login.data;
}

const existing = await request('/posts?author=me&limit=1', { token: users.maya_c.token });
if (existing.data.posts.length > 0) {
  console.log('Demo data already present (Maya has posts). Nothing seeded.');
  process.exit(0);
}

const image = `data:image/png;base64,${gradientPng(720, 480).toString('base64')}`;

async function post(username, body) {
  const { data } = await request('/posts', {
    method: 'POST',
    body,
    token: users[username].token,
  });
  return data.post.id;
}

async function like(username, postId) {
  await request(`/posts/${postId}/like`, { method: 'POST', token: users[username].token });
}

async function comment(username, postId, text) {
  await request(`/posts/${postId}/comments`, {
    method: 'POST',
    body: { text },
    token: users[username].token,
  });
}

const sofiaPost = await post('sofia_r', {
  text: 'Coffee, code, repeat. What are you building this week?',
});
const bobPost = await post('bob_b', {
  text: 'Anyone else testing their side project on a Friday night? Asking for a friend.',
});
await post('alice_w', { text: 'Hello TaskNet! My first post.' });
const arjunPost = await post('arjun_p', {
  text: 'Hot take: small daily commits beat weekend marathons. Shipping beats perfect.',
});
const mayaPost = await post('maya_c', {
  text: 'Just wrapped a long design sprint. The new feed layout finally feels right.',
  image,
});

for (const username of ['alice_w', 'bob_b', 'arjun_p', 'sofia_r']) await like(username, mayaPost);
for (const username of ['alice_w', 'maya_c', 'sofia_r']) await like(username, arjunPost);
for (const username of ['alice_w', 'maya_c']) await like(username, bobPost);
await like('arjun_p', sofiaPost);

await comment('bob_b', mayaPost, 'That layout looks great!');
await comment('alice_w', mayaPost, 'Love the dark theme.');
await comment('arjun_p', mayaPost, 'Clean work. The gradient is a nice touch.');
await comment('maya_c', arjunPost, 'Agreed, consistency wins.');
await comment('sofia_r', arjunPost, 'Needed this reminder today.');
await comment('bob_b', sofiaPost, 'A tiny habit tracker, mostly for fun.');
await comment('alice_w', bobPost, 'Guilty. Friday night deploys are a tradition.');

console.log(`Seeded demo data at ${BASE}`);
console.log('  demo login: demo@example.com / secret123');
console.log('  other users: maya_c, arjun_p, alice_w, bob_b, sofia_r (same password)');
console.log('  5 posts, 10 likes, 7 comments');
