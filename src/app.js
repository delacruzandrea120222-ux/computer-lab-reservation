
import express from "express";
import session from "express-session";
import helmet from "helmet";
import path from "node:path";
import { fileURLToPath } from "node:url";

import authRoutes from "./routes/authRoutes.js";
import reservationRoutes from "./routes/reservationRoutes.js";
import issueRoutes from "./routes/issueRoutes.js";
import notificationRoutes from "./routes/notificationRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import computerUnitRoutes from "./routes/computerUnitRoutes.js";
import labRoutes from "./routes/labRoutes.js";
import staffRoutes from "./routes/staffRoutes.js";
import holidayRoutes from "./routes/holidayRoutes.js";
import reportRoutes from "./routes/reportRoutes.js";

import requestLogger from "./middleware/logger.js";
import errorHandler from "./middleware/errorHandler.js";

const app = express();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isProduction = process.env.NODE_ENV === "production";
const sessionSecret = process.env.SESSION_SECRET;

if (isProduction && !sessionSecret) {
  throw new Error(
    "SESSION_SECRET must be configured in production."
  );
}

// Trust the HTTPS proxy used by production hosting
if (isProduction) {
  app.set("trust proxy", 1);
}

// Security and request parsing middleware
app.disable("x-powered-by");
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Session configuration
app.use(session({
  secret: sessionSecret || "development-only-session-secret",
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    maxAge: 1000 * 60 * 60 * 2
  }
}));

// Custom request logger
app.use(requestLogger);

// API routes
app.use("/api/auth", authRoutes);
app.use("/api/reservations", reservationRoutes);
app.use("/api/issues", issueRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/computer-units", computerUnitRoutes);
app.use("/api/labs", labRoutes);
app.use("/api/staff", staffRoutes);
app.use("/api/holidays", holidayRoutes);
app.use("/api/admin/reports", reportRoutes);

// Static frontend files
app.use(express.static(path.join(__dirname, "../public")));

// Homepage
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "../public/index.html"));
});

// Health check
app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Computer Lab Reservation System is running!"
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found."
  });
});

// Centralized error handler
app.use(errorHandler);

export default app;
