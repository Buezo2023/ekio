import type { AppState } from '../types';
import { sanitizeState } from './storage';
import { loadRecording, saveRecording } from './vault';

const FORMAT = 'wca-phonics-backup';
const INVALID = 'El archivo no es un respaldo válido de ekio.';

export interface BackupContents {
  state: AppState;
  recordings: Record<string, Blob>;
  exportedAt: number | null;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

function base64ToBlob(data: string, type: string): Blob {
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type });
}

/** One JSON file with the progress and every Voice Lab recording (base64), so a new device gets everything back. */
export async function createBackup(state: AppState): Promise<{ blob: Blob; recordings: number; missing: number }> {
  const recordings: Record<string, { type: string; data: string }> = {};
  let missing = 0;
  for (const entry of state.voiceLab) {
    const audio = await loadRecording(entry.id);
    if (!audio) {
      missing += 1;
      continue;
    }
    recordings[entry.id] = { type: audio.type || 'audio/webm', data: await blobToBase64(audio) };
  }
  const payload = { format: FORMAT, formatVersion: 1, app: 'ekio', exportedAt: Date.now(), state, recordings };
  return {
    blob: new Blob([JSON.stringify(payload)], { type: 'application/json' }),
    recordings: Object.keys(recordings).length,
    missing,
  };
}

/** Reads a backup file: the current format (progress + recordings) or an older progress-only JSON. */
export function parseBackup(raw: string): BackupContents {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error(INVALID);
  }
  const wrapper = isRecord(parsed) && parsed.format === FORMAT ? parsed : null;
  const source = wrapper ? wrapper.state : parsed;
  const state = isRecord(source) && isRecord(source.profile) ? sanitizeState(source) : null;
  if (!state) throw new Error(INVALID);

  const recordings: Record<string, Blob> = {};
  if (wrapper && isRecord(wrapper.recordings)) {
    for (const [id, item] of Object.entries(wrapper.recordings)) {
      if (!isRecord(item) || typeof item.data !== 'string') continue;
      try {
        recordings[id] = base64ToBlob(item.data, typeof item.type === 'string' ? item.type : 'audio/webm');
      } catch {
        // A damaged recording does not invalidate the rest of the backup.
      }
    }
  }
  const exportedAt = wrapper && typeof wrapper.exportedAt === 'number' && Number.isFinite(wrapper.exportedAt) ? wrapper.exportedAt : null;
  return { state, recordings, exportedAt };
}

/**
 * Writes the backup's recordings to this device and marks entries whose audio
 * exists nowhere (old progress-only backups) so they stop counting as evidence.
 */
export async function restoreBackup(contents: BackupContents): Promise<AppState> {
  for (const [id, blob] of Object.entries(contents.recordings)) {
    try {
      await saveRecording(id, blob);
    } catch {
      // Checked below: the entry is marked as having no audio.
    }
  }
  const voiceLab = await Promise.all(
    contents.state.voiceLab.map(async (entry) => {
      if (entry.audioSaved === false) return entry;
      const stored = await loadRecording(entry.id);
      return stored ? entry : { ...entry, audioSaved: false };
    }),
  );
  return { ...contents.state, voiceLab };
}
