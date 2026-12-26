import { config } from './config.js';
import { HttpError } from './http.js';
import { rankVolunteers } from './matching.js';
import { coordinatorIds, notify } from './notify.js';
import { clockToMinutes, localDay, localMinutes } from './time.js';
import { wardVolunteers } from './volunteers.js';

const VOLUNTEERS_PER_ALERT = 3;

const addEvent = (db, alertId, kind, actorId = null, at = new Date()) =>
  db.query('INSERT INTO alert_events (alert_id, kind, actor_id, created_at) VALUES ($1, $2, $3, $4)', [
    alertId, kind, actorId, at.toISOString(),
  ]);

/** The elder says they are fine. Closes today's alert if there is one. */
export async function checkIn(db, elder, now = new Date()) {
  const day = localDay(now);
  return db.tx(async (t) => {
    await t.query(
      'INSERT INTO checkins (elder_id, day, checked_at) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
      [elder.id, day, now.toISOString()],
    );
    const alert = await t.one(
      `UPDATE alerts SET status = 'closed', outcome = 'checked_in', closed_at = $3
        WHERE elder_id = $1 AND day = $2 AND status <> 'closed' RETURNING id`,
      [elder.id, day, now.toISOString()],
    );
    if (alert) {
      await addEvent(t, alert.id, 'checked_in', elder.id, now);
      const people = await t.query('SELECT user_id FROM alert_people WHERE alert_id = $1', [alert.id]);
      await notify(t, people.map((p) => p.user_id), 'light_on', { name: elder.name }, `/alerts/${alert.id}`);
    }
    return t.one('SELECT day, checked_at FROM checkins WHERE elder_id = $1 AND day = $2', [elder.id, day]);
  });
}

/**
 * Looks for missed check-ins and moves each alert forward. Runs every minute.
 *
 * Family is told at the check-in time, the neighbour one step later, volunteers
 * and the coordinator one step after that. A missing person is skipped, so an
 * elder with no family in the app goes straight to the neighbour. It stops
 * moving as soon as someone says they are going.
 */
export async function runEscalation(db, now = new Date()) {
  const day = localDay(now);
  const minutes = localMinutes(now);
  const missing = await db.query(
    `SELECT u.id, u.name, u.ward_id, u.lat, u.lng, u.created_at, e.checkin_by, e.neighbour_id
       FROM elder_profiles e JOIN users u ON u.id = e.user_id
      WHERE NOT EXISTS (SELECT 1 FROM checkins c WHERE c.elder_id = u.id AND c.day = $1)`,
    [day],
  );
  for (const elder of missing) {
    const deadline = clockToMinutes(elder.checkin_by);
    if (minutes < deadline) continue;
    // Someone who joined today after their check-in time starts tomorrow.
    const joined = new Date(elder.created_at);
    if (localDay(joined) === day && localMinutes(joined) >= deadline) continue;
    await db.tx((t) => advanceAlert(t, elder, day, minutes - deadline, now));
  }
}

async function advanceAlert(t, elder, day, minutesLate, now) {
  let alert = await t.one('SELECT * FROM alerts WHERE elder_id = $1 AND day = $2', [elder.id, day]);
  if (alert && alert.status !== 'open') return;

  const family = await t.query('SELECT family_id FROM family_links WHERE elder_id = $1', [elder.id]);
  const chain = [family.length && 1, elder.neighbour_id && 2, 3].filter(Boolean);
  const stepsDue = Math.floor(minutesLate / config.stepMinutes) + 1;
  const due = chain.slice(0, stepsDue).filter((level) => level > (alert?.level ?? 0));
  if (!due.length) return;

  if (!alert) {
    alert = await t.one(
      'INSERT INTO alerts (elder_id, day, level, opened_at) VALUES ($1, $2, $3, $4) RETURNING *',
      [elder.id, day, due[0], now.toISOString()],
    );
    await addEvent(t, alert.id, 'opened', null, now);
    await notify(t, elder.id, 'please_check_in', {}, '/');
  }

  for (const level of due) {
    if (level === 1) await tell(t, alert, elder, family.map((f) => f.family_id), 'family', now);
    if (level === 2) await tell(t, alert, elder, [elder.neighbour_id], 'neighbour', now);
    if (level === 3) {
      const ranked = rankVolunteers(
        { kind: 'checkin', requester_id: elder.id, lat: elder.lat, lng: elder.lng },
        await wardVolunteers(t, elder.ward_id),
      ).filter(({ volunteer }) => volunteer.id !== elder.neighbour_id);
      const nearest = ranked.slice(0, VOLUNTEERS_PER_ALERT).map(({ volunteer }) => volunteer.id);
      await tell(t, alert, elder, nearest, 'volunteer', now);
      await tell(t, alert, elder, await coordinatorIds(t, elder.ward_id), 'coordinator', now);
    }
    await t.query('UPDATE alerts SET level = $2 WHERE id = $1', [alert.id, level]);
  }
}

