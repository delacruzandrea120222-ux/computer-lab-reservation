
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
let otherLaboratoryId;
let computerUnitId;

let studentCookie;
let adminCookie;

const testRunId = `${Date.now()}-${process.pid}`;

const studentEmail = `issue-api-student-${testRunId}@example.com`;
const adminEmail = `issue-api-admin-${testRunId}@example.com`;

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

function issueBody(overrides = {}) {
  return {
    laboratory_id: laboratoryId,
    issue_title: "Computer is not working",
    description: "The computer does not turn on.",
    priority_level: "medium",
    ...overrides
  };
}

function createIssueRecord(title, status = "reported") {
  const result = db.prepare(`
    INSERT INTO issues (
      user_id,
      laboratory_id,
      computer_unit_id,
      issue_title,
      description,
      priority_level,
      status
    )
    VALUES (?, ?, ?, ?, ?, 'medium', ?)
  `).run(
    studentId,
    laboratoryId,
    computerUnitId,
    title,
    "Issue API automated test record.",
    status
  );

  return Number(result.lastInsertRowid);
}

// SET UP TEST ACCOUNTS, LABORATORIES, COMPUTER UNIT, AND SERVER
before(async () => {
  const hashedPassword = await bcrypt.hash("ApiTestPass123", 10);

  const insertUser = db.prepare(`
    INSERT INTO users (name, email, password, role)
    VALUES (?, ?, ?, ?)
  `);

  studentId = Number(
    insertUser.run(
      "Issue API Student",
      studentEmail,
      hashedPassword,
      "student"
    ).lastInsertRowid
  );

  adminId = Number(
    insertUser.run(
      "Issue API Admin",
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
      "Issue API Test Laboratory",
      `ISSUE-API-${testRunId}`,
      20
    ).lastInsertRowid
  );

  otherLaboratoryId = Number(
    db.prepare(`
      INSERT INTO laboratories (
        lab_name,
        room_number,
        capacity,
        status
      )
      VALUES (?, ?, ?, 'available')
    `).run(
      "Issue API Other Laboratory",
      `ISSUE-OTHER-${testRunId}`,
      20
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
        status
      )
      VALUES (?, ?, ?, ?, ?, ?, 'available')
    `).run(
      "Issue API Test Computer",
      `ISSUE-PC-${testRunId}`,
      laboratoryId,
      "Intel Core i5",
      "8GB",
      "256GB SSD"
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
      DELETE FROM issues
      WHERE user_id IN (${placeholders})
    `).run(...userIds);
  }

  if (computerUnitId) {
    db.prepare(
      "DELETE FROM computer_units WHERE id = ?"
    ).run(computerUnitId);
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

  if (otherLaboratoryId) {
    db.prepare(
      "DELETE FROM laboratories WHERE id = ?"
    ).run(otherLaboratoryId);
  }
});

// 1. REJECT ISSUE SUBMISSION WITHOUT LOGIN
test("Issue API: should reject issue submission without login", async () => {
  const response = await apiRequest(
    "/api/issues",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(issueBody())
    }
  );

  const data = await response.json();

  assert.equal(response.status, 401);
  assert.equal(data.success, false);
});

// 2. STUDENT: CREATE ISSUE REPORT WITH AUTOMATIC PRIORITY
test("Issue API: should successfully submit an issue report with automatically detected priority", async () => {
  const response = await apiRequest(
    "/api/issues",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(issueBody())
    },
    studentCookie
  );

  const data = await response.json();

  assert.equal(response.status, 201);
  assert.equal(data.success, true);
  assert.equal(data.issue.status, "reported");
  assert.equal(data.issue.priority_level, "high");
  assert.equal(data.issue.laboratory, "Issue API Test Laboratory");
});

// 3. STUDENT: CREATE ISSUE WITH COMPUTER UNIT
test("Issue API: should submit an issue with a valid computer unit", async () => {
  const response = await apiRequest(
    "/api/issues",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(issueBody({
        issue_title: "Keyboard is defective",
        computer_unit_id: computerUnitId,
        priority_level: "high"
      }))
    },
    studentCookie
  );

  const data = await response.json();

  assert.equal(response.status, 201);
  assert.equal(data.success, true);
  assert.equal(data.issue.computer_unit, `ISSUE-PC-${testRunId}`);
  assert.equal(data.issue.priority_level, "high");
});

// 4. STUDENT: REJECT MISSING REQUIRED FIELDS
test("Issue API: should reject an issue with missing required fields", async () => {
  const response = await apiRequest(
    "/api/issues",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        laboratory_id: laboratoryId,
        issue_title: "",
        description: ""
      })
    },
    studentCookie
  );

  const data = await response.json();

  assert.equal(response.status, 400);
  assert.equal(data.success, false);
});

// 5. STUDENT: IGNORE CLIENT PRIORITY AND DETECT PRIORITY AUTOMATICALLY
test("Issue API: should ignore an invalid client priority and automatically determine the issue priority", async () => {
  const response = await apiRequest(
    "/api/issues",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(issueBody({
        priority_level: "urgent"
      }))
    },
    studentCookie
  );

  const data = await response.json();

  assert.equal(response.status, 201);
  assert.equal(data.success, true);
  assert.equal(data.issue.priority_level, "high");
});

