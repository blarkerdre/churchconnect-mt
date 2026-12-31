// Who may open the app without internet. Nothing on the device can prove a
// sign-in by itself, so offline use is tied to the account the server last
// accepted on this device (the owner of the notes kept here).

function tokenSubject(token) {
  try {
    const part = String(token || "").split(".")[1];
    const json = atob(part.replace(/-/g, "+").replace(/_/g, "/"));
    return JSON.parse(json)?.sub || null;
  } catch {
    return null;
  }
}

/**
 * The person a saved sign-in belongs to, or null when it can't be trusted
 * offline: the saved record must be whole, name the same person as its own
 * token, and be the account this device's offline copies belong to.
 */
export function offlineUserFrom(session, deviceOwnerId) {
  const user = session?.user;
  if (!user?.id || !deviceOwnerId || user.id !== deviceOwnerId) return null;
  if (!session.refresh_token || tokenSubject(session.access_token) !== user.id) return null;
  return user;
}
