
import express from "express";

import {
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  clearAllNotifications
} from "../controllers/notificationController.js";

const router = express.Router();

// GET ALL NOTIFICATIONS
router.get("/", getNotifications);

// MARK ONE NOTIFICATION AS READ
router.patch("/:id/read", markNotificationRead);

// MARK ALL NOTIFICATIONS AS READ
router.patch("/read-all", markAllNotificationsRead);

// CLEAR ALL NOTIFICATIONS
router.delete("/", clearAllNotifications);

export default router;
