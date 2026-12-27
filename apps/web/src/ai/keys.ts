import { inApp } from '../audio/backend';
import type { Connection } from './services';

const PLACE = 'openriff.ai';

/**
 * Remembers which AI is connected. In the apps, the key goes where the system keeps
 * passwords. Browsers have no such place for websites, so there it stays in this site's storage.
 */
export async function saveConnection(connection: Connection | null) {
  if (inApp) {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke('key_save', { key: connection?.key ?? '' });
  }
  if (connection) localStorage.setItem(PLACE, JSON.stringify(inApp ? { ...connection, key: '' } : connection));
  else localStorage.removeItem(PLACE);
}

export async function loadConnection(): Promise<Connection | null> {
  const saved = localStorage.getItem(PLACE);
  if (!saved) return null;
  const connection = JSON.parse(saved) as Connection;
  if (!inApp) return connection;
  const { invoke } = await import('@tauri-apps/api/core');
  return { ...connection, key: await invoke<string>('key_load') };
}
