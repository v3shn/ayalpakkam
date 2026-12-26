/**
 * Stores a notification. The app shows it in the reader's own language, so only
 * the kind and the values are saved, not a finished sentence.
 *
 * To add SMS, WhatsApp or push, send it from here as well.
 */
export async function notify(db, userIds, kind, params = {}, link = null) {
  for (const userId of new Set([userIds].flat().filter(Boolean))) {
    await db.query('INSERT INTO notifications (user_id, kind, params, link) VALUES ($1, $2, $3, $4)', [
      userId, kind, JSON.stringify(params), link,
    ]);
  }
}

export async function coordinatorIds(db, wardId) {
  const rows = await db.query("SELECT id FROM users WHERE ward_id = $1 AND role = 'coordinator'", [wardId]);
  return rows.map((row) => row.id);
}
