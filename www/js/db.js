// Almacenamiento local con IndexedDB.
//  - store "cards": base de datos de cartas descargada de Riftcodex
//  - store "kv":    colección, mazos, partida y ajustes
const DB_NAME = 'riftpocket';
const DB_VERSION = 1;
let dbPromise = null;

function open() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('cards')) db.createObjectStore('cards', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function tx(store, mode, fn) {
  return open().then(db => new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    let result;
    Promise.resolve(fn(s)).then(r => { result = r; });
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  }));
}

function reqP(r) {
  return new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}

export const kv = {
  get: (key, fallback = null) =>
    tx('kv', 'readonly', s => reqP(s.get(key))).then(v => (v === undefined ? fallback : v)),
  set: (key, value) => tx('kv', 'readwrite', s => { s.put(value, key); }),
};

export const cardsStore = {
  all: () => tx('cards', 'readonly', s => reqP(s.getAll())),
  putMany: cards => tx('cards', 'readwrite', s => { cards.forEach(c => s.put(c)); }),
  clear: () => tx('cards', 'readwrite', s => { s.clear(); }),
};
