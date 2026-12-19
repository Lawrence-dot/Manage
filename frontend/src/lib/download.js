// src/lib/download.js

/**
 * Download a blob (from an Axios responseType: 'blob' call) as a file.
 * Handles the object-URL lifecycle and revokes it after the click.
 *
 * @param {Blob} blob
 * @param {string} filename
 */
export function downloadBlob(blob, filename) {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Give the browser a tick to start the download before revoking
  setTimeout(() => window.URL.revokeObjectURL(url), 0);
}

/**
 * Parses the filename out of a Content-Disposition header, if present.
 * Falls back to the provided default.
 */
export function filenameFromDisposition(headers, fallback) {
  const cd = headers?.['content-disposition'] || headers?.['Content-Disposition'];
  if (!cd) return fallback;
  const match = /filename\*?=(?:UTF-8'')?["']?([^;"']+)/i.exec(cd);
  if (match && match[1]) {
    try {
      return decodeURIComponent(match[1].trim());
    } catch {
      return match[1].trim();
    }
  }
  return fallback;
}

/** Today in YYYY-MM-DD, for filenames. */
export function todayStamp() {
  return new Date().toISOString().slice(0, 10);
}