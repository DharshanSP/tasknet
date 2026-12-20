import { useRef, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../api/client.js';
import { compressImage } from '../utils/image.js';
import { getErrorMessage } from '../utils/errors.js';
import Avatar from './Avatar.jsx';
import { CloseIcon, ImageIcon, SendIcon } from './icons.jsx';

const MAX_TEXT = 1000;

/**
 * Composer for new posts.
 * - Text and image are both optional individually, but at least one is required.
 * - Selected images are resized/compressed in the browser before upload because
 *   they are stored as base64 data URIs in MongoDB.
 * - Accepts files via the button or drag-and-drop.
 */
export default function CreatePost({ user, onCreated, focusRef }) {
  const [text, setText] = useState('');
  const [image, setImage] = useState(null);
  const [imageBusy, setImageBusy] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef(null);

  if (!user) return null;

  const canSubmit = (text.trim().length > 0 || Boolean(image)) && !submitting && !imageBusy;

  async function processFile(file) {
    if (!file) return;
    setImageBusy(true);
    try {
      const dataUrl = await compressImage(file);
      setImage(dataUrl);
    } catch (error) {
      toast.error(error.message || 'Could not process that image.');
    } finally {
      setImageBusy(false);
    }
  }

  function handleFileChange(event) {
    const file = event.target.files?.[0];
    processFile(file);
    // Reset so selecting the same file again still fires onChange.
    event.target.value = '';
  }

  function handleDrop(event) {
    event.preventDefault();
    setDragging(false);
    processFile(event.dataTransfer?.files?.[0]);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!canSubmit) return;

    setSubmitting(true);
    try {
      const payload = { text: text.trim() };
      if (image) payload.image = image;

      const { data } = await api.post('/posts', payload);
      setText('');
      setImage(null);
      onCreated(data.post);
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  }

  const remaining = text.length > MAX_TEXT - 100;

  return (
    <form
      className={`composer ${dragging ? 'composer--dragging' : ''}`}
      onSubmit={handleSubmit}
      aria-label="Create a post"
      aria-busy={submitting}
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
    >
      <div className="composer-head">
        <h2 className="composer-title">Create Post</h2>
        <span className="composer-badge">Public</span>
      </div>

      <div className="composer-body">
        <Avatar name={user.name} size={42} />
        <textarea
          ref={focusRef}
          id="composer-text"
          className="composer-input"
          value={text}
          onChange={(event) => setText(event.target.value.slice(0, MAX_TEXT))}
          placeholder={`What's on your mind, ${user.name.split(' ')[0]}?`}
          rows={3}
          maxLength={MAX_TEXT}
          aria-label="Post text"
        />
      </div>

      {image && (
        <div className="composer-media">
          <img src={image} alt="Selected attachment preview" />
          <button
            type="button"
            className="composer-media-remove"
            onClick={() => setImage(null)}
            aria-label="Remove selected image"
          >
            <CloseIcon size={16} />
          </button>
        </div>
      )}

      <div className="composer-footer">
        <div className="composer-tools">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            hidden
            onChange={handleFileChange}
          />
          <button
            type="button"
            className="composer-tool"
            onClick={() => fileInputRef.current?.click()}
            disabled={imageBusy}
          >
            <ImageIcon size={18} />
            {imageBusy ? 'Processing...' : image ? 'Replace image' : 'Add image'}
          </button>
        </div>

        <div className="composer-meta">
          <span className={`char-count ${remaining ? 'char-count--warn' : ''}`}>
            {text.length}/{MAX_TEXT}
          </span>
          <button type="submit" className="btn btn--primary btn--sm" disabled={!canSubmit}>
            {submitting ? (
              'Posting...'
            ) : (
              <>
                <SendIcon size={16} />
                Post
              </>
            )}
          </button>
        </div>
      </div>
    </form>
  );
}
