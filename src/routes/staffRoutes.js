
import express from "express";

import {
  getStaffStatistics
} from "../controllers/staffStatsController.js";

import {
  getStaffLaboratoryDetails
} from "../controllers/staffLabController.js";

const router = express.Router();

// STAFF DASHBOARD STATISTICS
router.get("/statistics", getStaffStatistics);

// STAFF LABORATORY MONITORING
router.get("/laboratories/:id", getStaffLaboratoryDetails);

export default router;
