import { z } from 'zod';

const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, 'Username must be at least 3 characters')
  .max(20, 'Username must be at most 20 characters')
  .regex(/^[a-z0-9_]+$/, 'Username can only contain letters, numbers and underscores');

export const signupSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(50, 'Name is too long'),
  username: usernameSchema,
  email: z.string().trim().toLowerCase().email('Enter a valid email address').max(254),
  password: z
    .string()
    .min(6, 'Password must be at least 6 characters')
    .max(72, 'Password is too long'),
});

export const loginSchema = z
  .object({
    email: z.string().trim().toLowerCase().email('Enter a valid email address').optional(),
    username: usernameSchema.optional(),
    password: z.string().min(1, 'Password is required').max(72),
  })
  .refine((value) => Boolean(value.email || value.username), {
    message: 'Email or username is required',
    path: ['email'],
  });

const IMAGE_DATA_URI = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
const MAX_IMAGE_BYTES = 1_200_000;

export const createPostSchema = z
  .object({
    text: z
      .string()
      .trim()
      .max(1000, 'Post text must be at most 1000 characters')
      .optional(),
    image: z.string().max(1_700_000, 'Image is too large').nullable().optional(),
  })
  .superRefine((value, ctx) => {
    const text = value.text || '';
    const image = value.image || '';

    // At least one of text or image is required.
    if (!text && !image) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['text'],
        message: 'Add some text or an image',
      });
      return;
    }

    if (image) {
      if (!IMAGE_DATA_URI.test(image)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['image'],
          message: 'Image must be a PNG, JPEG or WebP data URI',
        });
        return;
      }
      const base64 = image.split(',')[1] || '';
      const bytes = Math.floor((base64.length * 3) / 4);
      if (bytes > MAX_IMAGE_BYTES) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['image'],
          message: 'Image is too large (max 1.2MB)',
        });
      }
    }
  })
  .transform((value) => ({
    text: (value.text || '').trim(),
    image: value.image || null,
  }));

export const createCommentSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, 'Comment cannot be empty')
    .max(300, 'Comment must be at most 300 characters'),
});

export const feedQuerySchema = z.object({
  cursor: z.string().max(600).optional(),
  limit: z.coerce.number().int().min(1).max(20).default(6),
  sort: z.enum(['latest', 'liked', 'commented']).default('latest'),
  q: z.string().trim().max(100).optional(),
  author: z.enum(['me']).optional(),
});

export const commentsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  after: z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid comment cursor').optional(),
});
