import mongoose from 'mongoose';

/**
 * posts collection.
 *
 * Likes and comments are embedded in the post document (keeping the project to
 * two collections). Each like/comment stores the author's username alongside
 * the user reference so the UI can show who liked or commented without extra
 * lookups.
 */
const likeSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    username: { type: String, required: true },
  },
  { _id: false },
);

const commentSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  username: { type: String, required: true },
  text: { type: String, required: true, trim: true, maxlength: 300 },
  createdAt: { type: Date, default: Date.now },
});

const postSchema = new mongoose.Schema(
  {
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    authorName: { type: String, required: true, trim: true },
    authorUsername: { type: String, required: true, trim: true, lowercase: true, index: true },
    text: { type: String, trim: true, maxlength: 1000, default: '' },
    image: { type: String, default: null },
    likes: { type: [likeSchema], default: [] },
    likesCount: { type: Number, default: 0, min: 0 },
    comments: { type: [commentSchema], default: [] },
    commentsCount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true },
);

// Indexes backing the cursor-paginated feed sorts and author filters.
postSchema.index({ createdAt: -1, _id: -1 });
postSchema.index({ likesCount: -1, _id: -1 });
postSchema.index({ commentsCount: -1, _id: -1 });
postSchema.index({ authorUsername: 1, createdAt: -1 });

export function serializeComment(comment) {
  return {
    id: comment._id.toString(),
    username: comment.username,
    text: comment.text,
    createdAt: comment.createdAt,
  };
}

/**
 * Feed representation of a post.
 * Includes the viewer's like state and only the two most recent comments as a
 * preview; the full list is fetched from GET /api/posts/:id/comments.
 */
postSchema.methods.toPublicJSON = function toPublicJSON(viewerId) {
  const viewer = viewerId ? viewerId.toString() : null;
  return {
    id: this._id.toString(),
    author: {
      id: this.author.toString(),
      name: this.authorName,
      username: this.authorUsername,
    },
    text: this.text,
    image: this.image,
    likesCount: this.likesCount,
    commentsCount: this.commentsCount,
    likedBy: this.likes.map((like) => like.username),
    isLiked: viewer ? this.likes.some((like) => like.user.toString() === viewer) : false,
    comments: this.comments.slice(-2).map(serializeComment),
    createdAt: this.createdAt,
  };
};

export const Post = mongoose.model('Post', postSchema);
