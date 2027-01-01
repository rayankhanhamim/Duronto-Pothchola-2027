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

/**
 * Generates a random 6-digit numeric string (100000–999999),
 * avoiding any codes already present in existingSet.
 */
export function generateSixDigitCode(existingSet = new Set()) {
  for (let i = 0; i < 50; i += 1) {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    const code = String(100000 + (arr[0] % 900000));
    if (!existingSet.has(code)) {
      return code;
    }
  }
  return String(100000 + (Date.now() % 900000));
}

/**
 * Normalizes a WhatsApp number for https://wa.me/<digits> links.
 * Automatically prefixes Bangladesh country code (88) for local 11-digit 01XXXXXXXXX numbers.
 */
export function normalizeWhatsappForWaMe(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('01') && digits.length === 11) {
    return `88${digits}`;
  }
  return digits;
}

export const MESSAGE_PLACEHOLDERS = [
  { token: '[NAME]', desc: 'Runner full name' },
  { token: '[BIB NUMBER]', desc: 'Bib number' },
  { token: '[UNIC CODE]', desc: '6-digit unique code' },
  { token: '[CATEGORY]', desc: '3K or 6K' },
  { token: '[FINISH TIME]', desc: 'Finish time (min)' },
  { token: '[CERTIFICATE LINK]', desc: 'Certificate portal URL' },
  { token: '[RESULTS LINK]', desc: 'Results page URL' },
  { token: '[EVENT]', desc: 'Event name' },
  { token: '[WHATSAPP]', desc: 'Runner WhatsApp number' },
];

/**
 * Replaces template placeholders with runner-specific values.
 * Supports both [UNIC CODE] and [UNIQUE CODE] spellings.
 */
export function fillMessageTemplate(template, vars = {}) {
  const map = {
    'NAME': vars.name ?? '',
    'FULL NAME': vars.name ?? '',
    'BIB NUMBER': vars.bib ?? '',
    'BIB': vars.bib ?? '',
    'UNIC CODE': vars.code ?? '',
    'UNIQUE CODE': vars.code ?? '',
    'CODE': vars.code ?? '',
    'CATEGORY': vars.category ?? '',
    'FINISH TIME': vars.finishTime ?? '—',
    'CERTIFICATE LINK': vars.certLink ?? '',
    'RESULTS LINK': vars.resultsLink ?? '',
    'EVENT': vars.eventName ?? '',
    'WHATSAPP': vars.whatsapp ?? '',
  };

  return String(template || '').replace(/\[([^\]]+)\]/g, (match, key) => {
    const normalized = String(key).trim().toUpperCase();
    return Object.prototype.hasOwnProperty.call(map, normalized) ? map[normalized] : match;
  });
}

export function formatCountdown(targetIso, nowMs) {
  if (!targetIso) return '';
  const diffMs = new Date(targetIso).getTime() - nowMs;
  if (Number.isNaN(diffMs)) return '';
  if (diffMs <= 0) return 'Due now';
  const totalSec = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m ${secs}s`;
  return `${mins}m ${secs}s`;
}
