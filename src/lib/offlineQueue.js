/**
 * Silent offline queue backed by browser localStorage.
 * Requires ZERO user permissions or popups — works even if internet drops completely.
 */

function queueKey(token) {
  return `marathon_queue_${token || 'default'}`;
}

export function readQueue(token) {
  try {
    const raw = localStorage.getItem(queueKey(token));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeQueue(token, items) {
  try {
    localStorage.setItem(queueKey(token), JSON.stringify(items));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function enqueueTap(token, entry) {
  const current = readQueue(token);
  const next = [entry, ...current];
  writeQueue(token, next);
  return next;
}

export function updateTap(token, eventId, patch) {
  const current = readQueue(token);
  const next = current.map((item) =>
    item.eventId === eventId ? { ...item, ...patch } : item
  );
  writeQueue(token, next);
  return next;
}

export function getPendingCount(items) {
  return items.filter((i) => !i.synced).length;
}
