
import db from "./database.js";

try {
  const cleanup = db.transaction(() => {
    // HANAPIN ANG EXACT SAMPLE HOLIDAY RESERVATION
    const reservation = db.prepare(`
      SELECT
        r.id,
        r.user_id,
        r.reservation_date,
        r.purpose,
        u.name AS student_name,
        u.email
      FROM reservations r
      INNER JOIN users u ON u.id = r.user_id
      WHERE u.email = 'seed.student17@computerlab.com'
        AND r.purpose = 'Sample reservation 17'
        AND r.reservation_date = '2026-12-25'
    `).get();

    if (!reservation) {
      return {
        deleted: false,
        message: "No matching sample holiday reservation was found."
      };
    }

    // SAFETY CHECK: DAPAT ISANG RECORD LANG ANG MAHANAP
    const matches = db.prepare(`
      SELECT COUNT(*) AS total
      FROM reservations r
      INNER JOIN users u ON u.id = r.user_id
      WHERE u.email = 'seed.student17@computerlab.com'
        AND r.purpose = 'Sample reservation 17'
        AND r.reservation_date = '2026-12-25'
    `).get();

    if (matches.total !== 1) {
      throw new Error(
        `Safety check failed: found ${matches.total} matching reservations.`
      );
    }

    // BURAHIN ANG NOTIFICATIONS NA NAKAUUGNAY SA RESERVATION
    const notificationResult = db.prepare(`
      DELETE FROM notifications
      WHERE type = 'reservation'
        AND related_id = ?
    `).run(reservation.id);

    // BURAHIN ANG SPECIFIC SAMPLE RESERVATION
    const reservationResult = db.prepare(`
      DELETE FROM reservations
      WHERE id = ?
    `).run(reservation.id);

    return {
      deleted: reservationResult.changes === 1,
      reservationId: reservation.id,
      student: reservation.student_name,
      email: reservation.email,
      date: reservation.reservation_date,
      purpose: reservation.purpose,
      deletedNotifications: notificationResult.changes
    };
  });

  const result = cleanup();

  console.log("\nHOLIDAY SAMPLE RESERVATION CLEANUP");
  console.log("----------------------------------");
  console.log(result);

  if (result.deleted) {
    console.log("\nSuccessfully deleted the matching sample reservation.");
  } else {
    console.log("\nNo database record was deleted.");
  }
} catch (error) {
  console.error("\nCleanup failed:", error.message);
  process.exitCode = 1;
} finally {
  db.close();
}
