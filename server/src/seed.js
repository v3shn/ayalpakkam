import { fileURLToPath } from 'node:url';
import { hashPassword, newFamilyCode } from './auth.js';
import { openDatabase } from './db.js';
import { rankVolunteers } from './matching.js';
import { addDays, localDay, localMinutes } from './time.js';
import { wardVolunteers } from './volunteers.js';

/**
 * Sample people for trying the app. Nobody here is real. Their phone numbers
 * start with 1, which no Indian mobile number does.
 */
const PASSWORD = 'sample-1234';

export const DEMO_LOGINS = [
  { role: 'elder', name: 'Kunjamma Varghese', phone: '1000000001', password: PASSWORD },
  { role: 'family', name: 'Anu Varghese', phone: '1000000021', password: PASSWORD },
  { role: 'volunteer', name: 'Anandu R', phone: '1000000031', password: PASSWORD },
  { role: 'coordinator', name: 'Bindu Suresh', phone: '1000000041', password: PASSWORD },
];

const CENTRE = { lat: 9.4702, lng: 76.3553 };

// [name, phone end, house, language, north km, east km, elder details]
const ELDERS = [
  ['Kunjamma Varghese', '01', 'Puthenveedu', 'ml', 0.35, -0.4, { birth_year: 1948, mobility: 'independent', low_lying: true }],
  ['Raghavan Pillai', '02', 'Kizhakkethil', 'ml', -0.2, 0.3, { birth_year: 1943, mobility: 'assisted' }],
  ['Aminabeevi', '03', 'Darul Aman', 'ml', 0.6, 0.55, { birth_year: 1952, mobility: 'independent', upper_floor: true }],
  ['Thankamma K', '04', 'Cheruvilla', 'ml', -0.7, -0.2, { birth_year: 1945, mobility: 'bedridden', low_lying: true, medical_device: true, lives_alone: false }],
  ['Joseph Chacko', '05', 'Vadakkekara', 'en', 0.1, 0.8, { birth_year: 1956, mobility: 'independent' }],
  ['Sarojini Amma', '06', 'Thekkedathu', 'ml', -0.45, 0.7, { birth_year: 1940, mobility: 'assisted', low_lying: true }],
  ['Abdul Khader', '07', 'Baithul Noor', 'ml', 0.8, -0.1, { birth_year: 1950, mobility: 'independent' }],
  ['Leela Bai', '08', 'Lakshmi Nivas', 'ml', -0.9, 0.35, { birth_year: 1954, mobility: 'independent', upper_floor: true, lives_alone: false }],
];

// [name, phone end, house, language, role, north km, east km, volunteer details]
const PEOPLE = [
  ['Anu Varghese', '21', null, 'en', 'family', 0, 0, null],
  ['Nazeer A', '22', null, 'en', 'family', 0, 0, null],
  ['Anandu R', '31', 'Souparnika', 'en', 'resident', 0.2, -0.25, { skills: ['ride', 'medicine', 'repair'], verified: true, commitments: 18, completed: 17, rating_sum: 66, rating_count: 14 }],
  ['Fathima N', '32', 'Manzil', 'ml', 'resident', 0.5, 0.35, { skills: ['medicine', 'food', 'forms'], verified: true, commitments: 12, completed: 12, rating_sum: 49, rating_count: 10 }],
  ['Jibin Thomas', '33', 'Kallarackal', 'ml', 'resident', -0.15, 0.1, { skills: ['blood', 'ride'], verified: true, commitments: 9, completed: 5, rating_sum: 18, rating_count: 5 }],
  ['Sreelakshmi S', '34', 'Sreevalsam', 'en', 'resident', -0.6, 0.45, { skills: ['forms', 'medicine'], verified: true, commitments: 7, completed: 7, rating_sum: 24, rating_count: 5 }],
  ['Biswajit Das', '35', null, 'bn', 'resident', 0.05, 0.6, { skills: ['repair', 'food'], verified: false, commitments: 3, completed: 3, rating_sum: 14, rating_count: 3 }],
  ['Mini George', '36', 'Mattathil', 'ml', 'resident', -0.8, -0.35, { skills: ['food', 'medicine', 'blood'], verified: true, commitments: 15, completed: 13, rating_sum: 52, rating_count: 12 }],
  ['Rakesh Kumar', '37', null, 'hi', 'resident', 0.3, 0.75, { skills: ['repair', 'blood'], verified: false, commitments: 0, completed: 0, rating_sum: 0, rating_count: 0 }],
  ['Bindu Suresh', '41', 'Ushus', 'en', 'coordinator', 0, 0.05, null],
];

