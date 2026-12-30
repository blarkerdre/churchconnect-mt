type CleanupUser = { id: string; user_metadata?: { account_type?: string } };

// Existence, not entitlement: cancelled plans and expired/blocked overrides
// still belong to real personal users whose notes must remain readable.
export async function personalAccountProtected(client: any, user: CleanupUser): Promise<boolean> {
  if (user.user_metadata?.account_type === "personal_notes") return true;

  const results = await Promise.all([
    client.from("personal_note_subscriptions").select("user_id").eq("user_id", user.id).limit(1),
    client.from("personal_note_overrides").select("user_id").eq("user_id", user.id).limit(1),
  ]);
  // Never treat an unreadable protection record as proof the account is orphaned.
  if (results.some((result) => result.error || !Array.isArray(result.data))) {
    throw new Error("Unable to verify personal account protection; cleanup skipped.");
  }
  return results.some((result) => result.data.length > 0);
}