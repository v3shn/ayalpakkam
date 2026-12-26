import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createApp } from '../src/app.js';
import { runEscalation } from '../src/checkins.js';
import { openDatabase } from '../src/db.js';
import { expireOffers } from '../src/requests.js';
import { localDay } from '../src/time.js';

// Set TEST_DATABASE_URL to an empty PostgreSQL database to run the same tests there.
let db, server, base;
const place = { lat: 9.47, lng: 76.355 };

before(async () => {
  db = await openDatabase({ url: process.env.TEST_DATABASE_URL ?? '', dataDir: 'memory://' });
  await db.exec('TRUNCATE wards, users RESTART IDENTITY CASCADE');
  await db.query("INSERT INTO wards (name, local_body, district, lat, lng) VALUES ('Ward A', 'Panchayat', 'Alappuzha', 9.47, 76.355), ('Ward B', 'Panchayat', 'Kottayam', 9.59, 76.52)");
  await new Promise((resolve) => { server = createApp(db, { limitLogins: false }).listen(0, resolve); });
  base = `http://localhost:${server.address().port}/api`;
});
after(async () => {
  server.closeAllConnections();
  server.close();
  await db.close();
});

let nextPhone = 9000000001;
/** A logged-in person with their own cookie. */
async function join(role, extra = {}) {
  let cookie = '';
  const call = async (method, path, body) => {
    const res = await fetch(base + path, {
      method, headers: { 'content-type': 'application/json', cookie },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    return { status: res.status, body: await res.json() };
  };
  const phone = String((nextPhone += 1));
  const res = await call('POST', '/register', {
    name: extra.name ?? `${role} ${phone.slice(-2)}`, phone, password: 'long-enough', role, ward_id: 1, language: 'en', ...place,
    ...(role === 'elder' && { birth_year: 1945 }), ...extra,
  });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  const me = (await call('GET', '/me')).body;
  // Joined a month ago, so today's check-in counts.
  await db.query("UPDATE users SET created_at = now() - interval '30 days' WHERE id = $1", [me.id]);
  return { id: me.id, phone, me, get: (p) => call('GET', p), post: (p, b = {}) => call('POST', p, b), patch: (p, b) => call('PATCH', p, b), put: (p, b) => call('PUT', p, b), del: (p) => call('DELETE', p) };
}
async function coordinator() {
  const person = await join('resident');
  await db.query("UPDATE users SET role = 'coordinator' WHERE id = $1", [person.id]);
  return person;
}
async function volunteer(skills, extra) {
  const person = await join('resident', extra);
  await person.put('/me/volunteer', { available: true, skills });
  await db.query('UPDATE volunteer_profiles SET verified = TRUE WHERE user_id = $1', [person.id]);
  return person;
}
const clearWard = () => db.exec('TRUNCATE users RESTART IDENTITY CASCADE');
const at = (clock) => new Date(`${localDay()}T${clock}:00+05:30`);
const kinds = async (person) => (await person.get('/notifications')).body.map((n) => n.kind);

test('registration checks every field and refuses a used phone number', async () => {
  const first = await join('resident');
  const res = await fetch(`${base}/register`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: ' ', phone: '123', password: 'short', role: 'coordinator', ward_id: 1, language: 'en', ...place }),
  });
  assert.equal(res.status, 400);
  assert.deepEqual(Object.keys((await res.json()).error.fields).sort(), ['name', 'password', 'phone', 'role']);
  const again = await first.post('/register', { name: 'X', phone: first.phone, password: 'long-enough', role: 'resident', ward_id: 1, language: 'en', ...place });
  assert.equal(again.body.error.code, 'phone_taken');
});

test('login works, a wrong password does not, and logging out ends the session', async () => {
  const person = await join('resident');
  await person.post('/logout');
  assert.equal((await person.get('/me')).body, null);
  assert.equal((await person.post('/login', { phone: person.phone, password: 'not-this-one' })).status, 401);
  assert.equal((await person.post('/login', { phone: person.phone, password: 'long-enough' })).status, 200);
  assert.equal((await person.get('/me')).body.id, person.id);
});