const clock = (minutes) => {
  const quarter = Math.max(0, Math.min(23 * 60 + 45, Math.round(minutes / 15) * 15));
  return `${String(Math.floor(quarter / 60)).padStart(2, '0')}:${String(quarter % 60).padStart(2, '0')}`;
};
const place = (north, east) => ({ lat: CENTRE.lat + north / 111.2, lng: CENTRE.lng + east / 109.7 });
const ago = (minutes) => new Date(Date.now() - minutes * 60000).toISOString();

export async function seedDemo(db) {
  const hash = await hashPassword(PASSWORD);
  const now = new Date();
  const today = localDay(now);
  const minutesNow = localMinutes(now);
  const ids = {};

  await db.tx(async (t) => {
    const ward = await t.one(
      "INSERT INTO wards (name, local_body, district, lat, lng) VALUES ('Kaithapuzha ward', 'Sample Grama Panchayat', 'Alappuzha', $1, $2) RETURNING id",
      [CENTRE.lat, CENTRE.lng],
    );
    const addUser = async (name, end, house, language, role, north, east) => {
      const { lat, lng } = place(north, east);
      const row = await t.one(
        `INSERT INTO users (ward_id, name, phone, password_hash, role, language, house_name, lat, lng, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
        [ward.id, name, `10000000${end}`, hash, role, language, house, lat, lng, ago(60 * 24 * 60)],
      );
      ids[name] = row.id;
    };

    for (const [name, end, house, language, role, north, east, volunteer] of PEOPLE) {
      await addUser(name, end, house, language, role, north, east);
      if (volunteer) {
        await t.query(
          `INSERT INTO volunteer_profiles (user_id, verified, skills, commitments, completed, rating_sum, rating_count)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [ids[name], volunteer.verified, volunteer.skills, volunteer.commitments, volunteer.completed, volunteer.rating_sum, volunteer.rating_count],
        );
      }
    }

    const neighbours = {
      'Kunjamma Varghese': 'Anandu R', 'Raghavan Pillai': 'Jibin Thomas', Aminabeevi: 'Fathima N',
      'Thankamma K': 'Mini George', 'Sarojini Amma': 'Sreelakshmi S', 'Leela Bai': 'Sreelakshmi S',
    };
    for (const [name, end, house, language, north, east, detail] of ELDERS) {
      await addUser(name, end, house, language, 'elder', north, east);
      // Kunjamma can still press the button. Raghavan is a little late, so the app has something to show.
      const checkinBy = name === 'Kunjamma Varghese' ? clock(minutesNow + 60) : name === 'Raghavan Pillai' ? clock(minutesNow - 22) : '09:00';
      await t.query(
        `INSERT INTO elder_profiles (user_id, birth_year, lives_alone, mobility, medical_device, low_lying, upper_floor, checkin_by, neighbour_id, family_code)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [ids[name], detail.birth_year, detail.lives_alone ?? true, detail.mobility, detail.medical_device ?? false,
          detail.low_lying ?? false, detail.upper_floor ?? false, checkinBy, ids[neighbours[name]] ?? null, newFamilyCode()],
      );
    }

    await t.query("INSERT INTO family_links (family_id, elder_id, relation) VALUES ($1, $2, 'daughter'), ($3, $4, 'son'), ($1, $5, 'other')", [
      ids['Anu Varghese'], ids['Kunjamma Varghese'], ids['Nazeer A'], ids.Aminabeevi, ids['Raghavan Pillai'],
    ]);

    // Two weeks of check-ins, with a few missed days that someone followed up.
    const missed = {
      'Kunjamma Varghese': { 5: ['Anandu R', 'safe'] },
      'Raghavan Pillai': { 3: ['Jibin Thomas', 'safe'], 9: ['Jibin Thomas', 'safe'] },
      'Sarojini Amma': { 7: ['Sreelakshmi S', 'needs_care'] },
    };
    for (const [index, [name]] of ELDERS.entries()) {
      for (let back = 13; back >= 0; back -= 1) {
        const day = addDays(today, -back);
        const helper = missed[name]?.[back];
        if (helper) {
          const opened = new Date(`${day}T09:00:00+05:30`);
          const closed = new Date(opened.getTime() + 38 * 60000);
          const alert = await t.one(
            `INSERT INTO alerts (elder_id, day, level, status, responder_id, outcome, opened_at, closed_at)
             VALUES ($1, $2, 2, 'closed', $3, $4, $5, $6) RETURNING id`,
            [ids[name], day, ids[helper[0]], helper[1], opened.toISOString(), closed.toISOString()],
          );
          const events = [['opened', 0, null], ['neighbour_told', 15, null], ['responding', 21, ids[helper[0]]], [helper[1], 38, ids[helper[0]]]];
          for (const [kind, after, actor] of events) {
            await t.query('INSERT INTO alert_events (alert_id, kind, actor_id, created_at) VALUES ($1, $2, $3, $4)', [
              alert.id, kind, actor, new Date(opened.getTime() + after * 60000).toISOString(),
            ]);
          }
          await t.query("INSERT INTO alert_people (alert_id, user_id, reason) VALUES ($1, $2, 'neighbour')", [alert.id, ids[helper[0]]]);
          const family = await t.query('SELECT family_id FROM family_links WHERE elder_id = $1', [ids[name]]);
          for (const { family_id } of family) {
            await t.query("INSERT INTO alert_people (alert_id, user_id, reason) VALUES ($1, $2, 'family')", [alert.id, family_id]);
          }
          continue;
        }
        const waitingToday = back === 0 && ['Kunjamma Varghese', 'Raghavan Pillai'].includes(name);
        if (waitingToday) continue;
        const morning = new Date(`${day}T06:40:00+05:30`).getTime() + ((index * 37 + back * 53) % 130) * 60000;
        await t.query('INSERT INTO checkins (elder_id, day, checked_at) VALUES ($1, $2, $3)', [
          ids[name], day, new Date(Math.min(morning, now.getTime())).toISOString(),
        ]);
      }
    }

    // [who, asked by, kind, details, urgent, minutes ago, status, helper, minutes to accept, rating]
    const requests = [
      ['Sarojini Amma', null, 'medicine', 'Pick up my monthly tablets from the medical shop near the ferry. The prescription is with me.', false, 12, 'open'],
      ['Joseph Chacko', null, 'forms', 'Help to submit the pension mustering form online.', false, 95, 'open'],
      ['Rakesh Kumar', null, 'forms', 'Need someone to explain a hospital insurance form in Hindi.', false, 40, 'open'],
      ['Aminabeevi', 'Nazeer A', 'ride', 'Eye check-up at the taluk hospital tomorrow at 10 in the morning.', false, 180, 'accepted', 'Anandu R', 9],
      ['Abdul Khader', null, 'repair', 'The kitchen tap keeps leaking.', false, 60 * 26, 'done', 'Anandu R', 14, 5],
      ['Kunjamma Varghese', 'Anu Varghese', 'food', 'Bring lunch for two days. Amma has a fever.', true, 60 * 50, 'done', 'Fathima N', 4, 5],
      ['Leela Bai', null, 'medicine', 'Inhaler refill.', true, 60 * 75, 'done', 'Sreelakshmi S', 6, 5],
      ['Thankamma K', null, 'blood', 'One unit of O positive for a surgery at the medical college.', true, 60 * 120, 'done', 'Mini George', 11, 4],
    ];
    const volunteers = await wardVolunteers(t, ward.id);
    for (const [who, by, kind, details, urgent, minutes, status, helper, accept, rating] of requests) {
      const person = await t.one('SELECT id, lat, lng FROM users WHERE id = $1', [ids[who]]);
      const created = Date.now() - minutes * 60000;
      const at = (after) => (after == null ? null : new Date(created + after * 60000).toISOString());
      const request = await t.one(
        `INSERT INTO requests (ward_id, requester_id, created_by, kind, details, urgent, lat, lng, status, volunteer_id, rating, created_at, accepted_at, done_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) RETURNING *`,
        [ward.id, person.id, ids[by] ?? person.id, kind, details, urgent, person.lat, person.lng, status, ids[helper] ?? null,
          rating ?? null, at(0), at(accept), status === 'done' ? at(accept + 55) : null],
      );
      for (const { volunteer, score, parts } of rankVolunteers(request, volunteers).slice(0, 3)) {
        const response = status === 'open' ? 'pending' : volunteer.id === ids[helper] ? 'accepted' : 'closed';
        await t.query(
          'INSERT INTO request_offers (request_id, volunteer_id, score, parts, response) VALUES ($1, $2, $3, $4, $5)',
          [request.id, volunteer.id, score, JSON.stringify(parts), response],
        );
        if (response === 'pending') {
          await t.query("INSERT INTO notifications (user_id, kind, params, link, created_at) VALUES ($1, 'help_wanted', $2, $3, $4)", [
            volunteer.id, JSON.stringify({ request: kind }), `/requests/${request.id}`, at(0),
          ]);
        }
      }
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const db = await openDatabase();
  if (process.argv.includes('--reset')) {
    const users = await db.one("SELECT count(*)::int AS n FROM users WHERE phone NOT LIKE '1%'");
    if (users.n > 0 && !process.argv.includes('--force')) {
      console.error(`This database has ${users.n} real accounts. Nothing was changed. Add --force to delete them.`);
      await db.close();
      process.exit(1);
    }
    await db.exec('TRUNCATE wards, users RESTART IDENTITY CASCADE');
  }
  await seedDemo(db);
  console.log(`Sample ward ready. Every sample login uses the password "${PASSWORD}".`);
  for (const login of DEMO_LOGINS) console.log(`  ${login.role.padEnd(12)} ${login.phone}  ${login.name}`);
  await db.close();
}
