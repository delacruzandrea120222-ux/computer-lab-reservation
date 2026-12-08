
import db from "../db/database.js";

// CHECK STUDENT ACCESS
const isStudent = (req, res) => {
  if (!req.session.user) {
    res.status(401).json({
      success: false,
      message: "Please login first."
    });
    return false;
  }

  if (req.session.user.role !== "student") {
    res.status(403).json({
      success: false,
      message: "Student access required."
    });
    return false;
  }

  return true;
};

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

// CREATE ISSUE REPORT - STUDENT ONLY
export const createIssue = (req, res) => {
  try {
    if (!isStudent(req, res)) return;

    const {
      laboratory_id,
      computer_unit_id,
      issue_title,
      description,
      priority_level
    } = req.body;

    if (
      !laboratory_id ||
      !issue_title ||
      !description ||
      typeof issue_title !== "string" ||
      typeof description !== "string" ||
      !issue_title.trim() ||
      !description.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Laboratory, issue title, and description are required."
      });
    }

    const labId = Number(laboratory_id);

    if (!Number.isInteger(labId) || labId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid laboratory selected."
      });
    }

    const priority = priority_level || "medium";

    if (!["low", "medium", "high", "critical"].includes(priority)) {
      return res.status(400).json({
        success: false,
        message: "Invalid priority level."
      });
    }

    const laboratory = db.prepare(`
      SELECT id, lab_name, room_number, status
      FROM laboratories
      WHERE id = ?
    `).get(labId);

    if (!laboratory) {
      return res.status(404).json({
        success: false,
        message: "Laboratory not found."
      });
    }

    let computerUnitId = null;
    let computerUnit = null;

    if (
      computer_unit_id !== undefined &&
      computer_unit_id !== null &&
      computer_unit_id !== ""
    ) {
      computerUnitId = Number(computer_unit_id);

      if (!Number.isInteger(computerUnitId) || computerUnitId <= 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid computer unit selected."
        });
      }

      computerUnit = db.prepare(`
        SELECT id, unit_name, unit_code, laboratory_id
        FROM computer_units
        WHERE id = ?
      `).get(computerUnitId);

      if (!computerUnit) {
        return res.status(404).json({
          success: false,
          message: "Computer unit not found."
        });
      }

      if (computerUnit.laboratory_id !== labId) {
        return res.status(400).json({
          success: false,
          message: "The selected computer does not belong to this laboratory."
        });
      }
    }

    const result = db.prepare(`
      INSERT INTO issues (
        user_id,
        laboratory_id,
        computer_unit_id,
        issue_title,
        description,
        priority_level,
        status
      )
      VALUES (?, ?, ?, ?, ?, ?, 'reported')
    `).run(
      req.session.user.id,
      labId,
      computerUnitId,
      issue_title.trim(),
      description.trim(),
      priority
    );

    return res.status(201).json({
      success: true,
      message: "Issue report submitted successfully!",
      issue: {
        id: result.lastInsertRowid,
        laboratory: laboratory.lab_name,
        room_number: laboratory.room_number,
        computer_unit: computerUnit
          ? computerUnit.unit_code
          : null,
        issue_title: issue_title.trim(),
        description: description.trim(),
        priority_level: priority,
        admin_remarks: null,
        status: "reported"
      }
    });

  } catch (error) {
    console.error("Create issue error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to submit issue report."
    });
  }
};

// GET ISSUE REPORTS OF THE LOGGED-IN STUDENT
export const getMyIssues = (req, res) => {
  try {
    if (!isStudent(req, res)) return;

    const issues = db.prepare(`
      SELECT
        issues.id,
        issues.issue_title,
        issues.description,
        issues.priority_level,
        issues.admin_remarks,
        issues.status,
        issues.reported_at,
        laboratories.lab_name,
        laboratories.room_number,
        computer_units.unit_name,
        computer_units.unit_code
      FROM issues
      INNER JOIN laboratories
        ON issues.laboratory_id = laboratories.id
      LEFT JOIN computer_units
        ON issues.computer_unit_id = computer_units.id
      WHERE issues.user_id = ?
      ORDER BY issues.reported_at DESC
    `).all(req.session.user.id);

    return res.status(200).json({
      success: true,
      issues
    });

  } catch (error) {
    console.error("Get my issues error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve your issue reports."
    });
  }
};