test('private routes need a login and the right role', async () => {
  const anonymous = await fetch(`${base}/requests`);
  assert.equal(anonymous.status, 401);
  const person = await join('resident');
  assert.equal((await person.get('/ward')).status, 403);
  assert.equal((await person.put('/flood', { on: true })).status, 403);
  assert.equal((await person.post('/checkin')).status, 403);
});

test('a missed check-in goes to family, then the neighbour, then volunteers', async () => {
  await clearWard();
  const elder = await join('elder', { name: 'Elder' });
  const family = await join('family');
  const neighbour = await join('resident');
  const helper = await volunteer([]);
  const lead = await coordinator();
  const stranger = await join('resident');
  await family.post('/family', { code: elder.me.elder.family_code, relation: 'daughter' });
  await lead.patch(`/ward/elders/${elder.id}`, { neighbour_id: neighbour.id });

  await runEscalation(db, at('08:59'));
  assert.deepEqual(await kinds(family), []);
  await runEscalation(db, at('09:00'));
  assert.deepEqual(await kinds(family), ['light_off']);
  assert.deepEqual(await kinds(neighbour), []);
  await runEscalation(db, at('09:15'));
  assert.deepEqual(await kinds(neighbour), ['light_off']);
  assert.deepEqual(await kinds(helper), []);
  await runEscalation(db, at('09:30'));
  await runEscalation(db, at('09:31'));
  assert.deepEqual(await kinds(helper), ['light_off']);
  assert.deepEqual(await kinds(lead), ['light_off']);

  const { alert_id: id } = (await lead.get('/ward')).body.elders[0];
  assert.equal((await stranger.get(`/alerts/${id}`)).status, 404);
  assert.equal((await neighbour.post(`/alerts/${id}/respond`)).status, 200);
  assert.equal((await helper.post(`/alerts/${id}/respond`)).body.error.code, 'already_taken');
  assert.equal((await helper.post(`/alerts/${id}/close`, { outcome: 'safe' })).status, 403);
  assert.equal((await neighbour.post(`/alerts/${id}/close`, { outcome: 'needs_care' })).status, 200);
  assert.equal((await kinds(family))[0], 'elder_needs_care');
  const alert = (await family.get(`/alerts/${id}`)).body;
  assert.deepEqual(alert.events.map((e) => e.kind), ['opened', 'family_told', 'neighbour_told', 'volunteer_told', 'coordinator_told', 'responding', 'needs_care']);
});

test('checking in late closes the alert, and checking in twice is harmless', async () => {
  await clearWard();
  const elder = await join('elder');
  const family = await join('family');
  await family.post('/family', { code: elder.me.elder.family_code.toLowerCase(), relation: 'son' });
  await runEscalation(db, at('09:05'));
  assert.equal((await elder.post('/checkin')).status, 200);
  assert.equal((await elder.post('/checkin')).status, 200);
  assert.deepEqual(await kinds(family), ['light_on', 'light_off']);
  await runEscalation(db, at('09:45'));
  assert.equal((await kinds(family)).length, 2);
  const today = (await family.get('/family')).body[0].days.at(-1);
  assert.ok(today.checked_at);
  assert.equal(today.alert.outcome, 'checked_in');
});

test('the escalation stops once someone is going, and skips people who are not set', async () => {
  await clearWard();
  await join('elder');
  const near = await volunteer([]);
  await runEscalation(db, at('09:00'));
  assert.deepEqual(await kinds(near), ['light_off'], 'no family and no neighbour, so volunteers are told at once');

  await clearWard();
  const elder = await join('elder');
  const family = await join('family');
  const helper = await volunteer([]);
  await family.post('/family', { code: elder.me.elder.family_code, relation: 'son' });
  await runEscalation(db, at('09:00'));
  const id = (await db.one('SELECT id FROM alerts')).id;
  await family.post(`/alerts/${id}/respond`);
  await runEscalation(db, at('10:00'));
  assert.deepEqual(await kinds(helper), []);
});

