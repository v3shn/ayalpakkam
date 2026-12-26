import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { config } from './config.js';
import { HttpError } from './http.js';

const scryptAsync = promisify(scrypt);
const COOKIE = 'ayal_session';
// Long, so an elderly person does not have to log in again and again.
const SESSION_DAYS = 180;

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, 32);
  return `${salt.toString('hex')}:${key.toString('hex')}`;
}

export async function verifyPassword(password, stored) {
  const [salt, key] = stored.split(':').map((hex) => Buffer.from(hex, 'hex'));
  return timingSafeEqual(await scryptAsync(password, salt, 32), key);
}

const hashToken = (token) => createHash('sha256').update(token).digest('hex');

const readCookie = (req) =>
  (req.headers.cookie ?? '')
    .split(';')
    .map((pair) => pair.trim().split('='))
    .find(([name]) => name === COOKIE)?.[1];

const cookieOptions = () => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: config.production,
  path: '/',
});

/** Only the hash is stored, so a leaked table cannot be used to log in. */
export async function startSession(db, res, userId) {
  const token = randomBytes(32).toString('hex');
  const expires = new Date(Date.now() + SESSION_DAYS * 86400000);
  await db.query('DELETE FROM sessions WHERE expires_at < now()');
  await db.query('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)', [
    hashToken(token), userId, expires.toISOString(),
  ]);
  res.cookie(COOKIE, token, { ...cookieOptions(), expires });
}

export async function endSession(db, req, res) {
  const token = readCookie(req);
  if (token) await db.query('DELETE FROM sessions WHERE token_hash = $1', [hashToken(token)]);
  res.clearCookie(COOKIE, cookieOptions());
}

/** Puts the logged-in user on req.user, or null. */
export const loadUser = (db) => async (req, _res, next) => {
  const token = readCookie(req);
  req.user = token
    ? await db.one(
        `SELECT u.id, u.ward_id, u.name, u.phone, u.role, u.language, u.house_name, u.lat, u.lng
           FROM sessions s JOIN users u ON u.id = s.user_id
          WHERE s.token_hash = $1 AND s.expires_at > now()`,
        [hashToken(token)],
      )
    : null;
  next();
};

export function requireUser(req, _res, next) {
  if (!req.user) throw new HttpError(401, 'login_required');
  next();
}

export const requireRole = (...roles) => (req, _res, next) => {
  if (!req.user) throw new HttpError(401, 'login_required');
  if (!roles.includes(req.user.role)) throw new HttpError(403, 'not_allowed');
  next();
};

// Letters and digits that are easy to read out on the phone (no 0/O, 1/I).
const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** The code an elder gives to family, so nobody can follow them without being asked. */
export const newFamilyCode = () =>
  Array.from({ length: 8 }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join('');