async function tell(t, alert, elder, userIds, reason, now) {
  const added = [];
  for (const userId of userIds) {
    const row = await t.one(
      'INSERT INTO alert_people (alert_id, user_id, reason) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING user_id',
      [alert.id, userId, reason],
    );
    if (row) added.push(row.user_id);
  }
  if (!added.length) return;
  await addEvent(t, alert.id, `${reason}_told`, null, now);
  await notify(t, added, 'light_off', { name: elder.name }, `/alerts/${alert.id}`);
}

/** The alert with its timeline, if this person is allowed to see it. */
export async function getAlert(db, alertId, user) {
  const alert = await db.one(
    `SELECT a.*, u.name AS elder_name, u.phone AS elder_phone, u.house_name, u.lat, u.lng, u.ward_id,
            e.checkin_by, e.mobility, e.medical_device, r.name AS responder_name, r.phone AS responder_phone
       FROM alerts a
       JOIN users u ON u.id = a.elder_id
       JOIN elder_profiles e ON e.user_id = u.id
       LEFT JOIN users r ON r.id = a.responder_id
      WHERE a.id = $1`,
    [alertId],
  );
  if (!alert) throw new HttpError(404, 'not_found');
  const told = await db.one('SELECT reason FROM alert_people WHERE alert_id = $1 AND user_id = $2', [alertId, user.id]);
  const coordinator = user.role === 'coordinator' && user.ward_id === alert.ward_id;
  if (!told && !coordinator && user.id !== alert.elder_id) throw new HttpError(404, 'not_found');
  alert.events = await db.query(
    `SELECT ev.kind, ev.created_at, u.name AS actor_name
       FROM alert_events ev LEFT JOIN users u ON u.id = ev.actor_id
      WHERE ev.alert_id = $1 ORDER BY ev.created_at, ev.id`,
    [alertId],
  );
  return alert;
}

/** "I am going" */
export async function respondToAlert(db, alertId, user) {
  const alert = await getAlert(db, alertId, user);
  if (user.id === alert.elder_id) throw new HttpError(403, 'not_allowed');
  await db.tx(async (t) => {
    const taken = await t.one(
      "UPDATE alerts SET status = 'responding', responder_id = $2 WHERE id = $1 AND status = 'open' RETURNING id",
      [alertId, user.id],
    );
    if (!taken) throw new HttpError(409, 'already_taken');
    await addEvent(t, alertId, 'responding', user.id);
    const people = await t.query('SELECT user_id FROM alert_people WHERE alert_id = $1 AND user_id <> $2', [alertId, user.id]);
    await notify(t, people.map((p) => p.user_id), 'someone_going', { name: alert.elder_name, helper: user.name }, `/alerts/${alertId}`);
  });
}

/** The person who went, or the coordinator, says how the elder is. */
export async function closeAlert(db, alertId, user, outcome) {
  const alert = await getAlert(db, alertId, user);
  const coordinator = user.role === 'coordinator' && user.ward_id === alert.ward_id;
  if (alert.responder_id !== user.id && !coordinator) throw new HttpError(403, 'not_allowed');
  await db.tx(async (t) => {
    const closed = await t.one(
      "UPDATE alerts SET status = 'closed', outcome = $2, closed_at = now() WHERE id = $1 AND status <> 'closed' RETURNING id",
      [alertId, outcome],
    );
    if (!closed) throw new HttpError(409, 'already_closed');
    await addEvent(t, alertId, outcome, user.id);
    const people = await t.query('SELECT user_id FROM alert_people WHERE alert_id = $1 AND user_id <> $2', [alertId, user.id]);
    const audience = people.map((p) => p.user_id);
    if (outcome === 'needs_care') audience.push(...(await coordinatorIds(t, alert.ward_id)).filter((id) => id !== user.id));
    await notify(t, audience, outcome === 'safe' ? 'elder_safe' : 'elder_needs_care', { name: alert.elder_name, helper: user.name }, `/alerts/${alertId}`);
  });
}
