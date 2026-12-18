
import express from "express";
import { getAdminStatistics } from "../controllers/adminStatsController.js";

const router = express.Router();

// GET ADMIN DASHBOARD STATISTICS
router.get("/statistics", getAdminStatistics);

export default router;
