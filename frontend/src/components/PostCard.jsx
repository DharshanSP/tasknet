import { useState } from 'react';
import toast from 'react-hot-toast';
import { timeAgo } from '../utils/time.js';
import Avatar from './Avatar.jsx';
import CommentSection from './CommentSection.jsx';
import { CommentIcon, HeartIcon, ShareIcon } from './icons.jsx';

/** Builds the "Liked by @a, @b and 3 others" line from stored usernames. */
function describeLikes(likedBy) {
  const unique = [...new Set(likedBy)];
  if (unique.length === 0) return '';
  if (unique.length === 1) return `Liked by @${unique[0]}`;
  if (unique.length === 2) return `Liked by @${unique[0]} and @${unique[1]}`;

  const others = unique.length - 2;
  return `Liked by @${unique[0]}, @${unique[1]} and ${others} ${others === 1 ? 'other' : 'others'}`;
}

/**
 * A single feed post: author, text and/or image, like button, comment thread
 * and share action. Like state is updated optimistically by the parent feed.
 */
export default function PostCard({
  post,
  currentUser,
  onToggleLike,
  onRequireAuth,
  onCommentAdded,
}) {
  const [commentsOpen, setCommentsOpen] = useState(false);
  const likedBy = post.likedBy || [];
  const likedLabel = describeLikes(likedBy);

  function handleLike() {
    if (!currentUser) {
      onRequireAuth('like posts');
      return;
    }
    onToggleLike(post.id);
  }

  async function handleShare() {
    const url = `${window.location.origin}/#post-${post.id}`;
    const shareData = {
      title: `Post by ${post.author.name} on TaskNet`,
      text: post.text ? post.text.slice(0, 140) : 'Check out this post on TaskNet',
      url,
    };

    try {
      if (
        typeof navigator.share === 'function' &&
        /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)
      ) {
        await navigator.share(shareData);
        return;
      }
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        toast.success('Post link copied');
        return;
      }
      window.prompt('Copy this post link:', url);
    } catch (error) {
      if (error?.name !== 'AbortError') {
        toast.error('Could not share this post.');
      }
    }
  }

  return (
    <article className="post-card" id={`post-${post.id}`} aria-label={`Post by ${post.author.name}`}>
      <header className="post-head">
        <Avatar name={post.author.name} size={44} />
        <div className="post-author-info">
          <div className="post-author-line">
            <span className="post-author-name">{post.author.name}</span>
            <span className="post-author-username">@{post.author.username}</span>
          </div>
          <time
            className="post-time"
            dateTime={post.createdAt}
            title={new Date(post.createdAt).toLocaleString()}
          >
            {timeAgo(post.createdAt)}
          </time>
        </div>
      </header>

      {post.text ? <p className="post-text">{post.text}</p> : null}

      {post.image ? (
        <div className="post-image-wrap">
          <img
            className="post-image"
            src={post.image}
            alt={
              post.text
                ? `Image shared by ${post.author.name}`
                : `Image post by ${post.author.name}`
            }
            loading="lazy"
          />
        </div>
      ) : null}

      {likedLabel ? (
        <p className="post-liked-by">
          <HeartIcon size={13} filled />
          <span>{likedLabel}</span>
        </p>
      ) : null}

      <div className="post-actions">
        <button
          type="button"
          className={`post-action post-action--like ${post.isLiked ? 'post-action--active' : ''}`}
          onClick={handleLike}
          aria-pressed={Boolean(post.isLiked)}
          aria-label={post.isLiked ? 'Unlike this post' : 'Like this post'}
        >
          <HeartIcon size={19} filled={Boolean(post.isLiked)} />
          <span className="post-action-count">{post.likesCount}</span>
        </button>

        <button
          type="button"
          className={`post-action post-action--comment ${commentsOpen ? 'post-action--open' : ''}`}
          onClick={() => setCommentsOpen((open) => !open)}
          aria-expanded={commentsOpen}
          aria-label={commentsOpen ? 'Hide comments' : `Show comments (${post.commentsCount})`}
        >
          <CommentIcon size={19} />
          <span className="post-action-count">{post.commentsCount}</span>
        </button>

        <button
          type="button"
          className="post-action post-action--share"
          onClick={handleShare}
          aria-label="Share this post"
        >
          <ShareIcon size={18} />
        </button>
      </div>

      {commentsOpen ? (
        <CommentSection
          postId={post.id}
          initialComments={post.comments || []}
          currentUser={currentUser}
          onCommentAdded={onCommentAdded}
        />
      ) : null}
    </article>
  );
}
