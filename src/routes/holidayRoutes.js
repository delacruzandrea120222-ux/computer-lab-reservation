
import express from "express";

import {
  getPublicHolidays
} from "../controllers/holidayController.js";

const router = express.Router();

// GET PUBLIC HOLIDAYS BY YEAR
router.get("/:year", getPublicHolidays);

export default router;
