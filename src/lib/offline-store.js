// Small on-device store (IndexedDB) for Personal Sermon Notes offline copies.
const DB_NAME = "my-sermon-notes";
const STORE = "kv";

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") { reject(new Error("No device storage")); return; }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run(mode, action) {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = action(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req?.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export const deviceStore = {
  async get(key) {
    try { return await run("readonly", (s) => s.get(key)); } catch { return undefined; }
  },
  async set(key, value) {
    await run("readwrite", (s) => s.put(value, key));
  },
  async keys() {
    try { return (await run("readonly", (s) => s.getAllKeys())) || []; } catch { return []; }
  },
  async remove(key) {
    await run("readwrite", (s) => s.delete(key));
  },
};

// The account whose copies this device holds. It lives beside the copies, so
// removing them (sign-out) removes it too.
export const DEVICE_OWNER_KEY = "device-owner";

export async function deviceOwner(store = deviceStore) {
  return (await store.get(DEVICE_OWNER_KEY)) || null;
}

/**
 * Marks this device as holding `userId`'s copies and removes anyone else's.
 * Call only once the server has accepted that person's sign-in.
 */
export async function claimDevice(userId, store = deviceStore) {
  if (!userId) return;
  try {
    if ((await deviceOwner(store)) === userId) return;
    const keys = await store.keys();
    for (const key of keys) {
      if (key !== DEVICE_OWNER_KEY && !String(key).startsWith(`${userId}:`)) await store.remove(key);
    }
    await store.set(DEVICE_OWNER_KEY, userId);
  } catch { /* device storage unavailable: offline copies simply stay off */ }
}

/** Removes every saved copy and waiting change from this device. */
export function clearDeviceStore() {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === "undefined") { resolve(); return; }
      const req = indexedDB.deleteDatabase(DB_NAME);
      req.onsuccess = req.onerror = req.onblocked = () => resolve();
    } catch { resolve(); }
  });
}
