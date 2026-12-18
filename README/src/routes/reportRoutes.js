
import express from "express";

import {
  getReservationReports,
  getIssueReports,
  getLaboratorySummary,
  exportReportsCsv
} from "../controllers/reportController.js";

const router = express.Router();

// RESERVATION REPORTS
router.get("/reservations", getReservationReports);

// ISSUE REPORTS
router.get("/issues", getIssueReports);

// LABORATORY SUMMARY
router.get("/laboratories", getLaboratorySummary);

// EXPORT REPORTS AS CSV
router.get("/export", exportReportsCsv);

export default router;
