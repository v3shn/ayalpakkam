/**
 * Volunteer matching.
 *
 * Every volunteer gets a score from 0 to 1 built from three parts:
 *   distance  how close they are
 *   skill     whether they said they can do this kind of help
 *   trust     how often they finish what they take on, and how they are rated
 *
 * The parts are returned with the score, so the app can always show why a
 * person was chosen.
 */
export const DEFAULT_WEIGHTS = { distance: 0.4, skill: 0.35, trust: 0.25 };

/** Distance at which the distance part falls to about 37%. */
const DISTANCE_SCALE_KM = 1.5;

/** Kinds of help where the volunteer must be verified by the ward first. */
export const VERIFIED_ONLY = new Set(['ride', 'medicine', 'checkin']);

export function distanceKm(a, b) {
  const rad = (deg) => (deg * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/**
 * Trust from history. New volunteers start near the middle instead of at 0 or 1:
 * the estimate acts as if they already had 3 finished tasks out of 5, and two
 * ratings of 4.
 */
export function trustScore({ commitments = 0, completed = 0, rating_sum = 0, rating_count = 0 }) {
  const finishRate = Math.min(1, (completed + 3) / (commitments + 5));
  const rating = (rating_sum + 8) / (rating_count + 2);
  return 0.7 * finishRate + 0.3 * ((rating - 1) / 4);
}

export function scoreVolunteer(request, volunteer, weights = DEFAULT_WEIGHTS) {
  const km = distanceKm(request, volunteer);
  const distance = Math.exp(-km / DISTANCE_SCALE_KM);
  // "Other" has no matching skill, and a check-in visit only needs a person.
  const needsSkill = !['other', 'checkin'].includes(request.kind);
  const skill = !needsSkill || volunteer.skills.includes(request.kind) ? 1 : 0;
  const trust = trustScore(volunteer);
  const total = weights.distance + weights.skill + weights.trust;
  const score =
    (weights.distance * distance + weights.skill * skill + weights.trust * trust) / total;
  return { score, parts: { km, distance, skill, trust } };
}

export function isEligible(request, volunteer) {
  if (!volunteer.available) return false;
  if (volunteer.id === request.requester_id) return false;
  if (volunteer.lat == null || volunteer.lng == null) return false;
  return volunteer.verified || !VERIFIED_ONLY.has(request.kind);
}

/** Best first. Volunteers who are not eligible are left out. */
export function rankVolunteers(request, volunteers, weights = DEFAULT_WEIGHTS) {
  return volunteers
    .filter((v) => isEligible(request, v))
    .map((volunteer) => ({ volunteer, ...scoreVolunteer(request, volunteer, weights) }))
    .sort((a, b) => b.score - a.score || a.parts.km - b.parts.km);
}
