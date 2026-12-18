
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcrypt";

import app from "../src/app.js";
import db from "../src/db/database.js";

let server;
let baseUrl;

let studentId;
let staffId;

let laboratoryId;
let computerUnitId;

let studentCookie;
let staffCookie;

const testRunId = `${Date.now()}-${process.pid}`;

const studentEmail = `staff-api-student-${testRunId}@example.com`;
const staffEmail = `staff-api-user-${testRunId}@example.com`;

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

// SET UP TEST ACCOUNTS, LABORATORY, COMPUTER UNIT, AND SERVER
before(async () => {
  const hashedPassword = await bcrypt.hash("ApiTestPass123", 10);

  const insertUser = db.prepare(`
    INSERT INTO users (name, email, password, role)
    VALUES (?, ?, ?, ?)
  `);

  studentId = Number(
    insertUser.run(
      "Staff API Test Student",
      studentEmail,
      hashedPassword,
      "student"
    ).lastInsertRowid
  );

  staffId = Number(
    insertUser.run(
      "Staff API Test User",
      staffEmail,
      hashedPassword,
      "staff"
    ).lastInsertRowid
  );

  laboratoryId = Number(
    db.prepare(`
      INSERT INTO laboratories (
        lab_name,
        room_number,
        capacity,
        status
      )
      VALUES (?, ?, ?, 'available')
    `).run(
      `Staff API Test Laboratory ${testRunId}`,
      `STAFF-LAB-${testRunId}`,
      25
    ).lastInsertRowid
  );

  computerUnitId = Number(
    db.prepare(`
      INSERT INTO computer_units (
        unit_name,
        unit_code,
        laboratory_id,
        processor,
        ram,
        storage,
        status,
        notes
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      "Staff API Test Computer",
      `STAFF-PC-${testRunId}`,
      laboratoryId,
      "Intel Core i5",
      "8GB",
      "256GB SSD",
      "available",
      "Staff API test unit"
    ).lastInsertRowid
  );

  db.prepare(`
    INSERT INTO reservations (
      user_id,
      laboratory_id,
      reservation_date,
      start_time,
      end_time,
      purpose,
      status
    )
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    studentId,
    laboratoryId,
    "2026-12-20",
    "09:00",
    "10:00",
    "Staff API reservation test",
    "pending"
  );

  db.prepare(`
    INSERT INTO issues (
      user_id,
      laboratory_id,
      issue_title,
      description,
      status,
      priority_level,
      computer_unit_id
    )
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    studentId,
    laboratoryId,
    "Staff API issue test",
    "Computer needs inspection.",
    "reported",
    "high",
    computerUnitId
  );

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

  staffCookie = await loginUser(
    staffEmail,
    "ApiTestPass123"
  );
});

// CLEAN UP TEST DATA
after(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close(error => {
        if (error) reject(error);
        else resolve();
      });
    });
  }

  if (laboratoryId) {
    db.prepare(`
      DELETE FROM notifications
      WHERE user_id IN (?, ?)
    `).run(
      studentId || 0,
      staffId || 0
    );

    db.prepare(`
      DELETE FROM reservations
      WHERE laboratory_id = ?
    `).run(laboratoryId);

    db.prepare(`
      DELETE FROM issues
      WHERE laboratory_id = ?
    `).run(laboratoryId);

    db.prepare(`
      DELETE FROM computer_units
      WHERE laboratory_id = ?
    `).run(laboratoryId);
  }

  if (studentId) {
    db.prepare(
      "DELETE FROM users WHERE id = ?"
    ).run(studentId);
  }

  if (staffId) {
    db.prepare(
      "DELETE FROM users WHERE id = ?"
    ).run(staffId);
  }

  if (laboratoryId) {
    db.prepare(
      "DELETE FROM laboratories WHERE id = ?"
    ).run(laboratoryId);
  }
});

// 1. REJECT STATISTICS REQUEST WITHOUT LOGIN
test("Staff API: should reject statistics request without login", async () => {
  const response = await apiRequest("/api/staff/statistics");

  const data = await response.json();

  assert.equal(response.status, 401);
  assert.equal(data.success, false);
});

// 2. REJECT STUDENT ACCESS TO STATISTICS
test("Staff API: should reject student access to statistics", async () => {
  const response = await apiRequest(
    "/api/staff/statistics",
    {},
    studentCookie
  );

  const data = await response.json();

  assert.equal(response.status, 403);
  assert.equal(data.success, false);
});

// 3. ALLOW STAFF TO RETRIEVE STATISTICS
test("Staff API: should allow staff to retrieve dashboard statistics", async () => {
  const response = await apiRequest(
    "/api/staff/statistics",
    {},
    staffCookie
  );

  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.success, true);

  assert.ok(data.statistics);
  assert.ok(Array.isArray(data.laboratories));
});

// 4. VERIFY OVERALL STATISTICS
test("Staff API: should return correct overall statistics", async () => {
  const response = await apiRequest(
    "/api/staff/statistics",
    {},
    staffCookie
  );

  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.success, true);

  const statistics = data.statistics;

  assert.ok(statistics.totalLaboratories >= 1);
  assert.ok(statistics.totalReservations >= 1);
  assert.ok(statistics.pendingReservations >= 1);
  assert.ok(statistics.totalIssues >= 1);
  assert.ok(statistics.reportedIssues >= 1);
});

// 5. VERIFY LABORATORY OVERVIEW
test("Staff API: should include correct laboratory overview", async () => {
  const response = await apiRequest(
    "/api/staff/statistics",
    {},
    staffCookie
  );

  const data = await response.json();

  const laboratory = data.laboratories.find(
    item => item.id === laboratoryId
  );

  assert.ok(laboratory);

  assert.equal(
    laboratory.lab_name,
    `Staff API Test Laboratory ${testRunId}`
  );

  assert.equal(laboratory.room_number, `STAFF-LAB-${testRunId}`);
  assert.equal(laboratory.capacity, 25);
  assert.equal(laboratory.total_reservations, 1);
  assert.equal(laboratory.pending_reservations, 1);
  assert.equal(laboratory.total_issues, 1);
  assert.equal(laboratory.reported_issues, 1);
});

// 6. REJECT LABORATORY DETAILS WITHOUT LOGIN
test("Staff API: should reject laboratory details without login", async () => {
  const response = await apiRequest(
    `/api/staff/laboratories/${laboratoryId}`
  );

  const data = await response.json();

  assert.equal(response.status, 401);
  assert.equal(data.success, false);
});

// 7. REJECT STUDENT ACCESS TO LABORATORY DETAILS
test("Staff API: should reject student access to laboratory details", async () => {
  const response = await apiRequest(
    `/api/staff/laboratories/${laboratoryId}`,
    {},
    studentCookie
  );

  const data = await response.json();

  assert.equal(response.status, 403);
  assert.equal(data.success, false);
});

// 8. ALLOW STAFF TO RETRIEVE LABORATORY DETAILS
test("Staff API: should allow staff to retrieve laboratory details", async () => {
  const response = await apiRequest(
    `/api/staff/laboratories/${laboratoryId}`,
    {},
    staffCookie
  );

  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.success, true);

  assert.ok(data.laboratory);
  assert.ok(data.summary);
  assert.ok(Array.isArray(data.reservations));
  assert.ok(Array.isArray(data.issues));
  assert.ok(Array.isArray(data.computerUnits));
});

// 9. REJECT INVALID LABORATORY ID
test("Staff API: should reject an invalid laboratory ID", async () => {
  const response = await apiRequest(
    "/api/staff/laboratories/invalid",
    {},
    staffCookie
  );

  const data = await response.json();

  assert.equal(response.status, 400);
  assert.equal(data.success, false);
});

// 10. RETURN 404 FOR NONEXISTENT LABORATORY
test("Staff API: should return 404 for nonexistent laboratory", async () => {
  const response = await apiRequest(
    "/api/staff/laboratories/999999999",
    {},
    staffCookie
  );

  const data = await response.json();

  assert.equal(response.status, 404);
  assert.equal(data.success, false);
});

// 11. VERIFY RESERVATION AND ISSUE DETAILS
test("Staff API: should return correct reservation and issue details", async () => {
  const response = await apiRequest(
    `/api/staff/laboratories/${laboratoryId}`,
    {},
    staffCookie
  );

  const data = await response.json();

  assert.equal(response.status, 200);

  assert.equal(data.reservations.length, 1);
  assert.equal(data.issues.length, 1);

  assert.equal(
    data.reservations[0].student_name,
    "Staff API Test Student"
  );

  assert.equal(
    data.reservations[0].purpose,
    "Staff API reservation test"
  );

  assert.equal(
    data.issues[0].issue_title,
    "Staff API issue test"
  );

  assert.equal(data.issues[0].priority_level, "high");
  assert.equal(data.issues[0].status, "reported");
  assert.equal(data.issues[0].unit_code, `STAFF-PC-${testRunId}`);
});

// 12. VERIFY COMPUTER UNIT DETAILS AND SUMMARY
test("Staff API: should return correct computer unit details and summary", async () => {
  const response = await apiRequest(
    `/api/staff/laboratories/${laboratoryId}`,
    {},
    staffCookie
  );

  const data = await response.json();

  assert.equal(response.status, 200);

  assert.equal(data.computerUnits.length, 1);

  assert.equal(
    data.computerUnits[0].id,
    computerUnitId
  );

  assert.equal(
    data.computerUnits[0].unit_code,
    `STAFF-PC-${testRunId}`
  );

  assert.equal(data.computerUnits[0].status, "available");

  assert.equal(data.summary.totalReservations, 1);
  assert.equal(data.summary.pendingReservations, 1);
  assert.equal(data.summary.totalIssues, 1);
  assert.equal(data.summary.reportedIssues, 1);
  assert.equal(data.summary.totalComputerUnits, 1);
  assert.equal(data.summary.availableUnits, 1);
  assert.equal(data.summary.inUseUnits, 0);
  assert.equal(data.summary.maintenanceUnits, 0);
});
