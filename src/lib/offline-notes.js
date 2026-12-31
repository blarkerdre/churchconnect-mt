// Offline rules for Personal Sermon Notes: on-device copies, changes waiting to
// be saved online, and what happens when a note was also changed elsewhere.
import { deviceStore, DEVICE_OWNER_KEY } from "@/lib/offline-store";

export const NOTE_FIELDS = ["title", "speaker", "category", "service_date", "content", "folder_id"];
export const OFFLINE_COPY_SUFFIX = " (offline copy)";

export const offlineKey = (userId, name) => `${userId}:${name}`;

export function isNetworkError(err) {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  return /failed to fetch|networkerror|load failed|network request failed|fetch failed/i.test(String(err?.message || err || ""));
}

export function newId() {
  return crypto.randomUUID();
}

export function noteFields(source) {
  const out = {};
  NOTE_FIELDS.forEach((f) => { out[f] = source?.[f] ?? null; });
  return out;
}

/** Loads fresh data and keeps a copy on the device; without internet, returns the copy. */
export async function withDeviceCopy(key, load, store = deviceStore) {
  try {
    const data = await load();
    store.set(key, data).catch(() => {});
    return data;
  } catch (err) {
    if (!isNetworkError(err)) throw err;
    // Copies are shown only for the account this device belongs to.
    const owner = await store.get(DEVICE_OWNER_KEY);
    const saved = owner && String(key).startsWith(`${owner}:`) ? await store.get(key) : undefined;
    if (saved === undefined) throw err;
    return saved;
  }
}

/** Adds a change to the waiting list, folding repeat edits of one note together. */
export function addChange(queue, change) {
  const at = change.at || new Date().toISOString();
  const existing = queue.find((c) => c.id === change.id);
  if (!existing) return [...queue, { copy_id: newId(), ...change, at }];
  return queue.map((c) => (c === existing ? { ...c, fields: { ...c.fields, ...change.fields }, at } : c));
}

/** What the person should see: saved notes with their waiting changes applied. */
export function applyChanges(notes, queue, userId) {
  if (!queue.length) return notes;
  const byId = new Map(notes.map((n) => [n.id, n]));
  const added = [];
  queue.forEach((c) => {
    const current = byId.get(c.id);
    if (current) {
      byId.set(c.id, { ...current, ...c.fields, _pending: true });
    } else {
      const note = { id: c.id, user_id: userId, tenant_id: c.tenant_id ?? null, created_at: c.at, updated_at: c.at, ...c.fields, _pending: true };
      byId.set(c.id, note);
      added.push(c.id);
    }
  });
  const addedSet = new Set(added);
  return [...added.map((id) => byId.get(id)), ...notes.map((n) => byId.get(n.id)).filter((n) => !addedSet.has(n.id))];
}

/**
 * What to remember about access for offline use. A free trial, a plan set to end
 * or a time-limited grant stops allowing edits offline on its last day.
 */
export function accessSnapshot({ canWrite, church, superAdmin, status }) {
  let validUntil = null;
  if (canWrite && !church && !superAdmin) {
    const sub = status?.subscription;
    const planActive = status?.plan_active ?? !!status?.active;
    if (planActive) {
      const cardlessTrial = sub?.status === "trialing" && !sub?.has_stripe_subscription;
      if (cardlessTrial || sub?.has_stripe_subscription || sub?.cancel_at_period_end) validUntil = sub?.current_period_end || null;
    } else if (status?.override?.mode === "grant") {
      validUntil = status.override.expires_at || null;
    }
  }
  return { canWrite: !!canWrite, validUntil, savedAt: new Date().toISOString() };
}

export function offlineCanWrite(snapshot, now = new Date()) {
  if (!snapshot?.canWrite) return false;
  if (!snapshot.validUntil) return true;
  return now.getTime() < Date.parse(snapshot.validUntil);
}

// ---- Waiting list on the device ----

let chain = Promise.resolve();
function inTurn(task) {
  const result = chain.then(task);
  chain = result.catch(() => {});
  return result;
}

export async function readQueue(userId, store = deviceStore) {
  return (await store.get(offlineKey(userId, "queue"))) || [];
}