test('an elder who joins after the check-in time is not reported the same day', async () => {
  await clearWard();
  const elder = await join('elder');
  await db.query('UPDATE users SET created_at = $2 WHERE id = $1', [elder.id, at('11:00').toISOString()]);
  await runEscalation(db, at('12:00'));
  assert.equal(await db.one('SELECT 1 FROM alerts'), null);
});

test('a family code is needed, and the elder can remove someone', async () => {
  await clearWard();
  const elder = await join('elder');
  const family = await join('family');
  assert.equal((await family.post('/family', { code: 'ZZZZZZZZ', relation: 'son' })).body.error.code, 'code_not_found');
  await family.post('/family', { code: elder.me.elder.family_code, relation: 'son' });
  assert.equal((await family.get('/family')).body.length, 1);
  await elder.del(`/checkin/family/${family.id}`);
  assert.equal((await family.get('/family')).body.length, 0);
  await elder.post('/me/elder/code');
  assert.equal((await family.post('/family', { code: elder.me.elder.family_code, relation: 'son' })).status, 404);
});

test('a request goes from asked to done, and private details stay private', async () => {
  await clearWard();
  const asker = await join('resident', { name: 'Asker', house_name: 'Hidden house' });
  const skilled = await volunteer(['medicine'], { name: 'Skilled' });
  const other = await volunteer([], { name: 'Other' });
  const { id } = (await asker.post('/requests', { kind: 'medicine', details: 'Tablets' })).body;

  assert.deepEqual(await kinds(skilled), ['help_wanted']);
  const before = (await skilled.get(`/requests/${id}`)).body;
  assert.equal(before.offered_to_me, true);
  for (const key of ['requester_name', 'requester_phone', 'house_name']) assert.equal(key in before, false, key);
  assert.equal(before.exact, false);

  assert.equal((await asker.post(`/requests/${id}/accept`)).status, 403);
  assert.equal((await skilled.post(`/requests/${id}/accept`)).status, 200);
  assert.equal((await other.post(`/requests/${id}/accept`)).body.error.code, 'already_taken');
  assert.equal((await other.get(`/requests/${id}`)).status, 404);
  assert.equal((await skilled.get(`/requests/${id}`)).body.requester_phone, asker.phone);

  await skilled.post(`/requests/${id}/start`);
  assert.equal((await other.post(`/requests/${id}/finish`)).status, 403);
  await skilled.post(`/requests/${id}/finish`);
  assert.equal((await asker.post(`/requests/${id}/rate`, { rating: 9 })).status, 400);
  assert.equal((await asker.post(`/requests/${id}/rate`, { rating: 5 })).status, 200);
  assert.equal((await asker.post(`/requests/${id}/rate`, { rating: 1 })).status, 403);
  const record = await db.one('SELECT commitments, completed, rating_sum, rating_count FROM volunteer_profiles WHERE user_id = $1', [skilled.id]);
  assert.deepEqual(record, { commitments: 1, completed: 1, rating_sum: 5, rating_count: 1 });
  const unused = await db.one('SELECT commitments FROM volunteer_profiles WHERE user_id = $1', [other.id]);
  assert.equal(unused.commitments, 0, 'being asked but not needed does not count');
});

test('when nobody answers, the next people are asked, then the coordinator is told once', async () => {
  await clearWard();
  const lead = await coordinator();
  const asker = await join('resident');
  const people = [];
  for (let i = 0; i < 4; i += 1) people.push(await volunteer(['food'], { lat: 9.47 + i * 0.004 }));
  await asker.post('/requests', { kind: 'food', details: 'Lunch' });
  assert.deepEqual(await kinds(people[3]), []);
  await expireOffers(db, new Date(Date.now() + 11 * 60000));
  assert.deepEqual(await kinds(people[3]), ['help_wanted']);
  await expireOffers(db, new Date(Date.now() + 22 * 60000));
  await expireOffers(db, new Date(Date.now() + 33 * 60000));
  assert.deepEqual(await kinds(lead), ['nobody_left']);
});

