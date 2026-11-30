// Each recording has a single metadata record and an ordered stream of chunks.
// Keep bytes in IndexedDB for WebKit ports that cannot persist Blob objects.
let connection;
function openDatabase() {
  connection ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('super-day-voice', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('drafts', { keyPath: 'scope' });
      request.result.createObjectStore('chunks', { keyPath: ['id', 'index'] });
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); connection = undefined; };
      resolve(db);
    };
    request.onerror = () => reject(request.error);
  }).catch(error => { connection = undefined; throw error; });
  return connection;
}

async function transact(stores, mode, run) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode);
    let request;
    tx.onabort = () => reject(tx.error);
    tx.oncomplete = () => resolve(request?.result);
    try { request = run(tx); }
    catch (error) { tx.abort(); reject(error); }
  });
}

const chunkRange = id => IDBKeyRange.bound([id, 0], [id, Number.MAX_SAFE_INTEGER]);
const metadata = ({ audio, ...draft }) => draft;
async function audioPart(id, index, blob) {
  return { id, index, bytes: await blob.arrayBuffer(), type: blob.type };
}
export const voiceDrafts = {
  get: scope => transact(['drafts'], 'readonly', tx => tx.objectStore('drafts').get(scope)),
  put: draft => transact(['drafts'], 'readwrite', tx => tx.objectStore('drafts').put(metadata(draft))),
  async append(id, index, blob) {
    const part = await audioPart(id, index, blob);
    return transact(['chunks'], 'readwrite', tx => tx.objectStore('chunks').put(part));
  },
  parts: id => transact(['chunks'], 'readonly', tx => tx.objectStore('chunks').getAll(chunkRange(id))),
  async finalize(draft) {
    const audio = await audioPart(draft.id, 0, draft.audio);
    return transact(['drafts', 'chunks'], 'readwrite', tx => {
      tx.objectStore('drafts').put({ ...metadata(draft), finalized: true });
      const chunks = tx.objectStore('chunks');
      chunks.delete(chunkRange(draft.id));
      chunks.put(audio);
    });
  },
  remove: ({ scope, id }) => transact(['drafts', 'chunks'], 'readwrite', tx => {
    const drafts = tx.objectStore('drafts');
    const request = drafts.get(scope);
    request.onsuccess = () => { if (request.result?.id === id) drafts.delete(scope); };
    tx.objectStore('chunks').delete(chunkRange(id));
  }),
};

// Recovering the same draft in a second tab must not duplicate processing or saves.
export function lockVoice(scope) {
  if (!navigator.locks?.request) return Promise.resolve(() => {});
  return new Promise((resolve, reject) => {
    navigator.locks.request(`super-day:voice:${scope}`, { ifAvailable: true }, lock => {
      if (!lock) { resolve(null); return; }
      return new Promise(release => resolve(release));
    }).catch(reject);
  });
}