export function queueChange(userId, change, store = deviceStore) {
  return inTurn(async () => {
    const next = addChange(await readQueue(userId, store), change);
    await store.set(offlineKey(userId, "queue"), next);
    return next;
  });
}

/** Removes a saved change, or re-bases it when it was edited again while saving. */
function settleChange(userId, pushed, serverUpdatedAt, store) {
  return inTurn(async () => {
    const queue = await readQueue(userId, store);
    const next = [];
    queue.forEach((c) => {
      if (c.id !== pushed.id) { next.push(c); return; }
      if (c.at === pushed.at) return;
      next.push({ ...c, type: "update", base_updated_at: serverUpdatedAt || null, copy_id: newId() });
    });
    await store.set(offlineKey(userId, "queue"), next);
    return next;
  });
}

function problem(error) {
  if (isNetworkError(error)) return "offline";
  if (error?.code === "42501" || /row-level security|permission denied/i.test(error?.message || "")) return "blocked";
  return "failed";
}

// A folder removed on another device must not stop the note being saved.
async function withFolderFallback(fields, send) {
  let res = await send(fields);
  if (res.error?.code === "23503" && fields.folder_id) res = await send({ ...fields, folder_id: null });
  return res;
}

async function pushChange(userId, change, client) {
  const table = () => client.from("sermon_notes");
  const insert = (id, fields) =>
    withFolderFallback(fields, (f) =>
      table().insert({ id, user_id: userId, tenant_id: change.tenant_id ?? null, ...f }).select("updated_at").maybeSingle());

  if (change.type === "create") {
    const { data, error } = await insert(change.id, change.fields);
    if (error && error.code !== "23505") return { outcome: problem(error) };
    return { outcome: "saved", updatedAt: data?.updated_at };
  }

  const { data: row, error: readError } = await table().select("id, updated_at").eq("id", change.id).eq("user_id", userId).maybeSingle();
  if (readError) return { outcome: problem(readError) };

  const changedElsewhere = row && change.base_updated_at && Date.parse(row.updated_at) !== Date.parse(change.base_updated_at);
  if (!row || changedElsewhere) {
    // Never overwrite the other device's version: keep the offline one as its own note.
    const fields = row
      ? { ...change.fields, title: `${change.fields.title || "Untitled"}${OFFLINE_COPY_SUFFIX}` }
      : change.fields;
    const { error } = await insert(change.copy_id, fields);
    if (error && error.code !== "23505") return { outcome: problem(error) };
    return { outcome: "copied", updatedAt: row?.updated_at };
  }

  const { data, error } = await withFolderFallback(change.fields, (f) =>
    table().update(f).eq("id", change.id).eq("user_id", userId).eq("updated_at", row.updated_at).select("updated_at").maybeSingle());
  if (error) return { outcome: problem(error) };
  if (!data) {
    // The note changed between the read and write. Keep both versions here too.
    const fields = { ...change.fields, title: `${change.fields.title || "Untitled"}${OFFLINE_COPY_SUFFIX}` };
    const copied = await insert(change.copy_id, fields);
    if (copied.error && copied.error.code !== "23505") return { outcome: problem(copied.error) };
    return { outcome: "copied" };
  }
  return { outcome: "saved", updatedAt: data?.updated_at };
}

/** Saves waiting changes online, oldest first; stops at the first one that can't be saved yet. */
export async function syncQueue(userId, client, store = deviceStore) {
  const result = { saved: 0, copied: 0, stopped: null, remaining: 0 };
  let queue = await readQueue(userId, store);
  let guard = queue.length + 5;
  while (queue.length && guard-- > 0) {
    const change = queue[0];
    let pushed;
    try {
      pushed = await pushChange(userId, change, client);
    } catch (err) {
      pushed = { outcome: problem(err) };
    }
    if (pushed.outcome !== "saved" && pushed.outcome !== "copied") { result.stopped = pushed.outcome; break; }
    if (pushed.outcome === "copied") result.copied += 1; else result.saved += 1;
    queue = await settleChange(userId, change, pushed.updatedAt, store);
  }
  result.remaining = queue.length;
  return result;
}
