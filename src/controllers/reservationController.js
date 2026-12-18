
import db from "../db/database.js";

const NAGER_DATE_API = "https://nagerholidays.com/api/v4";
const NAGER_BACKUP_API = "https://date.nager.at/api/v3";

const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;

const isValidDate = (date) => {
  if (typeof date !== "string" || !datePattern.test(date)) {
    return false;
  }

  const parsedDate = new Date(`${date}T00:00:00Z`);

  return (
    !Number.isNaN(parsedDate.getTime()) &&
    parsedDate.toISOString().slice(0, 10) === date
  );
};

const getToday = () => {
  const now = new Date();

  return (
    now.getFullYear() +
    "-" +
    String(now.getMonth() + 1).padStart(2, "0") +
    "-" +
    String(now.getDate()).padStart(2, "0")
  );
};

const fetchPublicHolidays = async (year) => {
  const urls = [
    `${NAGER_DATE_API}/Holidays/PH/${year}`,
    `${NAGER_BACKUP_API}/PublicHolidays/${year}/PH`
  ];

  let lastError;

  for (const url of urls) {
    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(8000)
      });

      if (!response.ok) {
        throw new Error(`Holiday API returned status ${response.status}`);
      }

      const data = await response.json();

      const holidays = Array.isArray(data)
        ? data
        : Array.isArray(data.holidays)
          ? data.holidays
          : null;

      if (!holidays) {
        throw new Error("Invalid holiday API response.");
      }

      console.log("Public holidays retrieved successfully:", url);

      return holidays;
    } catch (error) {
      lastError = error;

      console.error("Holiday API failed:", url, error.message);
    }
  }

  throw lastError || new Error("All holiday APIs are unavailable.");
};

const getPublicHoliday = async (date) => {
  const year = date.slice(0, 4);
  const holidays = await fetchPublicHolidays(year);

  return holidays.find((holiday) => {
    if (holiday.date !== date) return false;

    const holidayTypes = holiday.holidayTypes || holiday.types;

    if (Array.isArray(holidayTypes)) {
      return holidayTypes.includes("Public");
    }

    return true;
  }) || null;
};

const isStudent = (req, res) => {
  if (!req.session.user) {
    res.status(401).json({
      success: false,
      message: "Please login first."
    });

    return false;
  }

  if (req.session.user.role !== "student") {
    res.status(403).json({
      success: false,
      message: "Student access required."
    });

    return false;
  }

  return true;
};

const isAdmin = (req, res) => {
  if (!req.session.user) {
    res.status(401).json({
      success: false,
      message: "Please login first."
    });

    return false;
  }

  if (req.session.user.role !== "admin") {
    res.status(403).json({
      success: false,
      message: "Administrator access required."
    });

    return false;
  }

  return true;
};

// STUDENT: CHECK RESERVATION AVAILABILITY
export const checkReservationAvailability = (req, res) => {
  try {
    if (!isStudent(req, res)) return;

    const {
      laboratory_id,
      reservation_date,
      start_time,
      end_time
    } = req.query;

    const labId = Number(laboratory_id);

    if (
      !Number.isInteger(labId) ||
      labId <= 0 ||
      !isValidDate(reservation_date) ||
      !timePattern.test(start_time || "") ||
      !timePattern.test(end_time || "") ||
      start_time >= end_time
    ) {
      return res.status(400).json({
        success: false,
        message: "Please select a valid laboratory, date, start time, and end time."
      });
    }

    const laboratory = db.prepare(`
      SELECT id, lab_name, status
      FROM laboratories
      WHERE id = ?
    `).get(labId);

    if (!laboratory) {
      return res.status(404).json({
        success: false,
        message: "Laboratory not found."
      });
    }

    if (laboratory.status !== "available") {
      return res.status(200).json({
        success: true,
        available: false,
        message: "This laboratory is currently unavailable."
      });
    }

    const conflict = db.prepare(`
      SELECT id, start_time, end_time
      FROM reservations
      WHERE laboratory_id = ?
        AND reservation_date = ?
        AND status IN ('pending', 'approved')
        AND start_time < ?
        AND end_time > ?
      LIMIT 1
    `).get(labId, reservation_date, end_time, start_time);

    if (conflict) {
      return res.status(200).json({
        success: true,
        available: false,
        message: `This schedule is already occupied (${conflict.start_time}-${conflict.end_time}). Please choose another time.`
      });
    }

    return res.status(200).json({
      success: true,
      available: true,
      message: "This schedule is available. You may continue with your reservation."
    });
  } catch (error) {
    console.error("Reservation availability check error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to check reservation availability."
    });
  }
};

