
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

const testRunId = `${Date.now()}-${process.pid}`;

const studentEmail = `admin-api-student-${testRunId}@example.com`;
const adminEmail = `admin-api-admin-${testRunId}@example.com`;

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

// SET UP TEST ACCOUNTS AND TEST DATA
before(async () => {
  const hashedPassword = await bcrypt.hash("ApiTestPass123", 10);

  const insertUser = db.prepare(`
    INSERT INTO users (name, email, password, role)
    VALUES (?, ?, ?, ?)
  `);

  studentId = Number(
    insertUser.run(
      "Admin API Test Student",
      studentEmail,
      hashedPassword,
      "student"
    ).lastInsertRowid
  );

  adminId = Number(
    insertUser.run(
      "Admin API Test Administrator",
      adminEmail,
      hashedPassword,
      "admin"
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
      "Admin API Test Laboratory",
      `ADMIN-API-${testRunId}`,
      20
    ).lastInsertRowid
  );

  // CREATE A TEST RESERVATION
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
    VALUES (?, ?, ?, ?, ?, ?, 'pending')
  `).run(
    studentId,
    laboratoryId,
    "2099-12-20",
    "09:00",
    "10:00",
    `Admin API Reservation ${testRunId}`
  );

  // CREATE A TEST ISSUE
  db.prepare(`
    INSERT INTO issues (
      user_id,
      laboratory_id,
      issue_title,
      description,
      priority_level,
      status
    )
    VALUES (?, ?, ?, ?, 'medium', 'reported')
  `).run(
    studentId,
    laboratoryId,
    `Admin API Issue ${testRunId}`,
    "Automated test issue description."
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

  adminCookie = await loginUser(
    adminEmail,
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

    db.prepare(`
      DELETE FROM issues
      WHERE user_id IN (${placeholders})
    `).run(...userIds);
  }

  if (studentId) {
    db.prepare(
      "DELETE FROM users WHERE id = ?"
    ).run(studentId);
  }

  if (adminId) {
    db.prepare(
      "DELETE FROM users WHERE id = ?"
    ).run(adminId);
  }

  if (laboratoryId) {
    db.prepare(
      "DELETE FROM laboratories WHERE id = ?"
    ).run(laboratoryId);
  }
});

// 1. REJECT REQUEST WITHOUT LOGIN
test("Admin API: should reject statistics request without login", async () => {
  const response = await apiRequest(
    "/api/admin/statistics"
  );

  const data = await response.json();

  assert.equal(response.status, 401);
  assert.equal(data.success, false);
});

// 2. REJECT STUDENT ACCESS
test("Admin API: should reject a student requesting dashboard statistics", async () => {
  const response = await apiRequest(
    "/api/admin/statistics",
    {},
    studentCookie
  );

  const data = await response.json();

  assert.equal(response.status, 403);
  assert.equal(data.success, false);
});

// 3. ALLOW ADMIN ACCESS
test("Admin API: should allow an administrator to retrieve dashboard statistics", async () => {
  const response = await apiRequest(
    "/api/admin/statistics",
    {},
    adminCookie
  );

  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.success, true);

  assert.ok(data.statistics);
  assert.ok(data.charts);
  assert.ok(Array.isArray(data.recentActivities));
});

// 4. VERIFY STATISTICS VALUES
test("Admin API: should return correct dashboard statistics", async () => {
  const response = await apiRequest(
    "/api/admin/statistics",
    {},
    adminCookie
  );

  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.success, true);

  const expectedStudents = db.prepare(`
    SELECT COUNT(*) AS total
    FROM users
    WHERE role = 'student'
  `).get().total;

  const expectedReservations = db.prepare(`
    SELECT COUNT(*) AS total
    FROM reservations
  `).get().total;

  const expectedPendingReservations = db.prepare(`
    SELECT COUNT(*) AS total
    FROM reservations
    WHERE status = 'pending'
  `).get().total;

  const expectedApprovedReservations = db.prepare(`
    SELECT COUNT(*) AS total
    FROM reservations
    WHERE status = 'approved'
  `).get().total;

  const expectedRejectedReservations = db.prepare(`
    SELECT COUNT(*) AS total
    FROM reservations
    WHERE status = 'rejected'
  `).get().total;

  const expectedIssues = db.prepare(`
    SELECT COUNT(*) AS total
    FROM issues
  `).get().total;

  const expectedReportedIssues = db.prepare(`
    SELECT COUNT(*) AS total
    FROM issues
    WHERE status = 'reported'
  `).get().total;

  const expectedInProgressIssues = db.prepare(`
    SELECT COUNT(*) AS total
    FROM issues
    WHERE status = 'in_progress'
  `).get().total;

  const expectedResolvedIssues = db.prepare(`
    SELECT COUNT(*) AS total
    FROM issues
    WHERE status = 'resolved'
  `).get().total;

  const expectedLaboratories = db.prepare(`
    SELECT COUNT(*) AS total
    FROM laboratories
  `).get().total;

  assert.equal(
    data.statistics.totalStudents,
    expectedStudents
  );

  assert.equal(
    data.statistics.totalReservations,
    expectedReservations
  );

  assert.equal(
    data.statistics.pendingReservations,
    expectedPendingReservations
  );

  assert.equal(
    data.statistics.approvedReservations,
    expectedApprovedReservations
  );

  assert.equal(
    data.statistics.rejectedReservations,
    expectedRejectedReservations
  );

  assert.equal(
    data.statistics.totalIssues,
    expectedIssues
  );

  assert.equal(
    data.statistics.reportedIssues,
    expectedReportedIssues
  );

  assert.equal(
    data.statistics.inProgressIssues,
    expectedInProgressIssues
  );

  assert.equal(
    data.statistics.resolvedIssues,
    expectedResolvedIssues
  );

  assert.equal(
    data.statistics.totalLaboratories,
    expectedLaboratories
  );
});

// 5. VERIFY CHART DATA
test("Admin API: should return valid reservation and issue chart data", async () => {
  const response = await apiRequest(
    "/api/admin/statistics",
    {},
    adminCookie
  );

  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.success, true);

  assert.ok(Array.isArray(data.charts.reservations));
  assert.ok(Array.isArray(data.charts.issues));

  assert.ok(
    data.charts.reservations.some(
      item => item.status === "pending"
    )
  );

  assert.ok(
    data.charts.issues.some(
      item => item.status === "reported"
    )
  );

  for (const item of data.charts.reservations) {
    assert.equal(typeof item.status, "string");
    assert.equal(typeof item.total, "number");
  }

  for (const item of data.charts.issues) {
    assert.equal(typeof item.status, "string");
    assert.equal(typeof item.total, "number");
  }
});

// 6. VERIFY RECENT ACTIVITIES
test("Admin API: should include recent reservation and issue activities", async () => {
  const response = await apiRequest(
    "/api/admin/statistics",
    {},
    adminCookie
  );

  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.success, true);

  assert.ok(Array.isArray(data.recentActivities));
  assert.ok(data.recentActivities.length <= 10);

  const reservationActivity = data.recentActivities.find(
    activity =>
      activity.description === `Admin API Reservation ${testRunId}`
  );

  const issueActivity = data.recentActivities.find(
    activity =>
      activity.description === `Admin API Issue ${testRunId}`
  );

  assert.ok(reservationActivity);
  assert.ok(issueActivity);

  assert.equal(reservationActivity.activity_type, "reservation");
  assert.equal(issueActivity.activity_type, "issue");

  assert.equal(
    reservationActivity.student_name,
    "Admin API Test Student"
  );

  assert.equal(
    issueActivity.student_name,
    "Admin API Test Student"
  );
});
