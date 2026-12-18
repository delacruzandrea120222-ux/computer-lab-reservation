
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcrypt";

import app from "../src/app.js";
import db from "../src/db/database.js";

let server;
let baseUrl;

let studentId;
let adminId;
let laboratoryId;

let studentCookie;
let adminCookie;
let testDate;

const testRunId = `${Date.now()}-${process.pid}`;

const studentEmail = `reservation-api-student-${testRunId}@example.com`;
const adminEmail = `reservation-api-admin-${testRunId}@example.com`;

// FIND A FUTURE DATE THAT IS NOT A PHILIPPINE PUBLIC HOLIDAY
async function getNonHolidayDate() {
  const today = new Date();

  const years = new Set([
    today.getFullYear(),
    today.getFullYear() + 1
  ]);

  const holidays = new Set();

  for (const year of years) {
    const response = await fetch(
      `https://date.nager.at/api/v3/PublicHolidays/${year}/PH`,
      {
        signal: AbortSignal.timeout(8000)
      }
    );

    if (!response.ok) {
      throw new Error(
        `Unable to retrieve holidays for ${year}: ${response.status}`
      );
    }

    const data = await response.json();

    if (!Array.isArray(data)) {
      throw new Error(`Invalid holiday response for ${year}.`);
    }

    for (const holiday of data) {
      holidays.add(holiday.date);
    }
  }

  // Search the next 180 days for a non-holiday date.
  for (let days = 60; days <= 240; days++) {
    const candidate = new Date(today);
    candidate.setDate(candidate.getDate() + days);

    const dateString = [
      candidate.getFullYear(),
      String(candidate.getMonth() + 1).padStart(2, "0"),
      String(candidate.getDate()).padStart(2, "0")
    ].join("-");

    if (!holidays.has(dateString)) {
      return dateString;
    }
  }

  throw new Error("No suitable non-holiday test date found.");
}

async function loginUser(email, password) {
  const response = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ email, password })
  });

  assert.equal(response.status, 200);

  const cookie = response.headers.get("set-cookie");

  assert.ok(cookie);

  return cookie.split(";")[0];
}

async function apiRequest(endpoint, options = {}, cookie = null) {
  const headers = {
    ...(options.headers || {})
  };

  if (cookie) {
    headers.Cookie = cookie;
  }

  return fetch(`${baseUrl}${endpoint}`, {
    ...options,
    headers
  });
}

function reservationBody(overrides = {}) {
  return {
    laboratory_id: laboratoryId,
    reservation_date: testDate,
    start_time: "09:00",
    end_time: "10:00",
    purpose: "Reservation API automated test",
    ...overrides
  };
}

// SET UP TEST ACCOUNTS, LABORATORY, AND SERVER
before(async () => {
  testDate = await getNonHolidayDate();

  console.log("Reservation API test date:", testDate);

  const hashedPassword = await bcrypt.hash("ApiTestPass123", 10);

  const insertUser = db.prepare(`
    INSERT INTO users (name, email, password, role)
    VALUES (?, ?, ?, ?)
  `);

  const studentResult = insertUser.run(
    "Reservation API Student",
    studentEmail,
    hashedPassword,
    "student"
  );

  studentId = Number(studentResult.lastInsertRowid);

  const adminResult = insertUser.run(
    "Reservation API Admin",
    adminEmail,
    hashedPassword,
    "admin"
  );

  adminId = Number(adminResult.lastInsertRowid);

  const labResult = db.prepare(`
    INSERT INTO laboratories (
      lab_name,
      room_number,
      capacity,
      status
    )
    VALUES (?, ?, ?, 'available')
  `).run(
    "Reservation API Test Laboratory",
    `API-TEST-${testRunId}`,
    20
  );

  laboratoryId = Number(labResult.lastInsertRowid);

  server = app.listen(0);

  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });

  baseUrl = `http://127.0.0.1:${server.address().port}`;

  studentCookie = await loginUser(
    studentEmail,
    "ApiTestPass123"
  );

  adminCookie = await loginUser(
    adminEmail,
    "ApiTestPass123"
  );
});

// CLEAN UP TEST RECORDS
after(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close(error => {
        if (error) reject(error);
        else resolve();
      });
    });
  }

  if (studentId || adminId) {
    const userIds = [studentId, adminId].filter(Boolean);
    const placeholders = userIds.map(() => "?").join(", ");

    db.prepare(`
      DELETE FROM notifications
      WHERE user_id IN (${placeholders})
    `).run(...userIds);

    db.prepare(`
      DELETE FROM reservations
      WHERE user_id IN (${placeholders})
    `).run(...userIds);
  }

  if (laboratoryId) {
    db.prepare(`
      DELETE FROM reservations
      WHERE laboratory_id = ?
    `).run(laboratoryId);
  }

  if (studentId) {
    db.prepare("DELETE FROM users WHERE id = ?").run(studentId);
  }

  if (adminId) {
    db.prepare("DELETE FROM users WHERE id = ?").run(adminId);
  }

  if (laboratoryId) {
    db.prepare("DELETE FROM laboratories WHERE id = ?").run(laboratoryId);
  }
});