// ADMIN: RESCHEDULE AN EXISTING RESERVATION
export const rescheduleReservation = async (req, res) => {
  try {
    if (!isAdmin(req, res)) return;

    const reservationId = Number(req.params.id);

    const {
      reservation_date,
      start_time,
      end_time
    } = req.body || {};

    if (
      !Number.isInteger(reservationId) ||
      reservationId <= 0 ||
      !isValidDate(reservation_date) ||
      !timePattern.test(start_time || "") ||
      !timePattern.test(end_time || "") ||
      start_time >= end_time
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid date and time range."
      });
    }

    if (reservation_date < getToday()) {
      return res.status(400).json({
        success: false,
        message: "You cannot reschedule a reservation to a past date."
      });
    }

    const reservation = db.prepare(`
      SELECT
        reservations.id,
        reservations.user_id,
        reservations.laboratory_id,
        reservations.reservation_date,
        reservations.start_time,
        reservations.end_time,
        reservations.status,
        laboratories.lab_name
      FROM reservations
      INNER JOIN laboratories
        ON reservations.laboratory_id = laboratories.id
      WHERE reservations.id = ?
    `).get(reservationId);

    if (!reservation) {
      return res.status(404).json({
        success: false,
        message: "Reservation not found."
      });
    }

    if (!["pending", "approved"].includes(reservation.status)) {
      return res.status(400).json({
        success: false,
        message: "Only pending or approved reservations can be rescheduled."
      });
    }

    let holiday;

    try {
      holiday = await getPublicHoliday(reservation_date);
    } catch (error) {
      console.error("Reschedule holiday verification error:", error);

      return res.status(502).json({
        success: false,
        message: "Unable to verify public holidays. Please try again later."
      });
    }

    if (holiday) {
      return res.status(400).json({
        success: false,
        message: `${holiday.localName || holiday.name || "Public holiday"}: reservations cannot be scheduled on this date.`
      });
    }

    const conflict = db.prepare(`
      SELECT id
      FROM reservations
      WHERE laboratory_id = ?
        AND reservation_date = ?
        AND id != ?
        AND status IN ('pending', 'approved')
        AND start_time < ?
        AND end_time > ?
      LIMIT 1
    `).get(
      reservation.laboratory_id,
      reservation_date,
      reservationId,
      end_time,
      start_time
    );

    if (conflict) {
      return res.status(409).json({
        success: false,
        message: "The selected schedule conflicts with another reservation."
      });
    }

    const updateAndNotify = db.transaction(() => {
      db.prepare(`
        UPDATE reservations
        SET reservation_date = ?,
            start_time = ?,
            end_time = ?
        WHERE id = ?
      `).run(
        reservation_date,
        start_time,
        end_time,
        reservationId
      );

      const notificationMessage =
        `Your reservation for ${reservation.lab_name} has been rescheduled. ` +
        `New schedule: ${reservation_date}, ${start_time} - ${end_time}.`;

      db.prepare(`
        INSERT INTO notifications (
          user_id,
          title,
          message,
          type,
          related_id,
          link
        )
        VALUES (?, ?, ?, 'reservation', ?, ?)
      `).run(
        reservation.user_id,
        "Reservation Rescheduled",
        notificationMessage,
        reservationId,
        "/my-reservations.html"
      );
    });

    updateAndNotify();

    return res.status(200).json({
      success: true,
      message: "Reservation rescheduled successfully. The student has been notified.",
      reservation_id: reservationId,
      reservation_date,
      start_time,
      end_time
    });
  } catch (error) {
    console.error("Reschedule reservation error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to reschedule reservation."
    });
  }
};

