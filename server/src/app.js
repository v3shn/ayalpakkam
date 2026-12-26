import { existsSync } from 'node:fs';
import { join } from 'node:path';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { endSession, hashPassword, loadUser, newFamilyCode, requireRole, requireUser, startSession, verifyPassword } from './auth.js';
import { checkIn, closeAlert, getAlert, respondToAlert } from './checkins.js';
import { config, rootDir } from './config.js';
import { evacuationPriority } from './flood.js';
import { HttpError, idParam, parse } from './http.js';
import { notify } from './notify.js';
import { actOnRequest, createRequest, getRequest, listRequests } from './requests.js';
import { simulate } from './simulation.js';
import { addDays, localDay } from './time.js';
import * as v from './validation.js';
import { wardVolunteers } from './volunteers.js';

/** Builds "SET a = $2, b = $3" from checked fields. Keys come from zod schemas, never from the user. */
function setClause(fields, offset = 2) {
  const keys = Object.keys(fields);
  return { sql: keys.map((key, i) => `${key} = $${i + offset}`).join(', '), values: keys.map((key) => fields[key]) };
}

export function createApp(db, { demoLogins = null, limitLogins = true } = {}) {
  const app = express();
  app.set('trust proxy', config.trustProxy);
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        'img-src': ["'self'", 'data:', 'https://tile.openstreetmap.org'],
        // Lets the site also be opened over plain http on a local network.
        'upgrade-insecure-requests': null,
      },
    },
    // OpenStreetMap needs to know which site is asking for map tiles.
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  }));
  app.use(express.json({ limit: '20kb' }));

  const api = express.Router();
  app.use('/api', api);
  api.use(loadUser(db));

  const limit = (options) => (limitLogins
    ? rateLimit({
        windowMs: 15 * 60 * 1000, standardHeaders: true, legacyHeaders: false, ...options,
        handler: (_req, _res, next) => next(new HttpError(429, 'too_many_tries')),
      })
    : (_req, _res, next) => next());
  // Guessing passwords or family codes: only wrong tries count.
  const limitGuesses = limit({ limit: 20, skipSuccessfulRequests: true });
  const limitSignups = limit({ limit: 60 });

  // ---------- Public ----------
  api.get('/health', (_req, res) => res.json({ ok: true }));
  api.get('/wards', async (_req, res) => {
    res.json(await db.query('SELECT id, name, local_body, district, lat, lng FROM wards ORDER BY name'));
  });
  api.get('/demo', (_req, res) => res.json(demoLogins ?? []));

  // ---------- Account ----------
  api.post('/register', limitSignups, async (req, res) => {
    const input = parse(v.registerSchema, req.body);
    if (input.role === 'elder' && !input.birth_year) throw new HttpError(400, 'invalid_input', { birth_year: 'birth_year' });
    if (!(await db.one('SELECT 1 FROM wards WHERE id = $1', [input.ward_id]))) throw new HttpError(400, 'invalid_input', { ward_id: 'required' });
    const hash = await hashPassword(input.password);
    const user = await db.tx(async (t) => {
      const created = await t.one(
        `INSERT INTO users (ward_id, name, phone, password_hash, role, language, house_name, lat, lng)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) ON CONFLICT (phone) DO NOTHING RETURNING id`,
        [input.ward_id, input.name, input.phone, hash, input.role, input.language, input.house_name || null, input.lat, input.lng],
      );
      if (!created) throw new HttpError(409, 'phone_taken', { phone: 'phone_taken' });
      if (input.role === 'elder') {
        await t.query('INSERT INTO elder_profiles (user_id, birth_year, checkin_by, family_code) VALUES ($1, $2, $3, $4)', [
          created.id, input.birth_year, input.checkin_by ?? '09:00', newFamilyCode(),
        ]);
      }
      return created;
    });
    await startSession(db, res, user.id);
    res.status(201).json({ ok: true });
  });

  api.post('/login', limitGuesses, async (req, res) => {
    const input = parse(v.loginSchema, req.body);
    const user = await db.one('SELECT id, password_hash FROM users WHERE phone = $1', [input.phone]);
    if (!user || !(await verifyPassword(input.password, user.password_hash))) throw new HttpError(401, 'wrong_login');
    await startSession(db, res, user.id);
    res.json({ ok: true });
  });

  api.post('/logout', async (req, res) => {
    await endSession(db, req, res);
    res.json({ ok: true });
  });

  api.get('/me', async (req, res) => {
    if (!req.user) return res.json(null);
    const { id, ward_id } = req.user;
    const [ward, elder, volunteer, unread] = await Promise.all([
      db.one('SELECT id, name, local_body, district, lat, lng, flood_mode FROM wards WHERE id = $1', [ward_id]),
      db.one(
        `SELECT e.*, n.name AS neighbour_name, n.phone AS neighbour_phone
           FROM elder_profiles e LEFT JOIN users n ON n.id = e.neighbour_id WHERE e.user_id = $1`,
        [id],
      ),
      db.one('SELECT available, verified, skills, completed FROM volunteer_profiles WHERE user_id = $1', [id]),
      db.one('SELECT count(*)::int AS n FROM notifications WHERE user_id = $1 AND read_at IS NULL', [id]),
    ]);
    return res.json({ ...req.user, ward, elder, volunteer, unread: unread.n });
  });

  api.patch('/me', requireUser, async (req, res) => {
    const fields = parse(v.profileSchema, req.body);
    if (Object.keys(fields).length) {
      const set = setClause(fields);
      await db.query(`UPDATE users SET ${set.sql} WHERE id = $1`, [req.user.id, ...set.values]);
    }
    res.json({ ok: true });
  });

  api.put('/me/volunteer', requireRole('resident', 'family', 'coordinator'), async (req, res) => {
    const input = parse(v.volunteerSchema, req.body);
    await db.query('INSERT INTO volunteer_profiles (user_id) VALUES ($1) ON CONFLICT DO NOTHING', [req.user.id]);
    if (Object.keys(input).length) {
      const set = setClause(input);
      await db.query(`UPDATE volunteer_profiles SET ${set.sql} WHERE user_id = $1`, [req.user.id, ...set.values]);
    }
    res.json({ ok: true });
  });

  api.patch('/me/elder', requireRole('elder'), async (req, res) => {
    const fields = parse(v.elderSchema, req.body);
    if (Object.keys(fields).length) {
      const set = setClause(fields);
      await db.query(`UPDATE elder_profiles SET ${set.sql} WHERE user_id = $1`, [req.user.id, ...set.values]);
    }
    res.json({ ok: true });
  });

  // ---------- Daily check-in ----------
  const history = async (elderId) => {
    const today = localDay();
    const from = addDays(today, -13);
    const [checkins, alerts, elder] = await Promise.all([
      db.query('SELECT day, checked_at FROM checkins WHERE elder_id = $1 AND day >= $2', [elderId, from]),
      db.query(
        `SELECT a.id, a.day, a.status, a.outcome, u.name AS responder_name
           FROM alerts a LEFT JOIN users u ON u.id = a.responder_id
          WHERE a.elder_id = $1 AND a.day >= $2`,
        [elderId, from],
      ),
      db.one('SELECT created_at FROM users WHERE id = $1', [elderId]),
    ]);
    const joined = localDay(new Date(elder.created_at));
    return Array.from({ length: 14 }, (_, i) => {
      const day = addDays(from, i);
      return {
        day,
        joined: day >= joined,
        checked_at: checkins.find((c) => c.day === day)?.checked_at ?? null,
        alert: alerts.find((a) => a.day === day) ?? null,
      };
    });
  };

  api.get('/checkin', requireRole('elder'), async (req, res) => {
    const family = await db.query(
      `SELECT u.id, u.name, u.phone, f.relation FROM family_links f JOIN users u ON u.id = f.family_id
        WHERE f.elder_id = $1 ORDER BY u.name`,
      [req.user.id],
    );
    res.json({ days: await history(req.user.id), family });
  });
  api.post('/checkin', requireRole('elder'), async (req, res) => res.json(await checkIn(db, req.user)));

  // The elder decides who can see their check-ins.
  api.delete('/checkin/family/:id', requireRole('elder'), async (req, res) => {
    await db.query('DELETE FROM family_links WHERE elder_id = $1 AND family_id = $2', [req.user.id, idParam(req.params.id)]);
    res.json({ ok: true });
  });
  api.post('/me/elder/code', requireRole('elder'), async (req, res) => {
    await db.query('UPDATE elder_profiles SET family_code = $2 WHERE user_id = $1', [req.user.id, newFamilyCode()]);
    res.json({ ok: true });
  });

  // ---------- Family ----------
  api.get('/family', requireUser, async (req, res) => {
    const elders = await db.query(
      `SELECT u.id, u.name, u.phone, u.house_name, f.relation, e.checkin_by,
              n.name AS neighbour_name, n.phone AS neighbour_phone
         FROM family_links f
         JOIN users u ON u.id = f.elder_id
         JOIN elder_profiles e ON e.user_id = u.id
         LEFT JOIN users n ON n.id = e.neighbour_id
        WHERE f.family_id = $1 ORDER BY u.name`,
      [req.user.id],
    );
    for (const elder of elders) elder.days = await history(elder.id);
    res.json(elders);
  });
  api.post('/family', requireRole('family', 'resident', 'coordinator'), limitGuesses, async (req, res) => {
    const { code, relation } = parse(v.familySchema, req.body);
    const elder = await db.one(
      'SELECT u.id, u.name FROM elder_profiles e JOIN users u ON u.id = e.user_id WHERE e.family_code = $1',
      [code],
    );
    if (!elder) throw new HttpError(404, 'code_not_found', { code: 'code_not_found' });
    await db.query(
      'INSERT INTO family_links (family_id, elder_id, relation) VALUES ($1, $2, $3) ON CONFLICT (family_id, elder_id) DO UPDATE SET relation = $3',
      [req.user.id, elder.id, relation],
    );
    await notify(db, elder.id, 'family_joined', { name: req.user.name }, '/');
    res.status(201).json({ ok: true });
  });
  api.delete('/family/:id', requireUser, async (req, res) => {
    await db.query('DELETE FROM family_links WHERE family_id = $1 AND elder_id = $2', [req.user.id, idParam(req.params.id)]);
    res.json({ ok: true });
  });

  // ---------- Alerts ----------
  api.get('/alerts/:id', requireUser, async (req, res) => res.json(await getAlert(db, idParam(req.params.id), req.user)));
  api.post('/alerts/:id/respond', requireUser, async (req, res) => {
    await respondToAlert(db, idParam(req.params.id), req.user);
    res.json({ ok: true });
  });
  api.post('/alerts/:id/close', requireUser, async (req, res) => {
    const { outcome } = parse(v.outcomeSchema, req.body);
    await closeAlert(db, idParam(req.params.id), req.user, outcome);
    res.json({ ok: true });
  });

  // ---------- Requests for help ----------
  api.get('/requests', requireUser, async (req, res) => res.json(await listRequests(db, req.user)));
  api.post('/requests', requireUser, async (req, res) => {
    const request = await createRequest(db, req.user, parse(v.requestSchema, req.body));
    res.status(201).json({ id: request.id });
  });
  api.get('/requests/:id', requireUser, async (req, res) => res.json(await getRequest(db, idParam(req.params.id), req.user)));
  for (const action of ['accept', 'decline', 'start', 'release', 'finish', 'cancel', 'rate']) {
    api.post(`/requests/:id/${action}`, requireUser, async (req, res) => {
      const input = action === 'rate' ? parse(v.ratingSchema, req.body) : {};
      await actOnRequest(db, idParam(req.params.id), req.user, action, input);
      res.json({ ok: true });
    });
  }

  // ---------- Notifications ----------
  api.get('/notifications', requireUser, async (req, res) => {
    res.json(await db.query(
      'SELECT id, kind, params, link, read_at, created_at FROM notifications WHERE user_id = $1 ORDER BY created_at DESC, id DESC LIMIT 50',
      [req.user.id],
    ));
  });
  api.post('/notifications/read', requireUser, async (req, res) => {
    await db.query('UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL', [req.user.id]);
    res.json({ ok: true });
  });

  // ---------- Ward coordinator ----------
  const coordinator = requireRole('coordinator');
  api.get('/ward', coordinator, async (req, res) => {
    const day = localDay();
    const ward = req.user.ward_id;
    const [elders, volunteers, requests, residents] = await Promise.all([
      db.query(
        `SELECT u.id, u.name, u.phone, u.house_name, e.birth_year, e.lives_alone, e.mobility, e.medical_device,
                e.low_lying, e.upper_floor, e.checkin_by, e.neighbour_id, n.name AS neighbour_name,
                c.checked_at, a.id AS alert_id, a.status AS alert_status, a.level AS alert_level, a.outcome AS alert_outcome,
                r.name AS responder_name,
                (SELECT count(*)::int FROM family_links f WHERE f.elder_id = u.id) AS family_count
           FROM elder_profiles e
           JOIN users u ON u.id = e.user_id
           LEFT JOIN users n ON n.id = e.neighbour_id
           LEFT JOIN checkins c ON c.elder_id = u.id AND c.day = $2
           LEFT JOIN alerts a ON a.elder_id = u.id AND a.day = $2
           LEFT JOIN users r ON r.id = a.responder_id
          WHERE u.ward_id = $1 ORDER BY u.name`,
        [ward, day],
      ),
      wardVolunteers(db, ward),
      db.one(
        `SELECT count(*) FILTER (WHERE status = 'open')::int AS open,
                count(*) FILTER (WHERE status IN ('accepted', 'on_the_way'))::int AS active,
                count(*) FILTER (WHERE status = 'done')::int AS done,
                (percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM accepted_at - created_at) / 60)
                  FILTER (WHERE accepted_at IS NOT NULL))::float AS median_accept_minutes
           FROM requests WHERE ward_id = $1 AND created_at > now() - interval '30 days'`,
        [ward],
      ),
      db.query("SELECT id, name, house_name FROM users WHERE ward_id = $1 AND role <> 'elder' ORDER BY name", [ward]),
    ]);
    res.json({ day, elders, volunteers, requests, residents });
  });

  const inWard = async (req, table) => {
    const id = idParam(req.params.id);
    const row = await db.one(`SELECT u.id FROM ${table} p JOIN users u ON u.id = p.user_id WHERE u.id = $1 AND u.ward_id = $2`, [id, req.user.ward_id]);
    if (!row) throw new HttpError(404, 'not_found');
    return id;
  };

  api.patch('/ward/elders/:id', coordinator, async (req, res) => {
    const id = await inWard(req, 'elder_profiles');
    const fields = parse(v.wardElderSchema, req.body);
    if (fields.neighbour_id) {
      const neighbour = await db.one("SELECT 1 FROM users WHERE id = $1 AND ward_id = $2 AND role <> 'elder'", [fields.neighbour_id, req.user.ward_id]);
      if (!neighbour) throw new HttpError(400, 'invalid_input', { neighbour_id: 'required' });
    }
    if (Object.keys(fields).length) {
      const set = setClause(fields);
      await db.query(`UPDATE elder_profiles SET ${set.sql} WHERE user_id = $1`, [id, ...set.values]);
    }
    res.json({ ok: true });
  });

  api.patch('/ward/volunteers/:id', coordinator, async (req, res) => {
    const id = await inWard(req, 'volunteer_profiles');
    const { verified } = parse(v.verifySchema, req.body);
    await db.query('UPDATE volunteer_profiles SET verified = $2 WHERE user_id = $1', [id, verified]);
    if (verified) await notify(db, id, 'you_are_verified', {}, '/requests');
    res.json({ ok: true });
  });

  // ---------- Flood mode ----------
  const floodHelper = async (req) => {
    if (req.user.role === 'coordinator') return true;
    return Boolean(await db.one('SELECT 1 FROM volunteer_profiles WHERE user_id = $1 AND verified', [req.user.id]));
  };

  api.get('/flood', requireUser, async (req, res) => {
    const ward = await db.one('SELECT flood_mode, flood_since FROM wards WHERE id = $1', [req.user.ward_id]);
    const helper = await floodHelper(req);
    if (!helper || (!ward.flood_mode && req.user.role !== 'coordinator')) return res.json({ ...ward, helper, houses: [] });
    const houses = await db.query(
      `SELECT u.id, u.name, u.phone, u.house_name, u.lat, u.lng, e.birth_year, e.lives_alone, e.mobility,
              e.medical_device, e.low_lying, e.upper_floor, coalesce(ev.status, 'waiting') AS status,
              ev.updated_at, by.name AS updated_by
         FROM elder_profiles e
         JOIN users u ON u.id = e.user_id
         LEFT JOIN evacuations ev ON ev.elder_id = u.id
         LEFT JOIN users by ON by.id = ev.updated_by
        WHERE u.ward_id = $1`,
      [req.user.ward_id],
    );
    const ranked = houses
      .map((house) => ({ ...house, ...evacuationPriority(house) }))
      .sort((a, b) => b.points - a.points || b.age - a.age);
    return res.json({ ...ward, helper, houses: ranked });
  });

  api.put('/flood', coordinator, async (req, res) => {
    const { on } = parse(v.floodSchema, req.body);
    const ward = req.user.ward_id;
    const changed = await db.one(
      'UPDATE wards SET flood_mode = $2, flood_since = CASE WHEN $2 THEN now() END WHERE id = $1 AND flood_mode <> $2 RETURNING name',
      [ward, on],
    );
    if (changed) {
      if (on) {
        await db.query('DELETE FROM evacuations WHERE elder_id IN (SELECT id FROM users WHERE ward_id = $1)', [ward]);
        await db.query("INSERT INTO evacuations (elder_id) SELECT id FROM users WHERE ward_id = $1 AND role = 'elder'", [ward]);
      }
      // Family may live elsewhere, so they are added to the people of the ward.
      const people = await db.query(
        `SELECT id FROM users WHERE ward_id = $1 AND id <> $2
         UNION
         SELECT f.family_id FROM family_links f JOIN users e ON e.id = f.elder_id WHERE e.ward_id = $1 AND f.family_id <> $2`,
        [ward, req.user.id],
      );
      await notify(db, people.map((p) => p.id), on ? 'flood_on' : 'flood_off', { ward: changed.name }, '/flood');
    }
    res.json({ ok: true });
  });

  api.patch('/flood/:id', requireUser, async (req, res) => {
    if (!(await floodHelper(req))) throw new HttpError(403, 'not_allowed');
    const id = await inWard(req, 'elder_profiles');
    const { status } = parse(v.evacuationSchema, req.body);
    const updated = await db.one(
      `UPDATE evacuations SET status = $2, updated_by = $3, updated_at = now()
        WHERE elder_id = $1 AND EXISTS (SELECT 1 FROM wards WHERE id = $4 AND flood_mode) RETURNING elder_id`,
      [id, status, req.user.id, req.user.ward_id],
    );
    if (!updated) {
      // An elder who joined after flood mode started has no row yet.
      const ward = await db.one('SELECT flood_mode FROM wards WHERE id = $1', [req.user.ward_id]);
      if (!ward.flood_mode) throw new HttpError(409, 'flood_is_off');
      await db.query('INSERT INTO evacuations (elder_id, status, updated_by) VALUES ($1, $2, $3)', [id, status, req.user.id]);
    }
    if (status === 'safe') {
      const elder = await db.one('SELECT name FROM users WHERE id = $1', [id]);
      const family = await db.query('SELECT family_id FROM family_links WHERE elder_id = $1', [id]);
      await notify(db, family.map((f) => f.family_id), 'moved_to_safety', { name: elder.name }, '/family');
    }
    res.json({ ok: true });
  });

  // ---------- Research ----------
  api.post('/simulate', coordinator, async (req, res) => {
    const { settings, results, versus } = simulate(parse(v.simulationSchema, req.body));
    res.json({ settings, results, versus });
  });

  api.use((_req, _res, next) => next(new HttpError(404, 'not_found')));

  // ---------- Built site ----------
  const site = join(rootDir, 'client', 'dist');
  if (existsSync(site)) {
    app.use(express.static(site, { index: false, maxAge: '1h' }));
    app.get('/{*path}', (_req, res) => res.sendFile(join(site, 'index.html')));
  }

  app.use((error, _req, res, _next) => {
    const known = error instanceof HttpError;
    const status = known ? error.status : error.status === 400 || error.status === 413 ? error.status : 500;
    if (status === 500) console.error(error);
    res.status(status).json({
      error: { code: known ? error.code : status === 500 ? 'server_error' : 'invalid_input', fields: error.fields },
    });
  });

  return app;
}
