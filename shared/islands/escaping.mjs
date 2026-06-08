export function normaliseText(value, fallback) {
  if (value === undefined || value === null || String(value).length === 0) {
    return fallback
  }

  return String(value)
}

export function escapeText(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}

export function escapeAttribute(value) {
  return escapeText(value)
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}