// STUDENT: CREATE LAB RESERVATION
export const createReservation = async (req, res) => {
  try {
    if (!isStudent(req, res)) return;

    const {
      laboratory_id,
      reservation_date,
      start_time,
      end_time,
      purpose
    } = req.body;

    if (
      !laboratory_id ||
      !reservation_date ||
      !start_time ||
      !end_time ||
      typeof purpose !== "string" ||
      !purpose.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "All reservation fields are required."
      });
    }

    const labId = Number(laboratory_id);

    if (!Number.isInteger(labId) || labId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid laboratory selected."
      });
    }

    if (!isValidDate(reservation_date)) {
      return res.status(400).json({
        success: false,
        message: "Invalid reservation date."
      });
    }

    if (reservation_date < getToday()) {
      return res.status(400).json({
        success: false,
        message: "You cannot reserve a past date."
      });
    }

    if (
      !timePattern.test(start_time) ||
      !timePattern.test(end_time)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid reservation time."
      });
    }

    if (start_time >= end_time) {
      return res.status(400).json({
        success: false,
        message: "End time must be later than start time."
      });
    }

    const laboratory = db.prepare(`
      SELECT id, lab_name, room_number, status
      FROM laboratories
      WHERE id = ?
    `).get(labId);

    if (!laboratory) {
      return res.status(404).json({
        success: false,
        message: "Laboratory not found."
      });
    }

    if (laboratory.status !== "available") {
      return res.status(400).json({
        success: false,
        message: "This laboratory is currently unavailable."
      });
    }

    let holiday;

    try {
      holiday = await getPublicHoliday(reservation_date);
    } catch (error) {
      console.error("Holiday verification error:", error);

      return res.status(502).json({
        success: false,
        message: "Unable to verify public holidays. Please try again later."
      });
    }

    if (holiday) {
      return res.status(400).json({
        success: false,
        message: `Reservations are not allowed on public holidays. ${holiday.name} (${reservation_date}).`
      });
    }

    const existingReservation = db.prepare(`
      SELECT id
      FROM reservations
      WHERE laboratory_id = ?
        AND reservation_date = ?
        AND status IN ('pending', 'approved')
        AND start_time < ?
        AND end_time > ?
      LIMIT 1
    `).get(labId, reservation_date, end_time, start_time);

    if (existingReservation) {
      return res.status(409).json({
        success: false,
        message: "This laboratory is already reserved during the selected time."
      });
    }

    const result = db.prepare(`
      INSERT INTO reservations (
        user_id,
        laboratory_id,
        reservation_date,
        start_time,
        end_time,
        purpose,
        status
      )
      VALUES (?, ?, ?, ?, ?, ?, 'pending')
    `).run(
      req.session.user.id,
      labId,
      reservation_date,
      start_time,
      end_time,
      purpose.trim()
    );

    return res.status(201).json({
      success: true,
      message: "Reservation submitted successfully! Waiting for approval.",
      reservation: {
        id: result.lastInsertRowid,
        laboratory: laboratory.lab_name,
        room_number: laboratory.room_number,
        reservation_date,
        start_time,
        end_time,
        purpose: purpose.trim(),
        status: "pending"
      }
    });
  } catch (error) {
    console.error("Reservation error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to submit reservation."
    });
  }
};

// STUDENT: GET OWN RESERVATIONS
export const getMyReservations = (req, res) => {
  try {
    if (!isStudent(req, res)) return;

    const reservations = db.prepare(`
      SELECT
        reservations.id,
        reservations.reservation_date,
        reservations.start_time,
        reservations.end_time,
        reservations.purpose,
        reservations.status,
        reservations.created_at,
        laboratories.lab_name,
        laboratories.room_number
      FROM reservations
      INNER JOIN laboratories
        ON reservations.laboratory_id = laboratories.id
      WHERE reservations.user_id = ?
      ORDER BY reservations.created_at DESC
    `).all(req.session.user.id);

    return res.status(200).json({
      success: true,
      reservations
    });
  } catch (error) {
    console.error("Get my reservations error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve your reservations."
    });
  }
};

