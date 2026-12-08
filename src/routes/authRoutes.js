
import express from "express";

import {
  register,
  login,
  logout,
  getCurrentUser,
  updateStudentProfile
} from "../controllers/authController.js";

const router = express.Router();

// Register account
router.post("/register", register);

// Login account
router.post("/login", login);

// Logout account
router.post("/logout", logout);

// Check current logged-in user
router.get("/me", getCurrentUser);

// Update student profile
router.patch("/profile", updateStudentProfile);

export default router;
