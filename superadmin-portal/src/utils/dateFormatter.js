/**
 * Format a UTC or SQL timestamp into the user's local timezone (e.g. IST).
 */
export function formatTimestamp(value, { dateOnly = false } = {}) {
  if (!value) return '—';
  const raw = String(value).trim();
  if (!raw) return '—';

  // Normalize naive SQL/ISO timestamps ('YYYY-MM-DD HH:MM:SS' or 'YYYY-MM-DDTHH:MM:SS') as UTC
  let normalized = raw.includes('T') ? raw : raw.replace(' ', 'T');
  const timePart = normalized.split('T')[1] || '';
  if (normalized.includes('T') && !normalized.endsWith('Z') && !timePart.includes('+') && !timePart.includes('-')) {
    normalized += 'Z';
  }

  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) {
    return raw;
  }

  if (dateOnly) {
    return parsed.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  }

  return parsed.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true
  });
}