// ADMIN: GET ALL RESERVATIONS
export const getAllReservations = (req, res) => {
  try {
    if (!isAdmin(req, res)) return;

    const reservations = db.prepare(`
      SELECT
        reservations.id,
        reservations.reservation_date,
        reservations.start_time,
        reservations.end_time,
        reservations.purpose,
        reservations.status,
        reservations.created_at,
        users.name AS student_name,
        users.email AS student_email,
        laboratories.lab_name,
        laboratories.room_number
      FROM reservations
      INNER JOIN users
        ON reservations.user_id = users.id
      INNER JOIN laboratories
        ON reservations.laboratory_id = laboratories.id
      ORDER BY reservations.created_at DESC
    `).all();

    return res.status(200).json({
      success: true,
      reservations
    });
  } catch (error) {
    console.error("Get all reservations error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve all reservations."
    });
  }
};

// ADMIN: APPROVE OR REJECT RESERVATION
export const updateReservationStatus = async (req, res) => {
  try {
    if (!isAdmin(req, res)) return;

    const reservationId = Number(req.params.id);
    const { status } = req.body || {};

    if (!Number.isInteger(reservationId) || reservationId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid reservation ID."
      });
    }

    if (!["approved", "rejected"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Status must be approved or rejected."
      });
    }

    const reservation = db.prepare(`
      SELECT
        reservations.id,
        reservations.user_id,
        reservations.laboratory_id,
        reservations.reservation_date,
        reservations.start_time,
        reservations.end_time,
        reservations.status,
        laboratories.lab_name
      FROM reservations
      INNER JOIN laboratories
        ON reservations.laboratory_id = laboratories.id
      WHERE reservations.id = ?
    `).get(reservationId);

    if (!reservation) {
      return res.status(404).json({
        success: false,
        message: "Reservation not found."
      });
    }

    if (reservation.status !== "pending") {
      return res.status(400).json({
        success: false,
        message: "Only pending reservations can be updated."
      });
    }

    if (status === "approved") {
      let holiday;

      try {
        holiday = await getPublicHoliday(reservation.reservation_date);
      } catch (error) {
        console.error("Holiday verification error:", error);

        return res.status(502).json({
          success: false,
          message: "Unable to verify public holidays. Please try again later."
        });
      }

      if (holiday) {
        return res.status(400).json({
          success: false,
          message: `Cannot approve a reservation on a public holiday: ${holiday.name}.`
        });
      }

      const conflict = db.prepare(`
        SELECT id
        FROM reservations
        WHERE laboratory_id = ?
          AND reservation_date = ?
          AND id != ?
          AND status = 'approved'
          AND start_time < ?
          AND end_time > ?
        LIMIT 1
      `).get(
        reservation.laboratory_id,
        reservation.reservation_date,
        reservationId,
        reservation.end_time,
        reservation.start_time
      );

      if (conflict) {
        return res.status(409).json({
          success: false,
          message: "Cannot approve. Another approved reservation overlaps this schedule."
        });
      }
    }

    const updateAndNotify = db.transaction(() => {
      db.prepare(`
        UPDATE reservations
        SET status = ?
        WHERE id = ?
      `).run(status, reservationId);

      const title = status === "approved"
        ? "Reservation Approved"
        : "Reservation Rejected";

      const notificationMessage = status === "approved"
        ? `Your reservation for ${reservation.lab_name} on ${reservation.reservation_date} has been approved.`
        : `Your reservation for ${reservation.lab_name} on ${reservation.reservation_date} has been rejected.`;

      db.prepare(`
        INSERT INTO notifications (
          user_id,
          title,
          message,
          type,
          related_id,
          link
        )
        VALUES (?, ?, ?, 'reservation', ?, ?)
      `).run(
        reservation.user_id,
        title,
        notificationMessage,
        reservationId,
        "/my-reservations.html"
      );
    });

    updateAndNotify();

    return res.status(200).json({
      success: true,
      message: `Reservation ${status} successfully.`,
      reservation_id: reservationId,
      status
    });
  } catch (error) {
    console.error("Update reservation status error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update reservation status."
    });
  }
};