// 1. STUDENT: REJECT RESERVATION WITHOUT LOGIN
test("Reservation API: should reject reservation without login", async () => {
  const response = await apiRequest(
    "/api/reservations",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(reservationBody())
    }
  );

  const data = await response.json();

  assert.equal(response.status, 401);
  assert.equal(data.success, false);
});

// 2. STUDENT: CREATE RESERVATION
test("Reservation API: should successfully create a reservation", async () => {
  const response = await apiRequest(
    "/api/reservations",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(reservationBody())
    },
    studentCookie
  );

  const data = await response.json();

  assert.equal(response.status, 201);
  assert.equal(data.success, true);
  assert.equal(data.reservation.status, "pending");
  assert.equal(data.reservation.laboratory, "Reservation API Test Laboratory");
});

// 3. STUDENT: GET OWN RESERVATIONS
test("Reservation API: should retrieve the student's own reservations", async () => {
  const response = await apiRequest(
    "/api/reservations/my",
    {},
    studentCookie
  );

  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.success, true);
  assert.ok(Array.isArray(data.reservations));

  assert.ok(
    data.reservations.some(
      reservation => reservation.purpose === "Reservation API automated test"
    )
  );
});

// 4. STUDENT: REJECT ADMIN-ONLY ALL RESERVATIONS
test("Reservation API: should reject a student requesting all reservations", async () => {
  const response = await apiRequest(
    "/api/reservations/all",
    {},
    studentCookie
  );

  const data = await response.json();

  assert.equal(response.status, 403);
  assert.equal(data.success, false);
});

// 5. ADMIN: GET ALL RESERVATIONS
test("Reservation API: should allow an admin to retrieve all reservations", async () => {
  const response = await apiRequest(
    "/api/reservations/all",
    {},
    adminCookie
  );

  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.success, true);
  assert.ok(Array.isArray(data.reservations));
});

// 6. ADMIN: REJECT INVALID RESERVATION ID
test("Reservation API: should reject an invalid reservation ID", async () => {
  const response = await apiRequest(
    "/api/reservations/invalid/status",
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "approved" })
    },
    adminCookie
  );

  const data = await response.json();

  assert.equal(response.status, 400);
  assert.equal(data.success, false);
});

// 7. ADMIN: REJECT INVALID STATUS
test("Reservation API: should reject an invalid reservation status", async () => {
  const response = await apiRequest(
    "/api/reservations/999999999/status",
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "invalid" })
    },
    adminCookie
  );

  const data = await response.json();

  assert.equal(response.status, 400);
  assert.equal(data.success, false);
});

// 8. ADMIN: APPROVE RESERVATION
test("Reservation API: should allow an admin to approve a pending reservation", async () => {
  const reservationResult = db.prepare(`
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
    studentId,
    laboratoryId,
    testDate,
    "11:00",
    "12:00",
    "Admin approval API test"
  );

  const reservationId = Number(reservationResult.lastInsertRowid);

  const response = await apiRequest(
    `/api/reservations/${reservationId}/status`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "approved" })
    },
    adminCookie
  );

  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.success, true);
  assert.equal(data.status, "approved");

  const savedReservation = db.prepare(
    "SELECT status FROM reservations WHERE id = ?"
  ).get(reservationId);

  assert.equal(savedReservation.status, "approved");

  const notification = db.prepare(`
    SELECT *
    FROM notifications
    WHERE user_id = ?
      AND related_id = ?
      AND type = 'reservation'
  `).get(studentId, reservationId);

  assert.ok(notification);
  assert.equal(notification.title, "Reservation Approved");
});

// 9. ADMIN: REJECT RESERVATION
test("Reservation API: should allow an admin to reject a pending reservation", async () => {
  const reservationResult = db.prepare(`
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
    studentId,
    laboratoryId,
    testDate,
    "13:00",
    "14:00",
    "Admin rejection API test"
  );

  const reservationId = Number(reservationResult.lastInsertRowid);

  const response = await apiRequest(
    `/api/reservations/${reservationId}/status`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "rejected" })
    },
    adminCookie
  );

  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.success, true);
  assert.equal(data.status, "rejected");

  const savedReservation = db.prepare(
    "SELECT status FROM reservations WHERE id = ?"
  ).get(reservationId);

  assert.equal(savedReservation.status, "rejected");

  const notification = db.prepare(`
    SELECT *
    FROM notifications
    WHERE user_id = ?
      AND related_id = ?
      AND type = 'reservation'
  `).get(studentId, reservationId);

  assert.ok(notification);
  assert.equal(notification.title, "Reservation Rejected");
});

// 10. STUDENT: REJECT ADMIN STATUS UPDATE
test("Reservation API: should reject a student attempting to update reservation status", async () => {
  const reservationResult = db.prepare(`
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
    studentId,
    laboratoryId,
    testDate,
    "15:00",
    "16:00",
    "Unauthorized status update test"
  );

  const reservationId = Number(reservationResult.lastInsertRowid);

  const response = await apiRequest(
    `/api/reservations/${reservationId}/status`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "approved" })
    },
    studentCookie
  );

  const data = await response.json();

  assert.equal(response.status, 403);
  assert.equal(data.success, false);

  const savedReservation = db.prepare(
    "SELECT status FROM reservations WHERE id = ?"
  ).get(reservationId);

  assert.equal(savedReservation.status, "pending");
});
