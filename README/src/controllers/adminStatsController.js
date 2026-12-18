
import db from "../db/database.js";

// CHECK ADMIN ACCESS
const isAdmin = (req, res) => {
  if (!req.session.user) {
    res.status(401).json({
      success: false,
      message: "Please login first."
    });
    return false;
  }

  if (req.session.user.role !== "admin") {
    res.status(403).json({
      success: false,
      message: "Administrator access required."
    });
    return false;
  }

  return true;
};

// GET ADMIN DASHBOARD STATISTICS
export const getAdminStatistics = (req, res) => {
  if (!isAdmin(req, res)) return;

  try {
    const totalStudents = db.prepare(`
      SELECT COUNT(*) AS total
      FROM users
      WHERE role = 'student'
    `).get().total;

    const totalReservations = db.prepare(`
      SELECT COUNT(*) AS total
      FROM reservations
    `).get().total;

    const pendingReservations = db.prepare(`
      SELECT COUNT(*) AS total
      FROM reservations
      WHERE status = 'pending'
    `).get().total;

    const approvedReservations = db.prepare(`
      SELECT COUNT(*) AS total
      FROM reservations
      WHERE status = 'approved'
    `).get().total;

    const rejectedReservations = db.prepare(`
      SELECT COUNT(*) AS total
      FROM reservations
      WHERE status = 'rejected'
    `).get().total;

    const totalIssues = db.prepare(`
      SELECT COUNT(*) AS total
      FROM issues
    `).get().total;

    const reportedIssues = db.prepare(`
      SELECT COUNT(*) AS total
      FROM issues
      WHERE status = 'reported'
    `).get().total;

    const inProgressIssues = db.prepare(`
      SELECT COUNT(*) AS total
      FROM issues
      WHERE status = 'in_progress'
    `).get().total;

    const resolvedIssues = db.prepare(`
      SELECT COUNT(*) AS total
      FROM issues
      WHERE status = 'resolved'
    `).get().total;

    const totalLaboratories = db.prepare(`
      SELECT COUNT(*) AS total
      FROM laboratories
    `).get().total;

    const reservationChart = db.prepare(`
      SELECT status, COUNT(*) AS total
      FROM reservations
      GROUP BY status
    `).all();

    const issueChart = db.prepare(`
      SELECT status, COUNT(*) AS total
      FROM issues
      GROUP BY status
    `).all();

    const recentActivities = db.prepare(`
      SELECT *
      FROM (
        SELECT
          'reservation' AS activity_type,
          r.id AS record_id,
          u.name AS student_name,
          l.lab_name AS laboratory_name,
          r.status AS status,
          r.created_at AS activity_date,
          r.purpose AS description
        FROM reservations r
        JOIN users u ON r.user_id = u.id
        JOIN laboratories l ON r.laboratory_id = l.id

        UNION ALL

        SELECT
          'issue' AS activity_type,
          i.id AS record_id,
          u.name AS student_name,
          l.lab_name AS laboratory_name,
          i.status AS status,
          i.reported_at AS activity_date,
          i.issue_title AS description
        FROM issues i
        JOIN users u ON i.user_id = u.id
        JOIN laboratories l ON i.laboratory_id = l.id
      )
      ORDER BY activity_date DESC
      LIMIT 10
    `).all();

    res.json({
      success: true,
      statistics: {
        totalStudents,
        totalReservations,
        pendingReservations,
        approvedReservations,
        rejectedReservations,
        totalIssues,
        reportedIssues,
        inProgressIssues,
        resolvedIssues,
        totalLaboratories
      },
      charts: {
        reservations: reservationChart,
        issues: issueChart
      },
      recentActivities
    });

  } catch (error) {
    console.error("Admin Statistics Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to load admin dashboard statistics."
    });
  }
};
