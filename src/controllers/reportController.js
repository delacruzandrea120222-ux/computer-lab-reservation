
import db from "../db/database.js";

// CHECK ADMIN ACCESS
const isAdmin = (req, res) => {
  if (!req.session.user) {
    res.status(401).json({
      success: false,
      message: "You are not logged in."
    });
    return false;
  }

  if (req.session.user.role !== "admin") {
    res.status(403).json({
      success: false,
      message: "Access denied. Admin only."
    });
    return false;
  }

  return true;
};

// VALIDATE DATE FILTERS
const getDateFilters = (req, res, column) => {
  const { startDate, endDate } = req.query;

  const isValidDate = (value) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return false;
    }

    const date = new Date(`${value}T00:00:00Z`);

    return !Number.isNaN(date.getTime()) &&
      date.toISOString().slice(0, 10) === value;
  };

  if (startDate && !isValidDate(startDate)) {
    res.status(400).json({
      success: false,
      message: "Invalid startDate. Use YYYY-MM-DD."
    });
    return null;
  }

  if (endDate && !isValidDate(endDate)) {
    res.status(400).json({
      success: false,
      message: "Invalid endDate. Use YYYY-MM-DD."
    });
    return null;
  }

  if (startDate && endDate && startDate > endDate) {
    res.status(400).json({
      success: false,
      message: "Start date cannot be later than end date."
    });
    return null;
  }

  let sql = "";
  const params = [];

  if (startDate) {
    sql += ` AND date(${column}) >= date(?)`;
    params.push(startDate);
  }

  if (endDate) {
    sql += ` AND date(${column}) <= date(?)`;
    params.push(endDate);
  }

  return { sql, params };
};

// GET RESERVATION REPORTS
export const getReservationReports = (req, res) => {
  if (!isAdmin(req, res)) return;

  try {
    const filters = getDateFilters(
      req,
      res,
      "r.reservation_date"
    );

    if (!filters) return;

    const reports = db.prepare(`
      SELECT
        r.id,
        u.name AS student_name,
        u.email AS student_email,
        l.lab_name,
        l.room_number,
        r.reservation_date,
        r.start_time,
        r.end_time,
        r.purpose,
        r.status,
        r.created_at
      FROM reservations r
      JOIN users u ON r.user_id = u.id
      JOIN laboratories l ON r.laboratory_id = l.id
      WHERE 1 = 1
      ${filters.sql}
      ORDER BY r.reservation_date DESC, r.start_time ASC
    `).all(...filters.params);

    const summary = {
      total: reports.length,
      pending: reports.filter(r => r.status === "pending").length,
      approved: reports.filter(r => r.status === "approved").length,
      rejected: reports.filter(r => r.status === "rejected").length,
      cancelled: reports.filter(r => r.status === "cancelled").length
    };

    res.json({
      success: true,
      summary,
      reports
    });
  } catch (error) {
    console.error("Reservation Reports Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to load reservation reports."
    });
  }
};

// GET ISSUE REPORTS
export const getIssueReports = (req, res) => {
  if (!isAdmin(req, res)) return;

  try {
    const filters = getDateFilters(
      req,
      res,
      "i.reported_at"
    );

    if (!filters) return;

    const reports = db.prepare(`
      SELECT
        i.id,
        u.name AS student_name,
        u.email AS student_email,
        l.lab_name,
        l.room_number,
        i.issue_title,
        i.description,
        i.priority_level,
        i.status,
        i.admin_remarks,
        i.reported_at
      FROM issues i
      JOIN users u ON i.user_id = u.id
      JOIN laboratories l ON i.laboratory_id = l.id
      WHERE 1 = 1
      ${filters.sql}
      ORDER BY i.reported_at DESC
    `).all(...filters.params);

    const summary = {
      total: reports.length,
      reported: reports.filter(r => r.status === "reported").length,
      inProgress: reports.filter(r => r.status === "in_progress").length,
      resolved: reports.filter(r => r.status === "resolved").length
    };

    res.json({
      success: true,
      summary,
      reports
    });
  } catch (error) {
    console.error("Issue Reports Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to load issue reports."
    });
  }
};

