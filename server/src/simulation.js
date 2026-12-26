import { DEFAULT_WEIGHTS, distanceKm, scoreVolunteer } from './matching.js';

/**
 * Compares ways of choosing a volunteer, using made-up wards.
 *
 * Every method is tested on exactly the same wards, volunteers, requests and
 * luck, so a difference comes from the method and not from chance. Requests are
 * offered to one volunteer at a time.
 *
 * What the model assumes (see docs/RESEARCH.md):
 *   - people live at random points in a ward of the given size
 *   - each volunteer has a real reliability that no method can see. "Trust" only
 *     sees their past record, which is a noisy sign of it
 *   - a volunteer who lacks the skill says no; one who is busy says no
 *   - an unreliable volunteer may not answer, which wastes the full waiting time
 *   - helpers travel at 15 km/h, along roads 1.4 times the straight distance
 */
export const DEFAULTS = {
  wards: 200,
  volunteers: 30,
  requests: 60,
  wardKm: 3,
  seed: 2026,
  weights: DEFAULT_WEIGHTS,
};

export const METHODS = ['random', 'nearest', 'nearest_skilled', 'weighted'];

const DAY_MINUTES = 14 * 60;
const ANSWER_MINUTES = 2;
const NO_ANSWER_MINUTES = 10;
const MAX_OFFERS = 12;
const ON_TIME_MINUTES = 30;
const SKILLS = ['medicine', 'ride', 'blood', 'forms', 'food', 'repair'];
const KM_PER_DEGREE = 111.2;

/** Small seeded generator (mulberry32), so every run can be repeated. */
export function createRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (random, list) => list[Math.floor(random() * list.length)];
const place = (random, km) => ({
  lat: 9.5 + (random() * km) / KM_PER_DEGREE,
  lng: 76.35 + (random() * km) / (KM_PER_DEGREE * Math.cos((9.5 * Math.PI) / 180)),
});

function createWard(random, { volunteers, requests, wardKm }) {
  return {
    volunteers: Array.from({ length: volunteers }, (_, id) => {
      // Mostly reliable, with a tail of people who often do not follow through.
      const reliability = 0.35 + 0.6 * Math.max(random(), random());
      const commitments = Math.floor(random() * 25);
      let completed = 0;
      let ratingSum = 0;
      for (let i = 0; i < commitments; i += 1) {
        if (random() < reliability) {
          completed += 1;
          ratingSum += Math.max(1, Math.min(5, Math.round(2.5 + 2 * reliability + (random() - 0.5) * 2)));
        }
      }
      return {
        id,
        ...place(random, wardKm),
        reliability,
        skills: SKILLS.filter(() => random() < 0.4),
        commitments,
        completed,
        rating_sum: ratingSum,
        rating_count: completed,
      };
    }),
    requests: Array.from({ length: requests }, (_, id) => ({
      id,
      at: random() * DAY_MINUTES,
      ...place(random, wardKm),
      kind: pick(random, SKILLS),
      // Luck is fixed per volunteer and request, so every method meets the same luck.
      luck: Array.from({ length: volunteers }, () => random()),
      shuffle: Array.from({ length: volunteers }, () => random()),
      taskMinutes: 20 + random() * 40,
    })).sort((a, b) => a.at - b.at),
  };
}

function order(method, request, volunteers, weights) {
  const near = (a, b) => distanceKm(request, a) - distanceKm(request, b);
  const able = (v) => (v.skills.includes(request.kind) ? 0 : 1);
  switch (method) {
    case 'random':
      return [...volunteers].sort((a, b) => request.shuffle[a.id] - request.shuffle[b.id]);
    case 'nearest':
      return [...volunteers].sort(near);
    case 'nearest_skilled':
      return [...volunteers].sort((a, b) => able(a) - able(b) || near(a, b));
    default: {
      const score = new Map(volunteers.map((v) => [v.id, scoreVolunteer(request, v, weights).score]));
      return [...volunteers].sort((a, b) => score.get(b.id) - score.get(a.id));
    }
  }
}

function runDay(ward, method, weights) {
  const busyUntil = new Map();
  const responses = [];
  let offers = 0;
  for (const request of ward.requests) {
    let clock = request.at;
    let response = Infinity;
    for (const volunteer of order(method, request, ward.volunteers, weights).slice(0, MAX_OFFERS)) {
      offers += 1;
      const able = volunteer.skills.includes(request.kind);
      const free = (busyUntil.get(volunteer.id) ?? 0) <= clock;
      if (request.luck[volunteer.id] >= volunteer.reliability) {
        clock += NO_ANSWER_MINUTES;
        continue;
      }
      clock += ANSWER_MINUTES;
      if (!able || !free) continue;
      const travel = ((distanceKm(request, volunteer) * 1.4) / 15) * 60;
      response = clock + travel - request.at;
      busyUntil.set(volunteer.id, clock + travel * 2 + request.taskMinutes);
      break;
    }
    responses.push(response);
  }
  responses.sort((a, b) => a - b);
  return {
    median: responses[Math.floor(responses.length / 2)],
    slow: responses[Math.floor(responses.length * 0.9)],
    onTime: responses.filter((r) => r <= ON_TIME_MINUTES).length / responses.length,
    offers: offers / responses.length,
  };
}

// When nobody can be found the wait has no end, so it is counted as 2 hours.
const cap = (minutes) => Math.min(minutes, 120);

/** Mean over wards, with a 95% interval. */
function meanWithMargin(values) {
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
  const variance = values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / Math.max(1, values.length - 1);
  return { mean, margin: 1.96 * Math.sqrt(variance / values.length) };
}

export function simulate(options = {}) {
  const settings = { ...DEFAULTS, ...options };
  const random = createRandom(settings.seed);
  const days = Object.fromEntries(METHODS.map((method) => [method, []]));
  for (let i = 0; i < settings.wards; i += 1) {
    const ward = createWard(random, settings);
    for (const method of METHODS) days[method].push(runDay(ward, method, settings.weights));
  }
  const results = METHODS.map((method) => ({
    method,
    ...Object.fromEntries(
      ['median', 'slow', 'onTime', 'offers'].map((key) => [key, meanWithMargin(days[method].map((day) => cap(day[key])))]),
    ),
  }));
  // Paired difference, "weighted" minus the other method, on the same wards.
  const versus = Object.fromEntries(
    ['nearest', 'nearest_skilled'].map((method) => [
      method,
      Object.fromEntries(
        ['median', 'slow'].map((key) => [
          key,
          meanWithMargin(days.weighted.map((day, i) => cap(day[key]) - cap(days[method][i][key]))),
        ]),
      ),
    ]),
  );
  return { settings, results, versus };
}
