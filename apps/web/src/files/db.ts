import { sampleIds } from '../model/project';
import type { Project, SampleData } from '../model/types';

/** Projects are kept on this device, in the browser's (or desktop app's) database. */
export interface SavedProject {
  id: string;
  saved: number;
  project: Project;
  /** When it was put in the trash. */
  deleted?: number;
}
/** How long deleted songs can be put back. */
export const TRASH_DAYS = 30;

interface SavedSample extends SampleData {
  id: string;
  saved: number;
}

let opening: Promise<IDBDatabase> | undefined;

function open() {
  return (opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open('openriff', 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('projects', { keyPath: 'id' });
      req.result.createObjectStore('samples', { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }));
}

async function run<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>) {
  const tx = (await open()).transaction(store, mode);
  const req = fn(tx.objectStore(store));
  return new Promise<T>((resolve, reject) => {
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

export const saveProject = (project: Project) =>
  run('projects', 'readwrite', (s) => s.put({ id: project.id, saved: Date.now(), project } satisfies SavedProject));

export const saveSample = (id: string, { rate, channels }: SampleData) =>
  run('samples', 'readwrite', (s) => s.put({ id, saved: Date.now(), rate, channels } satisfies SavedSample));

const allProjects = () => run<SavedProject[]>('projects', 'readonly', (s) => s.getAll());

/** The songs, or the ones in the trash, newest first. */
export async function listProjects(deleted = false): Promise<SavedProject[]> {
  const all = (await allProjects()).filter((p) => !!p.deleted === deleted);
  return all.sort((a, b) => (b.deleted ?? b.saved) - (a.deleted ?? a.saved));
}

const put = (entry: SavedProject) => run('projects', 'readwrite', (s) => s.put(entry));

/** Changes the name, but not when the song was last worked on. */
export const renameProject = (entry: SavedProject, name: string) => put({ ...entry, project: { ...entry.project, name } });

export const trashProject = (entry: SavedProject) => put({ ...entry, deleted: Date.now() });
export const restoreProject = ({ deleted: _, ...entry }: SavedProject) => put(entry);

export async function loadSamples(project: Project): Promise<Map<string, SampleData>> {
  const out = new Map<string, SampleData>();
  for (const id of sampleIds(project)) {
    const s = await run<SavedSample | undefined>('samples', 'readonly', (st) => st.get(id));
    if (s) out.set(id, { rate: s.rate, channels: s.channels });
  }
  return out;
}

export async function deleteProject(id: string) {
  await run('projects', 'readwrite', (s) => s.delete(id));
}

/** Empties old songs from the trash, and frees recordings no project uses. Recent ones stay, since another tab may be about to save them. */
export async function cleanUp() {
  for (const p of await listProjects(true)) {
    if (Date.now() - p.deleted! > TRASH_DAYS * 24 * 3600e3) await deleteProject(p.id);
  }
  const used = new Set((await allProjects()).flatMap((p) => [...sampleIds(p.project)]));
  const ids = await run<IDBValidKey[]>('samples', 'readonly', (s) => s.getAllKeys());
  for (const id of ids as string[]) {
    if (used.has(id)) continue;
    const s = await run<SavedSample>('samples', 'readonly', (st) => st.get(id));
    if (Date.now() - s.saved > 24 * 3600e3) await run('samples', 'readwrite', (st) => st.delete(id));
  }
}
