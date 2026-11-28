/** Starts a download of `blob` as `name`. */
export function saveFile(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  // Safari and Firefox need the anchor in the document, and the URL alive until the download starts.
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

const AUDIO_EXTENSIONS: Record<string, string> = { 'audio/webm': 'webm', 'audio/mp4': 'm4a', 'audio/ogg': 'ogg', 'audio/mpeg': 'mp3', 'audio/wav': 'wav' };

/** File extension for a recording's MIME type ("audio/webm;codecs=opus" → "webm"). */
export const audioExtension = (type: string): string => AUDIO_EXTENSIONS[type.split(';')[0].trim()] ?? 'webm';
