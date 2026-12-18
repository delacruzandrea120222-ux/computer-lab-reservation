
import test, { before, after } from "node:test";
import assert from "node:assert/strict";

import db from "../src/db/database.js";
import { createReservation } from "../src/controllers/reservationController.js";

const testRunId = `${Date.now()}-${process.pid}`;

let studentId;
let availableLabId;
let unavailableLabId;

// Generate a future date using the local date
function futureDate(daysFromToday = 30) {
  const date = new Date();
  date.setDate(date.getDate() + daysFromToday);

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

// Mock Express response
function createMockResponse() {
  return {
    statusCode: 200,
    body: null,

    status(code) {
      this.statusCode = code;
      return this;
    },

    json(data) {
      this.body = data;
      return this;
    }
  };
}

// Execute reservation controller and wait for completion
async function submitReservation(body, sessionUser = null) {
  const req = {
    session: {
      user: sessionUser
    },
    body
  };

  const res = createMockResponse();

  await createReservation(req, res);

  return res;
}

// Default valid reservation data
function validReservation(overrides = {}) {
  return {
    laboratory_id: availableLabId,
    reservation_date: futureDate(),
    start_time: "09:00",
    end_time: "10:00",
    purpose: "Automated reservation test",
    ...overrides
  };
}

// Prepare isolated test records
before(() => {
  const insertUser = db.prepare(`
    INSERT INTO users (name, email, password, role)
    VALUES (?, ?, ?, 'student')
  `);

  const userResult = insertUser.run(
    "Reservation Test Student",
    `reservation-test-${testRunId}@example.com`,
    "test-password"
  );

  studentId = Number(userResult.lastInsertRowid);

  const insertLab = db.prepare(`
    INSERT INTO laboratories (lab_name, room_number, capacity, status)
    VALUES (?, ?, ?, ?)
  `);

  const availableLab = insertLab.run(
    "Reservation Test Laboratory",
    `TEST-AVAILABLE-${testRunId}`,
    10,
    "available"
  );

  availableLabId = Number(availableLab.lastInsertRowid);

  const unavailableLab = insertLab.run(
    "Unavailable Test Laboratory",
    `TEST-UNAVAILABLE-${testRunId}`,
    10,
    "unavailable"
  );

  unavailableLabId = Number(unavailableLab.lastInsertRowid);
});

// Remove only records created by this test
after(() => {
  if (studentId) {
    db.prepare(`
      DELETE FROM reservations WHERE user_id = ?
    `).run(studentId);

    db.prepare(`
      DELETE FROM users WHERE id = ?
    `).run(studentId);
  }

  if (availableLabId) {
    db.prepare(`
      DELETE FROM laboratories WHERE id = ?
    `).run(availableLabId);
  }

  if (unavailableLabId) {
    db.prepare(`
      DELETE FROM laboratories WHERE id = ?
    `).run(unavailableLabId);
  }
});

test("Reservation: should reject users who are not logged in", async () => {
  const response = await submitReservation(
    validReservation(),
    null
  );

  assert.equal(response.statusCode, 401);
  assert.equal(response.body.success, false);
  assert.equal(response.body.message, "Please login first.");
});

test("Reservation: should reject users with a non-student role", async () => {
  const response = await submitReservation(
    validReservation(),
    {
      id: studentId,
      role: "admin"
    }
  );

  assert.equal(response.statusCode, 403);
  assert.equal(response.body.success, false);
  assert.equal(response.body.message, "Student access required.");
});

test("Reservation: should reject missing required fields", async () => {
  const response = await submitReservation(
    validReservation({
      purpose: ""
    }),
    {
      id: studentId,
      role: "student"
    }
  );

  assert.equal(response.statusCode, 400);
  assert.equal(response.body.success, false);
  assert.equal(
    response.body.message,
    "All reservation fields are required."
  );
});

test("Reservation: should reject an invalid laboratory ID", async () => {
  const response = await submitReservation(
    validReservation({
      laboratory_id: "invalid"
    }),
    {
      id: studentId,
      role: "student"
    }
  );

  assert.equal(response.statusCode, 400);
  assert.equal(response.body.message, "Invalid laboratory selected.");
});

test("Reservation: should reject an invalid calendar date", async () => {
  const response = await submitReservation(
    validReservation({
      reservation_date: "2026-02-30"
    }),
    {
      id: studentId,
      role: "student"
    }
  );

  assert.equal(response.statusCode, 400);
  assert.equal(response.body.message, "Invalid reservation date.");
});

test("Reservation: should reject a past reservation date", async () => {
  const response = await submitReservation(
    validReservation({
      reservation_date: "2020-01-01"
    }),
    {
      id: studentId,
      role: "student"
    }
  );

  assert.equal(response.statusCode, 400);
  assert.equal(response.body.message, "You cannot reserve a past date.");
});

test("Reservation: should reject invalid time formats", async () => {
  const response = await submitReservation(
    validReservation({
      start_time: "9 AM",
      end_time: "10 AM"
    }),
    {
      id: studentId,
      role: "student"
    }
  );

  assert.equal(response.statusCode, 400);
  assert.equal(response.body.message, "Invalid reservation time.");
});

test("Reservation: should reject an end time earlier than the start time", async () => {
  const response = await submitReservation(
    validReservation({
      start_time: "11:00",
      end_time: "10:00"
    }),
    {
      id: studentId,
      role: "student"
    }
  );

  assert.equal(response.statusCode, 400);
  assert.equal(
    response.body.message,
    "End time must be later than start time."
  );
});

test("Reservation: should reject a laboratory that does not exist", async () => {
  const response = await submitReservation(
    validReservation({
      laboratory_id: 999999999
    }),
    {
      id: studentId,
      role: "student"
    }
  );

  assert.equal(response.statusCode, 404);
  assert.equal(response.body.message, "Laboratory not found.");
});

test("Reservation: should reject an unavailable laboratory", async () => {
  const response = await submitReservation(
    validReservation({
      laboratory_id: unavailableLabId
    }),
    {
      id: studentId,
      role: "student"
    }
  );

  assert.equal(response.statusCode, 400);
  assert.equal(
    response.body.message,
    "This laboratory is currently unavailable."
  );
});

test("Reservation: should successfully create a valid reservation", async () => {
  const response = await submitReservation(
    validReservation({
      reservation_date: futureDate(31)
    }),
    {
      id: studentId,
      role: "student"
    }
  );

  assert.equal(response.statusCode, 201);
  assert.equal(response.body.success, true);
  assert.equal(
    response.body.message,
    "Reservation submitted successfully! Waiting for approval."
  );
  assert.equal(response.body.reservation.status, "pending");
  assert.equal(
    response.body.reservation.purpose,
    "Automated reservation test"
  );
});

test("Reservation: should reject overlapping reservation schedules", async () => {
  const date = futureDate(32);

  // First reservation
  const firstResponse = await submitReservation(
    validReservation({
      reservation_date: date,
      start_time: "09:00",
      end_time: "10:00"
    }),
    {
      id: studentId,
      role: "student"
    }
  );

  assert.equal(firstResponse.statusCode, 201);

  // Second reservation overlaps the first one
  const secondResponse = await submitReservation(
    validReservation({
      reservation_date: date,
      start_time: "09:30",
      end_time: "10:30"
    }),
    {
      id: studentId,
      role: "student"
    }
  );

  assert.equal(secondResponse.statusCode, 409);
  assert.equal(
    secondResponse.body.message,
    "This laboratory is already reserved during the selected time."
  );
});

test("Reservation: should allow reservations with adjacent schedules", async () => {
  const date = futureDate(33);

  const firstResponse = await submitReservation(
    validReservation({
      reservation_date: date,
      start_time: "09:00",
      end_time: "10:00"
    }),
    {
      id: studentId,
      role: "student"
    }
  );

  assert.equal(firstResponse.statusCode, 201);

  const secondResponse = await submitReservation(
    validReservation({
      reservation_date: date,
      start_time: "10:00",
      end_time: "11:00"
    }),
    {
      id: studentId,
      role: "student"
    }
  );

  assert.equal(secondResponse.statusCode, 201);
});
