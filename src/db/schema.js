export const DB_NAME = 'room-forge';
export const DB_VERSION = 2;
export const STORE_NAMES = ['projects', 'geometry', 'objects', 'revisions', 'vaultState'];

export function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      const tx = request.transaction;
      const definitions = {
        projects: [['byKind', 'kind'], ['byProject', 'projectId'], ['byUpdated', 'updatedAt'], ['byFloor', 'floorId']],
        geometry: [['byKind', 'kind'], ['byProject', 'projectId'], ['byFloor', 'floorId'], ['byRoom', 'roomId'], ['byWall', 'wallId']],
        objects: [['byKind', 'kind'], ['byProject', 'projectId'], ['byFloor', 'floorId'], ['byLayout', 'layoutId'], ['byRoom', 'roomId'], ['byGroup', 'groupId']],
        revisions: [['byProjectSeq', ['projectId', 'seq']], ['byKind', 'kind'], ['byCreated', 'createdAt']],
        vaultState: [['byKind', 'kind'], ['byNextAttempt', 'nextAttempt']]
      };
      for (const name of STORE_NAMES) {
        const store = db.objectStoreNames.contains(name) ? tx.objectStore(name) : db.createObjectStore(name, { keyPath: name === 'vaultState' ? 'key' : 'id' });
        for (const [index, keyPath] of definitions[name]) if (!store.indexNames.contains(index)) store.createIndex(index, keyPath, { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Database upgrade is blocked by another open ROOM-FORGE tab'));
  });
}