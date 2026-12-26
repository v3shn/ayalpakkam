import { config } from './config.js';
import { HttpError } from './http.js';
import { distanceKm, isEligible, rankVolunteers } from './matching.js';
import { coordinatorIds, notify } from './notify.js';
import { wardVolunteers } from './volunteers.js';

const OFFERS_PER_ROUND = 3;

export async function createRequest(db, user, input) {
  let requester = user;
  if (input.elder_id && input.elder_id !== user.id) {
    requester = await db.one(
      `SELECT u.* FROM family_links f JOIN users u ON u.id = f.elder_id
        WHERE f.family_id = $1 AND f.elder_id = $2`,
      [user.id, input.elder_id],
    );
    if (!requester) throw new HttpError(403, 'not_allowed');
  }
  if (requester.lat == null) throw new HttpError(400, 'location_needed');
  const request = await db.one(
    `INSERT INTO requests (ward_id, requester_id, created_by, kind, details, urgent, lat, lng)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
    [requester.ward_id, requester.id, user.id, input.kind, input.details, input.urgent, requester.lat, requester.lng],
  );
  await offerNext(db, request.id);
  return request;
}

/** Asks the next best volunteers. Tells the coordinator when nobody is left. */
export async function offerNext(db, requestId) {
  await db.tx(async (t) => {
    const request = await t.one("SELECT * FROM requests WHERE id = $1 AND status = 'open'", [requestId]);
    if (!request) return;
    const asked = await t.query("SELECT volunteer_id FROM request_offers WHERE request_id = $1 AND response <> 'closed'", [requestId]);
    const already = new Set(asked.map((row) => row.volunteer_id));
    const next = rankVolunteers(request, await wardVolunteers(t, request.ward_id))
      .filter(({ volunteer }) => !already.has(volunteer.id))
      .slice(0, OFFERS_PER_ROUND);
    for (const { volunteer, score, parts } of next) {
      await t.query(
        `INSERT INTO request_offers (request_id, volunteer_id, score, parts) VALUES ($1, $2, $3, $4)
         ON CONFLICT (request_id, volunteer_id) DO UPDATE SET response = 'pending', offered_at = now()`,
        [requestId, volunteer.id, score, JSON.stringify(parts)],
      );
    }
    const link = `/requests/${requestId}`;
    if (next.length) {
      await notify(t, next.map(({ volunteer }) => volunteer.id), 'help_wanted', { request: request.kind }, link);
    } else {
      const told = await t.one("SELECT 1 FROM notifications WHERE kind = 'nobody_left' AND link = $1", [link]);
      if (!told) await notify(t, await coordinatorIds(t, request.ward_id), 'nobody_left', { request: request.kind }, link);
    }
  });
}

/** Offers nobody answered in time are closed and the next people are asked. Runs every minute. */
export async function expireOffers(db, now = new Date()) {
  const before = new Date(now.getTime() - config.offerTimeoutMinutes * 60000).toISOString();
  const expired = await db.query(
    `UPDATE request_offers o SET response = 'expired'
       FROM requests r
      WHERE r.id = o.request_id AND r.status = 'open' AND o.response = 'pending' AND o.offered_at < $1
      RETURNING o.request_id, o.volunteer_id`,
    [before],
  );
  for (const { volunteer_id } of expired) await addCommitment(db, volunteer_id);
  for (const requestId of new Set(expired.map((row) => row.request_id))) await offerNext(db, requestId);
}

const addCommitment = (db, volunteerId) =>
  db.query('UPDATE volunteer_profiles SET commitments = commitments + 1 WHERE user_id = $1', [volunteerId]);

const SELECT_REQUEST = `
  SELECT r.*, u.name AS requester_name, u.phone AS requester_phone, u.house_name,
         v.name AS volunteer_name, v.phone AS volunteer_phone, c.name AS created_by_name
    FROM requests r
    JOIN users u ON u.id = r.requester_id
    JOIN users c ON c.id = r.created_by
    LEFT JOIN users v ON v.id = r.volunteer_id`;

/**
 * Name, phone, house and exact place are only for the people involved and the
 * coordinator. Everyone else in the ward sees the kind of help and a rough area.
 */
function present(request, user) {
  const mine = [request.requester_id, request.created_by].includes(user.id);
  const helping = request.volunteer_id === user.id;
  const full = mine || helping || user.role === 'coordinator';
  const rough = (value) => Math.round(value / 0.002) * 0.002;
  return {
    id: request.id,
    kind: request.kind,
    details: request.details,
    urgent: request.urgent,
    status: request.status,
    created_at: request.created_at,
    accepted_at: request.accepted_at,
    done_at: request.done_at,
    mine,
    helping,
    lat: full ? request.lat : rough(request.lat),
    lng: full ? request.lng : rough(request.lng),
    exact: full,
    distance_km: user.lat == null ? null : Math.round(distanceKm(user, request) * 10) / 10,
    ...(full && {
      requester_name: request.requester_name,
      requester_phone: request.requester_phone,
      house_name: request.house_name,
      created_by_name: request.created_by === request.requester_id ? null : request.created_by_name,
      volunteer_name: request.volunteer_name,
      volunteer_phone: request.volunteer_phone,
      rating: request.rating,
    }),
  };
}

export async function listRequests(db, user) {
  const rows = await db.query(
    `${SELECT_REQUEST}
      WHERE $2 IN (r.requester_id, r.created_by, r.volunteer_id)
         OR (r.ward_id = $1 AND (r.status = 'open' OR ($3 AND r.created_at > now() - interval '14 days')))
      ORDER BY (r.status IN ('done', 'cancelled')), r.urgent DESC, r.created_at DESC
      LIMIT 100`,
    [user.ward_id, user.id, user.role === 'coordinator'],
  );
  return rows.map((row) => present(row, user));
}

const load = async (db, requestId, user) => {
  // Family may live in another ward than the elder they asked for.
  const request = await db.one(
    `${SELECT_REQUEST} WHERE r.id = $1 AND (r.ward_id = $2 OR $3 IN (r.requester_id, r.created_by))`,
    [requestId, user.ward_id, user.id],
  );
  if (!request) throw new HttpError(404, 'not_found');
  return request;
};

export async function getRequest(db, requestId, user) {
  const request = await load(db, requestId, user);
  const result = present(request, user);
  // Someone else's request that is no longer open is none of this person's business.
  if (!result.exact && request.status !== 'open') throw new HttpError(404, 'not_found');
  const offer = await db.one('SELECT response FROM request_offers WHERE request_id = $1 AND volunteer_id = $2', [requestId, user.id]);
  const me = (await wardVolunteers(db, user.ward_id)).find((v) => v.id === user.id);
  result.offered_to_me = offer?.response === 'pending';
  result.can_accept = request.status === 'open' && !result.mine && Boolean(me) && isEligible(request, me);
  result.needs_verification = request.status === 'open' && !result.mine && Boolean(me) && !me.verified && !result.can_accept;
  if (user.role === 'coordinator') {
    result.offers = await db.query(
      `SELECT u.name, o.score, o.parts, o.response, o.offered_at
         FROM request_offers o JOIN users u ON u.id = o.volunteer_id
        WHERE o.request_id = $1 ORDER BY o.score DESC`,
      [requestId],
    );
  }
  return result;
}

export async function actOnRequest(db, requestId, user, action, input = {}) {
  const request = await load(db, requestId, user);
  const mine = [request.requester_id, request.created_by].includes(user.id);
  const helping = request.volunteer_id === user.id;
  const link = `/requests/${requestId}`;
  const askers = [request.requester_id, request.created_by];

  if (action === 'accept') {
    const me = (await wardVolunteers(db, user.ward_id)).find((v) => v.id === user.id);
    if (mine || !me || !isEligible(request, me)) throw new HttpError(403, 'not_allowed');
    await db.tx(async (t) => {
      const taken = await t.one(
        "UPDATE requests SET status = 'accepted', volunteer_id = $2, accepted_at = now() WHERE id = $1 AND status = 'open' RETURNING id",
        [requestId, user.id],
      );
      if (!taken) throw new HttpError(409, 'already_taken');
      await t.query("UPDATE request_offers SET response = 'accepted' WHERE request_id = $1 AND volunteer_id = $2", [requestId, user.id]);
      // The others were not needed. That does not count against them, and they can be asked again.
      await t.query("UPDATE request_offers SET response = 'closed' WHERE request_id = $1 AND response = 'pending'", [requestId]);
      await addCommitment(t, user.id);
      await notify(t, askers, 'help_accepted', { request: request.kind, helper: user.name }, link);
    });
  } else if (action === 'decline') {
    await db.query(
      "UPDATE request_offers SET response = 'declined' WHERE request_id = $1 AND volunteer_id = $2 AND response = 'pending'",
      [requestId, user.id],
    );
    const waiting = await db.one("SELECT 1 FROM request_offers WHERE request_id = $1 AND response = 'pending'", [requestId]);
    if (!waiting) await offerNext(db, requestId);
  } else if (action === 'start') {
    if (!helping || request.status !== 'accepted') throw new HttpError(403, 'not_allowed');
    await db.query("UPDATE requests SET status = 'on_the_way' WHERE id = $1", [requestId]);
    await notify(db, askers, 'help_on_the_way', { request: request.kind, helper: user.name }, link);
  } else if (action === 'release') {
    if (!helping || !['accepted', 'on_the_way'].includes(request.status)) throw new HttpError(403, 'not_allowed');
    await db.query("UPDATE requests SET status = 'open', volunteer_id = NULL, accepted_at = NULL WHERE id = $1", [requestId]);
    // They will not be asked again for this one.
    await db.query(
      `INSERT INTO request_offers (request_id, volunteer_id, score, parts, response) VALUES ($1, $2, 0, '{}', 'declined')
       ON CONFLICT (request_id, volunteer_id) DO UPDATE SET response = 'declined'`,
      [requestId, user.id],
    );
    await notify(db, askers, 'helper_changed', { request: request.kind }, link);
    await offerNext(db, requestId);
  } else if (action === 'finish') {
    if (!helping || !['accepted', 'on_the_way'].includes(request.status)) throw new HttpError(403, 'not_allowed');
    await db.query("UPDATE requests SET status = 'done', done_at = now() WHERE id = $1", [requestId]);
    await db.query('UPDATE volunteer_profiles SET completed = completed + 1 WHERE user_id = $1', [user.id]);
    await notify(db, askers, 'help_done', { request: request.kind, helper: user.name }, link);
  } else if (action === 'cancel') {
    if (!mine || ['done', 'cancelled'].includes(request.status)) throw new HttpError(403, 'not_allowed');
    await db.query("UPDATE requests SET status = 'cancelled' WHERE id = $1", [requestId]);
    await notify(db, request.volunteer_id, 'help_cancelled', { request: request.kind }, link);
  } else if (action === 'rate') {
    if (!mine || request.status !== 'done' || request.rating) throw new HttpError(403, 'not_allowed');
    await db.query('UPDATE requests SET rating = $2 WHERE id = $1', [requestId, input.rating]);
    await db.query(
      'UPDATE volunteer_profiles SET rating_sum = rating_sum + $2, rating_count = rating_count + 1 WHERE user_id = $1',
      [request.volunteer_id, input.rating],
    );
  }
}
