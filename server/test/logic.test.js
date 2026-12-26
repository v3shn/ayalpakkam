import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evacuationPriority } from '../src/flood.js';
import { distanceKm, rankVolunteers, trustScore } from '../src/matching.js';
import { simulate } from '../src/simulation.js';
import { addDays, localDay, localMinutes } from '../src/time.js';

const person = (id, extra = {}) => ({
  id, lat: 9.5, lng: 76.35, available: true, verified: true, skills: [],
  commitments: 0, completed: 0, rating_sum: 0, rating_count: 0, ...extra,
});
const request = { requester_id: 99, kind: 'medicine', lat: 9.5, lng: 76.35 };

test('distance is right for a known pair of places', () => {
  // Alappuzha town to Kottayam town, in a straight line.
  const km = distanceKm({ lat: 9.4981, lng: 76.3388 }, { lat: 9.5916, lng: 76.5222 });
  assert.ok(km > 22 && km < 23.5, `got ${km}`);
});

test('a volunteer with the skill is placed above a slightly nearer one without it', () => {
  const ranked = rankVolunteers(request, [
    person(1, { lat: 9.501 }),
    person(2, { lat: 9.505, skills: ['medicine'] }),
  ]);
  assert.deepEqual(ranked.map((r) => r.volunteer.id), [2, 1]);
});

test('people who are away, unverified or asking for the help are left out', () => {
  const ranked = rankVolunteers({ ...request, kind: 'ride' }, [
    person(1, { available: false }), person(2, { verified: false }), person(99), person(4),
  ]);
  assert.deepEqual(ranked.map((r) => r.volunteer.id), [4]);
});

test('unverified volunteers can still take low-risk requests', () => {
  assert.equal(rankVolunteers({ ...request, kind: 'repair' }, [person(1, { verified: false })]).length, 1);
});

test('trust starts in the middle, rises with finished tasks and stays within 0 to 1', () => {
  const fresh = trustScore({});
  const good = trustScore({ commitments: 20, completed: 20, rating_sum: 100, rating_count: 20 });
  const poor = trustScore({ commitments: 20, completed: 2, rating_sum: 4, rating_count: 2 });
  assert.ok(poor < fresh && fresh < good && good <= 1 && poor >= 0);
});

test('evacuation order adds up and explains itself', () => {
  const urgent = evacuationPriority({ birth_year: 1940, low_lying: true, mobility: 'bedridden', medical_device: true, lives_alone: true, upper_floor: false }, 2026);
  assert.equal(urgent.points, 102);
  assert.deepEqual(urgent.reasons, ['low_lying', 'bedridden', 'medical_device', 'lives_alone', 'over_80']);
  const safe = evacuationPriority({ birth_year: 1960, low_lying: false, mobility: 'independent', medical_device: false, lives_alone: false, upper_floor: true }, 2026);
  assert.equal(safe.points, 0);
});

test('days and minutes follow Kerala time, not the server clock', () => {
  const lateEvening = new Date('2026-06-01T19:00:00Z');
  assert.equal(localDay(lateEvening), '2026-06-02');
  assert.equal(localMinutes(lateEvening), 30);
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
});

test('the simulation repeats exactly for the same seed', () => {
  const options = { wards: 20, volunteers: 15, requests: 20, seed: 7 };
  assert.deepEqual(simulate(options), simulate(options));
  assert.notDeepEqual(simulate(options).results, simulate({ ...options, seed: 8 }).results);
});

test('with no weight on trust the score behaves like nearest with the skill', () => {
  const { versus } = simulate({ wards: 20, weights: { distance: 0.3, skill: 0.7, trust: 0 } });
  assert.equal(versus.nearest_skilled.median.mean, 0);
});
