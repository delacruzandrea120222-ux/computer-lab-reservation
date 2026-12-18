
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

// GET STUDENT NOTIFICATIONS
export const getNotifications = (req, res) => {
  if (!isStudent(req, res)) return;

  try {
    const userId = req.session.user.id;

    const notifications = db.prepare(`
      SELECT
        id,
        title,
        message,
        type,
        related_id,
        link,
        is_read,
        created_at
      FROM notifications
      WHERE user_id = ?
      ORDER BY created_at DESC, id DESC
    `).all(userId);

    const unreadCount = db.prepare(`
      SELECT COUNT(*) AS count
      FROM notifications
      WHERE user_id = ? AND is_read = 0
    `).get(userId).count;

    res.json({
      success: true,
      notifications,
      unreadCount
    });
  } catch (error) {
    console.error("Get Notifications Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to load notifications."
    });
  }
};

// MARK ONE NOTIFICATION AS READ
export const markNotificationRead = (req, res) => {
  if (!isStudent(req, res)) return;

  try {
    const userId = req.session.user.id;
    const notificationId = Number(req.params.id);

    if (!Number.isInteger(notificationId) || notificationId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid notification ID."
      });
    }

    const result = db.prepare(`
      UPDATE notifications
      SET is_read = 1
      WHERE id = ? AND user_id = ?
    `).run(notificationId, userId);

    if (result.changes === 0) {
      return res.status(404).json({
        success: false,
        message: "Notification not found."
      });
    }

    res.json({
      success: true,
      message: "Notification marked as read."
    });
  } catch (error) {
    console.error("Mark Notification Read Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to mark notification as read."
    });
  }
};

// MARK ALL NOTIFICATIONS AS READ
export const markAllNotificationsRead = (req, res) => {
  if (!isStudent(req, res)) return;

  try {
    const userId = req.session.user.id;

    db.prepare(`
      UPDATE notifications
      SET is_read = 1
      WHERE user_id = ? AND is_read = 0
    `).run(userId);

    res.json({
      success: true,
      message: "All notifications marked as read."
    });
  } catch (error) {
    console.error("Mark All Notifications Read Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to mark all notifications as read."
    });
  }
};

// CLEAR ALL NOTIFICATIONS
export const clearAllNotifications = (req, res) => {
  if (!isStudent(req, res)) return;

  try {
    const userId = req.session.user.id;

    db.prepare(`
      DELETE FROM notifications
      WHERE user_id = ?
    `).run(userId);

    res.json({
      success: true,
      message: "All notifications cleared."
    });
  } catch (error) {
    console.error("Clear Notifications Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to clear notifications."
    });
  }
};
