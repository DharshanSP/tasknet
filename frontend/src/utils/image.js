const MAX_DIMENSION = 1080;
const TARGET_BYTES = 600 * 1024;
const HARD_LIMIT_BYTES = 1_150_000;
const START_QUALITY = 0.76;

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();

    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('That file could not be read as an image.'));
    };
    image.src = objectUrl;
  });
}

/** Approximate decoded byte length of a base64 data URI. */
function dataUriBytes(dataUrl) {
  const base64 = dataUrl.split(',')[1] || '';
  return Math.floor((base64.length * 3) / 4);
}

/**
 * Resizes and re-encodes a user-selected image in the browser before upload.
 *
 * Images are stored as base64 strings in MongoDB, so keeping them small is
 * important for feed payload size and document limits. Output is always JPEG,
 * at most 1080px on the longest side and close to 600KB.
 */
export async function compressImage(file) {
  if (!file || !file.type.startsWith('image/')) {
    throw new Error('Please choose an image file.');
  }
  if (file.size > 12 * 1024 * 1024) {
    throw new Error('That image is larger than 12MB. Please pick a smaller one.');
  }

  const image = await loadImage(file);
  const scale = Math.min(1, MAX_DIMENSION / Math.max(image.naturalWidth, image.naturalHeight));
  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const context = canvas.getContext('2d');
  if (!context) throw new Error('Your browser could not process the image.');

  // JPEG has no alpha channel; fill with white for transparent PNG/WebP images.
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, height);
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, width, height);

  let quality = START_QUALITY;
  let dataUrl = canvas.toDataURL('image/jpeg', quality);

  while (dataUriBytes(dataUrl) > TARGET_BYTES && quality > 0.38) {
    quality = Math.max(0.38, quality - 0.1);
    dataUrl = canvas.toDataURL('image/jpeg', quality);
  }

  if (dataUriBytes(dataUrl) > HARD_LIMIT_BYTES) {
    throw new Error('That image is too detailed to compress. Please pick a smaller image.');
  }

  return dataUrl;
}
