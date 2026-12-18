
import db from "../db/database.js";

// CHECK STAFF ACCESS
const isStaff = (req, res) => {
  if (!req.session.user) {
    res.status(401).json({
      success: false,
      message: "Please login first."
    });
    return false;
  }

  if (req.session.user.role !== "staff") {
    res.status(403).json({
      success: false,
      message: "Laboratory Staff access required."
    });
    return false;
  }

  return true;
};

// GET STAFF DASHBOARD STATISTICS
export const getStaffStatistics = (req, res) => {
  if (!isStaff(req, res)) return;

  try {
    // OVERALL RESERVATION STATISTICS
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

    // OVERALL ISSUE STATISTICS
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

    // LABORATORY OVERVIEW
    const laboratories = db.prepare(`
      SELECT
        l.id,
        l.lab_name,
        l.room_number,
        l.capacity,
        l.status,

        (
          SELECT COUNT(*)
          FROM reservations r
          WHERE r.laboratory_id = l.id
        ) AS total_reservations,

        (
          SELECT COUNT(*)
          FROM reservations r
          WHERE r.laboratory_id = l.id
          AND r.status = 'pending'
        ) AS pending_reservations,

        (
          SELECT COUNT(*)
          FROM issues i
          WHERE i.laboratory_id = l.id
        ) AS total_issues,

        (
          SELECT COUNT(*)
          FROM issues i
          WHERE i.laboratory_id = l.id
          AND i.status = 'reported'
        ) AS reported_issues,

        (
          SELECT COUNT(*)
          FROM issues i
          WHERE i.laboratory_id = l.id
          AND i.status = 'in_progress'
        ) AS in_progress_issues,

        (
          SELECT COUNT(*)
          FROM issues i
          WHERE i.laboratory_id = l.id
          AND i.status = 'resolved'
        ) AS resolved_issues

      FROM laboratories l
      ORDER BY l.id ASC
    `).all();

    res.json({
      success: true,

      statistics: {
        totalLaboratories: laboratories.length,
        totalReservations,
        pendingReservations,
        approvedReservations,
        totalIssues,
        reportedIssues,
        inProgressIssues,
        resolvedIssues
      },

      // BOTH PROPERTY NAMES FOR COMPATIBILITY
      laboratories,
      laboratoryOverview: laboratories
    });

  } catch (error) {
    console.error("Staff Statistics Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to load staff dashboard statistics."
    });
  }
};
