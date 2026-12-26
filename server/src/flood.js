/**
 * Evacuation order for flood mode. Points are fixed and listed with the result,
 * so a ward member can see, and question, why one house is above another.
 */
export const POINTS = {
  low_lying: 30,
  bedridden: 30,
  assisted: 18,
  medical_device: 20,
  lives_alone: 12,
  over_80: 10,
  over_70: 5,
  // A usable upper floor buys time, so it lowers the priority.
  upper_floor: -10,
};

export function evacuationPriority(profile, year = new Date().getFullYear()) {
  const age = year - profile.birth_year;
  const reasons = [];
  if (profile.low_lying) reasons.push('low_lying');
  if (profile.mobility === 'bedridden') reasons.push('bedridden');
  if (profile.mobility === 'assisted') reasons.push('assisted');
  if (profile.medical_device) reasons.push('medical_device');
  if (profile.lives_alone) reasons.push('lives_alone');
  if (age >= 80) reasons.push('over_80');
  else if (age >= 70) reasons.push('over_70');
  if (profile.upper_floor) reasons.push('upper_floor');
  const points = Math.max(0, reasons.reduce((sum, reason) => sum + POINTS[reason], 0));
  return { points, reasons, age };
}
