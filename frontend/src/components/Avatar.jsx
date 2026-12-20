const PALETTES = [
  ['#2f80ed', '#7c5cff'],
  ['#16a34a', '#0ea5e9'],
  ['#f59e0b', '#ef4444'],
  ['#ec4899', '#8b5cf6'],
  ['#0d9488', '#3b82f6'],
];

/** Small deterministic hash so a user always gets the same avatar gradient. */
function hashName(name) {
  let hash = 0;
  for (let index = 0; index < name.length; index += 1) {
    hash = (hash * 31 + name.charCodeAt(index)) >>> 0;
  }
  return hash;
}

/**
 * Initials avatar. Avoids storing/serving avatar images while keeping the
 * post cards visually similar to the reference app.
 */
export default function Avatar({ name = '?', size = 44 }) {
  const safeName = String(name || '?').trim() || '?';
  const initials =
    safeName
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join('') || '?';

  const [from, to] = PALETTES[hashName(safeName) % PALETTES.length];

  return (
    <span
      className="avatar"
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        fontSize: Math.max(11, Math.round(size * 0.38)),
        background: `linear-gradient(135deg, ${from}, ${to})`,
      }}
    >
      {initials}
    </span>
  );
}
