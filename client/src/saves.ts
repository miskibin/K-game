import type { Room } from '../../shared/room.ts';

export interface Save {
  slot: 'manual' | 'auto';
  date: number;
  camera: { x: number; z: number; d: number };
  data: ReturnType<Room['checkpoint']>;
}

// IndexedDB's structured clone preserves shared references (jobs, targets, etc.).
// Only report success once the transaction has actually committed.
function store<T>(write: boolean, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('kaptury-solo', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('matches');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      try {
        const tx = db.transaction('matches', write ? 'readwrite' : 'readonly');
        tx.onabort = () => reject(tx.error);
        const request = action(tx.objectStore('matches'));
        tx.oncomplete = () => resolve(request.result);
      } catch (e) { reject(e); } finally { db.close(); }
    };
  });
}
export const readSaves = () => store<Save[]>(false, s => s.getAll());
export const writeSave = (save: Save) => store(true, s => s.put(save, save.slot));
