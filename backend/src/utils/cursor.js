/**
 * Opaque cursor helpers for keyset pagination.
 * A cursor holds the last item's sort value (`v`) and id (`id`).
 */
export function encodeCursor(payload) {
  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
}

export function decodeCursor(cursor) {
  if (typeof cursor !== 'string' || !cursor) return null;

  try {
    const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
    if (!parsed || typeof parsed !== 'object') return null;
    if (parsed.v === undefined || parsed.v === null) return null;
    if (typeof parsed.id !== 'string' || !/^[a-f0-9]{24}$/i.test(parsed.id)) return null;
    return parsed;
  } catch {
    return null;
  }
}