// ADMIN: GET ALL STUDENT ISSUE REPORTS
export const getAllIssues = (req, res) => {
  try {
    if (!isAdmin(req, res)) return;

    const issues = db.prepare(`
      SELECT
        issues.id,
        issues.issue_title,
        issues.description,
        issues.priority_level,
        issues.admin_remarks,
        issues.status,
        issues.reported_at,
        users.name AS student_name,
        users.email AS student_email,
        laboratories.lab_name,
        laboratories.room_number,
        computer_units.unit_name,
        computer_units.unit_code
      FROM issues
      INNER JOIN users
        ON issues.user_id = users.id
      INNER JOIN laboratories
        ON issues.laboratory_id = laboratories.id
      LEFT JOIN computer_units
        ON issues.computer_unit_id = computer_units.id
      ORDER BY issues.reported_at DESC
    `).all();

    return res.status(200).json({
      success: true,
      issues
    });

  } catch (error) {
    console.error("Get all issues error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve all issue reports."
    });
  }
};

// ADMIN: UPDATE ISSUE STATUS, REMARKS AND SEND NOTIFICATION
export const updateIssueStatus = (req, res) => {
  try {
    if (!isAdmin(req, res)) return;

    const issueId = Number(req.params.id);
    const { status, admin_remarks } = req.body;

    if (!Number.isInteger(issueId) || issueId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid issue ID."
      });
    }

    if (!["in_progress", "resolved"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Status must be in_progress or resolved."
      });
    }

    if (
      admin_remarks !== undefined &&
      admin_remarks !== null &&
      typeof admin_remarks !== "string"
    ) {
      return res.status(400).json({
        success: false,
        message: "Admin remarks must be text."
      });
    }

    const remarks = admin_remarks
      ? admin_remarks.trim()
      : null;

    const issue = db.prepare(`
      SELECT
        issues.id,
        issues.user_id,
        issues.issue_title,
        issues.status,
        laboratories.lab_name
      FROM issues
      INNER JOIN laboratories
        ON issues.laboratory_id = laboratories.id
      WHERE issues.id = ?
    `).get(issueId);

    if (!issue) {
      return res.status(404).json({
        success: false,
        message: "Issue report not found."
      });
    }

    if (issue.status === "resolved") {
      return res.status(400).json({
        success: false,
        message: "This issue has already been resolved."
      });
    }

    if (issue.status === status) {
      return res.status(400).json({
        success: false,
        message: "This issue already has that status."
      });
    }

    const title = status === "in_progress"
      ? "Issue Report In Progress"
      : "Issue Report Resolved";

    const message = status === "in_progress"
      ? `Your issue report "${issue.issue_title}" for ${issue.lab_name} is now being worked on.`
      : `Your issue report "${issue.issue_title}" for ${issue.lab_name} has been resolved.`;

    const updateIssueAndNotify = db.transaction(() => {
      db.prepare(`
        UPDATE issues
        SET status = ?, admin_remarks = ?
        WHERE id = ?
      `).run(status, remarks, issueId);

      db.prepare(`
        INSERT INTO notifications (
          user_id,
          title,
          message,
          type,
          related_id,
          link,
          is_read
        )
        VALUES (?, ?, ?, 'issue', ?, '/my-issues.html', 0)
      `).run(
        issue.user_id,
        title,
        message,
        issueId
      );
    });

    updateIssueAndNotify();

    return res.status(200).json({
      success: true,
      message: "Issue status and admin remarks updated successfully.",
      issue_id: issueId,
      status,
      admin_remarks: remarks
    });

  } catch (error) {
    console.error("Update issue status error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update issue status."
    });
  }
};
