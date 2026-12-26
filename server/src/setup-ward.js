// Adds a real ward and its coordinator:
//   npm run setup-ward -- --ward "Ward 7" --local-body "Name of panchayat" --district Alappuzha \
//     --lat 9.49 --lng 76.33 --name "Coordinator name" --phone 9XXXXXXXXX
import { createInterface } from 'node:readline/promises';
import { parseArgs } from 'node:util';
import { hashPassword } from './auth.js';
import { openDatabase } from './db.js';

const names = ['ward', 'local-body', 'district', 'lat', 'lng', 'name', 'phone'];
const { values } = parseArgs({ options: Object.fromEntries(names.map((name) => [name, { type: 'string' }])) });
const missing = names.filter((name) => !values[name]);
const lat = Number(values.lat);
const lng = Number(values.lng);

if (missing.length) stop(`Missing: ${missing.map((name) => `--${name}`).join(', ')}`);
if (!/^[6-9]\d{9}$/.test(values.phone)) stop('--phone must be a 10-digit Indian mobile number.');
if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) stop('--lat and --lng must be coordinates.');

const prompt = createInterface({ input: process.stdin, output: process.stdout });
const password = await prompt.question('Password for the coordinator (8 characters or more): ');
prompt.close();
if (password.length < 8) stop('The password is too short.');

const db = await openDatabase();
try {
  await db.tx(async (t) => {
    const ward = await t.one('INSERT INTO wards (name, local_body, district, lat, lng) VALUES ($1, $2, $3, $4, $5) RETURNING id', [
      values.ward, values['local-body'], values.district, lat, lng,
    ]);
    await t.query(
      "INSERT INTO users (ward_id, name, phone, password_hash, role, lat, lng) VALUES ($1, $2, $3, $4, 'coordinator', $5, $6)",
      [ward.id, values.name, values.phone, await hashPassword(password), lat, lng],
    );
  });
  console.log(`Added ${values.ward}. ${values.name} can now log in with ${values.phone}.`);
} catch (error) {
  console.error(error.code === '23505' ? 'That phone number already has an account.' : error);
  process.exitCode = 1;
} finally {
  await db.close();
}

function stop(message) {
  console.error(message);
  process.exit(1);
}