// GET LABORATORY SUMMARY
export const getLaboratorySummary = (req, res) => {
  if (!isAdmin(req, res)) return;

  try {
    const reservationFilters = getDateFilters(
      req,
      res,
      "r.reservation_date"
    );

    if (!reservationFilters) return;

    const issueFilters = getDateFilters(
      req,
      res,
      "i.reported_at"
    );

    if (!issueFilters) return;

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
          ${reservationFilters.sql}
        ) AS total_reservations,

        (
          SELECT COUNT(*)
          FROM reservations r
          WHERE r.laboratory_id = l.id
          AND r.status = 'pending'
          ${reservationFilters.sql}
        ) AS pending_reservations,

        (
          SELECT COUNT(*)
          FROM reservations r
          WHERE r.laboratory_id = l.id
          AND r.status = 'approved'
          ${reservationFilters.sql}
        ) AS approved_reservations,

        (
          SELECT COUNT(*)
          FROM issues i
          WHERE i.laboratory_id = l.id
          ${issueFilters.sql}
        ) AS total_issues,

        (
          SELECT COUNT(*)
          FROM issues i
          WHERE i.laboratory_id = l.id
          AND i.status = 'reported'
          ${issueFilters.sql}
        ) AS reported_issues,

        (
          SELECT COUNT(*)
          FROM issues i
          WHERE i.laboratory_id = l.id
          AND i.status = 'in_progress'
          ${issueFilters.sql}
        ) AS in_progress_issues,

        (
          SELECT COUNT(*)
          FROM issues i
          WHERE i.laboratory_id = l.id
          AND i.status = 'resolved'
          ${issueFilters.sql}
        ) AS resolved_issues

      FROM laboratories l
      ORDER BY l.id ASC
    `).all(
      ...reservationFilters.params,
      ...reservationFilters.params,
      ...reservationFilters.params,
      ...issueFilters.params,
      ...issueFilters.params,
      ...issueFilters.params,
      ...issueFilters.params
    );

    res.json({
      success: true,
      totalLaboratories: laboratories.length,
      laboratories
    });
  } catch (error) {
    console.error("Laboratory Summary Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to load laboratory summary."
    });
  }
};

// CSV VALUE ESCAPING
const escapeCsv = (value) => {
  if (value === null || value === undefined) {
    return '""';
  }

  const safeValue = String(value).replace(/"/g, '""');

  return `"${safeValue}"`;
};

// EXPORT REPORTS AS CSV
export const exportReportsCsv = (req, res) => {
  if (!isAdmin(req, res)) return;

  try {
    const { type } = req.query;

    let headers = [];
    let rows = [];
    let filename = "";

    if (type === "reservations") {
      const filters = getDateFilters(
        req,
        res,
        "r.reservation_date"
      );

      if (!filters) return;

      headers = [
        "Reservation ID",
        "Student",
        "Email",
        "Laboratory",
        "Room",
        "Reservation Date",
        "Start Time",
        "End Time",
        "Purpose",
        "Status"
      ];

      rows = db.prepare(`
        SELECT
          r.id,
          u.name AS student_name,
          u.email,
          l.lab_name,
          l.room_number,
          r.reservation_date,
          r.start_time,
          r.end_time,
          r.purpose,
          r.status
        FROM reservations r
        JOIN users u ON r.user_id = u.id
        JOIN laboratories l ON r.laboratory_id = l.id
        WHERE 1 = 1
        ${filters.sql}
        ORDER BY r.reservation_date DESC
      `).all(...filters.params);

      filename = "reservation-reports.csv";

    } else if (type === "issues") {
      const filters = getDateFilters(
        req,
        res,
        "i.reported_at"
      );

      if (!filters) return;

      headers = [
        "Issue ID",
        "Student",
        "Email",
        "Laboratory",
        "Room",
        "Issue Title",
        "Description",
        "Priority",
        "Status",
        "Reported At"
      ];

      rows = db.prepare(`
        SELECT
          i.id,
          u.name AS student_name,
          u.email,
          l.lab_name,
          l.room_number,
          i.issue_title,
          i.description,
          i.priority_level,
          i.status,
          i.reported_at
        FROM issues i
        JOIN users u ON i.user_id = u.id
        JOIN laboratories l ON i.laboratory_id = l.id
        WHERE 1 = 1
        ${filters.sql}
        ORDER BY i.reported_at DESC
      `).all(...filters.params);

      filename = "issue-reports.csv";

    } else if (type === "laboratories") {
      const reservationFilters = getDateFilters(
        req,
        res,
        "r.reservation_date"
      );

      if (!reservationFilters) return;

      const issueFilters = getDateFilters(
        req,
        res,
        "i.reported_at"
      );

      if (!issueFilters) return;

      headers = [
        "Laboratory",
        "Room",
        "Capacity",
        "Status",
        "Total Reservations",
        "Pending Reservations",
        "Approved Reservations",
        "Total Issues",
        "Reported Issues",
        "In Progress Issues",
        "Resolved Issues"
      ];

      rows = db.prepare(`
        SELECT
          l.lab_name,
          l.room_number,
          l.capacity,
          l.status,

          (
            SELECT COUNT(*)
            FROM reservations r
            WHERE r.laboratory_id = l.id
            ${reservationFilters.sql}
          ) AS total_reservations,

          (
            SELECT COUNT(*)
            FROM reservations r
            WHERE r.laboratory_id = l.id
            AND r.status = 'pending'
            ${reservationFilters.sql}
          ) AS pending_reservations,

          (
            SELECT COUNT(*)
            FROM reservations r
            WHERE r.laboratory_id = l.id
            AND r.status = 'approved'
            ${reservationFilters.sql}
          ) AS approved_reservations,

          (
            SELECT COUNT(*)
            FROM issues i
            WHERE i.laboratory_id = l.id
            ${issueFilters.sql}
          ) AS total_issues,

          (
            SELECT COUNT(*)
            FROM issues i
            WHERE i.laboratory_id = l.id
            AND i.status = 'reported'
            ${issueFilters.sql}
          ) AS reported_issues,

          (
            SELECT COUNT(*)
            FROM issues i
            WHERE i.laboratory_id = l.id
            AND i.status = 'in_progress'
            ${issueFilters.sql}
          ) AS in_progress_issues,

          (
            SELECT COUNT(*)
            FROM issues i
            WHERE i.laboratory_id = l.id
            AND i.status = 'resolved'
            ${issueFilters.sql}
          ) AS resolved_issues

        FROM laboratories l
        ORDER BY l.id ASC
      `).all(
        ...reservationFilters.params,
        ...reservationFilters.params,
        ...reservationFilters.params,
        ...issueFilters.params,
        ...issueFilters.params,
        ...issueFilters.params,
        ...issueFilters.params
      );

      filename = "laboratory-summary.csv";

    } else {
      return res.status(400).json({
        success: false,
        message: "Invalid export type. Use reservations, issues, or laboratories."
      });
    }

    const csvContent = [
      headers.map(escapeCsv).join(","),
      ...rows.map(row =>
        headers.map((_, index) =>
          escapeCsv(Object.values(row)[index])
        ).join(",")
      )
    ].join("\r\n");

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${filename}"`
    );

    res.send("\uFEFF" + csvContent);

  } catch (error) {
    console.error("CSV Export Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to export report."
    });
  }
};
