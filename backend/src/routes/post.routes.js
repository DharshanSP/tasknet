import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  addComment,
  createPost,
  listComments,
  listPosts,
  toggleLike,
} from '../controllers/post.controller.js';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  commentsQuerySchema,
  createCommentSchema,
  createPostSchema,
  feedQuerySchema,
} from '../utils/schemas.js';

const router = Router();

// Writes (post/like/comment) are rate-limited separately from reads.
const writeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'You are posting too fast. Please slow down.' },
});

router.get('/', optionalAuth, validate(feedQuerySchema, 'query'), asyncHandler(listPosts));
router.post('/', writeLimiter, requireAuth, validate(createPostSchema), asyncHandler(createPost));
router.post('/:id/like', writeLimiter, requireAuth, asyncHandler(toggleLike));
router.get('/:id/comments', validate(commentsQuerySchema, 'query'), asyncHandler(listComments));
router.post(
  '/:id/comments',
  writeLimiter,
  requireAuth,
  validate(createCommentSchema),
  asyncHandler(addComment),
);

export default router;
