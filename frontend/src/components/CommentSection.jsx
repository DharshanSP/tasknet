import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../api/client.js';
import { getErrorMessage } from '../utils/errors.js';
import { timeAgo } from '../utils/time.js';
import Avatar from './Avatar.jsx';
import { Spinner } from './Loader.jsx';
import { SendIcon } from './icons.jsx';

const PAGE_SIZE = 50;
const MAX_COMMENT = 300;

/**
 * Comment thread shown under a post.
 * - The feed ships the two newest comments as a preview; opening the thread
 *   immediately shows that preview, then replaces it with the full first page.
 * - New comments are appended optimistically and rolled back on failure.
 */
export default function CommentSection({
  postId,
  initialComments = [],
  currentUser,
  onCommentAdded,
}) {
  const [comments, setComments] = useState(initialComments);
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);

  const loadFirstPage = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const { data } = await api.get(`/posts/${postId}/comments`, {
        params: { limit: PAGE_SIZE },
      });
      setComments(data.comments);
      setHasMore(Boolean(data.hasMore));
      setNextCursor(data.nextCursor || null);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [postId]);

  useEffect(() => {
    loadFirstPage();
  }, [loadFirstPage]);

  async function loadMore() {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const { data } = await api.get(`/posts/${postId}/comments`, {
        params: { limit: PAGE_SIZE, after: nextCursor },
      });
      setComments((previous) => {
        const seen = new Set(previous.map((comment) => comment.id));
        return [...previous, ...data.comments.filter((comment) => !seen.has(comment.id))];
      });
      setHasMore(Boolean(data.hasMore));
      setNextCursor(data.nextCursor || null);
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setLoadingMore(false);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const value = text.trim();
    if (!value || sending || !currentUser) return;

    // Optimistic append so the comment appears instantly for the author.
    const tempId = `temp-${Date.now()}`;
    const optimistic = {
      id: tempId,
      username: currentUser.username,
      text: value,
      createdAt: new Date().toISOString(),
      pending: true,
    };
    setComments((previous) => [...previous, optimistic]);
    setText('');
    setSending(true);

    try {
      const { data } = await api.post(`/posts/${postId}/comments`, { text: value });
      setComments((previous) =>
        previous.map((comment) => (comment.id === tempId ? data.comment : comment)),
      );
      onCommentAdded?.(postId, data.comment, data.commentsCount);
    } catch (error) {
      setComments((previous) => previous.filter((comment) => comment.id !== tempId));
      setText(value);
      toast.error(getErrorMessage(error));
    } finally {
      setSending(false);
    }
  }

  const showEmpty = !loading && !loadError && comments.length === 0;

  return (
    <section className="comments" aria-label="Comments">
      {loading && comments.length === 0 ? (
        <div className="comments-loading">
          <Spinner size={18} label="Loading comments" />
        </div>
      ) : null}

      {loadError ? (
        <div className="comments-error" role="alert">
          <span>Couldn&apos;t load all comments.</span>
          <button type="button" className="comments-retry" onClick={loadFirstPage}>
            Retry
          </button>
        </div>
      ) : null}

      {showEmpty ? <p className="comments-empty">No comments yet. Start the conversation.</p> : null}

      {comments.length > 0 ? (
        <ul className="comments-list">
          {comments.map((comment) => (
            <li
              key={comment.id}
              className={`comment ${comment.pending ? 'comment--pending' : ''}`}
            >
              <Avatar name={comment.username} size={30} />
              <div className="comment-bubble">
                <div className="comment-meta">
                  <span className="comment-username">@{comment.username}</span>
                  <span className="comment-time">
                    {comment.pending ? 'sending...' : timeAgo(comment.createdAt)}
                  </span>
                </div>
                <p className="comment-text">{comment.text}</p>
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      {hasMore ? (
        <button
          type="button"
          className="comments-more"
          onClick={loadMore}
          disabled={loadingMore}
        >
          {loadingMore ? 'Loading...' : 'Load earlier comments'}
        </button>
      ) : null}

      {currentUser ? (
        <form className="comment-form" onSubmit={handleSubmit}>
          <input
            className="input"
            type="text"
            value={text}
            onChange={(event) => setText(event.target.value.slice(0, MAX_COMMENT))}
            placeholder="Write a comment..."
            maxLength={MAX_COMMENT}
            aria-label="Write a comment"
          />
          <button
            type="submit"
            className="comment-send"
            disabled={!text.trim() || sending}
            aria-label="Send comment"
          >
            <SendIcon size={17} />
          </button>
        </form>
      ) : (
        <p className="comments-login">
          <Link to="/login">Log in</Link> to join the conversation.
        </p>
      )}
    </section>
  );
}
