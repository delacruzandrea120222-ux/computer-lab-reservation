
import express from "express";
import db from "../db/database.js";

const router = express.Router();

// GET ALL LABORATORIES
router.get("/", (req, res) => {
  if (!req.session.user) {
    return res.status(401).json({
      success: false,
      message: "Please login first."
    });
  }

  if (req.session.user.role !== "admin") {
    return res.status(403).json({
      success: false,
      message: "Administrator access required."
    });
  }

  try {
    const laboratories = db.prepare(`
      SELECT id, lab_name, room_number, capacity, status
      FROM laboratories
      ORDER BY id ASC
    `).all();

    res.json({
      success: true,
      laboratories
    });
  } catch (error) {
    console.error("Get laboratories error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to retrieve laboratories."
    });
  }
});

export default router;
