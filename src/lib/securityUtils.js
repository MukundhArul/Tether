/**
 * Security utilities for URL validation and CSV export sanitization.
 */

const FORMULA_PREFIX_RE = /^[\t\r ]*[=+\-@]/;

/**
 * Check if a URL uses a safe http: or https: scheme.
 */
export function isSafeHttpUrl(value) {
  if (!value || typeof value !== 'string') return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Validate and normalize an optional URL input.
 * Returns { valid: true, url: string | null } or { valid: false, error: string }.
 */
export function validateOptionalHttpUrl(value) {
  const trimmed = (value || '').trim();
  if (!trimmed) {
    return { valid: true, url: null };
  }
  if (!isSafeHttpUrl(trimmed)) {
    return { valid: false, error: 'Enter a valid http:// or https:// URL' };
  }
  return { valid: true, url: trimmed };
}

/**
 * Sanitize a cell for safe CSV export (prevents CSV/spreadsheet formula injection).
 */
export function sanitizeCsvCell(value) {
  const str = value === null || value === undefined ? '' : String(value);
  const safe = FORMULA_PREFIX_RE.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}
