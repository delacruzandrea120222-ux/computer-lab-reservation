
import express from "express";

import {
  createReservation,
  getMyReservations,
  getAllReservations,
  updateReservationStatus
} from "../controllers/reservationController.js";

const router = express.Router();

// Student: Submit a new reservation
router.post("/", createReservation);

// Student: Get own reservations
router.get("/my", getMyReservations);

// Admin: Get all student reservations
router.get("/all", getAllReservations);

// Admin: Approve or reject a reservation
router.patch("/:id/status", updateReservationStatus);

export default router;
