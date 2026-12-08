
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcrypt";

import app from "../src/app.js";
import db from "../src/db/database.js";

let server;
let baseUrl;

let studentId;
let adminId;

let laboratoryId1;
let laboratoryId2;

let studentCookie;
let adminCookie;

const testRunId = `${Date.now()}-${process.pid}`;

const studentEmail = `lab-api-student-${testRunId}@example.com`;
const adminEmail = `lab-api-admin-${testRunId}@example.com`;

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

// SET UP TEST ACCOUNTS, LABORATORIES, AND SERVER
before(async () => {
  const hashedPassword = await bcrypt.hash("ApiTestPass123", 10);

  const insertUser = db.prepare(`
    INSERT INTO users (name, email, password, role)
    VALUES (?, ?, ?, ?)
  `);

  studentId = Number(
    insertUser.run(
      "Lab API Test Student",
      studentEmail,
      hashedPassword,
      "student"
    ).lastInsertRowid
  );

  adminId = Number(
    insertUser.run(
      "Lab API Test Admin",
      adminEmail,
      hashedPassword,
      "admin"
    ).lastInsertRowid
  );

  laboratoryId1 = Number(
    db.prepare(`
      INSERT INTO laboratories (
        lab_name,
        room_number,
        capacity,
        status
      )
      VALUES (?, ?, ?, 'available')
    `).run(
      `Lab API Test Laboratory A ${testRunId}`,
      `LAB-A-${testRunId}`,
      20
    ).lastInsertRowid
  );

  laboratoryId2 = Number(
    db.prepare(`
      INSERT INTO laboratories (
        lab_name,
        room_number,
        capacity,
        status
      )
      VALUES (?, ?, ?, 'unavailable')
    `).run(
      `Lab API Test Laboratory B ${testRunId}`,
      `LAB-B-${testRunId}`,
      30
    ).lastInsertRowid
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

  if (laboratoryId1 || laboratoryId2) {
    const laboratoryIds = [
      laboratoryId1,
      laboratoryId2
    ].filter(Boolean);

    const placeholders = laboratoryIds.map(() => "?").join(", ");

    db.prepare(`
      DELETE FROM computer_units
      WHERE laboratory_id IN (${placeholders})
    `).run(...laboratoryIds);

    db.prepare(`
      DELETE FROM reservations
      WHERE laboratory_id IN (${placeholders})
    `).run(...laboratoryIds);

    db.prepare(`
      DELETE FROM issues
      WHERE laboratory_id IN (${placeholders})
    `).run(...laboratoryIds);
  }

  if (studentId || adminId) {
    const userIds = [studentId, adminId].filter(Boolean);
    const placeholders = userIds.map(() => "?").join(", ");

    db.prepare(`
      DELETE FROM notifications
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

  if (laboratoryId1) {
    db.prepare(
      "DELETE FROM laboratories WHERE id = ?"
    ).run(laboratoryId1);
  }

  if (laboratoryId2) {
    db.prepare(
      "DELETE FROM laboratories WHERE id = ?"
    ).run(laboratoryId2);
  }
});

// 1. REJECT REQUEST WITHOUT LOGIN
test("Lab API: should reject retrieving laboratories without login", async () => {
  const response = await apiRequest("/api/labs");

  const data = await response.json();

  assert.equal(response.status, 401);
  assert.equal(data.success, false);
});

// 2. REJECT STUDENT ACCESS
test("Lab API: should reject a student requesting all laboratories", async () => {
  const response = await apiRequest(
    "/api/labs",
    {},
    studentCookie
  );

  const data = await response.json();

  assert.equal(response.status, 403);
  assert.equal(data.success, false);
});

// 3. ALLOW ADMIN ACCESS
test("Lab API: should allow an admin to retrieve all laboratories", async () => {
  const response = await apiRequest(
    "/api/labs",
    {},
    adminCookie
  );

  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.success, true);
  assert.ok(Array.isArray(data.laboratories));

  assert.ok(
    data.laboratories.length >= 2
  );
});

// 4. VERIFY LABORATORY DATA
test("Lab API: should return correct laboratory information", async () => {
  const response = await apiRequest(
    "/api/labs",
    {},
    adminCookie
  );

  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.success, true);

  const laboratoryA = data.laboratories.find(
    lab => lab.id === laboratoryId1
  );

  const laboratoryB = data.laboratories.find(
    lab => lab.id === laboratoryId2
  );

  assert.ok(laboratoryA);
  assert.ok(laboratoryB);

  assert.equal(
    laboratoryA.lab_name,
    `Lab API Test Laboratory A ${testRunId}`
  );

  assert.equal(
    laboratoryA.room_number,
    `LAB-A-${testRunId}`
  );

  assert.equal(laboratoryA.capacity, 20);
  assert.equal(laboratoryA.status, "available");

  assert.equal(
    laboratoryB.lab_name,
    `Lab API Test Laboratory B ${testRunId}`
  );

  assert.equal(laboratoryB.room_number, `LAB-B-${testRunId}`);
  assert.equal(laboratoryB.capacity, 30);
  assert.equal(laboratoryB.status, "unavailable");
});

// 5. VERIFY LABORATORY ORDERING
test("Lab API: should return laboratories ordered by ascending ID", async () => {
  const response = await apiRequest(
    "/api/labs",
    {},
    adminCookie
  );

  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.success, true);

  const laboratoryIds = data.laboratories.map(
    laboratory => laboratory.id
  );

  const sortedIds = [...laboratoryIds].sort(
    (a, b) => a - b
  );

  assert.deepEqual(laboratoryIds, sortedIds);
});
