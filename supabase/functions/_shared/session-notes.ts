// Meeting report notes live in the server-only attendance_session_reports
// table (a trigger moves them off attendance_sessions). Backups put them back
// on the meeting rows so a restore or import keeps them.
// deno-lint-ignore no-explicit-any
export async function withSessionNotes(admin: any, tenantId: string, table: string, rows: any[]): Promise<any[]> {
  if (table !== "attendance_sessions" || rows.length === 0) return rows;
  const notes = new Map<string, string>();
  const size = 1000;
  let last: string | null = null;
  for (;;) {
    let q = admin
      .from("attendance_session_reports")
      .select("session_id, notes")
      .eq("tenant_id", tenantId)
      .order("session_id")
      .limit(size);
    if (last) q = q.gt("session_id", last);
    const { data, error } = await q;
    if (error) throw new Error(`Could not read meeting notes: ${error.message}`);
    for (const r of data || []) notes.set(r.session_id, r.notes);
    if (!data || data.length < size) break;
    last = data[data.length - 1].session_id;
  }
  return rows.map((r) => (notes.has(r.id) ? { ...r, notes: notes.get(r.id) } : r));
}
