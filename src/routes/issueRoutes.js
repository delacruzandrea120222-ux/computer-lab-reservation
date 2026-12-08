
import express from "express";

import {
  createIssue,
  getMyIssues,
  getAllIssues,
  updateIssueStatus
} from "../controllers/issueController.js";

const router = express.Router();

// STUDENT: Submit a new issue report
router.post("/", createIssue);

// STUDENT: Get own issue reports
router.get("/my", getMyIssues);

// ADMIN: Get all student issue reports
router.get("/all", getAllIssues);

// ADMIN: Update issue report status
router.patch("/:id/status", updateIssueStatus);

export default router;