test('a volunteer can step back and someone else is asked', async () => {
  await clearWard();
  const asker = await join('resident');
  const first = await volunteer(['repair']);
  const second = await volunteer(['repair'], { lat: 9.475 });
  const { id } = (await asker.post('/requests', { kind: 'repair', details: 'Tap' })).body;
  await first.post(`/requests/${id}/accept`);
  await first.post(`/requests/${id}/release`);
  assert.equal((await second.get(`/requests/${id}`)).body.offered_to_me, true);
  assert.equal((await second.post(`/requests/${id}/accept`)).status, 200);
});

test('family can ask for an elder in another ward, strangers cannot', async () => {
  await clearWard();
  const elder = await join('elder');
  const family = await join('family', { ward_id: 2 });
  const refused = await family.post('/requests', { kind: 'food', details: 'Lunch', elder_id: elder.id });
  assert.equal(refused.status, 403);
  await family.post('/family', { code: elder.me.elder.family_code, relation: 'son' });
  const { id } = (await family.post('/requests', { kind: 'food', details: 'Lunch', elder_id: elder.id })).body;
  assert.equal((await family.get(`/requests/${id}`)).status, 200);
  assert.equal((await family.get('/requests')).body.length, 1);
  assert.equal((await elder.get(`/requests/${id}`)).body.mine, true);
  const outsider = await join('resident', { ward_id: 2 });
  assert.equal((await outsider.get(`/requests/${id}`)).status, 404);
});

test('flood mode ranks houses, and only verified helpers see the list', async () => {
  await clearWard();
  const lead = await coordinator();
  const low = await join('elder', { name: 'Low' });
  await join('elder', { name: 'High' });
  const helper = await volunteer([]);
  const resident = await join('resident');
  await lead.patch(`/ward/elders/${low.id}`, { low_lying: true, mobility: 'bedridden' });
  assert.equal((await helper.patch(`/flood/${low.id}`, { status: 'safe' })).body.error.code, 'flood_is_off');
  await lead.put('/flood', { on: true });
  assert.deepEqual((await helper.get('/flood')).body.houses.map((h) => h.name), ['Low', 'High']);
  assert.deepEqual((await resident.get('/flood')).body.houses, []);
  assert.equal((await resident.patch(`/flood/${low.id}`, { status: 'safe' })).status, 403);
  assert.equal((await helper.patch(`/flood/${low.id}`, { status: 'safe' })).status, 200);
  assert.equal((await helper.get('/flood')).body.houses[0].status, 'safe');
  assert.equal((await kinds(resident))[0], 'flood_on');
});

test('a coordinator cannot change people in another ward', async () => {
  await clearWard();
  const lead = await coordinator();
  const elder = await join('elder', { ward_id: 2 });
  assert.equal((await lead.patch(`/ward/elders/${elder.id}`, { checkin_by: '10:00' })).status, 404);
});

test('broken input gives a clear error, not a crash', async () => {
  const lead = await coordinator();
  assert.equal((await lead.get('/requests/abc')).status, 404);
  assert.equal((await lead.get('/requests/99999999999')).status, 404);
  assert.equal((await lead.get('/nothing-here')).status, 404);
  const res = await fetch(`${base}/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{broken' });
  assert.equal(res.status, 400);
  assert.equal((await lead.post('/simulate', { wards: 99999 })).status, 400);
  assert.equal((await lead.post('/simulate', { wards: 20 })).body.results.length, 4);
});

test('wrong passwords are limited, correct logins are not', async () => {
  const person = await join('resident');
  const limited = await new Promise((resolve) => { const s = createApp(db).listen(0, () => resolve(s)); });
  const login = (password) => fetch(`http://localhost:${limited.address().port}/api/login`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ phone: person.phone, password }),
  }).then((res) => res.status);
  for (let i = 0; i < 22; i += 1) assert.equal(await login('long-enough'), 200);
  for (let i = 0; i < 20; i += 1) assert.equal(await login('wrong-password'), 401);
  assert.equal(await login('wrong-password'), 429);
  limited.closeAllConnections();
  limited.close();
});
