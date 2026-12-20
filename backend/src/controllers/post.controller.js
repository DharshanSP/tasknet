import mongoose from 'mongoose';
import { Post, serializeComment } from '../models/Post.js';
import { decodeCursor, encodeCursor } from '../utils/cursor.js';

/** Sort definitions for the feed; each pairs a sort spec with its cursor field. */
const SORTS = {
  latest: { spec: { createdAt: -1, _id: -1 }, field: 'createdAt' },
  liked: { spec: { likesCount: -1, _id: -1 }, field: 'likesCount' },
  commented: { spec: { commentsCount: -1, _id: -1 }, field: 'commentsCount' },
};

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Keyset pagination condition: items strictly after the cursor in sort order.
 * Ties on the sort value are broken by `_id`, matching the sort spec.
 */
function buildCursorCondition(sort, cursorValue, cursorId) {
  return {
    $or: [
      { [sort.field]: { $lt: cursorValue } },
      { [sort.field]: cursorValue, _id: { $lt: cursorId } },
    ],
  };
}

/**
 * GET /api/posts
 * Public feed with optional search, sort, author filter and cursor pagination.
 * Fetches `limit + 1` rows to determine `hasMore` without a count query.
 */
export async function listPosts(req, res) {
  const { limit, sort: sortKey, q, author, cursor: cursorParam } = req.validatedQuery;
  const sort = SORTS[sortKey];

  const filter = {};
  if (q) {
    const pattern = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ text: pattern }, { authorName: pattern }, { authorUsername: pattern }];
  }

  if (author === 'me') {
    if (!req.user) {
      return res.status(401).json({ message: 'Please log in to view your posts' });
    }
    filter.author = new mongoose.Types.ObjectId(req.user.id);
  }

  const conditions = [filter];
  if (cursorParam) {
    const cursor = decodeCursor(cursorParam);
    if (!cursor) {
      return res.status(400).json({ message: 'Invalid pagination cursor' });
    }

    let cursorValue;
    if (sort.field === 'createdAt') {
      cursorValue = new Date(cursor.v);
      if (Number.isNaN(cursorValue.getTime())) {
        return res.status(400).json({ message: 'Invalid pagination cursor' });
      }
    } else {
      cursorValue = Number(cursor.v);
      if (!Number.isFinite(cursorValue)) {
        return res.status(400).json({ message: 'Invalid pagination cursor' });
      }
    }

    conditions.push(buildCursorCondition(sort, cursorValue, cursor.id));
  }

  const query = conditions.length > 1 ? { $and: conditions } : filter;
  const docs = await Post.find(query)
    .sort(sort.spec)
    .limit(limit + 1);

  const hasMore = docs.length > limit;
  const page = hasMore ? docs.slice(0, limit) : docs;
  const last = page[page.length - 1];

  const nextCursor =
    hasMore && last
      ? encodeCursor({
          v: sort.field === 'createdAt' ? last.createdAt.toISOString() : last[sort.field],
          id: last._id.toString(),
        })
      : null;

  return res.json({
    posts: page.map((post) => post.toPublicJSON(req.user?.id)),
    nextCursor,
    hasMore,
  });
}

/** POST /api/posts — create a post with text, an image, or both. */
export async function createPost(req, res) {
  const { text, image } = req.body;

  const post = await Post.create({
    author: req.user.id,
    authorName: req.user.name,
    authorUsername: req.user.username,
    text,
    image,
  });

  return res.status(201).json({ post: post.toPublicJSON(req.user.id) });
}

/** POST /api/posts/:id/like — toggles the current user's like. */
export async function toggleLike(req, res) {
  const post = await Post.findById(req.params.id);
  if (!post) return res.status(404).json({ message: 'Post not found' });

  const existingIndex = post.likes.findIndex((like) => like.user.toString() === req.user.id);
  let liked;

  if (existingIndex >= 0) {
    post.likes.splice(existingIndex, 1);
    liked = false;
  } else {
    post.likes.push({ user: req.user.id, username: req.user.username });
    liked = true;
  }

  post.likesCount = post.likes.length;
  await post.save();

  return res.json({
    liked,
    likesCount: post.likesCount,
    likedBy: post.likes.map((like) => like.username),
  });
}

/** POST /api/posts/:id/comments — appends a comment and returns it. */
export async function addComment(req, res) {
  const post = await Post.findById(req.params.id);
  if (!post) return res.status(404).json({ message: 'Post not found' });

  post.comments.push({
    user: req.user.id,
    username: req.user.username,
    text: req.body.text,
  });
  post.commentsCount = post.comments.length;
  await post.save();

  const comment = post.comments[post.comments.length - 1];
  return res.status(201).json({
    comment: serializeComment(comment),
    commentsCount: post.commentsCount,
  });
}

/**
 * GET /api/posts/:id/comments
 * Returns comments oldest-first with cursor pagination via `after` (comment id).
 */
export async function listComments(req, res) {
  const post = await Post.findById(req.params.id).select('comments commentsCount');
  if (!post) return res.status(404).json({ message: 'Post not found' });

  const { limit, after } = req.validatedQuery;

  let startIndex = 0;
  if (after) {
    const index = post.comments.findIndex((comment) => comment._id.toString() === after);
    if (index === -1) {
      return res.status(400).json({ message: 'Invalid comment cursor' });
    }
    startIndex = index + 1;
  }

  const slice = post.comments.slice(startIndex, startIndex + limit + 1);
  const hasMore = slice.length > limit;
  const page = hasMore ? slice.slice(0, limit) : slice;
  const last = page[page.length - 1];

  return res.json({
    comments: page.map(serializeComment),
    hasMore,
    nextCursor: hasMore && last ? last._id.toString() : null,
  });
}
