/**
 * Elapsed time utilities.
 * All Finish Times shown in UI & Certificates are ELAPSED DURATION IN MINUTES,
 * NEVER wall-clock time (e.g., never "4:14 PM").
 */

export function formatElapsedTime(seconds, format = 'mm:ss_min') {
  if (seconds === null || seconds === undefined || Number.isNaN(Number(seconds))) {
    return '—';
  }
  const safe = Math.max(0, Math.round(Number(seconds)));
  const totalMinutes = Math.floor(safe / 60);
  const secs = safe % 60;
  const mm = String(totalMinutes).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');

  if (format === 'words') {
    return `${totalMinutes} min ${ss} sec`;
  }
  if (format === 'mm:ss') {
    return `${mm}:${ss}`;
  }
  // Default: 'mm:ss_min'
  return `${mm}:${ss} min`;
}

export function formatPace(paceSecPerKm) {
  if (paceSecPerKm === null || paceSecPerKm === undefined || Number.isNaN(Number(paceSecPerKm))) {
    return '—';
  }
  const safe = Math.max(0, Math.round(Number(paceSecPerKm)));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')} /km`;
}

/**
 * Formats a Date/ISO string for <input type="datetime-local" step="1">
 * in the user's local timezone.
 */
export function toDateTimeLocalInput(isoString) {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/**
 * Converts a local <input type="datetime-local"> string into UTC ISO string.
 */
export function fromDateTimeLocalInput(localStr) {
  if (!localStr) return null;
  const d = new Date(localStr);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

/**
 * Computes elapsed seconds from a start timestamp ISO string and an end timestamp (ms).
 */
export function elapsedSecondsBetween(startIso, endMs) {
  if (!startIso) return null;
  const startMs = new Date(startIso).getTime();
  if (Number.isNaN(startMs)) return null;
  return Math.max(0, (endMs - startMs) / 1000);
}

/**
 * Formats a clock timestamp strictly for Admin's internal reference/audit log.
 */
export function formatAdminClock(isoString) {
  if (!isoString) return '—';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

export function formatOfficialDate(isoString) {
  if (!isoString) return '—';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function normalizeHex(value, fallback = '#0E473A') {
  const cleaned = String(value || '').trim();
  if (/^#[0-9A-Fa-f]{6}$/.test(cleaned)) {
    return cleaned.toUpperCase();
  }
  return fallback;
}

export function isValidHex(value) {
  return /^#[0-9A-Fa-f]{6}$/.test(String(value || '').trim());
}

/**
 * Simple CSV cell escaping for safe spreadsheet export (Google Sheets / Excel).
 */
export function csvEscape(value) {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadTextFile(filename, content, mimeType = 'text/csv;charset=utf-8;') {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Generates a short URL-safe random token for volunteer checker links.
 */
export function generateToken(length = 10) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  const arr = new Uint8Array(length);
  crypto.getRandomValues(arr);
  return Array.from(arr, (n) => chars[n % chars.length]).join('');
}

/**
 * Generates a unique client event ID (only guards against silent double-upload
 * during offline network retries, NOT against duplicate bib numbers).
 */
export function generateEventId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `evt-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
