/**
 * End-to-end API smoke test.
 *
 * Boots the Express app against an ephemeral in-memory MongoDB (no Atlas
 * credentials needed) and walks the full flow: signup -> login -> public feed
 * -> create posts -> likes -> comments -> sorting/search -> cursor pagination.
 *
 * Run with: npm run smoke
 */
import assert from 'node:assert/strict';

const TINY_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

// Configure the environment before the app/env modules are imported below.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'smoke-test-secret';

const { MongoMemoryServer } = await import('mongodb-memory-server');
const mongo = await MongoMemoryServer.create({ instance: { launchTimeout: 120000 } });
process.env.MONGODB_URI = mongo.getUri('tasknet_smoke');

const { createApp } = await import('../src/app.js');
const { connectDB, disconnectDB } = await import('../src/config/db.js');

let server;
let passed = 0;

async function main() {
  await connectDB(process.env.MONGODB_URI);

  const app = createApp();
  server = await new Promise((resolve) => {
    const instance = app.listen(0, () => resolve(instance));
  });

  const base = `http://127.0.0.1:${server.address().port}/api`;

  /**
   * Small fetch wrapper returning the parsed JSON body and HTTP status.
   */
  async function request(path, { method = 'GET', body, token } = {}) {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;

    const response = await fetch(`${base}${path}`, {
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
    return { status: response.status, data };
  }

  async function step(name, fn) {
    await fn();
    passed += 1;
    console.log(`ok ${passed} - ${name}`);
  }

  await step('GET /health reports ok', async () => {
    const { status, data } = await request('/health');
    assert.equal(status, 200);
    assert.equal(data.status, 'ok');
  });

  await step('GET / and /api return service info instead of 404', async () => {
    const apiInfo = await request('');
    assert.equal(apiInfo.status, 200);
    assert.equal(apiInfo.data.name, 'TaskNet Social API');
    assert.equal(apiInfo.data.status, 'ok');

    const origin = base.replace(/\/api$/, '');
    const rootResponse = await fetch(`${origin}/`);
    assert.equal(rootResponse.status, 200);
    const rootInfo = await rootResponse.json();
    assert.equal(rootInfo.name, 'TaskNet Social API');
    assert.ok(rootInfo.frontend);
    assert.equal(rootInfo.health, '/api/health');
  });

  const alice = {
    name: 'Alice Walker',
    username: 'Alice_W',
    email: 'alice@example.com',
    password: 'password123',
  };
  const bob = {
    name: 'Bob Stone',
    username: 'bob_s',
    email: 'bob@example.com',
    password: 'password456',
  };

  let aliceToken;
  let bobToken;

  await step('signup creates an account and returns a safe user object', async () => {
    const { status, data } = await request('/auth/signup', { method: 'POST', body: alice });
    assert.equal(status, 201);
    assert.ok(data.token);
    assert.equal(data.user.username, 'alice_w');
    assert.equal(data.user.email, 'alice@example.com');
    assert.equal(data.user.passwordHash, undefined);
    aliceToken = data.token;
  });

  await step('signup rejects a duplicate email', async () => {
    const { status, data } = await request('/auth/signup', {
      method: 'POST',
      body: { ...alice, username: 'another_alice' },
    });
    assert.equal(status, 409);
    assert.match(data.message, /already registered/i);
  });

  await step('signup validates password length', async () => {
    const { status, data } = await request('/auth/signup', {
      method: 'POST',
      body: { ...alice, email: 'short@example.com', username: 'shorty', password: '123' },
    });
    assert.equal(status, 400);
    assert.match(data.message, /at least 6/i);
  });

  await step('signup creates a second account', async () => {
    const { status, data } = await request('/auth/signup', { method: 'POST', body: bob });
    assert.equal(status, 201);
    bobToken = data.token;
    assert.equal(data.user.username, 'bob_s');
  });

  await step('login rejects a wrong password', async () => {
    const { status } = await request('/auth/login', {
      method: 'POST',
      body: { email: alice.email, password: 'wrong-password' },
    });
    assert.equal(status, 401);
  });

  await step('login works with email or username', async () => {
    const byEmail = await request('/auth/login', {
      method: 'POST',
      body: { email: alice.email, password: alice.password },
    });
    assert.equal(byEmail.status, 200);
    assert.equal(byEmail.data.user.username, 'alice_w');
    aliceToken = byEmail.data.token;

    const byUsername = await request('/auth/login', {
      method: 'POST',
      body: { username: 'bob_s', password: bob.password },
    });
    assert.equal(byUsername.status, 200);
    assert.equal(byUsername.data.user.email, bob.email);
    bobToken = byUsername.data.token;
  });

  await step('GET /auth/me returns the session user and rejects anonymous requests', async () => {
    const authed = await request('/auth/me', { token: aliceToken });
    assert.equal(authed.status, 200);
    assert.equal(authed.data.user.username, 'alice_w');

    const anon = await request('/auth/me');
    assert.equal(anon.status, 401);
  });

  await step('only the users and posts collections are used', async () => {
    const { default: mongoose } = await import('mongoose');
    const names = (await mongoose.connection.db.listCollections().toArray())
      .map((collection) => collection.name)
      .sort();
    assert.deepEqual(names, ['posts', 'users']);
  });

  let postA;
  let postB;
  let postC;
  let postD;

  await step('creating a post requires text or an image', async () => {
    const { status, data } = await request('/posts', {
      method: 'POST',
      token: aliceToken,
      body: {},
    });
    assert.equal(status, 400);
    assert.match(data.message, /text or an image/i);
  });

  await step('creating a post rejects unsupported image data', async () => {
    const { status } = await request('/posts', {
      method: 'POST',
      token: aliceToken,
      body: { image: 'data:image/svg+xml;base64,PHN2Zy8+' },
    });
    assert.equal(status, 400);
  });

  await step('create a text-only post', async () => {
    const { status, data } = await request('/posts', {
      method: 'POST',
      token: aliceToken,
      body: { text: 'Hello TaskNet, this is my first post!' },
    });
    assert.equal(status, 201);
    postA = data.post;
    assert.equal(postA.text, 'Hello TaskNet, this is my first post!');
    assert.equal(postA.image, null);
    assert.equal(postA.likesCount, 0);
    assert.equal(postA.commentsCount, 0);
    assert.equal(postA.author.username, 'alice_w');
  });

  await step('create a text + image post', async () => {
    const { status, data } = await request('/posts', {
      method: 'POST',
      token: aliceToken,
      body: { text: 'With a tiny image', image: TINY_PNG },
    });
    assert.equal(status, 201);
    postB = data.post;
    assert.equal(postB.image, TINY_PNG);
    assert.equal(postB.author.name, 'Alice Walker');
  });

  await step('create an image-only post', async () => {
    const { status, data } = await request('/posts', {
      method: 'POST',
      token: bobToken,
      body: { image: TINY_PNG },
    });
    assert.equal(status, 201);
    postC = data.post;
    assert.equal(postC.text, '');
    assert.equal(postC.image, TINY_PNG);
  });

  await step('create a second text post by Bob', async () => {
    const { status, data } = await request('/posts', {
      method: 'POST',
      token: bobToken,
      body: { text: 'Bob here. Nice to meet everyone.' },
    });
    assert.equal(status, 201);
    postD = data.post;
  });

  await step('post text is limited to 1000 characters', async () => {
    const { status } = await request('/posts', {
      method: 'POST',
      token: bobToken,
      body: { text: 'x'.repeat(1001) },
    });
    assert.equal(status, 400);
  });

  await step('public feed shows all users posts newest first without auth', async () => {
    const { status, data } = await request('/posts');
    assert.equal(status, 200);
    assert.equal(data.posts.length, 4);
    assert.equal(data.hasMore, false);
    assert.equal(data.nextCursor, null);
    assert.deepEqual(
      data.posts.map((post) => post.id),
      [postD.id, postC.id, postB.id, postA.id],
    );
    assert.equal(data.posts[0].author.username, 'bob_s');
    assert.equal(data.posts[0].isLiked, false);
    assert.ok(data.posts[0].likedBy.length === 0);
    assert.equal(data.posts[0].commentsCount, 0);
  });

  await step('liking requires authentication', async () => {
    const { status } = await request(`/posts/${postA.id}/like`, { method: 'POST' });
    assert.equal(status, 401);
  });

  await step('a user can like a post and the username is stored', async () => {
    const { status, data } = await request(`/posts/${postA.id}/like`, {
      method: 'POST',
      token: bobToken,
    });
    assert.equal(status, 200);
    assert.equal(data.liked, true);
    assert.equal(data.likesCount, 1);
    assert.deepEqual(data.likedBy, ['bob_s']);
  });

  await step('feed reflects like state per viewer', async () => {
    const asBob = await request('/posts', { token: bobToken });
    const likedPost = asBob.data.posts.find((post) => post.id === postA.id);
    assert.equal(likedPost.isLiked, true);
    assert.equal(likedPost.likesCount, 1);
    assert.deepEqual(likedPost.likedBy, ['bob_s']);

    const asAlice = await request('/posts', { token: aliceToken });
    const aliceView = asAlice.data.posts.find((post) => post.id === postA.id);
    assert.equal(aliceView.isLiked, false);
  });

  await step('liking again removes the like and toggling re-adds it', async () => {
    const unlike = await request(`/posts/${postA.id}/like`, { method: 'POST', token: bobToken });
    assert.equal(unlike.status, 200);
    assert.equal(unlike.data.liked, false);
    assert.equal(unlike.data.likesCount, 0);
    assert.deepEqual(unlike.data.likedBy, []);

    const relike = await request(`/posts/${postA.id}/like`, { method: 'POST', token: bobToken });
    assert.equal(relike.data.liked, true);
    assert.equal(relike.data.likesCount, 1);
  });

  await step('liking a missing post returns 404', async () => {
    const { status } = await request('/posts/64b7f0000000000000000000/like', {
      method: 'POST',
      token: bobToken,
    });
    assert.equal(status, 404);
  });

  await step('concurrent like toggles from one user never duplicate or lose likes', async () => {
    const [first, second] = await Promise.all([
      request(`/posts/${postD.id}/like`, { method: 'POST', token: aliceToken }),
      request(`/posts/${postD.id}/like`, { method: 'POST', token: aliceToken }),
    ]);
    assert.equal(first.status, 200);
    assert.equal(second.status, 200);

    const { data } = await request('/posts', { token: aliceToken });
    const post = data.posts.find((item) => item.id === postD.id);
    assert.equal(post.likesCount, 0);
    assert.deepEqual(post.likedBy, []);
    assert.equal(post.isLiked, false);
  });

  await step('comments are created and store usernames', async () => {
    const first = await request(`/posts/${postA.id}/comments`, {
      method: 'POST',
      token: bobToken,
      body: { text: 'Welcome to TaskNet, Alice!' },
    });
    assert.equal(first.status, 201);
    assert.equal(first.data.commentsCount, 1);
    assert.equal(first.data.comment.username, 'bob_s');

    const second = await request(`/posts/${postA.id}/comments`, {
      method: 'POST',
      token: aliceToken,
      body: { text: 'Thank you Bob!' },
    });
    assert.equal(second.status, 201);
    assert.equal(second.data.commentsCount, 2);
    assert.equal(second.data.comment.username, 'alice_w');
  });

  await step('empty and oversized comments are rejected', async () => {
    const empty = await request(`/posts/${postA.id}/comments`, {
      method: 'POST',
      token: bobToken,
      body: { text: '   ' },
    });
    assert.equal(empty.status, 400);

    const long = await request(`/posts/${postA.id}/comments`, {
      method: 'POST',
      token: bobToken,
      body: { text: 'x'.repeat(301) },
    });
    assert.equal(long.status, 400);
  });

  await step('feed shows comment counts, preview and liked-by usernames', async () => {
    const { data } = await request('/posts', { token: bobToken });
    const post = data.posts.find((item) => item.id === postA.id);
    assert.equal(post.commentsCount, 2);
    assert.equal(post.comments.length, 2);
    assert.deepEqual(
      post.comments.map((comment) => comment.username),
      ['bob_s', 'alice_w'],
    );
    assert.deepEqual(post.likedBy, ['bob_s']);
  });

  await step('comments endpoint paginates oldest first with a cursor', async () => {
    const firstPage = await request(`/posts/${postA.id}/comments?limit=1`);
    assert.equal(firstPage.status, 200);
    assert.equal(firstPage.data.comments.length, 1);
    assert.equal(firstPage.data.comments[0].username, 'bob_s');
    assert.equal(firstPage.data.hasMore, true);
    assert.ok(firstPage.data.nextCursor);

    const secondPage = await request(
      `/posts/${postA.id}/comments?limit=1&after=${firstPage.data.nextCursor}`,
    );
    assert.equal(secondPage.status, 200);
    assert.equal(secondPage.data.comments.length, 1);
    assert.equal(secondPage.data.comments[0].username, 'alice_w');
    assert.equal(secondPage.data.hasMore, false);

    const badCursor = await request(`/posts/${postA.id}/comments?after=not-an-id`);
    assert.equal(badCursor.status, 400);
  });

  await step('feed can be sorted by most liked and most commented', async () => {
    const liked = await request('/posts?sort=liked&limit=2');
    assert.equal(liked.status, 200);
    assert.equal(liked.data.posts[0].id, postA.id);
    assert.equal(liked.data.posts[0].likesCount, 1);

    const commented = await request('/posts?sort=commented&limit=2');
    assert.equal(commented.status, 200);
    assert.equal(commented.data.posts[0].id, postA.id);
    assert.equal(commented.data.posts[0].commentsCount, 2);
  });

  await step('concurrent comments are all stored and counted', async () => {
    const results = await Promise.all(
      [1, 2, 3].map((number) =>
        request(`/posts/${postD.id}/comments`, {
          method: 'POST',
          token: bobToken,
          body: { text: `Concurrent comment ${number}` },
        }),
      ),
    );
    for (const result of results) assert.equal(result.status, 201);

    const list = await request(`/posts/${postD.id}/comments?limit=10`);
    assert.equal(list.status, 200);
    assert.equal(list.data.comments.length, 3);
    assert.equal(new Set(list.data.comments.map((comment) => comment.id)).size, 3);

    const { data } = await request('/posts', { token: bobToken });
    const post = data.posts.find((item) => item.id === postD.id);
    assert.equal(post.commentsCount, 3);
  });

  await step('feed search matches post text and author username', async () => {
    const { status, data } = await request('/posts', {
      method: 'POST',
      token: aliceToken,
      body: { text: 'Searching for zxqvunique marker' },
    });
    assert.equal(status, 201);
    const markerId = data.post.id;

    const byText = await request('/posts?q=zxqvunique');
    assert.equal(byText.status, 200);
    assert.deepEqual(
      byText.data.posts.map((post) => post.id),
      [markerId],
    );

    const byAuthor = await request('/posts?q=alice_w&limit=20');
    assert.equal(byAuthor.status, 200);
    assert.ok(byAuthor.data.posts.length >= 3);
    assert.ok(byAuthor.data.posts.every((post) => post.author.username === 'alice_w'));
  });

  await step('author=me returns only the current user posts and needs auth', async () => {
    const mine = await request('/posts?author=me&limit=20', { token: bobToken });
    assert.equal(mine.status, 200);
    assert.equal(mine.data.posts.length, 2);
    assert.ok(mine.data.posts.every((post) => post.author.username === 'bob_s'));

    const anon = await request('/posts?author=me');
    assert.equal(anon.status, 401);
  });

  await step('feed validates query parameters and cursors', async () => {
    const tooMany = await request('/posts?limit=50');
    assert.equal(tooMany.status, 400);

    const badSort = await request('/posts?sort=random');
    assert.equal(badSort.status, 400);

    const badCursor = await request('/posts?cursor=not-a-cursor');
    assert.equal(badCursor.status, 400);
  });

  await step('cursor pagination returns every post exactly once in order', async () => {
    for (let index = 0; index < 8; index += 1) {
      const { status } = await request('/posts', {
        method: 'POST',
        token: bobToken,
        body: { text: `Pagination filler post #${index + 1}` },
      });
      assert.equal(status, 201);
    }

    const total = 13; // 4 initial + 1 search marker + 8 filler posts
    const collected = [];
    const seenCursors = new Set();
    let cursor = null;
    let pages = 0;

    do {
      const query = cursor ? `?limit=3&cursor=${encodeURIComponent(cursor)}` : '?limit=3';
      const { status, data } = await request(`/posts${query}`);
      assert.equal(status, 200);
      assert.ok(data.posts.length <= 3);
      collected.push(...data.posts);
      cursor = data.nextCursor;
      pages += 1;

      if (cursor) {
        assert.ok(!seenCursors.has(cursor), 'cursor must not repeat');
        seenCursors.add(cursor);
      }
      assert.ok(pages <= 10, 'pagination loop guard');
    } while (cursor);

    assert.equal(collected.length, total);
    assert.equal(new Set(collected.map((post) => post.id)).size, total);
    assert.equal(pages, 5); // 3 + 3 + 3 + 3 + 1

    // Verify newest-first ordering using createdAt, falling back to stable index.
    const timestamps = collected.map((post) => new Date(post.createdAt).getTime());
    for (let index = 1; index < timestamps.length; index += 1) {
      assert.ok(timestamps[index - 1] >= timestamps[index], 'feed must be newest first');
    }
  });

  console.log(`\nSmoke test passed: ${passed} checks`);
}

try {
  await main();
} catch (error) {
  console.error('\nSmoke test failed:');
  console.error(error);
  process.exitCode = 1;
} finally {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await disconnectDB().catch(() => {});
  await mongo.stop().catch(() => {});
}
