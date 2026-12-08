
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

// GET SPECIFIC LABORATORY INFORMATION
export const getStaffLaboratoryDetails = (req, res) => {
  if (!isStaff(req, res)) return;

  try {
    const laboratoryId = Number(req.params.id);

    if (!Number.isInteger(laboratoryId) || laboratoryId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid laboratory ID."
      });
    }

    const laboratory = db.prepare(`
      SELECT
        id,
        lab_name,
        room_number,
        capacity,
        status
      FROM laboratories
      WHERE id = ?
    `).get(laboratoryId);

    if (!laboratory) {
      return res.status(404).json({
        success: false,
        message: "Laboratory not found."
      });
    }

    // GET LABORATORY RESERVATIONS
    const reservations = db.prepare(`
      SELECT
        r.id,
        r.reservation_date,
        r.start_time,
        r.end_time,
        r.purpose,
        r.status,
        r.created_at,
        u.name AS student_name,
        u.email AS student_email
      FROM reservations r
      JOIN users u ON r.user_id = u.id
      WHERE r.laboratory_id = ?
      ORDER BY r.created_at DESC
    `).all(laboratoryId);

    // GET LABORATORY ISSUE REPORTS
    const issues = db.prepare(`
      SELECT
        i.id,
        i.issue_title,
        i.description,
        i.priority_level,
        i.status,
        i.admin_remarks,
        i.reported_at,
        u.name AS student_name,
        cu.unit_name,
        cu.unit_code
      FROM issues i
      JOIN users u ON i.user_id = u.id
      LEFT JOIN computer_units cu
        ON i.computer_unit_id = cu.id
      WHERE i.laboratory_id = ?
      ORDER BY i.reported_at DESC
    `).all(laboratoryId);

    // GET LABORATORY COMPUTER UNITS
    const computerUnits = db.prepare(`
      SELECT
        id,
        unit_name,
        unit_code,
        processor,
        ram,
        storage,
        status,
        notes
      FROM computer_units
      WHERE laboratory_id = ?
      ORDER BY unit_code ASC
    `).all(laboratoryId);

    // LABORATORY SUMMARY
    const summary = {
      totalReservations: reservations.length,
      pendingReservations: reservations.filter(
        item => item.status === "pending"
      ).length,
      approvedReservations: reservations.filter(
        item => item.status === "approved"
      ).length,
      totalIssues: issues.length,
      reportedIssues: issues.filter(
        item => item.status === "reported"
      ).length,
      inProgressIssues: issues.filter(
        item => item.status === "in_progress"
      ).length,
      resolvedIssues: issues.filter(
        item => item.status === "resolved"
      ).length,
      totalComputerUnits: computerUnits.length,
      availableUnits: computerUnits.filter(
        item => item.status === "available"
      ).length,
      inUseUnits: computerUnits.filter(
        item => item.status === "in_use"
      ).length,
      maintenanceUnits: computerUnits.filter(
        item => item.status === "maintenance"
      ).length
    };

    return res.status(200).json({
      success: true,
      laboratory,
      summary,
      reservations,
      issues,
      computerUnits
    });

  } catch (error) {
    console.error("Staff Laboratory Details Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve laboratory information."
    });
  }
};
