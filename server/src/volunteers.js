/** Everyone in a ward who has offered to help, in the shape matching.js expects. */
export function wardVolunteers(db, wardId) {
  return db.query(
    `SELECT u.id, u.name, u.phone, u.lat, u.lng, v.available, v.verified, v.skills,
            v.commitments, v.completed, v.rating_sum, v.rating_count
       FROM volunteer_profiles v JOIN users u ON u.id = v.user_id
      WHERE u.ward_id = $1
      ORDER BY u.name`,
    [wardId],
  );
}