// 6. STUDENT: REJECT COMPUTER FROM ANOTHER LABORATORY
test("Issue API: should reject a computer unit belonging to another laboratory", async () => {
  const otherUnitId = Number(
    db.prepare(`
      INSERT INTO computer_units (
        unit_name,
        unit_code,
        laboratory_id,
        status
      )
      VALUES (?, ?, ?, 'available')
    `).run(
      "Other Laboratory Computer",
      `ISSUE-OTHER-PC-${testRunId}`,
      otherLaboratoryId
    ).lastInsertRowid
  );

  try {
    const response = await apiRequest(
      "/api/issues",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(issueBody({
          computer_unit_id: otherUnitId
        }))
      },
      studentCookie
    );

    const data = await response.json();

    assert.equal(response.status, 400);
    assert.equal(data.success, false);
    assert.equal(
      data.message,
      "The selected computer does not belong to this laboratory."
    );
  } finally {
    db.prepare(
      "DELETE FROM computer_units WHERE id = ?"
    ).run(otherUnitId);
  }
});

// 7. STUDENT: GET OWN ISSUE REPORTS
test("Issue API: should retrieve the student's own issue reports", async () => {
  const response = await apiRequest(
    "/api/issues/my",
    {},
    studentCookie
  );

  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.success, true);
  assert.ok(Array.isArray(data.issues));

  assert.ok(
    data.issues.some(
      issue => issue.issue_title === "Computer is not working"
    )
  );
});

// 8. STUDENT: REJECT ADMIN-ONLY ALL ISSUES
test("Issue API: should reject a student requesting all issue reports", async () => {
  const response = await apiRequest(
    "/api/issues/all",
    {},
    studentCookie
  );

  const data = await response.json();

  assert.equal(response.status, 403);
  assert.equal(data.success, false);
});

// 9. ADMIN: GET ALL ISSUE REPORTS
test("Issue API: should allow an admin to retrieve all issue reports", async () => {
  const response = await apiRequest(
    "/api/issues/all",
    {},
    adminCookie
  );

  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.success, true);
  assert.ok(Array.isArray(data.issues));

  assert.ok(
    data.issues.some(
      issue => issue.student_email === studentEmail
    )
  );
});

// 10. ADMIN: UPDATE ISSUE TO IN PROGRESS
test("Issue API: should allow an admin to update an issue to in progress", async () => {
  const issueId = createIssueRecord(
    "In Progress API Test"
  );

  const response = await apiRequest(
    `/api/issues/${issueId}/status`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status: "in_progress",
        admin_remarks: "Our staff is checking the computer."
      })
    },
    adminCookie
  );

  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.success, true);
  assert.equal(data.status, "in_progress");
  assert.equal(
    data.admin_remarks,
    "Our staff is checking the computer."
  );

  const savedIssue = db.prepare(`
    SELECT status, admin_remarks
    FROM issues
    WHERE id = ?
  `).get(issueId);

  assert.equal(savedIssue.status, "in_progress");
  assert.equal(
    savedIssue.admin_remarks,
    "Our staff is checking the computer."
  );

  const notification = db.prepare(`
    SELECT *
    FROM notifications
    WHERE user_id = ?
      AND related_id = ?
      AND type = 'issue'
  `).get(studentId, issueId);

  assert.ok(notification);
  assert.equal(
    notification.title,
    "Issue Report In Progress"
  );
});

// 11. ADMIN: RESOLVE ISSUE
test("Issue API: should allow an admin to resolve an issue and notify the student", async () => {
  const issueId = createIssueRecord(
    "Resolved API Test",
    "in_progress"
  );

  const response = await apiRequest(
    `/api/issues/${issueId}/status`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status: "resolved",
        admin_remarks: "The computer has been repaired."
      })
    },
    adminCookie
  );

  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.success, true);
  assert.equal(data.status, "resolved");

  const savedIssue = db.prepare(`
    SELECT status, admin_remarks
    FROM issues
    WHERE id = ?
  `).get(issueId);

  assert.equal(savedIssue.status, "resolved");
  assert.equal(
    savedIssue.admin_remarks,
    "The computer has been repaired."
  );

  const notification = db.prepare(`
    SELECT *
    FROM notifications
    WHERE user_id = ?
      AND related_id = ?
      AND type = 'issue'
  `).get(studentId, issueId);

  assert.ok(notification);
  assert.equal(
    notification.title,
    "Issue Report Resolved"
  );
});

// 12. STUDENT: REJECT ADMIN STATUS UPDATE
test("Issue API: should reject a student attempting to update issue status", async () => {
  const issueId = createIssueRecord(
    "Unauthorized Issue Update Test"
  );

  const response = await apiRequest(
    `/api/issues/${issueId}/status`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status: "resolved"
      })
    },
    studentCookie
  );

  const data = await response.json();

  assert.equal(response.status, 403);
  assert.equal(data.success, false);

  const savedIssue = db.prepare(
    "SELECT status FROM issues WHERE id = ?"
  ).get(issueId);

  assert.equal(savedIssue.status, "reported");
});
