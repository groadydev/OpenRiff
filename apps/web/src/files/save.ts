import { inApp, isPhone } from '../audio/backend';

const PIECE = 768 * 1024;

const base64 = (data: Uint8Array<ArrayBuffer>) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve((reader.result as string).split(',')[1] ?? '');
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(new Blob([data]));
});

/** Downloads a file, or asks where to save it in the apps. Returns false if cancelled. */
export async function saveFile(name: string, data: Uint8Array<ArrayBuffer>): Promise<boolean> {
  const safe = name.replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').trim() || 'openriff';
  if (inApp) {
    const { invoke } = await import('@tauri-apps/api/core');
    if (isPhone) {
      for (let at = 0; at === 0 || at < data.length; at += PIECE) {
        await invoke('save_piece', { piece: await base64(data.subarray(at, at + PIECE)), first: at === 0 });
      }
      return invoke<boolean>('save_file', { name: safe });
    }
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
