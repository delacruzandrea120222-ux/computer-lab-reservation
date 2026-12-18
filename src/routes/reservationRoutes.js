
import express from "express";

import {
  createReservation,
  checkReservationAvailability,
  getMyReservations,
  getAllReservations,
  updateReservationStatus,
  rescheduleReservation
} from "../controllers/reservationController.js";

const router = express.Router();

// STUDENT: Check reservation schedule availability
router.get("/availability", checkReservationAvailability);

// STUDENT: Submit a new reservation
router.post("/", createReservation);

// STUDENT: View own reservations
router.get("/my", getMyReservations);

// ADMIN: View all reservations
router.get("/all", getAllReservations);

// ADMIN: Approve or reject a reservation
router.patch("/:id/status", updateReservationStatus);

// ADMIN: Reschedule an existing reservation
router.patch("/:id/reschedule", rescheduleReservation);

export default router;
