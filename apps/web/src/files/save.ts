import { isDesktop } from '../audio/backend';

/** Downloads a file, or asks where to save it on desktop. Returns false if cancelled. */
export async function saveFile(name: string, data: Uint8Array<ArrayBuffer>): Promise<boolean> {
  const safe = name.replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').trim() || 'openriff';
  if (isDesktop) {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke<boolean>('save_file', data, { headers: { name: encodeURIComponent(safe) } });
  }
  const url = URL.createObjectURL(new Blob([data]));
  const a = document.createElement('a');
  a.href = url;
  a.download = safe;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return true;
}
